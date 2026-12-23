import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { accountHistory } from "@/server/bans/history"
import { answerScreen, learnedPhrases, unknownScreens } from "@/server/bans/phrases"
import { recordBan } from "@/server/bans/record"
import { atRiskSigns } from "@/server/bans/rules"
import { promoBans } from "@/server/bans/schema"
import { BrowserImageNotReady } from "@/server/browser/image"
import { createProfile } from "@/server/browser/profiles"
import { setDbForTests } from "@/server/db"
import { clearBanScreen } from "@/server/phones/health"
import { runTextedCode } from "@/server/phone-numbers/typing"
import { customShellNotifications } from "@/server/schema"
import { addAccount } from "@/server/social/accounts"
import { checkInBrowserProgram } from "@/server/social/browser-program"
import { cancelJobs } from "@/server/social/job-list"
import { promoAccounts, promoBehaviourSettings, promoBrowserProgram, promoJobs } from "@/server/social/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"

import { takeAnswer } from "./answers"
import { createEmail, setAccountEmail } from "./emails"
import { emailHistory } from "./history"
import {
  accountEmailedCode,
  askForMessage,
  askForSearch,
  freeStuckLinks,
  mailboxInbox,
  mailReadWaits,
  mailWaiting,
  newestMail,
  openLink,
  queueDailyMailReads,
  readMailboxNow,
  wipeOldCodes,
} from "./mail"
import { listEmailsPage } from "./page"
import { runProfileMailJob } from "./run"
import { promoEmails, promoEmailSignIns, promoEmailTasks, promoMailAnswers, promoMailFindings, promoMailRows } from "./schema"

/**
 * Reading a mailbox and acting on it (task 02, parts 12 to 23). The browser
 * answers from a script. What each kind of email looks like is in
 * `src/lib/account-emails/mail.test.ts`.
 */

const browser = vi.hoisted(() => ({ start: vi.fn(), rows: vi.fn(), message: vi.fn(), link: vi.fn(), code: vi.fn() }))

vi.mock("@/server/browser/command", async (original) => ({
  ...(await original<object>()),
  browserMailRows: browser.rows,
  browserMailMessage: browser.message,
  browserMailLink: browser.link,
  browserEnterTextedCode: browser.code,
}))
vi.mock("@/server/browser/session", async (original) => ({
  ...(await original<object>()),
  ensureSession: async (_userId: string, profileId: string) => {
    await browser.start()
    return { id: "s1", profileId, target: { host: "test", port: 1, token: "t" } }
  },
  touchSession: async () => undefined,
}))

const NOW = new Date()
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000)
const HOUR = 60
const DAY = 24 * HOUR

const LOOK = { checked: true, signedIn: true, account: "sam@gmail.com" }
let made = 0
function mail(senderAddress: string, subject: string, preview = "", minutes = 5, patch: object = {}) {
  made += 1
  return { key: `m${made}`, senderName: senderAddress.split("@")[1].split(".")[0], senderAddress, subject, preview, unread: true, receivedAt: ago(minutes).toISOString(), ...patch }
}

const BANNED = "Your account has been permanently suspended"

