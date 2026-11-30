import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { isOwnDomain, mailboxOf, webInboxOf } from "@/lib/account-emails/mailbox"
import { pickNotes } from "@/lib/account-emails/words"
import { accountHistory } from "@/server/bans/history"
import { recordBan } from "@/server/bans/record"
import { atRiskSigns, slowReason } from "@/server/bans/rules"
import { promoBans } from "@/server/bans/schema"
import { createProfile } from "@/server/browser/profiles"
import { promoProxies } from "@/server/browser/schema"
import { setDbForTests } from "@/server/db"
import { clearBanScreen } from "@/server/phones/health"
import { addAccount } from "@/server/social/accounts"
import { listRedditAccounts, retireAccounts } from "@/server/social/account-list"
import { promoAccounts, promoBehaviourSettings, promoJobs } from "@/server/social/schema"
import { customShellNotifications } from "@/server/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"

import { setEmailDisabled } from "./disabled"
import {
  changeEmailGroup,
  createEmail,
  currentEmailCode,
  deleteEmails,
  groupEmails,
  revealEmailPassword,
  setAccountEmail,
  updateEmail,
} from "./emails"
import { emailHistory } from "./history"
import { listEmailsPage } from "./page"
import { queueEmailReads, saveEmailRead } from "./read"
import { promoEmails } from "./schema"

const T0 = new Date("2099-01-01T12:00:00Z")
const hours = (count: number) => new Date(T0.getTime() + count * 3_600_000)
const days = (count: number) => hours(count * 24)

