import { and, eq, inArray, ne, sql } from "drizzle-orm"

import {
  countryName,
  domainOf,
  EMAIL_MAX_LENGTH,
  isEmailAddress,
  isOwnDomain,
  mailboxOf,
  phoneDigits,
  YOUNG_EMAIL_MS,
} from "@/lib/account-emails/mailbox"
import { appName } from "@/lib/bans/options"
import { handleWords } from "@/lib/social/networks"
import { decryptSecret, encryptSecret } from "@/server/auth/encryption"
import { uuid } from "@/server/auth/security"
import { recordAccountEvent } from "@/server/bans/history"
import { emailBanCounts } from "@/server/bans/rules"
import { promoProfiles, promoProxies } from "@/server/browser/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { promoPhones } from "@/server/phones/schema"
import { refuseMixedEmail } from "@/server/social/apart"
import { promoAccounts } from "@/server/social/schema"
import { readSecret, totpCode } from "@/server/social/two-factor"

import { recordEmailEvent } from "./history"
import { promoEmailFolders, promoEmailLabels, promoEmails, promoEmailSignIns } from "./schema"

/**
 * The emails accounts sign up with (workspace/tasks/Emails/01-emails-dashboard.md),
 * written here and read by the Emails section of the Anti Detect dashboard
 * (`page.ts`). One row per real mailbox; an account points at its email, and
 * each ban copies the email it happened on (`src/server/bans/record.ts`), so
 * changing an account's email later never moves a ban.
 *
 * The rules a new account meets on an email, each refused on the server:
 *
 * - an email that lost an account of an app to a counted ban takes no new
 *   account of that app (part 3; Tyler, 29 Nov 2026: "After one ban");
 * - a mailbox marked disabled takes no new account at all (part 6);
 * - one email never holds both an important account and a throwaway (part 5).
 *
 * And the ones that only warn: a young email (part 15), one linked to a banned
 * email through its recovery email or phone (part 7, "Warn only"), an address
 * on a domain of your own that has a ban (part 13, "Warn only"), and an
 * account going out from a country other than its email's (part 17).
 */

const EMAIL_WORDS = {
  notAnEmail: "That is not an email address. Type it as name@example.com.",
  gone: "That email is not there any more. Refresh the list.",
  taken: "That email is already saved. Pick it from the list instead.",
  disabled: (address: string) =>
    `The mailbox ${address} was marked disabled. Use another email, or mark it working again on the Anti Detect dashboard's Emails.`,
  banned: (app: string) => `This email was used by a banned ${appName(app)} account. Use another email for ${appName(app)}.`,
} as const

type EmailRow = typeof promoEmails.$inferSelect

function cleanAddress(address: string): string {
  const typed = address.trim()
  if (!isEmailAddress(typed)) throw new Error(EMAIL_WORDS.notAnEmail)
  return typed.slice(0, EMAIL_MAX_LENGTH)
}

async function emailByMailbox(userId: string, address: string, db: CustomShellDb): Promise<EmailRow | null> {
  const [row] = await db
    .select()
    .from(promoEmails)
    .where(and(eq(promoEmails.userId, userId), eq(promoEmails.mailbox, mailboxOf(address))))
    .limit(1)
  return row ?? null
}

export async function emailById(userId: string, emailId: string, db: CustomShellDb = defaultDb): Promise<EmailRow> {
  const [row] = await db.select().from(promoEmails).where(and(eq(promoEmails.id, emailId), eq(promoEmails.userId, userId))).limit(1)
  if (!row) throw new Error(EMAIL_WORDS.gone)
  return row
}

