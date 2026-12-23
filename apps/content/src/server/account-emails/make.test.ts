import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { pickNotes } from "@/lib/account-emails/words"
import { numberAppForNetwork } from "@/lib/phone-numbers/options"
import { createProfile } from "@/server/browser/profiles"
import { promoBrowserSessions, promoProfileEvents, promoProfiles, promoProxies } from "@/server/browser/schema"
import { reapIdleSessions } from "@/server/browser/session"
import { setDbForTests } from "@/server/db"
import { buyNumber } from "@/server/phone-numbers/numbers"
import type { NumberClient } from "@/server/phone-numbers/services"
import { addAccount } from "@/server/social/accounts"
import { checkInBrowserProgram } from "@/server/social/browser-program"
import { promoBehaviourSettings, promoJobs } from "@/server/social/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"

import { takeAnswer } from "./answers"
import { createEmail, revealEmailPassword, setAccountEmail } from "./emails"
import { emailHistory } from "./history"
import {
  checkProfileForEmail,
  dropOldTasks,
  emailTaskFor,
  endTask,
  goToNetwork,
  lookAtTask,
  MAKE_WORDS,
  openMailbox,
  revealTaskPassword,
  saveTask,
  startEmailChange,
  startSignUp,
  strongPassword,
  typeCode,
  typePassword,
} from "./make"
import { listEmailsPage } from "./page"
import { runProfileMailJob } from "./run"
import { promoEmails, promoEmailSignIns, promoEmailTasks, promoMailAnswers, promoMailFindings } from "./schema"

/**
 * Making an email in a profile, its password and its recovery (task 02, parts
 * 1 to 11, 24 and 25). The browser is a stand-in that answers from a script;
 * the routines themselves are tested in `docker/browser/test_mailbox.py`.
 */

const browser = vi.hoisted(() => ({
  openPage: vi.fn(),
  address: vi.fn(),
  recovery: vi.fn(),
  type: vi.fn(),
  test: vi.fn(),
  quality: vi.fn(),
}))

vi.mock("@/server/browser/command", async (original) => ({
  ...(await original<object>()),
  browserOpenPage: browser.openPage,
  browserMailAddress: browser.address,
  browserMailRecovery: browser.recovery,
  browserTypeHere: browser.type,
}))
vi.mock("@/server/browser/session", async (original) => ({
  ...(await original<object>()),
  ensureSession: async (_userId: string, profileId: string) => ({ id: `s-${profileId}`.slice(0, 36), profileId, target: { host: "test", port: 1, token: "t" } }),
  touchSession: async () => undefined,
}))
vi.mock("@/server/browser/proxies", async (original) => ({ ...(await original<object>()), testAndRecordProxy: browser.test }))
vi.mock("@/server/browser/proxy-quality", async (original) => ({ ...(await original<object>()), runQualityChecks: browser.quality }))

const NOW = new Date()
const later = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000)

