import { and, asc, desc, eq, gt, gte, inArray, isNotNull, isNull, lt, ne, or, sql } from "drizzle-orm"

import { mailboxOf, webInboxOf, type WebInbox } from "@/lib/account-emails/mailbox"
import {
  CONFIRM_FRESH_MS,
  linkDomainsFor,
  MAIL_CODE_FRESH_MS,
  MAIL_READ_GAP_MS,
  MAIL_RECENT_MS,
  MAIL_ROWS_KEPT,
  readMeaning,
  type MailFindingKind,
  type MailMeaning,
  type MailRow,
} from "@/lib/account-emails/mail"
import { EMAIL_PROVIDER_NAMES } from "@/lib/account-emails/tasks"
import { appName } from "@/lib/bans/options"
import { NOTICE_HEADINGS } from "@/lib/social/notice-words"
import { handleWords } from "@/lib/social/networks"
import { isAwake } from "@/lib/social/waking"
import { decryptSecret, encryptSecret } from "@/server/auth/encryption"
import { uuid } from "@/server/auth/security"
import { stopAccount, stopForBanPage } from "@/server/bans/browser"
import { recordAccountEvent } from "@/server/bans/history"
import { answeredLine, askAboutScreen } from "@/server/bans/phrases"
import { promoAccountEvents } from "@/server/bans/schema"
import {
  browserEnterTextedCode,
  browserMailLink,
  browserMailMessage,
  browserMailRows,
  type CommandTarget,
} from "@/server/browser/command"
import { Refusal } from "@/server/browser/refusal"
import { promoProfiles } from "@/server/browser/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { accountTimeZone, readBehaviour } from "@/server/social/behaviour"
import { readBrowserProgram } from "@/server/social/browser-program"
import { queueJob, type QueuedJob } from "@/server/social/jobs"
import { queueLinkedinCode } from "@/server/social/linkedin/run"
import { ringBell } from "@/server/social/notices"
import { pausedBy } from "@/server/social/pause"
import { promoAccounts, promoJobs } from "@/server/social/schema"

import { answerPage, askBrowser, whatWasAsked } from "./answers"
import { emailById } from "./emails"
import { recordEmailEvent } from "./history"
import { MAKE_WORDS, mailboxPlace, mailboxProfiles, profileMailboxes } from "./make"
import { promoEmails, promoEmailSignIns, promoEmailTasks, promoMailFindings, promoMailRows } from "./schema"

/**
 * Each mailbox, read in its own profile's browser
 * (workspace/docs/mailbox-inbox.md; task
 * workspace/tasks/Emails/02-make-and-manage-emails.md, parts 12 to 23).
 *
 * Content never signs in to a mailbox and never reads one from the server, so
 * the provider only ever sees the profile's own proxy. A read keeps the newest
 * 50 rows and what it found in them: a code, a confirm link, a ban email, the
 * provider's own warning, or a welcome email. No message's full text is kept.
 *
 * Each message is acted on once. A finding is one row per message and kind,
 * and a read that meets it again does nothing.
 */

type EmailRow = typeof promoEmails.$inferSelect
type FindingRow = typeof promoMailFindings.$inferSelect
type AccountRow = typeof promoAccounts.$inferSelect

/** A mailbox with no account on it is read 8:00 to 23:00 on its proxy's clock. */
const NO_ACCOUNT_FROM = 8 * 60
const NO_ACCOUNT_UNTIL = 23 * 60
/** The most mailboxes one round of the upkeep asks for. */
const MOST_READS = 50
/** An automatic read waits this long for a person who is mid-way through a sign-up in the same browser. */
const BUSY_RECHECK_MS = 10 * 60_000
/** A code that has not come yet is looked for again this much later, this many times. */
const CODE_WAIT_MS = 45_000
const CODE_TRIES = 3

/** Why a mailbox job did not work, for the person looking at it. */
export const mailJobWords = (error: unknown) => (error instanceof Refusal ? error.message : "The browser did not answer. Try again in a minute.")

// --- Asking for a read ------------------------------------------------------

