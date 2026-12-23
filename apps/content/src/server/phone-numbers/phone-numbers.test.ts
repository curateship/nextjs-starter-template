import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { codeFromText, numberAppForNetwork, numberWords, serviceForCountry } from "@/lib/phone-numbers/options"
import { recordBan } from "@/server/bans/record"
import { promoBans } from "@/server/bans/schema"
import { slowReason } from "@/server/bans/rules"
import { createProfile } from "@/server/browser/profiles"
import { promoProxies } from "@/server/browser/schema"
import { setDbForTests } from "@/server/db"
import { promoPhones } from "@/server/phones/schema"
import { addAccount } from "@/server/social/accounts"
import { retireAccounts } from "@/server/social/account-list"
import { promoAccounts, promoBehaviourSettings, promoJobs } from "@/server/social/schema"
import { customShellNotifications } from "@/server/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"

import { markImportant } from "@/server/social/apart"

import { actOnNumbers, attachNumber, buyNumber, cancelNumber, checkNumber, quoteNumber, stopRetiredRentals } from "./numbers"
import { listNumbersPage } from "./page"
import { promoNumberServices, promoPhoneNumbers } from "./schema"
import type { NumberClient, NumberReading, Purchase } from "./services"
import { readBalance, readNumberSettings, saveNumberKey, saveTextVerifiedUsername } from "./settings"
import { runTextedCode } from "./typing"

const T0 = new Date("2099-01-01T12:00:00Z")
/** A fresh purchase key, as the box makes one for each price it shows. */
const key = () => crypto.randomUUID()
const minutes = (count: number) => new Date(T0.getTime() + count * 60_000)

/**
 * A service that answers from a script, so nothing is bought and no key is
 * needed. Each test says what it hands out next.
 */
function fakeClient(overrides: Partial<NumberClient> = {}) {
  const purchases: Purchase[] = []
  const client = {
    priceCents: 65,
    balance: 1_000,
    next: { externalId: "order-1", digits: "14155550123", endsAt: minutes(20), costCents: 65, renewing: false } as Purchase,
    reading: { state: "waiting", endsAt: null, texts: [] } as NumberReading,
    cancelled: [] as string[],
    stopped: [] as string[],
  }
  const api: NumberClient = {
    balanceCents: vi.fn(async () => client.balance),
    quoteCents: vi.fn(async () => client.priceCents),
    buy: vi.fn(async (_app, _kind, _country, maxCents) => {
      if (client.next.costCents > maxCents) throw new Error("over the cap")
      purchases.push(client.next)
      client.balance -= client.next.costCents
      return client.next
    }),
    read: vi.fn(async () => client.reading),
    cancel: vi.fn(async (externalId: string) => {
      client.cancelled.push(externalId)
      return true
    }),
    stopRenewing: vi.fn(async (externalId: string) => {
      client.stopped.push(externalId)
    }),
    ...overrides,
  }
  return { client, api, purchases }
}