/** The Emails task (workspace/tasks/Emails/01-emails-dashboard.md), the server's side. */
describe("account emails", () => {
  let client: PGlite
  let db: TestDatabase
  let userId: string

  beforeEach(async () => {
    vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "a key for these tests only")
    const made = await createTestDatabase()
    client = made.client
    db = made.db
    setDbForTests(db)
    userId = (await insertUser(db, { role: "admin" })).id
    await db.insert(promoBehaviourSettings).values({ userId, wakeFromMinute: 0, wakeUntilMinute: 1439 })
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    await client.close()
  })

  let profiles = 0
  /** An account in a browser profile of its own, with a handle. */
  async function account(platform: "reddit" | "x" | "medium" | "linkedin", handle: string, email = "", proxyId: string | null = null) {
    profiles += 1
    const profileId = await createProfile(userId, { name: `Profile ${profiles}`, proxyId }, db)
    const id = await addAccount(userId, { profileId, phoneId: null, voiceId: null, platform, email }, db)
    await db.update(promoAccounts).set({ handle }).where(eq(promoAccounts.id, id))
    return { id, profileId }
  }

  /** A counted ban on an account, as a browser's ban page writes it. */
  async function ban(accountId: string, at: Date, kind: "suspended" | "locked" = "suspended") {
    await db.update(promoAccounts).set({ banScreenAt: at, blocked: true, blockedReason: "Your account has been suspended" }).where(eq(promoAccounts.id, accountId))
    await recordBan(userId, { accountId, kind, words: "Your account has been suspended" }, db, at)
  }

  const emailsOf = () => listEmailsPage(userId, db, T0).then((page) => page.emails)

  describe("one row per real mailbox (part 1)", () => {
    it("groups Gmail's dots, plus tags and googlemail, and only lower-cases other domains", () => {
      expect(mailboxOf("Sam.Lee+reddit@Gmail.com")).toBe("samlee@gmail.com")
      expect(mailboxOf("samlee@googlemail.com")).toBe("samlee@gmail.com")
      expect(mailboxOf("Sam.Lee+x@Example.org")).toBe("sam.lee+x@example.org")
    })

    it("puts two spellings of one inbox on one email, with both accounts on it", async () => {
      await account("reddit", "first", "sam.lee@gmail.com")
      await account("x", "second", "SamLee+x@gmail.com")
      const emails = await emailsOf()
      expect(emails).toHaveLength(1)
      expect(emails[0].address).toBe("sam.lee@gmail.com")
      expect(emails[0].accounts.map((row) => row.handle)).toEqual(["first", "second"])
    })

    it("refuses an address that is not one, and a mailbox already saved", async () => {
      await expect(createEmail(userId, "not an email", db)).rejects.toThrow("is not an email address")
      await createEmail(userId, "ab@gmail.com", db)
      await expect(createEmail(userId, "a.b@gmail.com", db)).rejects.toThrow("That email is already saved")
    })
  })

  describe("the ban keeps the email (part 1)", () => {
    it("copies the email onto the ban, and a later change of the account's email never moves it", async () => {
      const lost = await account("reddit", "lost", "one@example.org")
      await ban(lost.id, T0)
      await setAccountEmail(userId, lost.id, "two@example.org", "typed", db, hours(1))
      const [row] = await db.select().from(promoBans).where(eq(promoBans.accountId, lost.id))
      expect(row.email).toBe("one@example.org")
      const emails = await emailsOf()
      const one = emails.find((email) => email.address === "one@example.org")
      expect(one?.bannedOn).toEqual({ reddit: 1 })
      expect(emails.find((email) => email.address === "two@example.org")?.bannedOn).toEqual({})
    })

    it("still lists a retired banned account on its email", async () => {
      const lost = await account("reddit", "lost", "one@example.org")
      await ban(lost.id, T0)
      await retireAccounts(userId, [lost.id], true, db, { reason: "banned", note: "" }, hours(1))
      const [email] = await emailsOf()
      expect(email.accounts).toHaveLength(1)
      expect(email.accounts[0].state).toBe("retired")
      expect(email.accounts[0].why).toBe("Banned")
    })

    it("counts a locked screen as recorded and not counted", async () => {
      const locked = await account("reddit", "locked", "one@example.org")
      await ban(locked.id, T0, "locked")
      const [email] = await emailsOf()
      expect(email.bannedOn).toEqual({})
      expect(email.recorded).toBe(1)
    })
  })

  describe("a banned email is refused for that app (part 3)", () => {
    it("refuses a new account of the banned app and takes one of another app", async () => {
      const lost = await account("reddit", "lost", "one@example.org")
      await ban(lost.id, T0)
      const words = "This email was used by a banned Reddit account. Use another email for Reddit."
      await expect(account("reddit", "next", "one@example.org")).rejects.toThrow(words)
      await expect(account("x", "fine", "one@example.org")).resolves.toBeTruthy()
      const [email] = await emailsOf()
      expect(pickNotes(email, "reddit").refusal).toBe(words)
      expect(pickNotes(email, "x").refusal).toBeNull()
    })

    it("refuses the Email row too, and leaves an account already on the email alone", async () => {
      const lost = await account("reddit", "lost", "one@example.org")
      const stays = await account("x", "stays", "one@example.org")
      await ban(lost.id, T0)
      const other = await account("reddit", "other")
      await expect(setAccountEmail(userId, other.id, "one@example.org", "typed", db)).rejects.toThrow("Use another email for Reddit")
      await expect(setAccountEmail(userId, stays.id, "one@example.org", "typed", db)).resolves.toEqual({ warnings: [] })
    })

    it("lets the browser's read through, and the account reads At risk instead (part 2)", async () => {
      const lost = await account("reddit", "lost", "one@example.org")
      await ban(lost.id, T0)
      const later = await account("reddit", "later")
      await saveEmailRead(userId, later.id, { checked: true, signedIn: true, email: "one@example.org" }, db, days(5))
      const signs = await atRiskSigns(userId, [{ id: later.id, platform: "reddit", shadowbanned: null, xReach: "", linkedinSeen: "" }], db, days(5))
      expect(signs.get(later.id)).toBe("At risk: its email one@example.org lost a Reddit account")
    })
  })

  describe("neighbours on one email slow down (part 4)", () => {
    it("puts the other accounts on the email at half pace for 2 days", async () => {
      const lost = await account("reddit", "lost", "one@example.org")
      const near = await account("x", "near", "one@example.org")
      await ban(lost.id, T0)
      const fields = { id: near.id, platform: "x", shadowbanned: null, slowUntil: null }
      expect(await slowReason(userId, fields, db, hours(1))).toBe("Half pace: an account on the same email was banned")
      expect(await slowReason(userId, fields, db, days(3))).toBeNull()
    })
  })

  describe("important and throwaway kept apart by email (part 5)", () => {
    it("refuses a throwaway on an email that holds an important account", async () => {
      const important = await account("reddit", "keeper", "one@example.org")
      await db.update(promoAccounts).set({ importance: "important" }).where(eq(promoAccounts.id, important.id))
      await expect(account("x", "throwaway", "one@example.org")).rejects.toThrow("Important and throwaway accounts are kept apart")
    })
  })

  describe("the mailbox itself banned (part 6)", () => {
    it("stops every account on it with an uncounted ban, and each waits for Let it run again", async () => {
      const first = await account("reddit", "first", "one@example.org")
      const second = await account("x", "second", "one@example.org")
      const [email] = await emailsOf()
      expect(await setEmailDisabled(userId, email.id, true, db, hours(1))).toEqual({ stopped: 2 })
      const rows = await db.select().from(promoAccounts).where(eq(promoAccounts.emailId, email.id))
      expect(rows.every((row) => row.banScreenAt && row.blockedReason === "The mailbox one@example.org was marked disabled.")).toBe(true)
      const bans = await db.select().from(promoBans)
      expect(bans.map((row) => row.kind)).toEqual(["mailbox", "mailbox"])
      // Not counted: nothing is refused for an app, and nobody is half pace.
      const [after] = await emailsOf()
      expect(after.bannedOn).toEqual({})
      await expect(account("reddit", "new", "one@example.org")).rejects.toThrow("was marked disabled")
      await setEmailDisabled(userId, email.id, false, db, hours(2))
      expect((await db.select().from(promoAccounts).where(eq(promoAccounts.id, first.id)))[0].banScreenAt).not.toBeNull()
      await clearBanScreen(userId, second.id, db, hours(3))
      expect((await db.select().from(promoAccounts).where(eq(promoAccounts.id, second.id)))[0].banScreenAt).toBeNull()
      const bell = await db.select().from(customShellNotifications)
      expect(bell.some((row) => row.message?.startsWith("Mailbox disabled: one@example.org. 2 accounts on it were stopped"))).toBe(true)
    })
  })

  describe("recovery email and phone (part 7)", () => {
    it("links emails both ways and warns, never refuses, when a linked one is banned", async () => {
      const lost = await account("reddit", "lost", "one@example.org")
      await ban(lost.id, T0)
      await createEmail(userId, "two@example.net", db)
      const two = (await emailsOf()).find((email) => email.address === "two@example.net")!
      await updateEmail(userId, two.id, { recoveryEmail: "ONE@example.org" }, db)
      const emails = await emailsOf()
      expect(emails.find((email) => email.address === "one@example.org")?.linked.map((link) => link.address)).toEqual(["two@example.net"])
      const linked = emails.find((email) => email.address === "two@example.net")!
      expect(linked.linked).toEqual([{ id: expect.any(String), address: "one@example.org", through: "recovery email", banned: true }])
      expect(pickNotes(linked, "reddit")).toEqual({ refusal: null, notes: ["Linked to a banned email"] })
      const added = await account("x", "added")
      const result = await setAccountEmail(userId, added.id, "two@example.net", "typed", db, T0)
      expect(result.warnings).toContain("This email is linked to a banned email, one@example.org, through its recovery email.")
    })

    it("links two emails giving one recovery phone, whatever its spacing", async () => {
      await createEmail(userId, "a@example.org", db)
      await createEmail(userId, "b@example.org", db)
      const [a, b] = await emailsOf()
      await updateEmail(userId, a.id, { recoveryPhone: "+1 (415) 555-0100" }, db)
      await updateEmail(userId, b.id, { recoveryPhone: "14155550100" }, db)
      expect((await emailsOf())[0].linked).toEqual([{ id: b.id, address: "b@example.org", through: "recovery phone", banned: false }])
    })
  })

  describe("password and authenticator (part 8)", () => {
    it("keeps both encrypted, hands the password out only when asked, and the authenticator only as its code", async () => {
      await createEmail(userId, "a@example.org", db)
      const [email] = await emailsOf()
      await updateEmail(userId, email.id, { password: "hunter2", totpSecret: "JBSWY3DPEHPK3PXP" }, db)
      const [row] = await db.select().from(promoEmails)
      expect(row.passwordEncrypted).not.toContain("hunter2")
      expect(row.totpSecretEncrypted).not.toContain("JBSWY3DPEHPK3PXP")
      const [view] = await emailsOf()
      expect(JSON.stringify(view)).not.toContain("hunter2")
      expect(view.hasPassword && view.hasAuthenticator).toBe(true)
      expect(await revealEmailPassword(userId, email.id, db)).toBe("hunter2")
      expect((await currentEmailCode(userId, email.id, db, T0))?.code).toMatch(/^\d{6}$/)
      await updateEmail(userId, email.id, { password: "" }, db)
      expect(await revealEmailPassword(userId, email.id, db)).toBe("")
    })
  })

  describe("the bell when a ban hits a shared email (part 10)", () => {
    it("rings when the email holds another account in use, and not when it holds none", async () => {
      const lost = await account("reddit", "lost", "one@example.org")
      await account("x", "near", "one@example.org")
      const alone = await account("reddit", "alone", "two@example.org")
      await ban(lost.id, T0)
      await ban(alone.id, hours(1))
      const bell = (await db.select().from(customShellNotifications)).map((row) => row.message ?? "")
      expect(bell.filter((message) => message.startsWith("Shared email banned:"))).toEqual([
        "Shared email banned: u/lost was banned. Its email holds 1 more account in use",
      ])
    })
  })

  describe("free emails and own domains (parts 12 and 13)", () => {
    it("reads an email with no account as free, and groups a domain of your own", async () => {
      expect(isOwnDomain("me@my-brand.co")).toBe(true)
      expect(isOwnDomain("me@gmail.com")).toBe(false)
      expect(isOwnDomain("me@outlook.co.uk")).toBe(false)
      const lost = await account("reddit", "lost", "a@my-brand.co")
      await ban(lost.id, T0)
      await createEmail(userId, "b@my-brand.co", db)
      await createEmail(userId, "c@gmail.com", db)
      await account("reddit", "gmail-user", "d@gmail.com")
      const lostOther = await account("x", "x-user", "e@gmail.com")
      await ban(lostOther.id, T0)
      const emails = await emailsOf()
      const brandB = emails.find((email) => email.address === "b@my-brand.co")!
      expect(brandB.accounts).toHaveLength(0)
      expect(brandB.domainBans).toEqual(["reddit"])
      // Gmail belongs to strangers, so a ban on one address marks no other.
      expect(emails.find((email) => email.address === "c@gmail.com")?.domainBans).toEqual([])
    })
  })

  describe("history (part 14)", () => {
    it("writes added, joined, banned and left, newest first", async () => {
      const lost = await account("reddit", "lost", "one@example.org")
      const near = await account("x", "near")
      await setAccountEmail(userId, near.id, "one@example.org", "typed", db, hours(1))
      await ban(lost.id, hours(2))
      await setAccountEmail(userId, lost.id, "", "typed", db, hours(3))
      const [email] = await db.select().from(promoEmails).where(eq(promoEmails.mailbox, "one@example.org"))
      const lines = await emailHistory(userId, email.id, db)
      expect(lines.map((line) => line.kind)).toEqual(["left", "banned", "joined", "added"])
      expect(lines.map((line) => line.detail)).toEqual([
        "u/lost on Reddit left it.",
        "u/lost on Reddit: Suspended.",
        "@near on X joined.",
        "Typed for a new Reddit account.",
      ])
    })
  })

  describe("young emails (part 15)", () => {
    it("warns for an email under 7 days old, and not after", async () => {
      await createEmail(userId, "new@example.org", db, T0)
      const fresh = await account("reddit", "fresh")
      expect((await setAccountEmail(userId, fresh.id, "new@example.org", "typed", db, days(3))).warnings).toContain(
        "This email is 3 days old. New emails are watched more closely."
      )
      const later = await account("x", "later")
      expect((await setAccountEmail(userId, later.id, "new@example.org", "typed", db, days(8))).warnings).toEqual([])
    })
  })

  describe("folders, labels and tags (part 16)", () => {
    it("files ticked emails in one request and names any it could not change", async () => {
      await createEmail(userId, "a@example.org", db)
      await changeEmailGroup(userId, { what: "folder", action: "create", id: null, name: "Bought" }, db)
      await expect(changeEmailGroup(userId, { what: "folder", action: "create", id: null, name: "bought" }, db)).rejects.toThrow("There is already a folder")
      const page = await listEmailsPage(userId, db, T0)
      const result = await groupEmails(userId, [page.emails[0].id, "gone"], { folderId: page.folders[0].id }, db)
      expect(result).toEqual({ completed: [page.emails[0].id], skipped: ["gone"] })
      await groupEmails(userId, [page.emails[0].id], { addTag: "aged" }, db)
      const [after] = await emailsOf()
      expect(after.folder?.name).toBe("Bought")
      expect(after.tags).toEqual(["aged"])
    })
  })

  describe("email country (part 17)", () => {
    it("takes the first account's proxy country and warns for an account going out elsewhere", async () => {
      await db.insert(promoProxies).values([
        { id: "ca", userId, host: "203.0.113.1", port: 8000, country: "CA" },
        { id: "de", userId, host: "203.0.113.2", port: 8000, country: "DE" },
      ])
      await account("reddit", "first", "one@example.org", "ca")
      const second = await account("x", "second")
      const { warnings } = await setAccountEmail(userId, second.id, "one@example.org", "typed", db)
      // An account with no proxy goes out from nowhere Content knows, so nothing about a country.
      expect(warnings.some((line) => line.startsWith("Email made in"))).toBe(false)
      const third = await account("medium", "third", "", "de")
      expect((await setAccountEmail(userId, third.id, "one@example.org", "typed", db)).warnings).toContain(
        "Email made in Canada, this account goes out from Germany."
      )
      const [email] = await emailsOf()
      expect(email.country).toBe("CA")
      expect(email.countryWarnings).toEqual([{ accountId: third.id, country: "DE" }])
    })
  })

  describe("the daily read (part 2)", () => {
    it("asks once a day per browser account, and the read email wins over a typed one", async () => {
      const typed = await account("reddit", "typed", "typed@example.org")
      expect(await queueEmailReads(db, T0)).toBe(1)
      expect(await queueEmailReads(db, hours(1))).toBe(0)
      // A read still waiting is never asked for twice, even once a day has passed.
      await db.update(promoAccounts).set({ emailReadAt: null }).where(eq(promoAccounts.id, typed.id))
      expect(await queueEmailReads(db, hours(2))).toBe(0)
      const jobs = await db.select().from(promoJobs).where(eq(promoJobs.kind, "email_read"))
      expect(jobs).toHaveLength(1)
      expect(jobs[0].lane).toBe(typed.profileId)
      await saveEmailRead(userId, typed.id, { checked: true, signedIn: true, email: "read@example.org" }, db, hours(1))
      const [row] = await listRedditAccounts(userId, { retired: false }, db, hours(1))
      expect(row.email?.address).toBe("read@example.org")
      const lines = await accountHistory(userId, typed.id, db)
      expect(lines[0]).toMatchObject({ kind: "email_read", detail: "Email read as read@example.org, was typed@example.org." })
      // Nothing read changes nothing.
      await saveEmailRead(userId, typed.id, { checked: true, signedIn: true, email: null }, db, hours(2))
      await saveEmailRead(userId, typed.id, { checked: true, signedIn: false, email: "other@example.org" }, db, hours(3))
      expect((await listRedditAccounts(userId, { retired: false }, db, hours(3)))[0].email?.address).toBe("read@example.org")
    })
  })

  describe("deleting an email", () => {
    it("leaves its accounts with no email and keeps the address on its bans", async () => {
      const lost = await account("reddit", "lost", "one@example.org")
      await ban(lost.id, T0)
      const [email] = await emailsOf()
      expect(await deleteEmails(userId, [email.id], db)).toEqual({ completed: [email.id], skipped: [] })
      const [accountRow] = await db.select().from(promoAccounts).where(eq(promoAccounts.id, lost.id))
      expect(accountRow.emailId).toBeNull()
      const [banRow] = await db.select().from(promoBans)
      expect(banRow.emailId).toBeNull()
      expect(banRow.email).toBe("one@example.org")
    })
  })

  it("knows which mailboxes it can read codes from (part 9)", () => {
    expect(webInboxOf("a@gmail.com")).toBe("gmail")
    expect(webInboxOf("a@outlook.com")).toBe("outlook")
    expect(webInboxOf("a@my-brand.co")).toBeNull()
  })
})