/** Asks for a read, unless one is waiting already. Returns whether it asked. */
export async function queueMailRead(
  userId: string,
  emailId: string,
  profileId: string,
  options: { by: "person" | "clock" | "code"; tries?: number; runAfter?: Date | null },
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<boolean> {
  if (await mailReadWaiting(userId, emailId, db)) return false
  await db.update(promoEmails).set({ mailAskedAt: now }).where(eq(promoEmails.id, emailId))
  await queueJob(userId, "mail_read", { profileId, emailId, by: options.by, ...(options.tries ? { tries: options.tries } : {}) }, db, options.runAfter ?? null)
  return true
}

async function mailReadWaiting(userId: string, emailId: string, db: CustomShellDb): Promise<boolean> {
  const [row] = await db
    .select({ id: promoJobs.id })
    .from(promoJobs)
    .where(and(eq(promoJobs.userId, userId), eq(promoJobs.kind, "mail_read"), inArray(promoJobs.status, ["queued", "running"]), sql`${promoJobs.payload}->>'emailId' = ${emailId}`))
    .limit(1)
  return Boolean(row)
}

/** Read now, and opening the inbox (parts 13 and 16). */
export async function readMailboxNow(userId: string, emailId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const { profile } = await mailboxPlace(userId, emailId, undefined, db)
  await queueMailRead(userId, emailId, profile.id, { by: "person" }, db, now)
}

/** Read now on a profile: every mailbox of its own, the newest-mail card's button. */
export async function readProfileMailNow(userId: string, profileId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const mailboxes = (await profileMailboxes(userId, profileId, db)).filter((email) => webInboxOf(email.address))
  if (!mailboxes.length) throw new Error(MAKE_WORDS.noMailboxProfile)
  for (const email of mailboxes) await queueMailRead(userId, email.id, profileId, { by: "person" }, db, now)
}

/**
 * Asks for each mailbox's daily read (part 12), inside the waking hours of an
 * account on it. Left out, as the daily email read leaves them out: a mailbox
 * whose accounts are all retired, stopped or paused, one marked disabled, and
 * one seen in no profile.
 */
export async function queueDailyMailReads(db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<number> {
  const due = new Date(now.getTime() - MAIL_READ_GAP_MS)
  const emails = await db
    .select()
    .from(promoEmails)
    .where(
      and(
        isNull(promoEmails.disabledAt),
        or(isNull(promoEmails.mailAskedAt), lt(promoEmails.mailAskedAt, due)),
        sql`(${promoEmails.madeProfileId} IS NOT NULL OR EXISTS (SELECT 1 FROM ${promoEmailSignIns} WHERE ${promoEmailSignIns.emailId} = ${promoEmails.id}))`,
        // A profile somebody is signing up in is left alone.
        sql`NOT EXISTS (SELECT 1 FROM ${promoEmailTasks} WHERE ${promoEmailTasks.profileId} = ${promoEmails.madeProfileId})`
      )
    )
    .orderBy(asc(promoEmails.mailAskedAt))
  let queued = 0
  for (const email of emails) {
    // Counted here, not in the query: fifty that cannot be read now would keep the rest waiting for good.
    if (queued >= MOST_READS) break
    if (!webInboxOf(email.address)) continue
    const [profile] = await mailboxProfiles(email.userId, email.id, db)
    if (!profile || !(await awakeForMail(email, profile.id, db, now))) continue
    if (await queueMailRead(email.userId, email.id, profile.id, { by: "clock" }, db, now)) queued += 1
  }
  return queued
}

async function awakeForMail(email: EmailRow, profileId: string, db: CustomShellDb, now: Date): Promise<boolean> {
  const accounts = await db.select().from(promoAccounts).where(and(eq(promoAccounts.emailId, email.id), eq(promoAccounts.userId, email.userId)))
  if (!accounts.length) return isAwake(now, await accountTimeZone({ profileId, phoneId: null }, db), NO_ACCOUNT_FROM, NO_ACCOUNT_UNTIL)
  const behaviour = await readBehaviour(email.userId, db)
  for (const account of accounts) {
    if (account.retiredAt || account.banScreenAt || (await pausedBy(email.userId, account, db))) continue
    if (isAwake(now, await accountTimeZone(account, db), behaviour.wakeFromMinute, behaviour.wakeUntilMinute)) return true
  }
  return false
}

/** Reads an account's mailbox shortly after its network said it emailed a code (part 17). Does nothing for a mailbox Content cannot read. */
export async function queueCodeRead(userId: string, accountId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const [row] = await db
    .select({ emailId: promoEmails.id, address: promoEmails.address, profileId: promoAccounts.profileId })
    .from(promoAccounts)
    .innerJoin(promoEmails, eq(promoEmails.id, promoAccounts.emailId))
    .where(and(eq(promoAccounts.id, accountId), eq(promoAccounts.userId, userId)))
    .limit(1)
  if (!row?.profileId || !webInboxOf(row.address)) return
  // Only in the account's own profile, and only when the mailbox is known there: no mailbox is opened somewhere new.
  if (!(await mailboxProfiles(userId, row.emailId, db)).some((profile) => profile.id === row.profileId)) return
  await queueMailRead(userId, row.emailId, row.profileId, { by: "code", tries: CODE_TRIES, runAfter: new Date(now.getTime() + 30_000) }, db, now)
}

// --- The read ---------------------------------------------------------------

const text = (value: unknown) => (typeof value === "string" ? value : "")

type Look = { checked: boolean; signedIn: boolean; account: string | null }

/**
 * Whether the mailbox that answered is the one asked for, or a sentence
 * saying why not. Another mailbox signed in there would otherwise be read as
 * this one, and its ban emails would stop this one's accounts.
 */
async function rightMailbox(email: EmailRow, profile: { id: string; name: string }, look: Look, db: CustomShellDb, now: Date): Promise<string | null> {
  const name = EMAIL_PROVIDER_NAMES[webInboxOf(email.address) ?? "gmail"]
  if (!look.checked) return `${name} did not open in the browser profile ${profile.name}. Open the mailbox there and look at it.`
  const seen = { signedIn: look.signedIn, seenAt: now }
  const known = and(eq(promoEmailSignIns.emailId, email.id), eq(promoEmailSignIns.profileId, profile.id))
  if (!look.signedIn) {
    await db.update(promoEmailSignIns).set(seen).where(known)
    return `The mailbox is signed out in the browser profile ${profile.name}. Click Open mailbox, sign in to it there, and Content reads it from then on.`
  }
  if (look.account && mailboxOf(look.account) !== email.mailbox) {
    await db.update(promoEmailSignIns).set({ ...seen, signedIn: false }).where(known)
    return `The browser profile ${profile.name} is signed in to ${look.account}, not to this mailbox, so nothing was read.`
  }
  // A page that never says whose it is counts only where this mailbox was seen before.
  if (!look.account && !(await db.select({ id: promoEmailSignIns.id }).from(promoEmailSignIns).where(known).limit(1)).length) {
    return `Content could not see whose mailbox is open in the browser profile ${profile.name}, so nothing was read.`
  }
  await db
    .insert(promoEmailSignIns)
    .values({ id: uuid(), userId: email.userId, emailId: email.id, profileId: profile.id, ...seen })
    .onConflictDoUpdate({ target: [promoEmailSignIns.emailId, promoEmailSignIns.profileId], set: seen })
  return null
}

async function jobPlace(job: QueuedJob, db: CustomShellDb) {
  const [email] = await db.select().from(promoEmails).where(and(eq(promoEmails.id, text(job.payload.emailId)), eq(promoEmails.userId, job.userId))).limit(1)
  const [profile] = await db
    .select({ id: promoProfiles.id, name: promoProfiles.name })
    .from(promoProfiles)
    .where(and(eq(promoProfiles.id, text(job.payload.profileId)), eq(promoProfiles.userId, job.userId)))
    .limit(1)
  const inbox = email ? webInboxOf(email.address) : null
  if (!email || !profile || !inbox) throw new Refusal("That email or its browser profile is not there any more.")
  return { email, profile, inbox }
}

/** When an automatic read should wait for a person using the same browser, or null to go ahead. */
export async function mailReadWaits(job: QueuedJob, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<Date | null> {
  if (job.kind !== "mail_read" || job.payload.by !== "clock") return null
  const [busy] = await db
    .select({ id: promoEmailTasks.id })
    .from(promoEmailTasks)
    .where(eq(promoEmailTasks.profileId, text(job.payload.profileId)))
    .limit(1)
  return busy ? new Date(now.getTime() + BUSY_RECHECK_MS) : null
}

/** The `mail_read` job. A read that did not work is said on the email and rings nothing. */
export async function runMailRead(job: QueuedJob, session: { target: CommandTarget }, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const { email, profile, inbox } = await jobPlace(job, db)
  const reading = await browserMailRows(session.target, { inbox })
  const wrong = await rightMailbox(email, profile, reading, db, now)
  if (wrong) {
    await failMailRead(email.id, wrong, db)
    return
  }
  // Looks again while a code is awaited, however this look went.
  const tries = Number(job.payload.tries ?? 0)
  const lookAgain = async () => {
    if (tries > 1) await queueJob(job.userId, "mail_read", { ...job.payload, tries: tries - 1 }, db, new Date(now.getTime() + CODE_WAIT_MS))
  }
  const rows = keptRows(reading.rows)
  const unread = await notMadeOut(email, profile.name, reading.drawn, rows, db)
  if (unread) {
    await failMailRead(email.id, unread, db)
    await lookAgain()
    return
  }
  await db.transaction(async (tx) => {
    await tx.delete(promoMailRows).where(eq(promoMailRows.emailId, email.id))
    if (rows.length) {
      await tx.insert(promoMailRows).values(rows.map(({ key, ...row }, position) => ({ id: uuid(), userId: email.userId, emailId: email.id, messageKey: key, position, ...row })))
    }
    await tx.update(promoEmails).set({
      mailReadAt: now,
      // Nothing is acted on without a time: an old code or ban email would pass for a new one.
      mailError: rows.length && rows.every((row) => !row.receivedAt) ? "Content could not read when these emails came, so it looked for no codes, links or bans in them." : "",
    }).where(eq(promoEmails.id, email.id))
  })
  const body = async (key: string) => (await browserMailMessage(session.target, { inbox, key })).message?.text ?? ""
  const { codes } = await actOnMail(email, profile.id, rows, body, db, now)
  if (!codes) await lookAgain()
}

/**
 * Why a read that found nothing is not an empty mailbox, or null. Saying
 * "empty" would throw away the last rows over a page that changed.
 */
async function notMadeOut(email: EmailRow, profile: string, drawn: boolean, rows: readonly MailRow[], db: CustomShellDb): Promise<string | null> {
  if (rows.length) return null
  const [last] = await db.select({ id: promoMailRows.id }).from(promoMailRows).where(eq(promoMailRows.emailId, email.id)).limit(1)
  if (drawn && !last) return null
  return `Content could not make out any messages in the mailbox open in the browser profile ${profile}. The last ones read stay here. Click Open mailbox to look at it.`
}

export async function failMailRead(emailId: string, words: string, db: CustomShellDb = defaultDb): Promise<void> {
  await db.update(promoEmails).set({ mailError: words.slice(0, 500) }).where(eq(promoEmails.id, emailId))
}

/** The rows as they are kept: cut to their columns, each message once. */
function keptRows(rows: Array<Omit<MailRow, "receivedAt"> & { receivedAt: string | null }>): MailRow[] {
  const seen = new Set<string>()
  const kept: MailRow[] = []
  for (const row of rows) {
    const key = row.key.slice(0, 300)
    if (!key || seen.has(key) || kept.length >= MAIL_ROWS_KEPT) continue
    seen.add(key)
    const at = row.receivedAt ? new Date(row.receivedAt) : null
    kept.push({
      key,
      senderName: row.senderName.slice(0, 200),
      senderAddress: row.senderAddress.slice(0, 254),
      subject: row.subject.slice(0, 500),
      preview: row.preview.slice(0, 500),
      unread: row.unread,
      receivedAt: at && !Number.isNaN(at.getTime()) ? at : null,
    })
  }
  return kept
}

// --- What a read does about what it found -----------------------------------

/** How long after it came each kind still counts. A welcome email counts however old it is. */
const COUNTS_FOR: Record<Exclude<MailFindingKind, "welcome">, number> = {
  code: 24 * 3_600_000,
  confirm: MAIL_RECENT_MS,
  ban: MAIL_RECENT_MS,
  warning: MAIL_RECENT_MS,
}

/** Reads each row's meaning, keeps what is new and acts on it. `body` opens one message, and only for a new code its row does not show. */
export async function actOnMail(
  email: EmailRow,
  profileId: string,
  rows: readonly MailRow[],
  body: (key: string) => Promise<string>,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<{ codes: number }> {
  const inbox = webInboxOf(email.address)
  if (!inbox) return { codes: 0 }
  const accounts = await accountsOn(email, db)
  let codes = 0
  let warned: { at: Date; words: string } | null = null
  // Oldest first, so the newest of two codes is the one left on top.
  for (const row of [...rows].reverse()) {
    if (!row.receivedAt) continue
    const age = now.getTime() - row.receivedAt.getTime()
    let meaning = readMeaning(row, inbox)
    if (!meaning || (meaning.kind !== "welcome" && age > COUNTS_FOR[meaning.kind])) continue
    if (await alreadyKept(email.id, row, meaning.kind, db)) continue
    const fresh = meaning.kind === "code" && age <= MAIL_CODE_FRESH_MS
    if (fresh && !meaning.code) {
      meaning = readMeaning(row, inbox, await body(row.key).catch(() => "")) ?? meaning
      // Not read this time. It is left for the next read while it can still be used.
      if (!meaning.code) continue
    }
    const finding = await keepFinding(email, row, meaning, fresh, db, now)
    if (!finding) continue
    if (finding.kind === "code" && fresh) {
      codes += 1
      await handOverCode(email, finding, meaning.code, accounts, db, now)
    }
    if (finding.kind === "ban") await askAboutBanEmail(email, finding, accounts, db, now)
    if (finding.kind === "warning" && (!warned || finding.receivedAt > warned.at)) warned = { at: finding.receivedAt, words: finding.words }
  }
  if (warned) await warnAboutMailbox(email, inbox, warned, accounts, db, now)
  await openWaitingLinks(email.userId, email.id, profileId, db, now)
  return { codes }
}

/** The email's accounts in browser profiles. Instagram's and TikTok's on phones wait for Tyler's decision, so nothing is done to them. */
async function accountsOn(email: EmailRow, db: CustomShellDb): Promise<AccountRow[]> {
  return db
    .select()
    .from(promoAccounts)
    .where(and(eq(promoAccounts.emailId, email.id), eq(promoAccounts.userId, email.userId), isNull(promoAccounts.retiredAt), isNotNull(promoAccounts.profileId)))
    .orderBy(desc(promoAccounts.createdAt))
}

/** The same message under another key counts as the same: Gmail's key changes when a conversation grows. */
async function alreadyKept(emailId: string, row: MailRow, kind: MailFindingKind, db: CustomShellDb): Promise<boolean> {
  const [kept] = await db
    .select({ id: promoMailFindings.id })
    .from(promoMailFindings)
    .where(
      and(
        eq(promoMailFindings.emailId, emailId),
        eq(promoMailFindings.kind, kind),
        or(
          eq(promoMailFindings.messageKey, row.key),
          and(eq(promoMailFindings.subject, row.subject), eq(promoMailFindings.senderAddress, row.senderAddress), eq(promoMailFindings.receivedAt, row.receivedAt ?? new Date(0)))
        )
      )
    )
    .limit(1)
  return Boolean(kept)
}

async function keepFinding(email: EmailRow, row: MailRow, meaning: MailMeaning, fresh: boolean, db: CustomShellDb, now: Date): Promise<FindingRow | null> {
  const [finding] = await db
    .insert(promoMailFindings)
    .values({
      id: uuid(),
      userId: email.userId,
      emailId: email.id,
      messageKey: row.key,
      kind: meaning.kind,
      network: meaning.network,
      state: "waiting",
      senderAddress: row.senderAddress,
      subject: row.subject,
      words: meaning.words,
      codeEncrypted: fresh && meaning.code ? encryptSecret(meaning.code) : "",
      receivedAt: row.receivedAt ?? now,
      createdAt: now,
    })
    .onConflictDoNothing()
    .returning()
  return finding ?? null
}

const whoIs = (account: { platform: string; handle: string }) =>
  account.handle ? `${handleWords(account.platform, account.handle)} on ${appName(account.platform)}` : `a new ${appName(account.platform)} account`

const emailHref = (emailId: string) => `/admin/anti-detect?section=emails&open=${encodeURIComponent(emailId)}`

/**
 * A new code (part 17), done with as a texted one is: on the account, on the
 * bell, and typed for you where a page is waiting for it. Nothing waits
 * during a sign-up, so there it is only shown and rung.
 */
async function handOverCode(email: EmailRow, finding: FindingRow, code: string, accounts: AccountRow[], db: CustomShellDb, now: Date): Promise<void> {
  const mine = accounts.filter((account) => account.platform === finding.network)
  const asked = mine.find((account) => account.linkedinCodeAskedAt || waitsForCode(account))
  const account = asked ?? mine[0]
  if (account) await db.update(promoMailFindings).set({ accountId: account.id }).where(eq(promoMailFindings.id, finding.id))
  await ringBell(
    email.userId,
    {
      kind: "emailed_code",
      // One notice per message, so a second code never takes the first one's place.
      targetId: finding.id,
      message: `${NOTICE_HEADINGS.emailed_code} ${account ? whoIs(account) : `${appName(finding.network)}, to ${email.address}`}: ${code}`,
      detail: `Emailed to ${email.address}. It can be typed for 15 minutes.`,
      href: account ? `/admin/projects?section=accounts&open=${encodeURIComponent(account.id)}` : emailHref(email.id),
    },
    db,
    now
  )
  if (!asked?.profileId) return
  if (asked.platform === "linkedin" && asked.linkedinCodeAskedAt) {
    // LinkedIn's own code job, and its own refusal when one is on its way already.
    await queueLinkedinCode(email.userId, asked.id, code, db, now).catch((error: unknown) => {
      if (!(error instanceof Refusal)) throw error
    })
    return
  }
  await queueJob(email.userId, "texted_code", { accountId: asked.id, profileId: asked.profileId, findingId: finding.id }, db)
}

/** Whether the page that stopped an account was one asking for a code. */
function waitsForCode(account: Pick<AccountRow, "blocked" | "blockedReason">): boolean {
  return account.blocked && /\b(code|confirm|verify|verification)\b/i.test(account.blockedReason)
}

/** Types an emailed code into the page asking for it, for the `texted_code` job. */
export async function typeEmailedCode(findingId: string, target: CommandTarget, now: Date = new Date(), db: CustomShellDb = defaultDb): Promise<void> {
  const [finding] = await db.select().from(promoMailFindings).where(eq(promoMailFindings.id, findingId)).limit(1)
  if (!finding?.codeEncrypted || now.getTime() - finding.receivedAt.getTime() > MAIL_CODE_FRESH_MS) {
    throw new Refusal("The emailed code is more than 15 minutes old, so it was not typed.")
  }
  const result = await browserEnterTextedCode(target, decryptSecret(finding.codeEncrypted))
  if (!result.typed) throw new Refusal(`${result.reason || "No page in this browser is asking for a code."} Type it by hand: it is under Emailed code on the account.`)
  await db.update(promoMailFindings).set({ state: "done" }).where(eq(promoMailFindings.id, finding.id))
}

/**
 * A ban email (part 20; Tyler, 22 Dec 2026: "Ask first"): the account stops,
 * and Waiting on you asks "Is it a ban?". No ban is written before the
 * answer. A line answered before is not asked again: harmless stops nothing,
 * and a ban is recorded as one.
 */
async function askAboutBanEmail(email: EmailRow, finding: FindingRow, accounts: AccountRow[], db: CustomShellDb, now: Date): Promise<void> {
  // An email from before the account was in Content, or before a person let it run again, is about something settled.
  const before = accounts.filter((account) => account.platform === finding.network && account.createdAt < finding.receivedAt)
  const named = before.filter((account) => account.handle && finding.words.toLowerCase().includes(account.handle.toLowerCase().replace(/^(u\/|@)/, "")))
  const line = `Email: ${finding.words}`.slice(0, 500)
  const answered = await answeredLine(email.userId, finding.network, line, db)
  if (answered === "harmless") return
  for (const account of named.length ? named : before) {
    const [letRun] = await db
      .select({ id: promoAccountEvents.id })
      .from(promoAccountEvents)
      .where(and(eq(promoAccountEvents.accountId, account.id), eq(promoAccountEvents.kind, "let_run"), gt(promoAccountEvents.createdAt, finding.receivedAt)))
      .limit(1)
    if (letRun) continue
    await db.update(promoMailFindings).set({ accountId: account.id }).where(eq(promoMailFindings.id, finding.id))
    if (answered === "ban") {
      await stopForBanPage(account, line, db, now)
      continue
    }
    if (!(await stopAccount(account, line, "a ban email", db, now))) continue
    await askAboutScreen(
      email.userId,
      { accountId: account.id, app: account.platform, line, words: [finding.subject, finding.words].filter((part, index, all) => part && all.indexOf(part) === index).join("\n"), phoneId: null, actionId: null, source: "email", emailId: email.id },
      db,
      now
    )
    await ringBell(
      email.userId,
      {
        kind: "ban_email",
        targetId: account.id,
        message: `${NOTICE_HEADINGS.ban_email} ${appName(account.platform)} emailed about ${whoIs(account)}`,
        detail: `${email.address} got: "${finding.words}". Content stopped the account. Answer It's a ban or Not a ban in Waiting on you, on the Anti Detect dashboard's Overview.`,
        href: "/admin/anti-detect?section=overview",
      },
      db,
      now
    )
  }
}

/** Google's or Microsoft's own warning (part 21; Tyler: "At risk + bell"): At risk for 7 days, one bell, and nothing stops. */
async function warnAboutMailbox(email: EmailRow, inbox: WebInbox, warned: { at: Date; words: string }, accounts: AccountRow[], db: CustomShellDb, now: Date): Promise<void> {
  const from = inbox === "gmail" ? "Google" : "Microsoft"
  if (!email.warnedAt || email.warnedAt < warned.at) await db.update(promoEmails).set({ warnedAt: warned.at, updatedAt: now }).where(eq(promoEmails.id, email.id))
  await recordEmailEvent(email.userId, email.id, "warning", `${from} warned: "${warned.words}"`, db, now)
  for (const account of accounts) {
    await recordAccountEvent(email.userId, account.id, "mailbox_warning", `${from} warned its mailbox ${email.address}: "${warned.words}"`, db, now)
  }
  await ringBell(
    email.userId,
    {
      kind: "mailbox_warning",
      targetId: email.id,
      message: `${NOTICE_HEADINGS.mailbox_warning} ${from} wrote to ${email.address}`,
      detail: `"${warned.words}" The email and its accounts read At risk for 7 days. Nothing was stopped.`,
      href: emailHref(email.id),
    },
    db,
    now
  )
}

// --- Confirm links ----------------------------------------------------------

/**
 * Opens the confirm links that may open by themselves (part 19; Tyler: "Known
 * networks only"): from a network the email has an account on, and at most a
 * day old. Run after each read and when an account is put on the email, since
 * the account is often added after its confirm email came.
 */
export async function openWaitingLinks(userId: string, emailId: string, profileId: string | null, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<number> {
  const waiting = await db
    .select()
    .from(promoMailFindings)
    .where(
      and(
        eq(promoMailFindings.userId, userId),
        eq(promoMailFindings.emailId, emailId),
        eq(promoMailFindings.kind, "confirm"),
        eq(promoMailFindings.state, "waiting"),
        eq(promoMailFindings.error, ""),
        ne(promoMailFindings.network, ""),
        gte(promoMailFindings.receivedAt, new Date(now.getTime() - CONFIRM_FRESH_MS)),
        sql`EXISTS (SELECT 1 FROM ${promoAccounts} WHERE ${promoAccounts.emailId} = ${promoMailFindings.emailId} AND ${promoAccounts.platform} = ${promoMailFindings.network} AND ${promoAccounts.retiredAt} IS NULL AND ${promoAccounts.profileId} IS NOT NULL)`
      )
    )
  if (!waiting.length) return 0
  const place = profileId ?? (await mailboxProfiles(userId, emailId, db))[0]?.id
  if (!place) return 0
  for (const finding of waiting) await queueLink(finding, place, db)
  return waiting.length
}

async function queueLink(finding: FindingRow, profileId: string, db: CustomShellDb): Promise<void> {
  // Together, so `freeStuckLinks` never sees one marked as opening before its job is there.
  await db.transaction(async (tx) => {
    const [taken] = await tx
      .update(promoMailFindings)
      .set({ state: "opening", error: "" })
      .where(and(eq(promoMailFindings.id, finding.id), eq(promoMailFindings.state, "waiting")))
      .returning({ id: promoMailFindings.id })
    if (taken) await queueJob(finding.userId, "mail_link", { profileId, emailId: finding.emailId, findingId: finding.id }, tx)
  })
}

/** Open, on a link that waited. */
export async function openLink(userId: string, findingId: string, db: CustomShellDb = defaultDb): Promise<void> {
  const [finding] = await db
    .select()
    .from(promoMailFindings)
    .where(and(eq(promoMailFindings.id, findingId), eq(promoMailFindings.userId, userId), eq(promoMailFindings.kind, "confirm")))
    .limit(1)
  if (!finding) throw new Error("That link is not there any more. Refresh the page.")
  const { profile } = await mailboxPlace(userId, finding.emailId, undefined, db)
  await queueLink(finding, profile.id, db)
}

/** The `mail_link` job. The browser finds the link in the message itself, and refuses one off the sender's own site. */
export async function runMailLink(job: QueuedJob, session: { target: CommandTarget }, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const { email, profile, inbox } = await jobPlace(job, db)
  const [finding] = await db.select().from(promoMailFindings).where(and(eq(promoMailFindings.id, text(job.payload.findingId)), eq(promoMailFindings.emailId, email.id))).limit(1)
  if (!finding || finding.state !== "opening") return
  const domains = linkDomainsFor(finding.network, finding.senderAddress)
  const answer = await browserMailLink(session.target, { inbox, key: finding.messageKey, domains, mailbox: email.address })
  const wrong = await rightMailbox(email, profile, answer, db, now)
  if (wrong || !answer.opened) {
    await failLink(finding.id, wrong ?? (answer.reason || "The link did not open."), db)
    return
  }
  await db.update(promoMailFindings).set({ state: "done", error: "" }).where(eq(promoMailFindings.id, finding.id))
  const from = finding.network ? appName(finding.network) : finding.senderAddress
  await recordEmailEvent(email.userId, email.id, "mail", `Opened the confirm link from ${from}, in the browser profile ${profile.name}.`, db, now)
  for (const account of (await accountsOn(email, db)).filter((one) => one.platform === finding.network)) {
    await recordAccountEvent(email.userId, account.id, "email_confirmed", `Opened ${from}'s confirm link in ${email.address}.`, db, now)
  }
}

export async function failLink(findingId: string, words: string, db: CustomShellDb = defaultDb): Promise<void> {
  await db.update(promoMailFindings).set({ state: "waiting", error: words.slice(0, 500) }).where(eq(promoMailFindings.id, findingId))
}

// --- An open message, and a search ------------------------------------------

/** Opens one message in the inbox (part 13). Returns the answer to wait for; the job never names more than ids. */
export async function askForMessage(userId: string, emailId: string, input: { key: string; query: string }, db: CustomShellDb = defaultDb): Promise<string> {
  const { profile } = await mailboxPlace(userId, emailId, undefined, db)
  const answerId = await askBrowser(userId, input, db)
  await queueJob(userId, "mail_message", { profileId: profile.id, emailId, answerId }, db)
  return answerId
}

/** Runs the provider's own search (part 14). Nothing it finds is saved. */
export async function askForSearch(userId: string, emailId: string, query: string, db: CustomShellDb = defaultDb): Promise<string> {
  const { profile } = await mailboxPlace(userId, emailId, undefined, db)
  const answerId = await askBrowser(userId, { query }, db)
  await queueJob(userId, "mail_search", { profileId: profile.id, emailId, answerId }, db)
  return answerId
}

export type OpenMessage = { senderName: string; senderAddress: string; subject: string; text: string; links: number }

/** The `mail_message` and `mail_search` jobs. Nobody waiting any more means nothing is opened. */
export async function runMailAnswer(job: QueuedJob, session: { target: CommandTarget }, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const answerId = text(job.payload.answerId)
  const asked = await whatWasAsked(answerId, db, now)
  if (!asked) return
  const { email, profile, inbox } = await jobPlace(job, db)
  const query = text(asked.query)
  if (job.kind === "mail_search") {
    const found = await browserMailRows(session.target, { inbox, query })
    const wrong = await rightMailbox(email, profile, found, db, now)
    if (wrong) throw new Refusal(wrong)
    await answerPage(answerId, { rows: keptRows(found.rows) }, db)
    return
  }
  const key = text(asked.key)
  const opened = await browserMailMessage(session.target, { inbox, key, ...(query ? { query } : {}) })
  const wrong = await rightMailbox(email, profile, opened, db, now)
  if (wrong) throw new Refusal(wrong)
  if (!opened.message) throw new Refusal("That message is not in the mailbox any more. Click Read now.")
  // Opening it marks it read at the provider, so the list says so too.
  await db.update(promoMailRows).set({ unread: false }).where(and(eq(promoMailRows.emailId, email.id), eq(promoMailRows.messageKey, key)))
  await answerPage(answerId, opened.message satisfies OpenMessage, db)
}

// --- What the screens read --------------------------------------------------

export type InboxRow = MailRow & { emailId: string }

export type MailboxInbox = {
  id: string
  address: string
  inbox: WebInbox | null
  /** The profile it is read in, or null when it is in none. */
  profile: { id: string; name: string } | null
  readAt: Date | null
  error: string
  reading: boolean
  /** False when no browser program is running, so a read waits. */
  programRunning: boolean
  rows: InboxRow[]
}

export async function mailboxInbox(userId: string, emailId: string, db: CustomShellDb = defaultDb): Promise<MailboxInbox> {
  const email = await emailById(userId, emailId, db)
  const [rows, profiles, reading, program] = await Promise.all([
    db.select().from(promoMailRows).where(eq(promoMailRows.emailId, emailId)).orderBy(asc(promoMailRows.position)),
    mailboxProfiles(userId, emailId, db),
    mailReadWaiting(userId, emailId, db),
    readBrowserProgram(db),
  ])
  return { id: email.id, address: email.address, inbox: webInboxOf(email.address), profile: profiles[0] ?? null, readAt: email.mailReadAt, error: email.mailError, reading, programRunning: program.running, rows: rows.map(rowView) }
}

const rowView = (row: typeof promoMailRows.$inferSelect): InboxRow => ({
  emailId: row.emailId,
  key: row.messageKey,
  senderName: row.senderName,
  senderAddress: row.senderAddress,
  subject: row.subject,
  preview: row.preview,
  unread: row.unread,
  receivedAt: row.receivedAt,
})

export type ProfileMail = { mailboxes: number; rows: InboxRow[]; readAt: Date | null; reading: boolean; error: string }

/** The three newest messages across a profile's mailboxes (part 16). */
export async function newestMail(userId: string, profileId: string, db: CustomShellDb = defaultDb): Promise<ProfileMail> {
  const ids = (await profileMailboxes(userId, profileId, db)).filter((email) => webInboxOf(email.address)).map((email) => email.id)
  if (!ids.length) return { mailboxes: 0, rows: [], readAt: null, reading: false, error: "" }
  const [rows, emails, waiting] = await Promise.all([
    db.select().from(promoMailRows).where(inArray(promoMailRows.emailId, ids)).orderBy(sql`${promoMailRows.receivedAt} DESC NULLS LAST`, asc(promoMailRows.position)).limit(3),
    db.select({ readAt: promoEmails.mailReadAt, error: promoEmails.mailError }).from(promoEmails).where(inArray(promoEmails.id, ids)),
    Promise.all(ids.map((id) => mailReadWaiting(userId, id, db))),
  ])
  const read = emails.flatMap((email) => (email.readAt ? [email.readAt.getTime()] : []))
  return {
    mailboxes: ids.length,
    rows: rows.map(rowView),
    readAt: read.length ? new Date(Math.max(...read)) : null,
    reading: waiting.some(Boolean),
    error: emails.find((email) => email.error)?.error ?? "",
  }
}

/** The newest emailed code for an account, for its Emailed code card (part 17), or null once it is too old to use. */
export async function accountEmailedCode(userId: string, accountId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<{ code: string; at: Date; address: string } | null> {
  const [found] = await db
    .select({ code: promoMailFindings.codeEncrypted, at: promoMailFindings.receivedAt, address: promoEmails.address })
    .from(promoMailFindings)
    .innerJoin(promoEmails, eq(promoEmails.id, promoMailFindings.emailId))
    .innerJoin(promoAccounts, and(eq(promoAccounts.emailId, promoMailFindings.emailId), eq(promoAccounts.platform, promoMailFindings.network)))
    .where(
      and(
        eq(promoAccounts.id, accountId),
        eq(promoAccounts.userId, userId),
        eq(promoMailFindings.kind, "code"),
        ne(promoMailFindings.codeEncrypted, ""),
        gt(promoMailFindings.receivedAt, new Date(now.getTime() - MAIL_CODE_FRESH_MS)),
        // Two accounts of one network on one email: a code goes to the one it was found for.
        or(isNull(promoMailFindings.accountId), eq(promoMailFindings.accountId, accountId))
      )
    )
    .orderBy(desc(promoMailFindings.receivedAt))
    .limit(1)
  return found ? { ...found, code: decryptSecret(found.code) } : null
}

export type MailWaitingRow = { id: string; address: string; kind: "code" | "ban" | "warning"; network: string; words: string; at: Date }

/** Mail waiting (part 23): each mailbox with a code, a ban email or a warning in the last day, its newest one, newest first. */
export async function mailWaiting(userId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<MailWaitingRow[]> {
  const found = await db
    .select({ id: promoMailFindings.emailId, address: promoEmails.address, kind: promoMailFindings.kind, network: promoMailFindings.network, words: promoMailFindings.words, at: promoMailFindings.receivedAt })
    .from(promoMailFindings)
    .innerJoin(promoEmails, eq(promoEmails.id, promoMailFindings.emailId))
    .where(and(eq(promoMailFindings.userId, userId), inArray(promoMailFindings.kind, ["code", "ban", "warning"]), gt(promoMailFindings.receivedAt, new Date(now.getTime() - 24 * 3_600_000))))
    .orderBy(desc(promoMailFindings.receivedAt))
    .limit(200)
  const seen = new Set<string>()
  return found.filter((row): row is MailWaitingRow => !seen.has(row.id) && Boolean(seen.add(row.id)))
}

// --- Upkeep, and the jobs' failures -----------------------------------------

/** Offers Open again on a link whose job is gone: taken off the queue on the Jobs page, or dropped after its browser died three times. */
export async function freeStuckLinks(db: CustomShellDb = defaultDb): Promise<void> {
  await db
    .update(promoMailFindings)
    .set({ state: "waiting", error: "The link was not opened, because its job stopped first." })
    .where(
      and(
        eq(promoMailFindings.state, "opening"),
        sql`NOT EXISTS (SELECT 1 FROM ${promoJobs} WHERE ${promoJobs.kind} = 'mail_link' AND ${promoJobs.status} IN ('queued', 'running') AND ${promoJobs.payload}->>'findingId' = ${promoMailFindings.id})`
      )
    )
}

/** Wipes each code once it is too old to type. The finding stays, so the message is not read as new again. */
export async function wipeOldCodes(db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  await db
    .update(promoMailFindings)
    .set({ codeEncrypted: "" })
    .where(and(ne(promoMailFindings.codeEncrypted, ""), lt(promoMailFindings.receivedAt, new Date(now.getTime() - MAIL_CODE_FRESH_MS))))
}