/** The Numbers task (workspace/tasks/Numbers/01-texted-code-numbers.md), the server's side. */
describe("phone numbers", () => {
  let pg: PGlite
  let db: TestDatabase
  let userId: string

  beforeEach(async () => {
    vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "a key for these tests only")
    const made = await createTestDatabase()
    pg = made.client
    db = made.db
    setDbForTests(db)
    userId = (await insertUser(db, { role: "admin" })).id
    await db.insert(promoBehaviourSettings).values({ userId, wakeFromMinute: 0, wakeUntilMinute: 1439 })
    await db.insert(promoProxies).values([
      { id: "us", userId, host: "203.0.113.1", port: 8000, country: "US", kind: "isp" },
      { id: "de", userId, host: "203.0.113.2", port: 8000, country: "DE" },
    ])
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    await pg.close()
  })

  let profiles = 0
  /**
   * A throwaway in a browser profile of its own, behind a US proxy of its own
   * unless told otherwise, so a ban on one never refuses the next one's proxy.
   */
  async function account(platform: "reddit" | "youtube" | "x", handle: string, proxyId: string | null = "own") {
    profiles += 1
    if (proxyId === "own") {
      proxyId = `us-${profiles}`
      await db.insert(promoProxies).values({ id: proxyId, userId, host: `203.0.113.${100 + profiles}`, port: 8000, country: "US", kind: "isp" })
    }
    const profileId = await createProfile(userId, { name: `Profile ${profiles}`, proxyId }, db)
    const id = await addAccount(userId, { profileId, phoneId: null, voiceId: null, platform }, db)
    await db.update(promoAccounts).set({ handle }).where(eq(promoAccounts.id, id))
    return { id, profileId }
  }

  async function ban(accountId: string, at: Date) {
    await db.update(promoAccounts).set({ banScreenAt: at, blocked: true, blockedReason: "Your account has been suspended" }).where(eq(promoAccounts.id, accountId))
    await recordBan(userId, { accountId, kind: "suspended", words: "Your account has been suspended" }, db, at)
  }

  const numberOf = async (accountId: string) => {
    const [row] = await db.select({ numberId: promoAccounts.phoneNumberId }).from(promoAccounts).where(eq(promoAccounts.id, accountId))
    if (!row.numberId) return null
    const [number] = await db.select().from(promoPhoneNumbers).where(eq(promoPhoneNumbers.id, row.numberId))
    return number
  }

  describe("words and picks", () => {
    it("buys the US from TextVerified and every other country from SMSPool", () => {
      expect(serviceForCountry("US")).toBe("textverified")
      expect(serviceForCountry("DE")).toBe("smspool")
    })

    it("maps each network to the app a number is bought for", () => {
      expect(numberAppForNetwork("threads")).toBe("instagram")
      expect(numberAppForNetwork("youtube")).toBe("google")
      expect(numberAppForNetwork("x")).toBeNull()
    })

    it("reads a code named as one, or a lone run of digits, and nothing when it is unsure", () => {
      expect(codeFromText("Your Instagram code is 482 913.")).toBe("482913")
      expect(codeFromText("482913 is your TikTok verification code")).toBe("482913")
      expect(codeFromText("Call 555 0123 or 555 0199 today")).toBeNull()
      expect(numberWords("14155550123")).toBe("+1 415 555 0123")
    })
  })

  describe("who gets a number (part 3)", () => {
    it("quotes the proxy's country and the service that sells it", async () => {
      const { id } = await account("reddit", "sam")
      const { api } = fakeClient()
      const quote = await quoteNumber(userId, { accountId: id }, "reddit", "one_time", db, api)
      expect(quote).toMatchObject({ service: "textverified", country: "US", priceCents: 65, balanceCents: 1_000 })
      const german = await account("reddit", "hans", "de")
      expect((await quoteNumber(userId, { accountId: german.id }, "reddit", "one_time", db, api)).service).toBe("smspool")
    })

    it("refuses an important account, an account with no proxy, a SIM phone and a network numbers are not bought for", async () => {
      const { api } = fakeClient()
      const important = await account("reddit", "big")
      await db.update(promoAccounts).set({ importance: "important" }).where(eq(promoAccounts.id, important.id))
      await expect(quoteNumber(userId, { accountId: important.id }, "reddit", "one_time", db, api)).rejects.toThrow("Important accounts run on a phone")
      const bare = await account("reddit", "bare", null)
      await expect(quoteNumber(userId, { accountId: bare.id }, "reddit", "one_time", db, api)).rejects.toThrow("Pick a proxy for it first")
      const onX = await account("x", "xer")
      await expect(quoteNumber(userId, { accountId: onX.id }, "reddit", "one_time", db, api)).rejects.toThrow("X is not one of them")
      await db.insert(promoPhones).values({ id: "sim", userId, name: "Pixel", connection: "sim" })
      await expect(quoteNumber(userId, { profileId: null, phoneId: "sim", platform: "instagram" }, "instagram", "one_time", db, api)).rejects.toThrow("has its own SIM")
    })

    it("takes a throwaway on a Wi-Fi phone, from the phone's proxy", async () => {
      const { api } = fakeClient()
      await db.insert(promoPhones).values({ id: "wifi", userId, name: "Pixel", connection: "wifi", proxyId: "de" })
      const quote = await quoteNumber(userId, { profileId: null, phoneId: "wifi", platform: "instagram" }, "instagram", "one_time", db, api)
      expect(quote).toMatchObject({ service: "smspool", country: "DE" })
    })
  })

  describe("buying (part 3)", () => {
    it("puts the number on the account, waiting for its code", async () => {
      const { id } = await account("reddit", "sam")
      const { api } = fakeClient()
      await buyNumber(userId, { accountId: id }, "reddit", "one_time", 65, key(), db, T0, api)
      const number = await numberOf(id)
      expect(number).toMatchObject({ digits: "14155550123", status: "waiting", service: "textverified", kind: "one_time", costCents: 65, apps: ["reddit"] })
    })

    it("saves a repeated press with the same purchase key once, and counts its cost once", async () => {
      // In the add-account window there is no account yet, so the service's own answer is what matches.
      const profileId = await createProfile(userId, { name: "New", proxyId: "us" }, db)
      const target = { profileId, phoneId: null, platform: "reddit" as const }
      const { api } = fakeClient()
      const same = key()
      const first = await buyNumber(userId, target, "reddit", "one_time", 65, same, db, T0, api)
      // The service answers the same key with the same order.
      const again = await buyNumber(userId, target, "reddit", "one_time", 65, same, db, minutes(1), api)
      expect(again).toBe(first)
      const [number] = await db.select().from(promoPhoneNumbers)
      expect(number.costCents).toBe(65)
    })

    it("keeps the number an account signed up with, and replaces one that never got a code", async () => {
      const { id } = await account("reddit", "sam")
      const { api, client } = fakeClient()
      const bought = await buyNumber(userId, { accountId: id }, "reddit", "one_time", 65, key(), db, T0, api)
      // Pressed again while it waits: the same number back, nothing bought.
      expect(await buyNumber(userId, { accountId: id }, "reddit", "one_time", 65, key(), db, minutes(1), api)).toBe(bought)
      expect(api.buy).toHaveBeenCalledTimes(1)
      const first = (await numberOf(id))!
      await cancelNumber(userId, first.id, db, minutes(2), api)
      client.next = { ...client.next, externalId: "order-2", digits: "14155550999" }
      await buyNumber(userId, { accountId: id }, "reddit", "one_time", 65, key(), db, minutes(3), api)
      const second = (await numberOf(id))!
      expect(second.digits).toBe("14155550999")
      await db.update(promoPhoneNumbers).set({ status: "got_code", lastCode: "482913" }).where(eq(promoPhoneNumbers.id, second.id))
      await expect(buyNumber(userId, { accountId: id }, "reddit", "one_time", 65, key(), db, minutes(4), api)).rejects.toThrow(
        "This account signed up with +1 415 555 0999, so it keeps that number."
      )
    })

    it("refuses when the price went up since the box showed it, and buys nothing", async () => {
      const { id } = await account("reddit", "sam")
      const { api, client } = fakeClient()
      client.priceCents = 90
      await expect(buyNumber(userId, { accountId: id }, "reddit", "one_time", 65, key(), db, T0, api)).rejects.toThrow("The price went up to $0.90")
      expect(api.buy).not.toHaveBeenCalled()
    })

    it("holds a number bought in the add-account window until Add account, then puts it on the new account", async () => {
      const { api } = fakeClient()
      const profileId = await createProfile(userId, { name: "New", proxyId: "us" }, db)
      await buyNumber(userId, { profileId, phoneId: null, platform: "reddit" }, "reddit", "one_time", 65, key(), db, T0, api)
      const [number] = await db.select().from(promoPhoneNumbers)
      const id = await addAccount(userId, { profileId, phoneId: null, voiceId: null, platform: "reddit", numberId: number.id }, db)
      expect((await numberOf(id))?.id).toBe(number.id)
    })
  })

  describe("a number banned on an app (part 5)", () => {
    it("copies the number onto the ban, and refuses it for that app: a handed-out-again number is cancelled for the money back", async () => {
      const lost = await account("reddit", "lost")
      const { api, client } = fakeClient()
      await buyNumber(userId, { accountId: lost.id }, "reddit", "one_time", 65, key(), db, T0, api)
      await ban(lost.id, minutes(30))
      const [row] = await db.select().from(promoBans).where(eq(promoBans.accountId, lost.id))
      expect(row.phoneNumber).toBe("14155550123")

      const next = await account("reddit", "next")
      client.next = { ...client.next, externalId: "order-2" }
      await expect(buyNumber(userId, { accountId: next.id }, "reddit", "one_time", 65, key(), db, minutes(60), api)).rejects.toThrow(
        "This number was used by a banned Reddit account."
      )
      expect(client.cancelled).toEqual(["order-2"])
      expect(await numberOf(next.id)).toBeNull()
    })

    it("takes the same number for another app", async () => {
      const lost = await account("reddit", "lost")
      const { api, client } = fakeClient()
      await buyNumber(userId, { accountId: lost.id }, "reddit", "one_time", 65, key(), db, T0, api)
      await ban(lost.id, minutes(30))
      const tube = await account("youtube", "tube")
      client.next = { ...client.next, externalId: "order-2" }
      await buyNumber(userId, { accountId: tube.id }, "google", "one_time", 65, key(), db, minutes(60), api)
      const number = await numberOf(tube.id)
      expect(number?.apps).toEqual(["reddit", "google"])
      expect(number?.costCents).toBe(130)
      expect((await listNumbersPage(userId, db)).numbers).toHaveLength(1)
    })

    it("slows the other accounts on the number for 2 days", async () => {
      const lost = await account("reddit", "lost")
      const { api, client } = fakeClient()
      await buyNumber(userId, { accountId: lost.id }, "reddit", "one_time", 65, key(), db, T0, api)
      const tube = await account("youtube", "tube")
      client.next = { ...client.next, externalId: "order-2" }
      await buyNumber(userId, { accountId: tube.id }, "google", "one_time", 65, key(), db, minutes(10), api)
      await ban(lost.id, minutes(30))
      const reason = await slowReason(userId, { id: tube.id, platform: "youtube", shadowbanned: null, slowUntil: null }, db, minutes(60))
      expect(reason).toBe("Half pace: an account on the same phone number was banned")
    })

    it("refuses a number holding an important account for a throwaway", async () => {
      const big = await account("reddit", "big")
      const { api } = fakeClient()
      await buyNumber(userId, { accountId: big.id }, "reddit", "one_time", 65, key(), db, T0, api)
      await db.update(promoAccounts).set({ importance: "important" }).where(eq(promoAccounts.id, big.id))
      const [number] = await db.select().from(promoPhoneNumbers)
      const small = await account("youtube", "small")
      await expect(attachNumber(userId, small.id, number.id, db)).rejects.toThrow("Important and throwaway accounts are kept apart")
    })
  })

  describe("kept apart by number", () => {
    it("refuses marking an account important while its number holds a throwaway", async () => {
      const first = await account("reddit", "first")
      const { api, client } = fakeClient()
      await buyNumber(userId, { accountId: first.id }, "reddit", "one_time", 65, key(), db, T0, api)
      const tube = await account("youtube", "tube")
      client.next = { ...client.next, externalId: "order-2" }
      await db.update(promoPhoneNumbers).set({ status: "ended" })
      await buyNumber(userId, { accountId: tube.id }, "google", "one_time", 65, key(), db, minutes(1), api)
      await db.insert(promoPhones).values({ id: "pixel", userId, name: "Pixel", connection: "sim" })
      await db.update(promoAccounts).set({ phoneId: "pixel", profileId: null }).where(eq(promoAccounts.id, tube.id))
      await expect(markImportant(userId, tube.id, db)).rejects.toThrow("This phone number already holds u/first")
    })
  })

  describe("a code comes (part 4)", () => {
    it("keeps it, rings the bell once, and sends it to the account's browser to be typed", async () => {
      const { id } = await account("reddit", "sam")
      const { api, client } = fakeClient()
      await buyNumber(userId, { accountId: id }, "reddit", "one_time", 65, key(), db, T0, api)
      client.reading = { state: "done", endsAt: null, texts: [{ id: "sms-1", at: minutes(1), text: "Your code is 482913", code: "482913" }] }
      const number = (await numberOf(id))!
      await checkNumber(number, db, minutes(2), api)
      const after = (await numberOf(id))!
      expect(after).toMatchObject({ status: "got_code", lastCode: "482913", codeTypedTo: "browser" })
      const notices = await db.select().from(customShellNotifications)
      expect(notices.map((notice) => notice.message)).toEqual(["Code for u/sam on Reddit: 482913"])
      const jobs = await db.select().from(promoJobs).where(eq(promoJobs.kind, "texted_code"))
      expect(jobs).toHaveLength(1)
      expect(jobs[0].payload).toMatchObject({ accountId: id, code: "482913" })

      // The same text read again, even by a check that started before the first one wrote, changes nothing.
      await checkNumber(number, db, minutes(3), api)
      await checkNumber(after, db, minutes(3), api)
      expect(await db.select().from(promoJobs).where(eq(promoJobs.kind, "texted_code"))).toHaveLength(1)
      expect(await db.select().from(customShellNotifications)).toHaveLength(1)
    })

    it("never types a code more than ten minutes old, or one that is not digits", async () => {
      const target = { kind: "browser", profileId: "p" } as never
      await expect(runTextedCode({ code: "482913", sentAt: T0.toISOString() }, target, minutes(11))).rejects.toThrow("more than ten minutes old")
      await expect(runTextedCode({ code: "48a913", sentAt: T0.toISOString() }, target, minutes(1))).rejects.toThrow("was not digits")
    })
  })

  describe("cancel and renewals (parts 3 and 6)", () => {
    it("cancels a number still waiting, only when asked", async () => {
      const { id } = await account("reddit", "sam")
      const { api, client } = fakeClient()
      await buyNumber(userId, { accountId: id }, "reddit", "one_time", 65, key(), db, T0, api)
      const number = (await numberOf(id))!
      expect(await cancelNumber(userId, number.id, db, minutes(1), api)).toBe(true)
      expect(client.cancelled).toEqual(["order-1"])
      expect((await numberOf(id))?.status).toBe("cancelled")
      await expect(cancelNumber(userId, number.id, db, minutes(2), api)).rejects.toThrow("not waiting for a code")
    })

    it("stops renewing a rental once every account on it is retired, and leaves one still in use", async () => {
      const { id } = await account("reddit", "sam")
      const kept = await account("youtube", "kept")
      const { api, client } = fakeClient()
      client.next = { externalId: "rent-1", digits: "14155550100", endsAt: minutes(60 * 24 * 30), costCents: 300, renewing: true }
      client.priceCents = 300
      await buyNumber(userId, { accountId: id }, "reddit", "rented", 300, key(), db, T0, api)
      client.next = { externalId: "rent-2", digits: "14155550101", endsAt: minutes(60 * 24 * 30), costCents: 300, renewing: true }
      await buyNumber(userId, { accountId: kept.id }, "google", "rented", 300, key(), db, T0, api)
      await retireAccounts(userId, [id], true, db, { reason: "banned", note: "" }, minutes(1))
      expect(await stopRetiredRentals(db, minutes(2), api)).toBe(1)
      expect(client.stopped).toEqual(["rent-1"])
      expect((await numberOf(id))?.status).toBe("ending")
      expect((await numberOf(kept.id))?.status).toBe("active")
    })
  })

  describe("Select in Numbers (part 7)", () => {
    it("stops renewing the ticked rentals and skips what it does not apply to", async () => {
      const { id } = await account("reddit", "sam")
      const waiting = await account("youtube", "tube")
      const { api, client } = fakeClient()
      client.priceCents = 300
      client.next = { externalId: "rent-1", digits: "14155550100", endsAt: minutes(60 * 24 * 30), costCents: 300, renewing: true }
      await buyNumber(userId, { accountId: id }, "reddit", "rented", 300, key(), db, T0, api)
      client.priceCents = 65
      client.next = { externalId: "order-9", digits: "14155550109", endsAt: minutes(20), costCents: 65, renewing: false }
      await buyNumber(userId, { accountId: waiting.id }, "google", "one_time", 65, key(), db, T0, api)
      const ids = (await db.select({ id: promoPhoneNumbers.id }).from(promoPhoneNumbers)).map((row) => row.id)
      const rental = (await numberOf(id))!.id
      const result = await actOnNumbers(userId, ids, "stop", db, minutes(1), api)
      expect(result.completed).toEqual([rental])
      expect(result.skipped).toHaveLength(1)
      expect(result.unconfirmed).toEqual([])
      expect(client.stopped).toEqual(["rent-1"])
    })

    // Polish/19 Part 42: the answer about the money was thrown away.
    it("names the cancelled numbers whose money the service did not say went back", async () => {
      const { id } = await account("reddit", "sam")
      const { api } = fakeClient({ cancel: async () => false })
      await buyNumber(userId, { accountId: id }, "reddit", "one_time", 65, key(), db, T0, api)
      const number = (await numberOf(id))!.id
      expect(await actOnNumbers(userId, [number], "cancel", db, minutes(1), api)).toEqual({ completed: [number], skipped: [], unconfirmed: [number] })
      expect((await numberOf(id))?.status).toBe("cancelled")
    })
  })

  describe("keys and balances (parts 2 and 8)", () => {
    it("keeps the key scrambled and shows only its last four characters", async () => {
      await saveNumberKey("textverified", "tv-secret-key-1234", db)
      await saveTextVerifiedUsername("me@example.org", db)
      const [row] = await db.select().from(promoNumberServices)
      expect(row.keyEncrypted).not.toContain("tv-secret")
      const [tv] = await readNumberSettings(db)
      expect(tv).toMatchObject({ service: "textverified", username: "me@example.org", key: { configured: true, maskedKey: "••••1234" } })
      await expect(saveTextVerifiedUsername("not an email", db)).rejects.toThrow("is the one you signed up with")
    })

    it("rings the bell once under $5, and again only after the balance was back above it", async () => {
      const { api, client } = fakeClient()
      const bells = async () => (await db.select().from(customShellNotifications)).filter((row) => row.message?.startsWith("Low balance:"))
      client.balance = 420
      await readBalance("textverified", [userId], db, T0, api)
      expect((await bells()).map((row) => row.message)).toEqual(["Low balance: TextVerified balance is $4.20. Top up."])
      await db.update(customShellNotifications).set({ readAt: T0 })
      client.balance = 300
      await readBalance("textverified", [userId], db, minutes(1), api)
      expect((await bells())[0].readAt).not.toBeNull()
      client.balance = 900
      await readBalance("textverified", [userId], db, minutes(2), api)
      client.balance = 400
      await readBalance("textverified", [userId], db, minutes(3), api)
      expect((await bells())[0]).toMatchObject({ message: "Low balance: TextVerified balance is $4.00. Top up.", readAt: null })
    })
  })
})