/** A new email, from New email on the Emails list. A mailbox already saved is refused by name. */
export async function createEmail(userId: string, address: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<string> {
  const typed = cleanAddress(address)
  if (await emailByMailbox(userId, typed, db)) throw new Error(EMAIL_WORDS.taken)
  const id = uuid()
  await db.insert(promoEmails).values({ id, userId, address: typed, mailbox: mailboxOf(typed), createdAt: now, updatedAt: now })
  await recordEmailEvent(userId, id, "added", "Added on the Emails list.", db, now)
  return id
}

/** Where an email was made (task 02, part 1). The names and the address are copied, so a proxy deleted later still reads right. */
export type MadeEmail = {
  address: string
  passwordEncrypted: string
  recoveryPhone: string
  /** When the sign-up began: an address saved before then is somebody else's row. */
  startedAt: Date
  profile: { id: string; name: string }
  proxy: { id: string | null; name: string; ip: string; country: string }
  /** The first line of its History. */
  line: string
}

/**
 * Saves an email made in a profile (part 4), signed in there and with its
 * proxy's country. One row per real mailbox, as everywhere: an address saved
 * before the sign-up began is refused by name, and one a browser read off a
 * network's page meanwhile is the same new mailbox, so it is filled in.
 */
export async function saveMadeEmail(userId: string, made: MadeEmail, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<string> {
  const typed = cleanAddress(made.address)
  const found = await emailByMailbox(userId, typed, db)
  if (found && found.createdAt < made.startedAt) throw new Error(EMAIL_WORDS.taken)
  const id = found?.id ?? uuid()
  const values = {
    passwordEncrypted: made.passwordEncrypted,
    ...(made.recoveryPhone ? { recoveryPhone: made.recoveryPhone } : {}),
    country: made.proxy.country,
    madeAt: now,
    madeProfileId: made.profile.id,
    madeProfileName: made.profile.name,
    madeProxyId: made.proxy.id,
    madeProxyName: made.proxy.name,
    madeProxyIp: made.proxy.ip,
    madeProxyCountry: made.proxy.country,
    updatedAt: now,
  }
  await db.transaction(async (tx) => {
    if (found) await tx.update(promoEmails).set(values).where(eq(promoEmails.id, id))
    else await tx.insert(promoEmails).values({ id, userId, address: typed, mailbox: mailboxOf(typed), createdAt: now, ...values })
    await tx
      .insert(promoEmailSignIns)
      .values({ id: uuid(), userId, emailId: id, profileId: made.profile.id, signedIn: true, seenAt: now })
      .onConflictDoUpdate({ target: [promoEmailSignIns.emailId, promoEmailSignIns.profileId], set: { signedIn: true, seenAt: now } })
  })
  await recordEmailEvent(userId, id, "made", made.line, db, now)
  return id
}

/** The email for an address, made when it is new, and whether this call made it. */
async function findOrCreateEmail(userId: string, address: string, how: string, db: CustomShellDb, now: Date): Promise<EmailRow & { made: boolean }> {
  const typed = cleanAddress(address)
  const found = await emailByMailbox(userId, typed, db)
  if (found) return { ...found, made: false }
  const id = uuid()
  const [made] = await db
    .insert(promoEmails)
    .values({ id, userId, address: typed, mailbox: mailboxOf(typed), createdAt: now, updatedAt: now })
    .onConflictDoNothing()
    .returning()
  if (!made) {
    // Two saves of the same new address at once: the other one made it.
    const again = await emailByMailbox(userId, typed, db)
    if (!again) throw new Error(EMAIL_WORDS.gone)
    return { ...again, made: false }
  }
  await recordEmailEvent(userId, id, "added", how, db, now)
  return { ...made, made: true }
}

/** The account as the email rules need it. */
type AccountForEmail = {
  id: string | null
  platform: string
  handle: string
  importance: "important" | "throwaway"
  movingToPhoneId: string | null
}

/**
 * Refuses an email for an account of `app` (parts 3, 5 and 6), before
 * anything is written. An account already on that email keeps it, so saving
 * it again is never refused.
 */
export async function refuseEmailFor(
  userId: string,
  address: string,
  account: AccountForEmail,
  db: CustomShellDb = defaultDb
): Promise<void> {
  const typed = cleanAddress(address)
  const email = await emailByMailbox(userId, typed, db)
  if (!email) return
  if (account.id) {
    const [already] = await db
      .select({ id: promoAccounts.id })
      .from(promoAccounts)
      .where(and(eq(promoAccounts.id, account.id), eq(promoAccounts.emailId, email.id)))
      .limit(1)
    if (already) return
  }
  if (email.disabledAt) throw new Error(EMAIL_WORDS.disabled(email.address))
  const counts = (await emailBanCounts(userId, [email.id], db)).get(email.id) ?? {}
  if ((counts[account.platform] ?? 0) > 0) throw new Error(EMAIL_WORDS.banned(account.platform))
  await refuseMixedEmail(userId, account, email.id, db)
}

/**
 * Puts an account on an email, or takes it off with an empty address.
 *
 * - **Typed** (the add-account window, the Email row in the account's ⋮):
 *   refused by `refuseEmailFor`.
 * - **Read** by the browser from the network's own page (part 2): never
 *   refused, because the account is signed up with it already. It reads At
 *   risk instead when its email lost an account of its app.
 *
 * The email's history gets a Joined or Left line, and an email with no
 * country yet takes the country of this account's proxy (part 17).
 *
 * Returns what to warn about, each a sentence.
 */
export async function setAccountEmail(
  userId: string,
  accountId: string,
  address: string,
  via: "typed" | "read",
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<{ warnings: string[] }> {
  const [account] = await db
    .select()
    .from(promoAccounts)
    .where(and(eq(promoAccounts.id, accountId), eq(promoAccounts.userId, userId)))
    .limit(1)
  if (!account) throw new Error("That account is not there any more.")
  // "u/lost on Reddit", or "A new Reddit account" before its handle is read.
  const who = account.handle ? `${handleWords(account.platform, account.handle)} on ${appName(account.platform)}` : `A new ${appName(account.platform)} account`
  const whoLower = account.handle ? who : who.charAt(0).toLowerCase() + who.slice(1)
  // The account's email row is the person's own: deleting an email clears the account's pointer.
  const [before] = account.emailId ? await db.select().from(promoEmails).where(eq(promoEmails.id, account.emailId)).limit(1) : []

  if (!address.trim()) {
    if (!before) return { warnings: [] }
    await db.update(promoAccounts).set({ emailId: null, updatedAt: now }).where(eq(promoAccounts.id, account.id))
    await recordEmailEvent(userId, before.id, "left", `${who} left it.`, db, now)
    return { warnings: [] }
  }

  const typed = cleanAddress(address)
  if (before && before.mailbox === mailboxOf(typed)) return { warnings: [] }
  if (via === "typed") await refuseEmailFor(userId, typed, account, db)
  const email = await findOrCreateEmail(
    userId,
    typed,
    via === "read" ? `Read in the settings of ${whoLower}.` : `Typed for ${whoLower}.`,
    db,
    now
  )
  await db.update(promoAccounts).set({ emailId: email.id, updatedAt: now }).where(eq(promoAccounts.id, account.id))
  if (before) await recordEmailEvent(userId, before.id, "left", `${who} moved to ${email.address}.`, db, now)
  // The read wins over a typed email, and the account's own history says so (part 2).
  if (via === "read") {
    await recordAccountEvent(userId, account.id, "email_read", before ? `Email read as ${email.address}, was ${before.address}.` : `Email read as ${email.address}.`, db, now)
  }
  // A new email's Added line already names the account, so it gets no second line.
  if (!email.made) {
    await recordEmailEvent(
      userId,
      email.id,
      via === "read" ? "read" : "joined",
      via === "read" ? `The browser read it as the email of ${whoLower}.` : `${who} joined.`,
      db,
      now
    )
  }
  const country = email.country || (await accountCountry(userId, account.id, db))
  if (!email.country && country) await db.update(promoEmails).set({ country, updatedAt: now }).where(eq(promoEmails.id, email.id))
  // A confirm link that came before the account was added opens now (task 02, part 19).
  const { openWaitingLinks } = await import("./mail")
  await openWaitingLinks(userId, email.id, account.profileId, db, now)
  const { made: _made, ...row } = email
  return { warnings: await emailWarnings(userId, { ...row, country }, account.id, db, now) }
}

/** The country an account goes out from: its profile's proxy, or its Wi-Fi phone's. '' when not known. */
async function accountCountry(userId: string, accountId: string, db: CustomShellDb): Promise<string> {
  const countries = await accountCountries(userId, [accountId], db)
  return countries.get(accountId) ?? ""
}

/** Each account's proxy country, two letters upper case, from its last test or the country typed on the proxy. */
export async function accountCountries(userId: string, accountIds: string[], db: CustomShellDb = defaultDb): Promise<Map<string, string>> {
  if (!accountIds.length) return new Map()
  const rows = await db
    .select({ id: promoAccounts.id, country: promoProxies.country, test: promoProxies.lastTestResult, connection: promoPhones.connection, onPhone: promoPhones.id })
    .from(promoAccounts)
    .leftJoin(promoProfiles, eq(promoProfiles.id, promoAccounts.profileId))
    .leftJoin(promoPhones, eq(promoPhones.id, promoAccounts.phoneId))
    .leftJoin(promoProxies, eq(promoProxies.id, sql`coalesce(${promoProfiles.proxyId}, ${promoPhones.proxyId})`))
    .where(and(eq(promoAccounts.userId, userId), inArray(promoAccounts.id, accountIds)))
  const out = new Map<string, string>()
  for (const row of rows) {
    // A SIM phone goes out through its SIM, whose country Content does not read.
    if (row.onPhone && row.connection !== "wifi") continue
    const country = (row.test?.country || row.country || "").trim().toUpperCase().slice(0, 2)
    if (/^[A-Z]{2}$/.test(country)) out.set(row.id, country)
  }
  return out
}

const dayCount = (ms: number) => Math.floor(ms / 86_400_000)

/** The proxy each account on a browser profile goes out through. A phone never shares a profile's proxy, so phones are left out. */
export async function accountProxies(userId: string, accountIds: string[], db: CustomShellDb = defaultDb): Promise<Map<string, { id: string; name: string }>> {
  if (!accountIds.length) return new Map()
  const rows = await db
    .select({ id: promoAccounts.id, proxyId: promoProxies.id, label: promoProxies.label, host: promoProxies.host })
    .from(promoAccounts)
    .innerJoin(promoProfiles, eq(promoProfiles.id, promoAccounts.profileId))
    .innerJoin(promoProxies, eq(promoProxies.id, promoProfiles.proxyId))
    .where(and(eq(promoAccounts.userId, userId), inArray(promoAccounts.id, accountIds)))
  return new Map(rows.map((row) => [row.id, { id: row.proxyId, name: row.label || row.host }]))
}

/** "Made on proxy DE-1. This account goes out through proxy US-4.", or null (task 02, part 9). An email with no made-on proxy never warns. */
export function otherProxyWords(email: Pick<EmailRow, "madeAt" | "madeProxyId" | "madeProxyName">, proxy: { id: string; name: string } | null | undefined): string | null {
  if (!email.madeAt || !email.madeProxyName || !proxy || proxy.id === email.madeProxyId) return null
  return `Made on proxy ${email.madeProxyName}. This account goes out through proxy ${proxy.name}.`
}

/** What an email warns about for one account, each a sentence (parts 7, 13, 15 and 17, and task 02's part 9). */
async function emailWarnings(userId: string, email: EmailRow, accountId: string, db: CustomShellDb, now: Date): Promise<string[]> {
  const warnings: string[] = []
  const age = now.getTime() - email.createdAt.getTime()
  if (age < YOUNG_EMAIL_MS) warnings.push(youngWords(age))
  const linked = await linkedEmails(userId, [email], db)
  const bans = await emailBanCounts(userId, null, db)
  const linkedBanned = (linked.get(email.id) ?? []).find((link) => Object.keys(bans.get(link.id) ?? {}).length > 0)
  if (linkedBanned) warnings.push(`This email is linked to a banned email, ${linkedBanned.address}, through its ${linkedBanned.through}.`)
  const domainApps = await domainBans(userId, [email], db)
  const apps = domainApps.get(email.id) ?? []
  if (apps.length) warnings.push(`The domain ${domainOf(email.address)} has ${apps.map((app) => `a ${appName(app)}`).join(" and ")} ban on another address.`)
  if (email.country) {
    const country = (await accountCountries(userId, [accountId], db)).get(accountId)
    if (country && country !== email.country) warnings.push(countryWords(email.country, country))
  }
  const otherProxy = otherProxyWords(email, (await accountProxies(userId, [accountId], db)).get(accountId))
  if (otherProxy) warnings.push(otherProxy)
  return warnings
}

function youngWords(ageMs: number): string {
  const days = dayCount(ageMs)
  return `This email is ${days < 1 ? "less than a day" : days === 1 ? "1 day" : `${days} days`} old. New emails are watched more closely.`
}

function countryWords(emailCountry: string, accountCountry: string): string {
  return `Email made in ${countryName(emailCountry)}, this account goes out from ${countryName(accountCountry)}.`
}

/** A recovery link between two emails (part 7): one names the other as its recovery email, or both give one recovery phone. */
export type EmailLink = { id: string; address: string; through: "recovery email" | "recovery phone" }

/** Every email each of these is linked to, both ways, among the person's emails. */
export async function linkedEmails(userId: string, emails: readonly EmailRow[], db: CustomShellDb = defaultDb): Promise<Map<string, EmailLink[]>> {
  const out = new Map<string, EmailLink[]>()
  if (!emails.length) return out
  const all = await db.select().from(promoEmails).where(eq(promoEmails.userId, userId))
  for (const email of emails) {
    const links: EmailLink[] = []
    const phone = phoneDigits(email.recoveryPhone)
    for (const other of all) {
      if (other.id === email.id) continue
      const byEmail =
        (email.recoveryEmail && mailboxOf(email.recoveryEmail) === other.mailbox) ||
        (other.recoveryEmail && mailboxOf(other.recoveryEmail) === email.mailbox)
      if (byEmail) links.push({ id: other.id, address: other.address, through: "recovery email" })
      else if (phone.length >= 6 && phoneDigits(other.recoveryPhone) === phone) links.push({ id: other.id, address: other.address, through: "recovery phone" })
    }
    out.set(email.id, links)
  }
  return out
}

/**
 * For an address on a domain of your own (part 13), the apps another address
 * on that domain lost an account to in a counted ban. A public provider such
 * as Gmail never groups, because its addresses belong to strangers.
 */
export async function domainBans(userId: string, emails: readonly EmailRow[], db: CustomShellDb = defaultDb): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>()
  const own = emails.filter((email) => isOwnDomain(email.address))
  if (!own.length) return out
  const all = await db.select({ id: promoEmails.id, address: promoEmails.address }).from(promoEmails).where(eq(promoEmails.userId, userId))
  const bans = await emailBanCounts(userId, null, db)
  for (const email of own) {
    const domain = domainOf(email.address)
    const apps = new Set<string>()
    for (const other of all) {
      if (other.id === email.id || domainOf(other.address) !== domain) continue
      for (const app of Object.keys(bans.get(other.id) ?? {})) apps.add(app)
    }
    if (apps.size) out.set(email.id, [...apps].sort())
  }
  return out
}

/** One field of an email changed from its ⋮, each saving itself. */
export type EmailPatch = {
  address?: string
  recoveryEmail?: string
  recoveryPhone?: string
  /** The mailbox's password; '' removes it. */
  password?: string
  /** An authenticator secret or `otpauth://` link; '' removes it. */
  totpSecret?: string
  folderId?: string | null
  labelId?: string | null
  tags?: string[]
}

export async function updateEmail(userId: string, emailId: string, patch: EmailPatch, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const email = await emailById(userId, emailId, db)
  const set: Partial<typeof promoEmails.$inferInsert> = {}
  if (patch.address !== undefined) {
    const typed = cleanAddress(patch.address)
    const mailbox = mailboxOf(typed)
    if (mailbox !== email.mailbox) {
      const [taken] = await db
        .select({ id: promoEmails.id })
        .from(promoEmails)
        .where(and(eq(promoEmails.userId, userId), eq(promoEmails.mailbox, mailbox), ne(promoEmails.id, emailId)))
        .limit(1)
      if (taken) throw new Error(EMAIL_WORDS.taken)
    }
    set.address = typed
    set.mailbox = mailbox
  }
  if (patch.recoveryEmail !== undefined) {
    const recovery = patch.recoveryEmail.trim()
    if (recovery && !isEmailAddress(recovery)) throw new Error("The recovery email is not an email address. Type it as name@example.com.")
    if (recovery && mailboxOf(recovery) === email.mailbox) throw new Error("An email cannot be its own recovery email.")
    set.recoveryEmail = recovery.slice(0, EMAIL_MAX_LENGTH)
  }
  if (patch.recoveryPhone !== undefined) {
    const phone = patch.recoveryPhone.trim()
    if (phone && phoneDigits(phone).length < 6) throw new Error("A recovery phone needs at least 6 digits.")
    set.recoveryPhone = phone.slice(0, 40)
  }
  if (patch.password !== undefined) set.passwordEncrypted = patch.password ? encryptSecret(patch.password.slice(0, 500)) : ""
  if (patch.totpSecret !== undefined) set.totpSecretEncrypted = patch.totpSecret.trim() ? encryptSecret(readSecret(patch.totpSecret)) : ""
  if (patch.folderId !== undefined) set.folderId = patch.folderId ? await ownGroup(userId, "folder", patch.folderId, db) : null
  if (patch.labelId !== undefined) set.labelId = patch.labelId ? await ownGroup(userId, "label", patch.labelId, db) : null
  if (patch.tags !== undefined) set.tags = cleanTags(patch.tags)
  if (!Object.keys(set).length) return
  await db.update(promoEmails).set({ ...set, updatedAt: now }).where(eq(promoEmails.id, emailId))
  if (patch.address !== undefined && set.address !== email.address) await recordEmailEvent(userId, emailId, "recovery", `Address changed from ${email.address} to ${set.address}.`, db, now)
  if (patch.password !== undefined) await recordEmailEvent(userId, emailId, "password", patch.password ? "Password changed." : "Password removed.", db, now)
  if (patch.totpSecret !== undefined) await recordEmailEvent(userId, emailId, "password", patch.totpSecret.trim() ? "Authenticator saved." : "Authenticator removed.", db, now)
  if (patch.recoveryEmail !== undefined && set.recoveryEmail !== email.recoveryEmail) {
    await recordEmailEvent(userId, emailId, "recovery", set.recoveryEmail ? `Recovery email set to ${set.recoveryEmail}.` : "Recovery email removed.", db, now)
  }
  if (patch.recoveryPhone !== undefined && set.recoveryPhone !== email.recoveryPhone) {
    await recordEmailEvent(userId, emailId, "recovery", set.recoveryPhone ? `Recovery phone set to ${set.recoveryPhone}.` : "Recovery phone removed.", db, now)
  }
}

function cleanTags(tags: string[]): string[] {
  return [...new Set(tags.map((tag) => tag.trim().slice(0, 40)).filter(Boolean))].slice(0, 20)
}

async function ownGroup(userId: string, what: "folder" | "label", id: string, db: CustomShellDb): Promise<string> {
  const table = what === "folder" ? promoEmailFolders : promoEmailLabels
  const [row] = await db.select({ id: table.id }).from(table).where(and(eq(table.id, id), eq(table.userId, userId))).limit(1)
  if (!row) throw new Error(`That ${what} is not there any more. Refresh the list.`)
  return row.id
}

/** Folders and labels for emails: made, renamed and removed from Folders and labels (part 16). */
export async function changeEmailGroup(
  userId: string,
  input: { what: "folder" | "label"; action: "create" | "rename" | "delete"; id: string | null; name?: string },
  db: CustomShellDb = defaultDb
): Promise<void> {
  const table = input.what === "folder" ? promoEmailFolders : promoEmailLabels
  if (input.action === "delete") {
    if (!input.id) throw new Error(`Pick the ${input.what} to delete.`)
    await db.delete(table).where(and(eq(table.id, input.id), eq(table.userId, userId)))
    return
  }
  const name = (input.name ?? "").trim().slice(0, 120)
  if (!name) throw new Error(`Give the ${input.what} a name.`)
  const [same] = await db
    .select({ id: table.id })
    .from(table)
    .where(and(eq(table.userId, userId), sql`lower(${table.name}) = lower(${name})`, ...(input.id ? [ne(table.id, input.id)] : [])))
    .limit(1)
  if (same) throw new Error(`There is already a ${input.what} called ${name}.`)
  if (input.action === "create") {
    await db.insert(table).values({ id: uuid(), userId, name })
    return
  }
  if (!input.id) throw new Error(`Pick the ${input.what} to rename.`)
  await db.update(table).set({ name }).where(and(eq(table.id, input.id), eq(table.userId, userId)))
}

/** Ticked emails put in a folder, given a label or a tag at once (part 16). One request; each email it cannot change is named. */
export async function groupEmails(
  userId: string,
  ids: string[],
  change: { folderId: string | null } | { labelId: string | null } | { addTag: string },
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<{ completed: string[]; skipped: string[] }> {
  const rows = await db.select().from(promoEmails).where(and(eq(promoEmails.userId, userId), inArray(promoEmails.id, ids)))
  const found = new Set(rows.map((row) => row.id))
  if ("folderId" in change) {
    const folderId = change.folderId ? await ownGroup(userId, "folder", change.folderId, db) : null
    if (rows.length) await db.update(promoEmails).set({ folderId, updatedAt: now }).where(inArray(promoEmails.id, [...found]))
  } else if ("labelId" in change) {
    const labelId = change.labelId ? await ownGroup(userId, "label", change.labelId, db) : null
    if (rows.length) await db.update(promoEmails).set({ labelId, updatedAt: now }).where(inArray(promoEmails.id, [...found]))
  } else {
    for (const row of rows) await db.update(promoEmails).set({ tags: cleanTags([...row.tags, change.addTag]), updatedAt: now }).where(eq(promoEmails.id, row.id))
  }
  return { completed: [...found], skipped: ids.filter((id) => !found.has(id)) }
}

/**
 * Deletes emails. Their accounts keep running with no email, and every ban
 * keeps the address it copied, so the Bans list still says where it happened.
 */
export async function deleteEmails(userId: string, ids: string[], db: CustomShellDb = defaultDb): Promise<{ completed: string[]; skipped: string[] }> {
  if (!ids.length) return { completed: [], skipped: [] }
  const gone = await db
    .delete(promoEmails)
    .where(and(eq(promoEmails.userId, userId), inArray(promoEmails.id, ids)))
    .returning({ id: promoEmails.id })
  const done = new Set(gone.map((row) => row.id))
  return { completed: [...done], skipped: ids.filter((id) => !done.has(id)) }
}

/** The stored password, for the eye beside it (part 8; Tyler, 29 Nov 2026: "After pressing the eye"). '' when none is saved. */
export async function revealEmailPassword(userId: string, emailId: string, db: CustomShellDb = defaultDb): Promise<string> {
  const email = await emailById(userId, emailId, db)
  return email.passwordEncrypted ? decryptSecret(email.passwordEncrypted) : ""
}

/** The mailbox's current authenticator code, or null with none saved. The secret itself never leaves the server. */
export async function currentEmailCode(
  userId: string,
  emailId: string,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<{ code: string; secondsLeft: number } | null> {
  const email = await emailById(userId, emailId, db)
  if (!email.totpSecretEncrypted) return null
  return { code: totpCode(decryptSecret(email.totpSecretEncrypted), now), secondsLeft: 30 - (Math.floor(now.getTime() / 1000) % 30) }
}