describe("reading a mailbox", () => {
  let client: PGlite
  let db: TestDatabase
  let userId: string
  let profileId: string
  let emailId: string

  beforeEach(async () => {
    vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "a key for these tests only")
    for (const each of Object.values(browser)) each.mockReset()
    const database = await createTestDatabase()
    client = database.client
    db = database.db
    setDbForTests(db)
    userId = (await insertUser(db, { role: "admin" })).id
    await db.insert(promoBehaviourSettings).values({ userId, wakeFromMinute: 0, wakeUntilMinute: 1439 })
    await checkInBrowserProgram("test", 1, null, db)
    profileId = await createProfile(userId, { name: "Main", proxyId: null }, db)
    emailId = await createEmail(userId, "sam@gmail.com", db)
    await db.insert(promoEmailSignIns).values({ id: crypto.randomUUID(), userId, emailId, profileId, signedIn: true, seenAt: ago(DAY) })
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    await client.close()
  })

  async function account(platform: "reddit" | "x" | "medium" | "linkedin" | "youtube", handle = "sam", at = ago(30 * DAY), profile = profileId) {
    const id = await addAccount(userId, { profileId: profile, phoneId: null, voiceId: null, platform, email: "sam@gmail.com" }, db)
    await db.update(promoAccounts).set({ handle, createdAt: at }).where(eq(promoAccounts.id, id))
    return id
  }

  async function runJobs(kinds?: string[]) {
    const jobs = (await db.select().from(promoJobs).where(eq(promoJobs.status, "queued"))).filter((job) => !kinds || kinds.includes(job.kind))
    for (const job of jobs) {
      await db.delete(promoJobs).where(eq(promoJobs.id, job.id))
      if (job.kind.startsWith("mail_") && job.kind !== "mailbox_code") await runProfileMailJob(job, db)
    }
    return jobs
  }

  async function read(...rows: object[]) {
    browser.rows.mockResolvedValue({ ...LOOK, rows })
    await readMailboxNow(userId, emailId, db, NOW)
    await runJobs(["mail_read"])
  }

  const bell = async () => (await db.select().from(customShellNotifications)).map((row) => row.message ?? "")
  const one = async (id: string) => (await db.select().from(promoAccounts).where(eq(promoAccounts.id, id)))[0]
  const queued = async (kind: string) => (await db.select().from(promoJobs)).filter((job) => job.kind === kind)
  const view = async () => (await listEmailsPage(userId, db, NOW)).emails[0]

  describe("the read (parts 12, 15 and 16)", () => {
    it("keeps only the last read's rows, counts the unread ones, and shows the three newest", async () => {
      await read(mail("a@x.org", "One"), mail("a@x.org", "Two"), mail("a@x.org", "Three", "", 7, { unread: false }), mail("a@x.org", "Four"))
      expect((await view()).mail).toMatchObject({ unread: 3, error: "" })
      expect((await newestMail(userId, profileId, db)).rows).toHaveLength(3)
      await read(mail("a@x.org", "Five", "", 1))
      expect((await mailboxInbox(userId, emailId, db)).rows.map((row) => row.subject)).toEqual(["Five"])
      expect((await view()).mail.unread).toBe(1)
    })

    it("says a signed-out mailbox on the email, keeps the last rows, and rings nothing", async () => {
      await read(mail("a@x.org", "One"))
      browser.rows.mockResolvedValue({ checked: true, signedIn: false, account: null, rows: [] })
      await readMailboxNow(userId, emailId, db, NOW)
      await runJobs(["mail_read"])
      const inbox = await mailboxInbox(userId, emailId, db)
      expect(inbox.error).toContain("signed out in the browser profile Main")
      expect(inbox.rows).toHaveLength(1)
      expect(await bell()).toEqual([])
    })

    it("never calls a page it could not make out an empty mailbox, and keeps the last rows", async () => {
      browser.rows.mockResolvedValue({ ...LOOK, rows: [], drawn: false })
      await readMailboxNow(userId, emailId, db, NOW)
      await runJobs(["mail_read"])
      expect((await view()).mail).toMatchObject({ readAt: null, error: expect.stringContaining("could not make out any messages") })
      await read(mail("a@x.org", "One"))
      browser.rows.mockResolvedValue({ ...LOOK, rows: [], drawn: true })
      await readMailboxNow(userId, emailId, db, NOW)
      await runJobs(["mail_read"])
      expect((await mailboxInbox(userId, emailId, db)).rows).toHaveLength(1)
      expect((await view()).mail.error).toContain("could not make out any messages")
    })

    it("says so when it cannot read when any email came, because nothing is acted on then", async () => {
      await read(mail("noreply@reddit.com", BANNED, "", 5, { receivedAt: null }))
      expect((await view()).mail.error).toContain("could not read when these emails came")
    })

    it("never reads another mailbox as this one: nothing is kept and nobody is stopped", async () => {
      const id = await account("reddit")
      browser.rows.mockResolvedValue({ ...LOOK, account: "other@gmail.com", rows: [mail("noreply@reddit.com", BANNED)] })
      await readMailboxNow(userId, emailId, db, NOW)
      await runJobs(["mail_read"])
      expect((await view()).mail.error).toContain("is signed in to other@gmail.com, not to this mailbox")
      expect(await db.select().from(promoMailRows)).toHaveLength(0)
      expect((await one(id)).banScreenAt).toBeNull()
    })

    it("does not run for a profile or an email that is somebody else's", async () => {
      const other = (await insertUser(db, { role: "admin" })).id
      await runProfileMailJob({ id: "j", userId: other, kind: "mail_read", payload: { profileId, emailId }, attempts: 0, lane: null } as never, db)
      expect(browser.rows).not.toHaveBeenCalled()
      await expect(mailboxInbox(other, emailId, db)).rejects.toThrow("not there any more")
      await expect(askForMessage(other, emailId, { key: "m1", query: "" }, db)).rejects.toThrow("not there any more")
    })

    it("says so at once when the browser program is not running, instead of leaving a page waiting", async () => {
      await db.delete(promoBrowserProgram)
      await expect(askForMessage(userId, emailId, { key: "m1", query: "" }, db)).rejects.toThrow("The browser program is not running")
      expect(await db.select().from(promoJobs)).toHaveLength(0)
      expect((await mailboxInbox(userId, emailId, db)).programRunning).toBe(false)
    })

    it("asks once a day, and leaves out retired, stopped, paused and disabled ones", async () => {
      expect(await queueDailyMailReads(db, new Date("2099-01-01T12:00:00Z"))).toBe(1)
      // One waiting already.
      expect(await queueDailyMailReads(db, new Date("2099-01-03T12:00:00Z"))).toBe(0)
      await db.delete(promoJobs)
      expect(await queueDailyMailReads(db, new Date("2099-01-02T11:00:00Z"))).toBe(0)
      const id = await account("reddit")
      const next = new Date("2099-01-05T12:00:00Z")
      for (const patch of [{ retiredAt: NOW }, { banScreenAt: NOW }, { pausedAt: NOW }]) {
        await db.update(promoAccounts).set({ retiredAt: null, banScreenAt: null, pausedAt: null, ...patch }).where(eq(promoAccounts.id, id))
        expect(await queueDailyMailReads(db, next)).toBe(0)
      }
      await db.update(promoAccounts).set({ pausedAt: null }).where(eq(promoAccounts.id, id))
      await db.update(promoEmails).set({ disabledAt: NOW })
      expect(await queueDailyMailReads(db, next)).toBe(0)
      await db.update(promoEmails).set({ disabledAt: null })
      expect(await queueDailyMailReads(db, next)).toBe(1)
    })

    it("reads a mailbox with no account from 8:00 to 23:00 only", async () => {
      const { profileTimeZone } = await import("@/server/social/behaviour")
      const zone = await profileTimeZone(profileId, db)
      const at = (hour: number) => {
        for (let step = 0; step < 24; step += 1) {
          const time = new Date(Date.UTC(2099, 0, 1, step, 30))
          if (Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: zone }).format(time)) === hour) return time
        }
        throw new Error("no such hour")
      }
      expect(await queueDailyMailReads(db, at(3))).toBe(0)
      expect(await queueDailyMailReads(db, at(9))).toBe(1)
    })

    it("waits while somebody is signing up in the same browser, but not when a person asked", async () => {
      await db.insert(promoEmailTasks).values({ id: "t1", userId, kind: "sign_up", profileId, provider: "gmail", state: "open" })
      const job = { kind: "mail_read", payload: { profileId, emailId, by: "clock" } } as never
      expect(await mailReadWaits(job, db, NOW)).toEqual(new Date(NOW.getTime() + 600_000))
      expect(await mailReadWaits({ kind: "mail_read", payload: { profileId, emailId, by: "person" } } as never, db, NOW)).toBeNull()
    })
  })

  it("waits for a browser image still being built, instead of failing the read", async () => {
    await readMailboxNow(userId, emailId, db, NOW)
    browser.start.mockRejectedValueOnce(new BrowserImageNotReady())
    await expect(runJobs(["mail_read"])).rejects.toBeInstanceOf(BrowserImageNotReady)
    expect((await mailboxInbox(userId, emailId, db)).error).toBe("")
  })

  it("asks for a mailbox however many before it cannot be read", async () => {
    // An account on it, so the waking hours set above count and not the time of day the test runs.
    await account("reddit")
    for (let index = 0; index < 50; index += 1) {
      const id = await createEmail(userId, `n${index}@sample-brand.test`, db)
      await db.insert(promoEmailSignIns).values({ id: crypto.randomUUID(), userId, emailId: id, profileId, signedIn: true, seenAt: ago(DAY) })
      await db.update(promoEmails).set({ mailAskedAt: ago(3 * DAY) }).where(eq(promoEmails.id, id))
    }
    expect(await queueDailyMailReads(db, NOW)).toBe(1)
  })

  describe("an open message and a search (parts 13 and 14)", () => {
    it("hands the message over once, encrypted on the way, and keeps no text", async () => {
      const row = mail("a@x.org", "Hello")
      await read(row)
      browser.message.mockResolvedValue({ ...LOOK, message: { senderName: "A", senderAddress: "a@x.org", subject: "Hello", text: "the secret text", links: 0 } })
      const answerId = await askForMessage(userId, emailId, { key: row.key, query: "" }, db)
      await runJobs(["mail_message"])
      expect(JSON.stringify(await db.select().from(promoMailAnswers))).not.toContain("the secret text")
      expect(await takeAnswer(userId, answerId, db)).toMatchObject({ status: "ready", answer: { text: "the secret text" } })
      expect(await db.select().from(promoMailAnswers)).toHaveLength(0)
      expect((await view()).mail.unread).toBe(0)
    })

    it("searches at the provider and saves nothing new", async () => {
      await read(mail("a@x.org", "Hello"))
      browser.rows.mockResolvedValue({ ...LOOK, rows: [mail("b@y.org", "Invoice 7")] })
      const answerId = await askForSearch(userId, emailId, "invoice", db)
      const [job] = await runJobs(["mail_search"])
      expect(JSON.stringify(job.payload)).not.toContain("invoice")
      expect(browser.rows).toHaveBeenLastCalledWith(expect.anything(), { inbox: "gmail", query: "invoice" })
      expect(await takeAnswer(userId, answerId, db)).toMatchObject({ status: "ready", answer: { rows: [{ subject: "Invoice 7" }] } })
      expect((await mailboxInbox(userId, emailId, db)).rows.map((row) => row.subject)).toEqual(["Hello"])
    })
  })

  describe("codes (parts 17 and 18)", () => {
    it("shows it on the account, rings once, and types nothing when no page waits", async () => {
      const id = await account("reddit")
      const row = mail("noreply@reddit.com", "Your Reddit verification code", "Your verification code is 482913")
      await read(row)
      await read(row)
      expect(await bell()).toEqual(["Emailed code for u/sam on Reddit: 482913"])
      expect(await accountEmailedCode(userId, id, db, NOW)).toMatchObject({ code: "482913", address: "sam@gmail.com" })
      expect(await queued("texted_code")).toHaveLength(0)
      expect(JSON.stringify(await db.select().from(promoMailFindings))).not.toContain("482913")
      await wipeOldCodes(db, new Date(NOW.getTime() + 20 * 60_000))
      expect((await db.select().from(promoMailFindings))[0].codeEncrypted).toBe("")
    })

    it("opens the message only when its row does not show the code", async () => {
      await account("x")
      browser.message.mockResolvedValue({ ...LOOK, message: { senderName: "X", senderAddress: "info@x.com", subject: "", text: "Your X confirmation code is: ab12cd34", links: 0 } })
      await read(mail("info@x.com", "Your X confirmation code", "Confirm your email", 3, { senderName: "X" }))
      expect(browser.message).toHaveBeenCalledTimes(1)
      expect((await bell())[0]).toContain("ab12cd34")
    })

    it("is typed where a page stopped the account to ask for it, looked up when it runs", async () => {
      const id = await account("reddit")
      await db.update(promoAccounts).set({ blocked: true, blockedReason: "Confirm it's you: enter the code we emailed", banScreenAt: ago(3) }).where(eq(promoAccounts.id, id))
      await read(mail("noreply@reddit.com", "482913 is your Reddit code", "", 2))
      const [job] = await queued("texted_code")
      expect(JSON.stringify(job.payload)).not.toContain("482913")
      browser.code.mockResolvedValue({ typed: true, reason: "" })
      await runTextedCode(job.payload, { host: "test", port: 1, token: "t" })
      expect(browser.code).toHaveBeenCalledWith(expect.anything(), "482913")
    })

    it("looks in the mailbox by itself after a \"confirm it's you\" page, up to three times", async () => {
      const id = await account("reddit")
      await recordBan(userId, { accountId: id, kind: "confirm", words: "Confirm it's you" }, db, NOW)
      browser.rows.mockResolvedValue({ ...LOOK, rows: [] })
      for (const left of [3, 2, 1]) {
        const [job] = await runJobs(["mail_read"])
        expect(job.payload).toMatchObject({ by: "code", tries: left })
      }
      expect(await queued("mail_read")).toHaveLength(0)
    })

    it("leaves an old code alone", async () => {
      await account("reddit")
      await read(mail("noreply@reddit.com", "482913 is your Reddit code", "", 3 * HOUR))
      expect(await bell()).toEqual([])
      expect((await db.select().from(promoMailFindings))[0].codeEncrypted).toBe("")
    })
  })

  describe("confirm links (part 19)", () => {
    const CONFIRM = ["noreply@reddit.com", "Verify your Reddit email address"] as const

    it("opens by itself for a network with an account, on that network's own sites only", async () => {
      const id = await account("reddit")
      await read(mail(...CONFIRM))
      browser.link.mockResolvedValue({ ...LOOK, opened: true, reason: "" })
      await runJobs(["mail_link"])
      expect(browser.link).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ domains: ["reddit.com", "redditmail.com"], mailbox: "sam@gmail.com" }))
      expect((await accountHistory(userId, id, db)).map((line) => line.kind)).toContain("email_confirmed")
      expect((await view()).mail.links).toEqual([])
    })

    it("waits with Open when there is no account, and opens once one is added", async () => {
      await read(mail(...CONFIRM), mail("team@shop.example", "Confirm your email address"))
      expect(await queued("mail_link")).toHaveLength(0)
      expect((await view()).mail.links.map((link) => link.network).sort()).toEqual(["", "reddit"])
      const id = await addAccount(userId, { profileId, phoneId: null, voiceId: null, platform: "reddit", email: "" }, db)
      await setAccountEmail(userId, id, "sam@gmail.com", "typed", db, NOW)
      expect(await queued("mail_link")).toHaveLength(1)
    })

    it("says why a link did not open, and does not try it again by itself", async () => {
      await account("reddit")
      const row = mail(...CONFIRM)
      await read(row)
      browser.link.mockResolvedValue({ ...LOOK, opened: false, reason: "Its link goes to evil.example, not to the sender's own site, so it was not opened." })
      await runJobs(["mail_link"])
      const [link] = (await view()).mail.links
      expect(link).toMatchObject({ opening: false, error: expect.stringContaining("evil.example") })
      await read(row)
      expect(await queued("mail_link")).toHaveLength(0)
      await openLink(userId, link.id, db)
      expect(await queued("mail_link")).toHaveLength(1)
    })

    it("offers Open again when its job was taken off the queue", async () => {
      await account("reddit")
      await read(mail(...CONFIRM))
      await freeStuckLinks(db)
      expect((await view()).mail.links[0].opening).toBe(true)
      const [job] = await queued("mail_link")
      await cancelJobs(userId, [job.id], db)
      await freeStuckLinks(db)
      expect((await view()).mail.links[0]).toMatchObject({ opening: false, error: "The link was not opened, because its job stopped first." })
    })

    it("does not open one more than a day old by itself", async () => {
      await account("reddit")
      await read(mail(...CONFIRM, "", 2 * DAY))
      expect(await queued("mail_link")).toHaveLength(0)
      expect((await view()).mail.links).toHaveLength(1)
    })
  })

  describe("ban emails (part 20)", () => {
    const line = `Email: ${BANNED}`

    it("stops the account and asks, with no ban written before the answer", async () => {
      const id = await account("reddit")
      const other = await account("x")
      await read(mail("noreply@reddit.com", BANNED))
      expect(await one(id)).toMatchObject({ blocked: true, blockedReason: line })
      expect((await one(other)).banScreenAt).toBeNull()
      expect(await db.select().from(promoBans)).toHaveLength(0)
      expect(await bell()).toEqual(["Is it a ban? Reddit emailed about u/sam on Reddit"])
      const [question] = await unknownScreens(userId, db)
      expect(question).toMatchObject({ app: "reddit", line, email: { id: emailId, address: "sam@gmail.com" }, phoneId: null })
    })

    it("It's a ban writes a counted ban with the email and profile, and the rack never hears of it", async () => {
      const id = await account("reddit")
      await read(mail("noreply@reddit.com", BANNED))
      const [question] = await unknownScreens(userId, db)
      await answerScreen(userId, question.id, "ban", db, NOW)
      const [ban] = await db.select().from(promoBans)
      expect(ban).toMatchObject({ accountId: id, kind: "suspended", emailId, profileId })
      expect((await bell()).filter((words) => words.startsWith("Is it a ban?"))).toEqual([])
      expect(await learnedPhrases(userId, db)).toEqual({ bans: [], harmless: [] })
    })

    it("Not a ban lets it run at full pace, and the same line never stops it again", async () => {
      const id = await account("reddit")
      const row = mail("noreply@reddit.com", BANNED)
      await read(row)
      const [question] = await unknownScreens(userId, db)
      await answerScreen(userId, question.id, "harmless", db, NOW)
      expect(await one(id)).toMatchObject({ banScreenAt: null, blocked: false, slowUntil: null })
      await read(row, mail("noreply@reddit.com", BANNED, "", 1))
      expect((await one(id)).banScreenAt).toBeNull()
    })

    it("does not stop an account again over an email a person already dealt with, or one from before the account", async () => {
      const id = await account("reddit")
      await db.update(promoAccounts).set({ banScreenAt: ago(HOUR), blocked: true, blockedReason: "x" }).where(eq(promoAccounts.id, id))
      await clearBanScreen(userId, id, db, ago(1))
      await read(mail("noreply@reddit.com", BANNED, "", 30))
      expect((await one(id)).banScreenAt).toBeNull()
      const fresh = await account("x", "fresh", ago(10))
      await read(mail("info@x.com", "Your X account has been suspended", "", 2 * HOUR))
      expect((await one(fresh)).banScreenAt).toBeNull()
    })

    it("stops the account the email names when two are on the mailbox", async () => {
      const first = await account("reddit", "first_one")
      const second = await account("reddit", "second_one", ago(30 * DAY), await createProfile(userId, { name: "Second", proxyId: null }, db))
      await read(mail("noreply@reddit.com", "Your account u/second_one has been suspended"))
      expect((await one(first)).banScreenAt).toBeNull()
      expect((await one(second)).banScreenAt).not.toBeNull()
    })
  })

  it("marks the email and its accounts At risk for 7 days on Google's own warning, with one bell and nothing stopped (part 21)", async () => {
    const id = await account("reddit")
    await read(mail("no-reply@accounts.google.com", "Security alert", "New sign-in on Windows", 30), mail("no-reply@accounts.google.com", "Verify it's you", "", 20))
    expect((await view()).mail.warnedAt).toEqual(ago(20))
    const row = await one(id)
    expect((await atRiskSigns(userId, [row], db, NOW)).get(id)).toContain("At risk: its mailbox sam@gmail.com got a warning from Google")
    expect((await atRiskSigns(userId, [row], db, new Date(NOW.getTime() + 8 * 86_400_000))).get(id)).toBeUndefined()
    expect(row.banScreenAt).toBeNull()
    expect(await bell()).toEqual(["Mailbox warning: Google wrote to sam@gmail.com"])
    expect((await emailHistory(userId, emailId, db)).map((line) => line.kind)).toContain("warning")
    expect((await accountHistory(userId, id, db)).map((line) => line.kind)).toContain("mailbox_warning")
  })

  it("lists a network the mailbox was welcomed to and Content has no account on (part 22)", async () => {
    await account("reddit")
    await read(mail("noreply@medium.com", "Welcome to Medium", "", 90 * DAY), mail("noreply@reddit.com", "Welcome to Reddit", "", 90 * DAY))
    expect((await view()).mail.found.map((row) => row.network)).toEqual(["medium"])
    expect(await db.select().from(promoAccounts)).toHaveLength(1)
  })

  it("lists each mailbox with a code, a ban email or a warning in the last day, newest first (part 23)", async () => {
    await account("reddit")
    await read(mail("noreply@reddit.com", "482913 is your Reddit code", "", 5), mail("no-reply@accounts.google.com", "Security alert", "New sign-in on Windows", 90), mail("noreply@medium.com", "Welcome to Medium", "", 1))
    expect(await mailWaiting(userId, db, NOW)).toMatchObject([{ id: emailId, address: "sam@gmail.com", kind: "code", network: "reddit" }])
    expect(await mailWaiting(userId, db, new Date(NOW.getTime() + 2 * 86_400_000))).toEqual([])
  })
})
