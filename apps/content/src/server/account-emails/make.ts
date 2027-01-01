import { randomInt } from "node:crypto"

import { and, eq, gt, inArray, lt, sql } from "drizzle-orm"

import { countryName, mailboxOf, webInboxOf, type WebInbox } from "@/lib/account-emails/mailbox"
import { MAIL_CODE_FRESH_MS } from "@/lib/account-emails/mail"
import {
  EMAIL_PROVIDER_NAMES,
  EMAIL_TASK_LIFE_MS,
  isSignUpNetwork,
  PASSWORD_DOMAINS,
  type EmailPageName,
  type EmailTaskKind,
  type EmailTaskState,
} from "@/lib/account-emails/tasks"
import { numberWords, type NumberStatus } from "@/lib/phone-numbers/options"
import { decryptSecret, encryptSecret } from "@/server/auth/encryption"
import { uuid } from "@/server/auth/security"
import { browserMailAddress, browserMailRecovery, browserOpenPage, browserTypeHere, type CommandTarget } from "@/server/browser/command"
import { recordProfileEvent } from "@/server/browser/events"
import { Refusal } from "@/server/browser/refusal"
import { promoProfiles, promoProxies } from "@/server/browser/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { promoPhoneNumbers } from "@/server/phone-numbers/schema"
import { refuseNewAccountOnProfile } from "@/server/social/accounts"
import { queueJob, type QueuedJob } from "@/server/social/jobs"
import { promoJobs } from "@/server/social/schema"

import { answerPage, askBrowser, whatWasAsked } from "./answers"
import { emailById, revealEmailPassword, saveMadeEmail, updateEmail } from "./emails"
import { recordEmailEvent } from "./history"
import { promoEmails, promoEmailSignIns, promoEmailTasks, promoMailFindings } from "./schema"

/**
 * Making an email in a browser profile, changing its password and setting its
 * recovery there (workspace/tasks/Emails/02-make-and-manage-emails.md, parts
 * 1 to 6, 10, 11, 24 and 25; how it behaves is in
 * workspace/docs/account-emails.md).
 *
 * A person fills in every page. Content checks the profile first, opens the
 * page in the profile's own browser, types the password only when its button
 * is pressed, reads what came out, and saves it only when Save is pressed.
 *
 * What a person is in the middle of is one row (`promo_email_tasks`), one per
 * profile. It is deleted once it is saved or dropped, its password with it.
 */

type TaskRow = typeof promoEmailTasks.$inferSelect
type ProxyRow = typeof promoProxies.$inferSelect

export const MAKE_WORDS = {
  noProfile: "That browser profile is not there any more. Refresh the page.",
  noProxy: (profile: string) => `Pick a proxy for ${profile} first. The email is made through it, and every account on the email goes out through it too.`,
  reader: (profile: string) => `The profile ${profile} is the reader browser, which stays signed in to nobody. Pick another profile, or change the reader in the ⋮ of Projects, under Behaviour.`,
  untested: (proxy: string, why: string) => `The proxy ${proxy} did not answer${why ? `: ${why.replace(/\.$/, "")}` : ""}. Fix or replace it on the Anti Detect dashboard's Proxies first.`,
  busy: (profile: string, what: string) => `The browser profile ${profile} is still in the middle of ${what}. Finish it there, or click Stop over its browser.`,
  gone: "That is finished or was dropped already. Start it again.",
  noCode: "No code in the last 15 minutes",
  noPassword: "There is no password to type.",
  notRead: (address: string) => `Content opens Gmail and Outlook mailboxes only, and ${address} is neither.`,
  noMailboxProfile: "Make or sign in to this mailbox in a browser profile first.",
} as const

const DAY_MS = 24 * 3_600_000
const proxyName = (proxy: { label: string; host: string }) => proxy.label || proxy.host

async function ownProfile(userId: string, profileId: string, db: CustomShellDb) {
  const [profile] = await db
    .select()
    .from(promoProfiles)
    .where(and(eq(promoProfiles.id, profileId), eq(promoProfiles.userId, userId)))
    .limit(1)
  if (!profile) throw new Error(MAKE_WORDS.noProfile)
  return profile
}