describe("making an email in a profile", () => {
  let client: PGlite
  let db: TestDatabase
  let userId: string
  let profileId: string

  async function proxy(id: string, label: string, country: string, patch: Partial<typeof promoProxies.$inferInsert> = {}) {
    await db.insert(promoProxies).values({
      id,
      userId,
      label,
      protocol: "http",
      host: "203.0.113.9",
      port: 8080,
      lastTestedAt: NOW,
      fullCheckedAt: NOW,
      lastTestResult: { ok: true, ip: "203.0.113.9", country },
      grade: "good",
      ...patch,
    })
  }

  async function openBrowser(proxyId: string | null = "de", profile = profileId) {
    await db.insert(promoBrowserSessions).values({ id: crypto.randomUUID(), userId, profileId: profile, status: "running", proxyId, exitCountry: "DE", startedAt: NOW, lastActivityAt: NOW })
  }

  /** Runs what is waiting for the browser program, oldest first. The `open` jobs are the dashboard's own. */
  async function runJobs() {
    const jobs = await db.select().from(promoJobs).where(eq(promoJobs.status, "queued"))
    for (const job of jobs) {
      await db.delete(promoJobs).where(eq(promoJobs.id, job.id))
      if (job.kind !== "open") await runProfileMailJob(job, db)
    }
    return jobs
  }

  const profileLines = async () => (await db.select().from(promoProfileEvents)).map((row) => `${row.kind}: ${row.detail}`)

  beforeEach(async () => {
    vi.stubEnv("CUSTOM_SHELL_SECRET_ENCRYPTION_KEY", "a key for these tests only")
    for (const each of Object.values(browser)) each.mockReset()
    browser.openPage.mockResolvedValue({ opened: true, reason: "" })
    browser.type.mockResolvedValue({ typed: true, reason: "" })
    const made = await createTestDatabase()
    client = made.client
    db = made.db
    setDbForTests(db)
    userId = (await insertUser(db, { role: "admin" })).id
    await db.insert(promoBehaviourSettings).values({ userId, wakeFromMinute: 0, wakeUntilMinute: 1439 })
    await checkInBrowserProgram("test", 1, null, db)
    await proxy("de", "DE-1", "DE")
    profileId = await createProfile(userId, { name: "Main", proxyId: "de" }, db)
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    await client.close()
  })

  describe("the check before it (part 2)", () => {
    it("lets Good pass, passes Watch with its reasons, and refuses Bad even when it was released", async () => {
      expect(await checkProfileForEmail(userId, profileId, db, NOW)).toMatchObject({ refusal: null, notes: [], proxy: { name: "DE-1", country: "DE" } })
      await db.update(promoProxies).set({ grade: "watch", gradeReasons: ["Its fraud score is 78"] })
      expect(await checkProfileForEmail(userId, profileId, db, NOW)).toMatchObject({ refusal: null, notes: ["Its fraud score is 78."] })
      await db.update(promoProxies).set({ grade: "bad", gradeReasons: ["It is on a blocklist."], badSince: later(-2), releasedAt: later(-1) })
      const bad = await checkProfileForEmail(userId, profileId, db, NOW)
      expect(bad.refusal).toContain("The proxy DE-1 is graded Bad. It is on a blocklist.")
      await expect(startSignUp(userId, { profileId, provider: "gmail" }, db, NOW)).rejects.toThrow("graded Bad")
      expect(await db.select().from(promoEmailTasks)).toHaveLength(0)
    })

    it("tests a proxy again when its last test is over a day old, and refuses one that does not answer", async () => {
      await db.update(promoProxies).set({ lastTestedAt: later(-25), fullCheckedAt: later(-25) })
      browser.test.mockImplementation(async () => {
        await db.update(promoProxies).set({ lastTestedAt: NOW, lastTestResult: { ok: false, error: "it timed out" } })
      })
      const check = await checkProfileForEmail(userId, profileId, db, NOW)
      expect(browser.test).toHaveBeenCalledTimes(1)
      expect(check.refusal).toContain("The proxy DE-1 did not answer: it timed out.")
      expect(browser.quality).not.toHaveBeenCalled()
    })

    it("refuses the reader browser's profile", async () => {
      await db.update(promoBehaviourSettings).set({ readerProfileId: profileId })
      expect((await checkProfileForEmail(userId, profileId, db, NOW)).refusal).toBe(MAKE_WORDS.reader("Main"))
    })

    it("refuses a profile with no proxy, and another person's", async () => {
      const bare = await createProfile(userId, { name: "Bare", proxyId: null }, db)
      expect((await checkProfileForEmail(userId, bare, db, NOW)).refusal).toContain("Pick a proxy for Bare first")
      const other = (await insertUser(db, { role: "admin" })).id
      await expect(checkProfileForEmail(other, profileId, db, NOW)).rejects.toThrow("is not there any more")
    })

    it("says when the open browser is still on the old proxy", async () => {
      await proxy("us", "US-4", "US")
      await openBrowser("us")
      expect((await checkProfileForEmail(userId, profileId, db, NOW)).offCountry).toEqual(["The open browser still goes out through its old proxy, not DE-1."])
    })
  })

  describe("the password (part 3)", () => {
    it("is 20 characters of all four kinds, and never the same twice", () => {
      const made = Array.from({ length: 50 }, strongPassword)
      for (const password of made) {
        expect(password).toHaveLength(20)
        for (const kind of [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/]) expect(password).toMatch(kind)
        expect(password).not.toMatch(/[lI1O0]/)
      }
      expect(new Set(made).size).toBe(50)
    })

    it("types the one that is kept, on the provider's own site only, and never puts it in a job", async () => {
      await openBrowser()
      const taskId = await startSignUp(userId, { profileId, provider: "gmail" }, db, NOW)
      await runJobs()
      const password = await revealTaskPassword(userId, taskId, db)
      const answerId = await typePassword(userId, taskId, db)
      const [job] = await runJobs()
      expect(JSON.stringify(job.payload)).not.toContain(password)
      expect(browser.type).toHaveBeenCalledWith(expect.anything(), { text: password, domains: ["google.com"] })
      expect(await takeAnswer(userId, answerId, db)).toEqual({ status: "ready", answer: { typed: true } })
      // Handed over once.
      expect((await takeAnswer(userId, answerId, db)).status).toBe("failed")
      const [row] = await db.select().from(promoEmailTasks)
      expect(row.passwordEncrypted).not.toContain(password)
      browser.address.mockResolvedValue({ checked: true, signedIn: true, account: "new.one@gmail.com" })
      await lookAtTask(userId, taskId, db, NOW)
      await runJobs()
      const emailId = await saveTask(userId, taskId, db, NOW)
      expect(await revealEmailPassword(userId, emailId, db)).toBe(password)
    })

    // Polish/19 Part 31: the page came back early with no email saved, which is when an unfinished sign-up matters most.
    it("is named as unfinished with no email saved yet, never with its password, and not once it is saved", async () => {
      await openBrowser()
      const taskId = await startSignUp(userId, { profileId, provider: "gmail" }, db, NOW)
      await runJobs()
      const { emails, unfinished } = await listEmailsPage(userId, db, NOW)
      expect(emails).toEqual([])
      expect(unfinished).toEqual([{ id: taskId, kind: "sign_up", provider: "gmail", profileId, emailId: null, createdAt: expect.any(Date) }])
      browser.address.mockResolvedValue({ checked: true, signedIn: true, account: "new.one@gmail.com" })
      await lookAtTask(userId, taskId, db, NOW)
      await runJobs()
      await saveTask(userId, taskId, db, NOW)
      expect((await listEmailsPage(userId, db, NOW)).unfinished).toEqual([])
    })

    it("says why nothing was typed", async () => {
      await openBrowser()
      const taskId = await startSignUp(userId, { profileId, provider: "outlook" }, db, NOW)
      await runJobs()
      browser.type.mockResolvedValue({ typed: false, reason: "Click in the box on the page first, then click the button again." })
      const answerId = await typePassword(userId, taskId, db)
      expect((await takeAnswer(userId, answerId, db)).status).toBe("waiting")
      await runJobs()
      expect(await takeAnswer(userId, answerId, db)).toEqual({ status: "failed", error: "Click in the box on the page first, then click the button again." })
    })

    it("drops a sign-up nobody finished in 24 hours, and the profile's History says so", async () => {
      await startSignUp(userId, { profileId, provider: "gmail" }, db, later(-25))
      expect(await dropOldTasks(db, NOW)).toBe(1)
      expect(await emailTaskFor(userId, profileId, db)).toBeNull()
      expect(await profileLines()).toContain("email_dropped: The Gmail sign-up was not finished in 24 hours, so it and its password were dropped.")
    })
  })

  describe("the sign-up (parts 1, 4 and 10)", () => {
    async function signUp(address = "New.One@gmail.com") {
      await openBrowser()
      const taskId = await startSignUp(userId, { profileId, provider: "gmail" }, db, NOW)
      await runJobs()
      browser.address.mockResolvedValue({ checked: true, signedIn: true, account: address })
      await lookAtTask(userId, taskId, db, NOW)
      await runJobs()
      return taskId
    }

    it("opens the provider's page, shows the address, and saves where it was made only when Save is pressed", async () => {
      const taskId = await signUp()
      expect(browser.openPage).toHaveBeenCalledWith(expect.anything(), "gmail_sign_up")
      expect(await emailTaskFor(userId, profileId, db)).toMatchObject({ state: "found", foundAddress: "New.One@gmail.com", proxy: { name: "DE-1", country: "DE" } })
      expect(await db.select().from(promoEmails)).toHaveLength(0)

      const emailId = await saveTask(userId, taskId, db, NOW)
      const [view] = (await listEmailsPage(userId, db, NOW)).emails
      expect(view).toMatchObject({
        id: emailId,
        address: "New.One@gmail.com",
        country: "DE",
        hasPassword: true,
        made: { profileName: "Main", proxyName: "DE-1", proxyIp: "203.0.113.9", country: "DE" },
        mailboxProfiles: [{ id: profileId, name: "Main" }],
      })
      expect(view.signIns.map((row) => row.profileName)).toEqual(["Main"])
      const history = await emailHistory(userId, emailId, db)
      expect(history.map((line) => line.detail)).toEqual(["Made on profile Main, through proxy DE-1 (Germany)."])
      expect(await profileLines()).toContain("email_made: New.One@gmail.com was made here, through proxy DE-1 (Germany).")
      // Pressed twice: one email.
      expect(await saveTask(userId, taskId, db, NOW)).toBe(emailId)
    })

    it("keeps the made-on names after the proxy and the profile are gone, and an old email has none", async () => {
      await saveTask(userId, await signUp(), db, NOW)
      await createEmail(userId, "old@gmail.com", db)
      await db.delete(promoBrowserSessions)
      await db.delete(promoProfiles)
      await db.delete(promoProxies)
      const { emails } = await listEmailsPage(userId, db, NOW)
      expect(emails.find((row) => row.address === "New.One@gmail.com")?.made).toMatchObject({ profileId: null, profileName: "Main", proxyId: null, proxyName: "DE-1" })
      expect(emails.find((row) => row.address === "old@gmail.com")?.made).toBeNull()
    })

    it("keeps the proxy the browser went out through, not one picked for the profile since", async () => {
      const taskId = await signUp()
      await proxy("us", "US-4", "US")
      await db.update(promoProfiles).set({ proxyId: "us" })
      await saveTask(userId, taskId, db, NOW)
      expect((await listEmailsPage(userId, db, NOW)).emails[0].made).toMatchObject({ proxyName: "DE-1", country: "DE" })
    })

    it("does not take a mailbox Content already had for the new one", async () => {
      await createEmail(userId, "newone@gmail.com", db, later(-1))
      await signUp("New.One@gmail.com")
      const task = await emailTaskFor(userId, profileId, db)
      expect(task?.state).toBe("open")
      expect(task?.error).toContain("which Content had already")
    })

    it("says so when no mailbox is signed in yet", async () => {
      await openBrowser()
      const taskId = await startSignUp(userId, { profileId, provider: "gmail" }, db, NOW)
      browser.address.mockResolvedValue({ checked: true, signedIn: false, account: null })
      await lookAtTask(userId, taskId, db, NOW)
      await runJobs()
      expect((await emailTaskFor(userId, profileId, db))?.error).toContain("No Gmail mailbox is signed in here yet")
      await expect(saveTask(userId, taskId, db, NOW)).rejects.toThrow("Click Read the address first")
    })

    it("never opens the page in a browser with no proxy", async () => {
      await openBrowser(null)
      await startSignUp(userId, { profileId, provider: "gmail" }, db, NOW)
      await runJobs()
      expect(browser.openPage).not.toHaveBeenCalled()
      expect((await emailTaskFor(userId, profileId, db))?.error).toContain("has no proxy")
    })

    it("is one at a time in a profile, and Stop drops it", async () => {
      const taskId = await startSignUp(userId, { profileId, provider: "gmail" }, db, NOW)
      await expect(startSignUp(userId, { profileId, provider: "outlook" }, db, NOW)).rejects.toThrow("The browser profile Main is still in the middle of a sign-up for a new email")
      await endTask(userId, taskId, db)
      expect(await profileLines()).toContain("email_dropped: The Gmail sign-up was stopped, and its password was dropped.")
      // What was queued for it does nothing.
      await runJobs()
      expect(browser.openPage).not.toHaveBeenCalled()
    })

    it("goes on to the network's sign-up page in the same profile", async () => {
      const taskId = await signUp()
      await expect(goToNetwork(userId, taskId, "reddit", db, NOW)).rejects.toThrow("Save the email first")
      await saveTask(userId, taskId, db, NOW)
      await expect(goToNetwork(userId, taskId, "instagram", db, NOW)).rejects.toThrow("Pick Reddit, X, YouTube, Medium or LinkedIn")
      await goToNetwork(userId, taskId, "reddit", db, NOW)
      const [job] = await runJobs()
      expect(job.payload).toMatchObject({ profileId, page: "reddit_sign_up" })
      expect(await emailTaskFor(userId, profileId, db)).toMatchObject({ state: "joining", network: "reddit", email: { address: "New.One@gmail.com" }, hasPassword: false })
    })

    it("opens no sign-up page for a network the profile already has an account on", async () => {
      const taskId = await signUp()
      await saveTask(userId, taskId, db, NOW)
      await runJobs()
      await addAccount(userId, { profileId, phoneId: null, voiceId: null, platform: "reddit" }, db)
      await expect(goToNetwork(userId, taskId, "reddit", db, NOW)).rejects.toThrow("already has a Reddit account in it")
      expect(await db.select().from(promoJobs)).toHaveLength(0)
      expect(await emailTaskFor(userId, profileId, db)).toMatchObject({ state: "network" })
      await goToNetwork(userId, taskId, "medium", db, NOW)
      expect((await emailTaskFor(userId, profileId, db))?.network).toBe("medium")
    })

    it("keeps an idle browser open while a sign-up is going on in it", async () => {
      await openBrowser()
      await db.update(promoBrowserSessions).set({ lastActivityAt: later(-48) })
      await startSignUp(userId, { profileId, provider: "gmail" }, db, NOW)
      await reapIdleSessions(db).catch(() => undefined)
      expect((await db.select().from(promoBrowserSessions))[0].status).toBe("running")
    })
  })

  describe("a number for the texted code (part 5)", () => {
    it("is bought for the provider in the proxy's country, waits for Type the code, and becomes the Recovery phone", async () => {
      expect(numberAppForNetwork("gmail")).toBe("gmail")
      await openBrowser()
      const taskId = await startSignUp(userId, { profileId, provider: "gmail" }, db, NOW)
      await runJobs()
      const api = {
        quoteCents: async () => 40,
        balanceCents: async () => 1_000,
        buy: async () => ({ externalId: "o1", digits: "4915112345678", endsAt: later(1), costCents: 40, renewing: false }),
      } as unknown as NumberClient
      await buyNumber(userId, { emailTaskId: taskId }, "gmail", "one_time", 40, crypto.randomUUID(), db, NOW, api)
      expect((await emailTaskFor(userId, profileId, db))?.number).toMatchObject({ digits: "4915112345678", status: "waiting", code: "" })
      browser.address.mockResolvedValue({ checked: true, signedIn: true, account: "a.b@gmail.com" })
      await lookAtTask(userId, taskId, db, NOW)
      await runJobs()
      await saveTask(userId, taskId, db, NOW)
      expect((await listEmailsPage(userId, db, NOW)).emails[0].recoveryPhone).toBe("+4915112345678")
    })
  })

  describe("an email used through another proxy (part 9)", () => {
    it("warns and still saves, never for an email made before, and says so in the picker", async () => {
      await openBrowser()
      const taskId = await startSignUp(userId, { profileId, provider: "gmail" }, db, NOW)
      await runJobs()
      browser.address.mockResolvedValue({ checked: true, signedIn: true, account: "made@gmail.com" })
      await lookAtTask(userId, taskId, db, NOW)
      await runJobs()
      await saveTask(userId, taskId, db, NOW)
      await createEmail(userId, "old@gmail.com", db)
      await proxy("us", "US-4", "US")
      const usProfile = await createProfile(userId, { name: "US", proxyId: "us" }, db)
      const accountId = await addAccount(userId, { profileId: usProfile, phoneId: null, voiceId: null, platform: "reddit", email: "" }, db)
      const words = "Made on proxy DE-1. This account goes out through proxy US-4."
      expect((await setAccountEmail(userId, accountId, "old@gmail.com", "typed", db)).warnings).not.toContain(words)
      expect((await setAccountEmail(userId, accountId, "made@gmail.com", "typed", db)).warnings).toContain(words)
      const { emails } = await listEmailsPage(userId, db, NOW)
      const made = emails.find((row) => row.address === "made@gmail.com")!
      expect(made.proxyWarnings).toEqual([{ accountId, words }])
      expect(pickNotes(made, "reddit", { id: usProfile, proxy: { id: "us", name: "US-4" } }).notes).toContain(words)
      expect(pickNotes(made, "reddit", { id: profileId, proxy: { id: "de", name: "DE-1" } }).notes).not.toContain(words)
      expect(pickNotes(made, "reddit", null).notes).not.toContain(words)
    })
  })

  describe("a mailbox already there (parts 11, 18, 24 and 25)", () => {
    async function mailbox(address = "sam@outlook.com") {
      const emailId = await createEmail(userId, address, db)
      await db.insert(promoEmailSignIns).values({ id: crypto.randomUUID(), userId, emailId, profileId, signedIn: true, seenAt: NOW })
      return emailId
    }

    it("opens in the profile it was seen in, starting its browser, and says what to do when it is in none", async () => {
      const emailId = await mailbox()
      expect(await openMailbox(userId, emailId, undefined, db)).toBe(profileId)
      const jobs = await runJobs()
      expect(jobs.map((job) => job.kind)).toEqual(["open", "email_page"])
      expect(browser.openPage).toHaveBeenCalledWith(expect.anything(), "outlook_inbox")
      const nowhere = await createEmail(userId, "none@gmail.com", db)
      await expect(openMailbox(userId, nowhere, undefined, db)).rejects.toThrow("Make or sign in to this mailbox in a browser profile first.")
      const own = await createEmail(userId, "me@example.org", db)
      await expect(openMailbox(userId, own, undefined, db)).rejects.toThrow("Content opens Gmail and Outlook mailboxes only")
    })

    it("keeps the old password until Save it", async () => {
      const emailId = await mailbox()
      const { updateEmail } = await import("./emails")
      await updateEmail(userId, emailId, { password: "the old one" }, db)
      await startEmailChange(userId, emailId, "password", db, NOW)
      await runJobs()
      const task = (await emailTaskFor(userId, profileId, db))!
      const fresh = await revealTaskPassword(userId, task.id, db)
      expect(await revealEmailPassword(userId, emailId, db)).toBe("the old one")
      await saveTask(userId, task.id, db, NOW)
      expect(await revealEmailPassword(userId, emailId, db)).toBe(fresh)
      expect((await emailHistory(userId, emailId, db))[0].detail).toBe("Password changed.")
      expect(await emailTaskFor(userId, profileId, db)).toBeNull()
    })

    it("reads the recovery off the page and saves it only when Save is pressed", async () => {
      const emailId = await mailbox()
      await startEmailChange(userId, emailId, "recovery", db, NOW)
      const task = (await emailTaskFor(userId, profileId, db))!
      browser.recovery.mockResolvedValueOnce({ checked: true, signedIn: true, email: "", phone: "", hidden: true })
      await lookAtTask(userId, task.id, db, NOW)
      await runJobs()
      expect((await emailTaskFor(userId, profileId, db))?.error).toContain("shows only part of them")
      browser.recovery.mockResolvedValueOnce({ checked: true, signedIn: true, email: "backup@gmail.com", phone: "+1 415 555 0100", hidden: false })
      await lookAtTask(userId, task.id, db, NOW)
      await runJobs()
      expect((await listEmailsPage(userId, db, NOW)).emails[0].recoveryEmail).toBe("")
      await saveTask(userId, task.id, db, NOW)
      expect((await listEmailsPage(userId, db, NOW)).emails[0]).toMatchObject({ recoveryEmail: "backup@gmail.com", recoveryPhone: "+1 415 555 0100" })
    })

    it("types nothing once the page has stopped waiting", async () => {
      const emailId = await mailbox()
      const { encryptSecret } = await import("@/server/auth/encryption")
      await db.insert(promoMailFindings).values({ id: crypto.randomUUID(), userId, emailId, messageKey: "a", kind: "code", network: "reddit", codeEncrypted: encryptSecret("222222"), receivedAt: NOW })
      const answerId = await typeCode(userId, profileId, db, NOW)
      // Behind a long job in the same browser: the person has moved on, and the cursor with them.
      await db.update(promoMailAnswers).set({ createdAt: later(-0.1) }).where(eq(promoMailAnswers.id, answerId))
      await runJobs()
      expect(browser.type).not.toHaveBeenCalled()
    })

    it("types the newest code of the last 15 minutes, never carries it in the job, and says when there is none", async () => {
      const emailId = await mailbox()
      await expect(typeCode(userId, profileId, db, NOW)).rejects.toThrow("No code in the last 15 minutes")
      const { encryptSecret } = await import("@/server/auth/encryption")
      const finding = (key: string, code: string, minutes: number) => ({ id: crypto.randomUUID(), userId, emailId, messageKey: key, kind: "code" as const, network: "reddit", codeEncrypted: encryptSecret(code), receivedAt: new Date(NOW.getTime() - minutes * 60_000) })
      await db.insert(promoMailFindings).values([finding("old", "111111", 20)])
      await expect(typeCode(userId, profileId, db, NOW)).rejects.toThrow("No code in the last 15 minutes")
      await db.insert(promoMailFindings).values([finding("a", "222222", 9), finding("b", "333333", 2)])
      await typeCode(userId, profileId, db, NOW)
      const [job] = await runJobs()
      expect(JSON.stringify(job.payload)).not.toContain("333333")
      expect(browser.type).toHaveBeenCalledWith(expect.anything(), { text: "333333" })
    })
  })
})