export type ProfileCheck = {
  profileId: string
  proxy: { name: string; country: string; ip: string; grade: ProxyRow["grade"] } | null
  /** Why nothing can be made here, or null. */
  refusal: string | null
  /** What to know before going on, each a sentence. Nothing here stops it. */
  notes: string[]
  /**
   * What is off about the open browser: it still runs on the old proxy, or its
   * clock or language is not the proxy's country's. A restart puts all three
   * right, because the browser takes its clock and language from the proxy each
   * time it opens (`geoip` in `docker/browser/launch.py`).
   */
  offCountry: string[]
}

/**
 * The check before a sign-up (part 2). A proxy last tested over a day ago is
 * tested again first. Good passes, Watch passes with its reasons, Bad is
 * refused, released or not: releasing lets accounts already on it run, and a
 * new email is a new footprint.
 */
export async function checkProfileForEmail(userId: string, profileId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<ProfileCheck> {
  const profile = await ownProfile(userId, profileId, db)
  const nothing = { profileId, proxy: null, notes: [], offCountry: [] }
  const { readBehaviour } = await import("@/server/social/behaviour")
  if ((await readBehaviour(userId, db)).readerProfileId === profile.id) return { ...nothing, refusal: MAKE_WORDS.reader(profile.name) }
  if (!profile.proxyId) return { ...nothing, refusal: MAKE_WORDS.noProxy(profile.name) }
  const read = async () => (await db.select().from(promoProxies).where(eq(promoProxies.id, profile.proxyId ?? "")).limit(1))[0]
  let proxy = await read()
  if (!proxy) return { ...nothing, refusal: MAKE_WORDS.noProxy(profile.name) }
  const old = (at: Date | null) => !at || now.getTime() - at.getTime() > DAY_MS
  if (old(proxy.lastTestedAt) || !proxy.lastTestResult?.ok) {
    const { testAndRecordProxy } = await import("@/server/browser/proxies")
    await testAndRecordProxy(proxy, db, { quality: false })
    proxy = (await read()) ?? proxy
  }
  const view = {
    name: proxyName(proxy),
    country: (proxy.lastTestResult?.country || proxy.country || "").trim().toUpperCase().slice(0, 2),
    ip: proxy.lastTestResult?.ip ?? "",
    grade: proxy.grade,
  }
  if (!proxy.lastTestResult?.ok) {
    return { ...nothing, proxy: view, refusal: MAKE_WORDS.untested(view.name, proxy.lastTestResult?.error ?? "") }
  }
  if (old(proxy.fullCheckedAt)) {
    const { runQualityChecks } = await import("@/server/browser/proxy-quality")
    // A check that broke says nothing about the proxy, as when a browser opens.
    await runQualityChecks(proxy, "open", { confirm: true }, db, now).catch((error: unknown) => console.error(`The check before an email on proxy ${profile.proxyId} broke`, error))
    proxy = (await read()) ?? proxy
    view.grade = proxy.grade
  }
  const { badProxyWords, liveSessionRow } = await import("@/server/browser/session")
  if (proxy.grade === "bad") return { ...nothing, proxy: view, refusal: badProxyWords(proxy) }

  const notes = proxy.grade === "watch" ? proxy.gradeReasons.map((reason) => (/[.!?]$/.test(reason) ? reason : `${reason}.`)) : []
  const offCountry: string[] = []
  const live = await liveSessionRow(profileId, db)
  if (live && live.proxyId !== profile.proxyId) {
    offCountry.push(`The open browser still goes out through its old proxy, not ${view.name}.`)
  } else if (live && profile.siteCheck && profile.siteCheckedAt && profile.siteCheckedAt > live.startedAt) {
    for (const line of profile.siteCheck.lines) {
      if ((line.label === "Clock" || line.label === "Language") && line.verdict === "differs") offCountry.push(line.text)
    }
  }
  return { profileId, proxy: view, refusal: null, notes, offCountry }
}

/** Letters, digits and marks both providers take, without the ones that read alike (l, I, 1, O, 0). */
const PASSWORD_SETS = ["abcdefghijkmnopqrstuvwxyz", "ABCDEFGHJKLMNPQRSTUVWXYZ", "23456789", "!#%*+-=?@_"] as const
const PASSWORD_LENGTH = 20

/** A strong password: 20 characters, at least two of each kind, starting with a letter (part 3). */
export function strongPassword(): string {
  const pick = (from: string) => from[randomInt(from.length)]
  const rest = PASSWORD_SETS.flatMap((set) => [pick(set), pick(set)])
  while (rest.length < PASSWORD_LENGTH - 1) rest.push(pick(PASSWORD_SETS.join("")))
  for (let index = rest.length - 1; index > 0; index -= 1) {
    const other = randomInt(index + 1)
    ;[rest[index], rest[other]] = [rest[other], rest[index]]
  }
  return pick(PASSWORD_SETS[0] + PASSWORD_SETS[1]) + rest.join("")
}

export type EmailTaskView = {
  id: string
  kind: EmailTaskKind
  state: EmailTaskState
  provider: WebInbox
  network: string
  /** The email it is for, once there is one. */
  email: { id: string; address: string } | null
  hasPassword: boolean
  proxy: { name: string; country: string } | null
  notes: string[]
  foundAddress: string
  foundPhone: string
  /** The number bought for its texted code, with the code once it came. It is shown on the strip and never typed by itself. */
  number: { id: string; digits: string; status: NumberStatus; code: string } | null
  /** A page is on its way to be opened or read. */
  working: boolean
  error: string
  createdAt: Date
}

/** What a person is in the middle of in this profile's browser, or null. */
export async function emailTaskFor(userId: string, profileId: string, db: CustomShellDb = defaultDb): Promise<EmailTaskView | null> {
  const [row] = await db
    .select({
      task: promoEmailTasks,
      address: promoEmails.address,
      number: { id: promoPhoneNumbers.id, digits: promoPhoneNumbers.digits, status: promoPhoneNumbers.status, code: promoPhoneNumbers.lastCode },
    })
    .from(promoEmailTasks)
    .leftJoin(promoEmails, eq(promoEmails.id, promoEmailTasks.emailId))
    .leftJoin(promoPhoneNumbers, eq(promoPhoneNumbers.id, promoEmailTasks.numberId))
    .where(and(eq(promoEmailTasks.userId, userId), eq(promoEmailTasks.profileId, profileId)))
    .limit(1)
  if (!row) return null
  const { task } = row
  const [waiting] = await db
    .select({ id: promoJobs.id })
    .from(promoJobs)
    .where(
      and(
        eq(promoJobs.userId, userId),
        inArray(promoJobs.kind, ["email_page", "email_look"]),
        inArray(promoJobs.status, ["queued", "running"]),
        sql`${promoJobs.payload}->>'taskId' = ${task.id}`
      )
    )
    .limit(1)
  return {
    id: task.id,
    kind: task.kind,
    state: task.state,
    provider: task.provider,
    network: task.network,
    email: task.emailId && row.address ? { id: task.emailId, address: row.address } : null,
    hasPassword: Boolean(task.passwordEncrypted),
    proxy: task.proxyName ? { name: task.proxyName, country: task.proxyCountry } : null,
    notes: task.notes,
    foundAddress: task.foundAddress,
    foundPhone: task.foundPhone,
    number: row.number,
    working: Boolean(waiting),
    error: task.error,
    createdAt: task.createdAt,
  }
}

async function ownTask(userId: string, taskId: string, db: CustomShellDb): Promise<TaskRow> {
  const [task] = await db.select().from(promoEmailTasks).where(and(eq(promoEmailTasks.id, taskId), eq(promoEmailTasks.userId, userId))).limit(1)
  if (!task) throw new Error(MAKE_WORDS.gone)
  return task
}

const TASK_WORDS: Record<EmailTaskKind, string> = { sign_up: "a sign-up for a new email", password: "changing a password", recovery: "setting a recovery" }

async function startTask(userId: string, values: Omit<typeof promoEmailTasks.$inferInsert, "id" | "userId" | "state" | "createdAt" | "updatedAt">, db: CustomShellDb, now: Date): Promise<string> {
  const id = uuid()
  const made = await db
    .insert(promoEmailTasks)
    .values({ id, userId, state: "open", createdAt: now, updatedAt: now, ...values })
    .onConflictDoNothing()
    .returning({ id: promoEmailTasks.id })
  if (made.length) return id
  const [other] = await db
    .select({ kind: promoEmailTasks.kind, name: promoProfiles.name })
    .from(promoEmailTasks)
    .innerJoin(promoProfiles, eq(promoProfiles.id, promoEmailTasks.profileId))
    .where(eq(promoEmailTasks.profileId, values.profileId))
    .limit(1)
  throw new Error(other ? MAKE_WORDS.busy(other.name, TASK_WORDS[other.kind]) : MAKE_WORDS.gone)
}

/** Opens a named page in the profile's browser, starting the browser first when it is not open. */
async function openPage(userId: string, profileId: string, page: EmailPageName, taskId: string | null, db: CustomShellDb): Promise<void> {
  const [{ liveSessionRow }, { hasPendingJob }] = await Promise.all([import("@/server/browser/session"), import("@/server/social/accounts")])
  // The dashboard shows a browser as opening only for an `open` job, so one goes first.
  if (!(await liveSessionRow(profileId, db)) && !(await hasPendingJob(userId, "open", profileId, db))) await queueJob(userId, "open", { profileId }, db)
  await queueJob(userId, "email_page", { profileId, page, ...(taskId ? { taskId } : {}) }, db)
}

/** Make an email (part 4): the check, a password, then the provider's sign-up page. */
export async function startSignUp(
  userId: string,
  input: { profileId: string; provider: WebInbox; network?: string },
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<string> {
  const check = await checkProfileForEmail(userId, input.profileId, db, now)
  if (check.refusal) throw new Error(check.refusal)
  const id = await startTask(
    userId,
    {
      kind: "sign_up",
      profileId: input.profileId,
      provider: input.provider,
      network: isSignUpNetwork(input.network) ? input.network : "",
      passwordEncrypted: encryptSecret(strongPassword()),
      notes: [...check.notes, ...check.offCountry],
    },
    db,
    now
  )
  await openPage(userId, input.profileId, `${input.provider}_sign_up`, id, db)
  return id
}

/** The profiles a mailbox can be opened in: the one it was made on first, then each it was last seen signed in on, newest first. */
export async function mailboxProfiles(userId: string, emailId: string, db: CustomShellDb = defaultDb): Promise<Array<{ id: string; name: string }>> {
  const [email] = await db
    .select({ id: promoProfiles.id, name: promoProfiles.name })
    .from(promoEmails)
    .innerJoin(promoProfiles, eq(promoProfiles.id, promoEmails.madeProfileId))
    .where(and(eq(promoEmails.id, emailId), eq(promoEmails.userId, userId)))
    .limit(1)
  const seen = await db
    .select({ id: promoProfiles.id, name: promoProfiles.name })
    .from(promoEmailSignIns)
    .innerJoin(promoProfiles, eq(promoProfiles.id, promoEmailSignIns.profileId))
    .where(and(eq(promoEmailSignIns.emailId, emailId), eq(promoEmailSignIns.userId, userId)))
    .orderBy(sql`${promoEmailSignIns.signedIn} DESC, ${promoEmailSignIns.seenAt} DESC`)
  return [...(email ? [email] : []), ...seen.filter((one) => one.id !== email?.id)]
}

/** The email, its provider, and the profile picked or its first one. */
export async function mailboxPlace(userId: string, emailId: string, profileId: string | undefined, db: CustomShellDb) {
  const email = await emailById(userId, emailId, db)
  const provider = webInboxOf(email.address)
  if (!provider) throw new Error(MAKE_WORDS.notRead(email.address))
  const profiles = await mailboxProfiles(userId, emailId, db)
  const profile = profileId ? profiles.find((one) => one.id === profileId) : profiles[0]
  if (!profile) throw new Error(MAKE_WORDS.noMailboxProfile)
  return { email, provider, profile }
}

/** Open mailbox (part 11). Returns the profile whose browser to show. */
export async function openMailbox(userId: string, emailId: string, profileId?: string, db: CustomShellDb = defaultDb): Promise<string> {
  const { provider, profile } = await mailboxPlace(userId, emailId, profileId, db)
  await openPage(userId, profile.id, `${provider}_inbox`, null, db)
  return profile.id
}

/** Change password (part 24) or Set recovery (part 25). Returns the profile whose browser to show. */
export async function startEmailChange(
  userId: string,
  emailId: string,
  kind: "password" | "recovery",
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<string> {
  const { provider, profile } = await mailboxPlace(userId, emailId, undefined, db)
  const id = await startTask(
    userId,
    { kind, profileId: profile.id, emailId, provider, passwordEncrypted: kind === "password" ? encryptSecret(strongPassword()) : "" },
    db,
    now
  )
  await openPage(userId, profile.id, `${provider}_${kind}`, id, db)
  return profile.id
}

/** The password in the making, behind the eye. */
export async function revealTaskPassword(userId: string, taskId: string, db: CustomShellDb = defaultDb): Promise<string> {
  const task = await ownTask(userId, taskId, db)
  return task.passwordEncrypted ? decryptSecret(task.passwordEncrypted) : ""
}

/** Reads the new address, or the recovery email and phone, off the provider's page. */
export async function lookAtTask(userId: string, taskId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const task = await ownTask(userId, taskId, db)
  await db.update(promoEmailTasks).set({ error: "", updatedAt: now }).where(eq(promoEmailTasks.id, task.id))
  await queueJob(userId, "email_look", { profileId: task.profileId, taskId }, db)
}

/** "through proxy DE-1 (Germany)". */
const throughWords = (task: TaskRow) => `through proxy ${task.proxyName}${task.proxyCountry ? ` (${countryName(task.proxyCountry)})` : ""}`

/**
 * Save (parts 4, 24 and 25): the new email with where it was made, the new
 * password onto the email, or the recovery the page showed. Returns the email.
 */
export async function saveTask(userId: string, taskId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<string> {
  const task = await ownTask(userId, taskId, db)
  if (task.kind === "sign_up") {
    if (task.emailId) return task.emailId
    if (!task.foundAddress) throw new Error("Click Read the address first, so Content can see which mailbox to save.")
    const profile = await ownProfile(userId, task.profileId, db)
    const [number] = task.numberId ? await db.select({ digits: promoPhoneNumbers.digits }).from(promoPhoneNumbers).where(eq(promoPhoneNumbers.id, task.numberId)).limit(1) : []
    const emailId = await saveMadeEmail(
      userId,
      {
        address: task.foundAddress,
        passwordEncrypted: task.passwordEncrypted,
        recoveryPhone: number ? numberWords(number.digits) : "",
        startedAt: task.createdAt,
        profile: { id: profile.id, name: profile.name },
        proxy: { id: task.proxyId, name: task.proxyName, ip: task.proxyIp, country: task.proxyCountry },
        line: `Made on profile ${profile.name}, ${throughWords(task)}.`,
      },
      db,
      now
    )
    await recordProfileEvent(userId, profile.id, "email_made", `${task.foundAddress} was made here, ${throughWords(task)}.`, db)
    // The password is on the email now, so the row keeps none.
    await db.update(promoEmailTasks).set({ emailId, passwordEncrypted: "", state: "network", error: "", updatedAt: now }).where(eq(promoEmailTasks.id, task.id))
    return emailId
  }
  if (!task.emailId) throw new Error(MAKE_WORDS.gone)
  if (task.kind === "password") {
    await updateEmail(userId, task.emailId, { password: decryptSecret(task.passwordEncrypted) }, db, now)
  } else {
    if (!task.foundAddress && !task.foundPhone) throw new Error("Click Read them first, so Content can see what to save.")
    await updateEmail(
      userId,
      task.emailId,
      { ...(task.foundAddress ? { recoveryEmail: task.foundAddress } : {}), ...(task.foundPhone ? { recoveryPhone: task.foundPhone } : {}) },
      db,
      now
    )
  }
  await db.delete(promoEmailTasks).where(eq(promoEmailTasks.id, task.id))
  return task.emailId
}

/** The network picked after Save (part 10): its sign-up page opens in the same browser. */
export async function goToNetwork(userId: string, taskId: string, network: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const task = await ownTask(userId, taskId, db)
  if (!task.emailId) throw new Error("Save the email first, then pick the network.")
  if (!isSignUpNetwork(network)) throw new Error("Pick Reddit, X, YouTube, Medium or LinkedIn.")
  await refuseNewAccountOnProfile(userId, { profileId: task.profileId, platform: network, email: (await emailById(userId, task.emailId, db)).address }, db)
  await db.update(promoEmailTasks).set({ network, state: "joining", error: "", updatedAt: now }).where(eq(promoEmailTasks.id, task.id))
  await openPage(userId, task.profileId, `${network}_sign_up`, task.id, db)
}

/** Stop, or done with it. A sign-up with no email yet says on the profile's History that it was dropped. */
export async function endTask(userId: string, taskId: string, db: CustomShellDb = defaultDb): Promise<void> {
  const [task] = await db.delete(promoEmailTasks).where(and(eq(promoEmailTasks.id, taskId), eq(promoEmailTasks.userId, userId))).returning()
  if (task?.kind === "sign_up" && !task.emailId) {
    await recordProfileEvent(userId, task.profileId, "email_dropped", `The ${EMAIL_PROVIDER_NAMES[task.provider]} sign-up was stopped, and its password was dropped.`, db)
  }
}

/** Drops what nobody finished in 24 hours, its password with it (part 3). */
export async function dropOldTasks(db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<number> {
  const dropped = await db.delete(promoEmailTasks).where(lt(promoEmailTasks.createdAt, new Date(now.getTime() - EMAIL_TASK_LIFE_MS))).returning()
  for (const task of dropped) {
    const name = EMAIL_PROVIDER_NAMES[task.provider]
    if (task.kind === "sign_up" && !task.emailId) {
      await recordProfileEvent(task.userId, task.profileId, "email_dropped", `The ${name} sign-up was not finished in 24 hours, so it and its password were dropped.`, db)
    } else if (task.kind === "password" && task.emailId) {
      await recordEmailEvent(task.userId, task.emailId, "password", "The new password was not saved in 24 hours, so it was dropped. The old one stays.", db, now)
    }
  }
  return dropped.length
}

// --- Type the password, Type the code ---------------------------------------

/** Type the password (part 3). The job carries the task's id, never the password. Returns the answer to wait for. */
export async function typePassword(userId: string, taskId: string, db: CustomShellDb = defaultDb): Promise<string> {
  const task = await ownTask(userId, taskId, db)
  if (!task.passwordEncrypted && !task.emailId) throw new Error(MAKE_WORDS.noPassword)
  const answerId = await askBrowser(userId, {}, db)
  await queueJob(userId, "type_here", { profileId: task.profileId, answerId, taskId }, db)
  return answerId
}

/** Where the newest code for this profile is: a mailbox's, or the number bought for its sign-up. */
export async function newestCode(userId: string, profileId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<{ code: string; at: Date } | null> {
  const since = new Date(now.getTime() - MAIL_CODE_FRESH_MS)
  const emailIds = (await profileMailboxes(userId, profileId, db)).map((email) => email.id)
  const [found] = emailIds.length
    ? await db
        .select({ code: promoMailFindings.codeEncrypted, at: promoMailFindings.receivedAt })
        .from(promoMailFindings)
        .where(and(inArray(promoMailFindings.emailId, emailIds), eq(promoMailFindings.kind, "code"), gt(promoMailFindings.receivedAt, since), sql`${promoMailFindings.codeEncrypted} <> ''`))
        .orderBy(sql`${promoMailFindings.receivedAt} DESC`)
        .limit(1)
    : []
  const [texted] = await db
    .select({ code: promoPhoneNumbers.lastCode, at: promoPhoneNumbers.lastCodeAt })
    .from(promoEmailTasks)
    .innerJoin(promoPhoneNumbers, eq(promoPhoneNumbers.id, promoEmailTasks.numberId))
    .where(and(eq(promoEmailTasks.profileId, profileId), eq(promoEmailTasks.userId, userId), gt(promoPhoneNumbers.lastCodeAt, since)))
    .limit(1)
  const emailed = found ? { code: decryptSecret(found.code), at: found.at } : null
  const byText = texted?.code && texted.at ? { code: texted.code, at: texted.at } : null
  if (emailed && byText) return emailed.at > byText.at ? emailed : byText
  return emailed ?? byText
}

/** Type the code (part 18). The newest one is looked up again when it is typed, so the job never carries it. */
export async function typeCode(userId: string, profileId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<string> {
  await ownProfile(userId, profileId, db)
  if (!(await newestCode(userId, profileId, db, now))) throw new Error(`${MAKE_WORDS.noCode}.`)
  const answerId = await askBrowser(userId, {}, db, now)
  await queueJob(userId, "type_here", { profileId, answerId }, db)
  return answerId
}

/** The mailboxes made on a profile or seen signed in on it (part 8). */
export async function profileMailboxes(userId: string, profileId: string, db: CustomShellDb = defaultDb): Promise<{ id: string; address: string }[]> {
  return db
    .select({ id: promoEmails.id, address: promoEmails.address })
    .from(promoEmails)
    .where(
      and(
        eq(promoEmails.userId, userId),
        sql`(${promoEmails.madeProfileId} = ${profileId} OR EXISTS (SELECT 1 FROM ${promoEmailSignIns} WHERE ${promoEmailSignIns.emailId} = ${promoEmails.id} AND ${promoEmailSignIns.profileId} = ${profileId}))`
      )
    )
    .orderBy(promoEmails.address)
}

// --- The jobs, in the profile's own browser ---------------------------------

const text = (value: unknown) => (typeof value === "string" ? value : "")

/** The `email_page` job: opens the page, and for a sign-up writes down the proxy this browser really goes out through. */
export async function runEmailPage(job: QueuedJob, session: { target: CommandTarget }, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const taskId = text(job.payload.taskId)
  const [task] = taskId ? await db.select().from(promoEmailTasks).where(eq(promoEmailTasks.id, taskId)).limit(1) : []
  // Stopped while the browser was still opening: nothing to open any more.
  if (taskId && !task) return
  if (task?.kind === "sign_up" && !task.proxyName) await keepProxyOf(task, db, now)
  const opened = await browserOpenPage(session.target, text(job.payload.page) as EmailPageName)
  if (task) {
    // The tab stays open either way, so the reason is only a note beside it.
    const error = opened.reason ? "The page was slow to open or did not open. Look at it in the browser, and reload it there." : ""
    await db.update(promoEmailTasks).set({ error, updatedAt: now }).where(eq(promoEmailTasks.id, task.id))
  }
}

/** The session's own proxy, not the one the profile has now: changing it mid-way does not move a browser already open. */
async function keepProxyOf(task: TaskRow, db: CustomShellDb, now: Date): Promise<void> {
  const { liveSessionRow } = await import("@/server/browser/session")
  const live = await liveSessionRow(task.profileId, db)
  const [proxy] = live?.proxyId ? await db.select().from(promoProxies).where(eq(promoProxies.id, live.proxyId)).limit(1) : []
  // Never a sign-up from this computer's own address.
  if (!proxy) throw new Refusal("The open browser has no proxy, so the sign-up page was not opened. Stop the browser and start it again.")
  await db
    .update(promoEmailTasks)
    .set({
      proxyId: proxy.id,
      proxyName: proxyName(proxy),
      proxyIp: (proxy.lastTestResult?.ip ?? "").slice(0, 45),
      proxyCountry: (live?.exitCountry || proxy.lastTestResult?.country || proxy.country || "").toUpperCase().slice(0, 2),
      updatedAt: now,
    })
    .where(eq(promoEmailTasks.id, task.id))
}

/** The `email_look` job: the address of the mailbox just made, or the recovery the provider shows. */
export async function runEmailLook(job: QueuedJob, session: { target: CommandTarget }, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const [task] = await db.select().from(promoEmailTasks).where(eq(promoEmailTasks.id, text(job.payload.taskId))).limit(1)
  if (!task) return
  const name = EMAIL_PROVIDER_NAMES[task.provider]
  const keep = (set: Partial<typeof promoEmailTasks.$inferInsert>) => db.update(promoEmailTasks).set({ ...set, updatedAt: now }).where(eq(promoEmailTasks.id, task.id))
  if (task.kind === "sign_up") {
    const seen = await browserMailAddress(session.target, task.provider)
    const address = seen.account?.trim() ?? ""
    if (!seen.signedIn || !address) {
      await keep({ error: `No ${name} mailbox is signed in here yet. Finish the sign-up in the browser, then click Read the address again.` })
      return
    }
    const [taken] = await db.select({ createdAt: promoEmails.createdAt }).from(promoEmails).where(and(eq(promoEmails.userId, task.userId), eq(promoEmails.mailbox, mailboxOf(address)))).limit(1)
    if (taken && taken.createdAt < task.createdAt) {
      await keep({ error: `This browser is signed in to ${address}, which Content had already. Finish the new sign-up, or sign out of that one here, then click Read the address again.` })
      return
    }
    await keep({ foundAddress: address, state: "found", readAt: now, error: "" })
    return
  }
  if (task.kind !== "recovery" || !task.emailId) return
  const [email] = await db.select({ address: promoEmails.address }).from(promoEmails).where(eq(promoEmails.id, task.emailId)).limit(1)
  const seen = await browserMailRecovery(session.target, { inbox: task.provider, own: email?.address ?? "" })
  if (!seen.signedIn) {
    await keep({ error: `${name} asks to sign in first. Do that in the browser, then click Read them again.` })
  } else if (!seen.email && !seen.phone) {
    await keep({
      error: seen.hidden
        ? `${name} shows only part of them here, so Content did not take them. Type them in the email's ⋮.`
        : `${name}'s page shows no recovery email or phone yet. Set them in the browser, then click Read them again.`,
    })
  } else {
    await keep({ foundAddress: seen.email, foundPhone: seen.phone.slice(0, 40), state: "found", readAt: now, error: "" })
  }
}

/** The `type_here` job. A password goes on its own provider's page only; a code on whatever page the cursor is in. */
export async function runTypeHere(job: QueuedJob, session: { target: CommandTarget }, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const answerId = text(job.payload.answerId)
  const profileId = text(job.payload.profileId)
  const taskId = text(job.payload.taskId)
  // Nobody is waiting any more, so the cursor is somewhere else by now.
  if (!(await whatWasAsked(answerId, db, now))) return
  let typed: Awaited<ReturnType<typeof browserTypeHere>>
  if (taskId) {
    const task = await ownTask(job.userId, taskId, db)
    const password = task.passwordEncrypted ? decryptSecret(task.passwordEncrypted) : task.emailId ? await revealEmailPassword(job.userId, task.emailId, db) : ""
    if (!password) throw new Refusal(MAKE_WORDS.noPassword)
    typed = await browserTypeHere(session.target, { text: password, domains: PASSWORD_DOMAINS[task.provider] })
  } else {
    const code = await newestCode(job.userId, profileId, db, now)
    if (!code) throw new Refusal(`${MAKE_WORDS.noCode}.`)
    typed = await browserTypeHere(session.target, { text: code.code })
  }
  if (!typed.typed) throw new Refusal(typed.reason || "Nothing was typed.")
  await answerPage(answerId, { typed: true }, db)
}
