import { and, eq, gte, inArray, isNotNull, ne, or, sql } from "drizzle-orm"

import {
  appName,
  AT_RISK_SCREEN_MS,
  COUNTED_BAN_KINDS,
  NEIGHBOUR_SLOW_MS,
  PHONE_KEPT_OFF_AFTER,
  timesWords,
} from "@/lib/bans/options"
import { webInboxOf } from "@/lib/account-emails/mailbox"
import { MAIL_RECENT_MS } from "@/lib/account-emails/mail"
import { aNetwork, isNetwork } from "@/lib/social/networks"
import { promoProfiles, promoProxies } from "@/server/browser/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { promoPhones } from "@/server/phones/schema"
import { promoEmails } from "@/server/account-emails/schema"
import { promoAccounts } from "@/server/social/schema"

import { promoAppBrakes, promoBans } from "./schema"

/**
 * What a ban leaves behind, read back (Bans task, parts 3, 5, 11, 13, 20, 21,
 * 23 and 24). Only rows are read here; nothing is written.
 *
 * Only the kinds in `COUNTED_BAN_KINDS` mark a phone, a browser profile, a
 * proxy or a SIM. A ban that was let run again still counts, because the app
 * still saw it.
 */

/**
 * Per place, how many accounts a counted ban of each app hit: `{ instagram: 2 }`.
 * Accounts, not rows: one account let run again and banned again is still
 * one account lost.
 */
export type BanCounts = Record<string, number>

const counted = inArray(promoBans.kind, [...COUNTED_BAN_KINDS])

/** Counted bans per phone and app. Phones with none are left out. */
export async function phoneBanCounts(userId: string, phoneIds: string[] | null, db: CustomShellDb = defaultDb): Promise<Map<string, BanCounts>> {
  if (phoneIds && !phoneIds.length) return new Map()
  const rows = await db
    .select({ place: promoBans.phoneId, app: promoBans.app, count: sql<number>`count(DISTINCT coalesce(${promoBans.accountId}, ${promoBans.id}))::int` })
    .from(promoBans)
    .where(and(eq(promoBans.userId, userId), counted, isNotNull(promoBans.phoneId), ...(phoneIds ? [inArray(promoBans.phoneId, phoneIds)] : [])))
    .groupBy(promoBans.phoneId, promoBans.app)
  return gather(rows)
}

/** Counted bans per proxy and app (part 13). */
export async function proxyBanCounts(userId: string, proxyIds: string[] | null, db: CustomShellDb = defaultDb): Promise<Map<string, BanCounts>> {
  if (proxyIds && !proxyIds.length) return new Map()
  const rows = await db
    .select({ place: promoBans.proxyId, app: promoBans.app, count: sql<number>`count(DISTINCT coalesce(${promoBans.accountId}, ${promoBans.id}))::int` })
    .from(promoBans)
    .where(and(eq(promoBans.userId, userId), counted, isNotNull(promoBans.proxyId), ...(proxyIds ? [inArray(promoBans.proxyId, proxyIds)] : [])))
    .groupBy(promoBans.proxyId, promoBans.app)
  const out = gather(rows)
  // A fixed-address proxy also carries the bans its address was in under an
  // earlier row, deleted and pasted again (Proxy quality, part 36).
  const fixed = await db
    .select({ id: promoProxies.id, result: promoProxies.lastTestResult })
    .from(promoProxies)
    .where(and(eq(promoProxies.userId, userId), eq(promoProxies.fixedAddress, true), ...(proxyIds ? [inArray(promoProxies.id, proxyIds)] : [])))
  const byIp = new Map(fixed.flatMap((proxy) => (proxy.result?.ok && proxy.result.ip ? [[proxy.result.ip, proxy.id] as const] : [])))
  if (!byIp.size) return out
  const earlier = await db
    .select({ ip: promoBans.proxyIp, proxyId: promoBans.proxyId, app: promoBans.app, count: sql<number>`count(DISTINCT coalesce(${promoBans.accountId}, ${promoBans.id}))::int` })
    .from(promoBans)
    .where(and(eq(promoBans.userId, userId), counted, inArray(promoBans.proxyIp, [...byIp.keys()])))
    .groupBy(promoBans.proxyIp, promoBans.proxyId, promoBans.app)
  for (const row of earlier) {
    const id = byIp.get(row.ip)
    // Bans already counted under this same row are not counted twice.
    if (!id || row.proxyId === id) continue
    const counts = out.get(id) ?? {}
    counts[row.app] = (counts[row.app] ?? 0) + row.count
    out.set(id, counts)
  }
  return out
}

/** Counted bans per browser profile and app (Tyler, 26 Nov 2026). */
async function profileBanCounts(userId: string, profileIds: string[], db: CustomShellDb = defaultDb): Promise<Map<string, BanCounts>> {
  if (!profileIds.length) return new Map()
  const rows = await db
    .select({ place: promoBans.profileId, app: promoBans.app, count: sql<number>`count(DISTINCT coalesce(${promoBans.accountId}, ${promoBans.id}))::int` })
    .from(promoBans)
    .where(and(eq(promoBans.userId, userId), counted, inArray(promoBans.profileId, profileIds)))
    .groupBy(promoBans.profileId, promoBans.app)
  return gather(rows)
}

/**
 * Counted bans per email and app (Emails task, parts 1 and 3), from the email
 * each ban copied when it happened, so changing an account's email later never
 * moves a ban.
 */
export async function emailBanCounts(userId: string, emailIds: string[] | null, db: CustomShellDb = defaultDb): Promise<Map<string, BanCounts>> {
  if (emailIds && !emailIds.length) return new Map()
  const rows = await db
    .select({ place: promoBans.emailId, app: promoBans.app, count: sql<number>`count(DISTINCT coalesce(${promoBans.accountId}, ${promoBans.id}))::int` })
    .from(promoBans)
    .where(and(eq(promoBans.userId, userId), counted, isNotNull(promoBans.emailId), ...(emailIds ? [inArray(promoBans.emailId, emailIds)] : [])))
    .groupBy(promoBans.emailId, promoBans.app)
  return gather(rows)
}

/**
 * Counted bans per bought phone number and app (Numbers task, part 5), from
 * the number each ban copied when it happened.
 */
export async function numberBanCounts(userId: string, numberIds: string[] | null, db: CustomShellDb = defaultDb): Promise<Map<string, BanCounts>> {
  if (numberIds && !numberIds.length) return new Map()
  const rows = await db
    .select({ place: promoBans.phoneNumberId, app: promoBans.app, count: sql<number>`count(DISTINCT coalesce(${promoBans.accountId}, ${promoBans.id}))::int` })
    .from(promoBans)
    .where(and(eq(promoBans.userId, userId), counted, isNotNull(promoBans.phoneNumberId), ...(numberIds ? [inArray(promoBans.phoneNumberId, numberIds)] : [])))
    .groupBy(promoBans.phoneNumberId, promoBans.app)
  return gather(rows)
}

/** Counted bans per SIM number and app (part 13). An empty number is no SIM and never matches. */
async function simBanCounts(userId: string, simNumbers: string[], db: CustomShellDb = defaultDb): Promise<Map<string, BanCounts>> {
  const numbers = [...new Set(simNumbers.map((number) => number.trim()).filter(Boolean))]
  if (!numbers.length) return new Map()
  const rows = await db
    .select({ place: promoBans.simNumber, app: promoBans.app, count: sql<number>`count(DISTINCT coalesce(${promoBans.accountId}, ${promoBans.id}))::int` })
    .from(promoBans)
    .where(and(eq(promoBans.userId, userId), counted, inArray(promoBans.simNumber, numbers)))
    .groupBy(promoBans.simNumber, promoBans.app)
  return gather(rows)
}

function gather(rows: Array<{ place: string | null; app: string; count: number }>): Map<string, BanCounts> {
  const out = new Map<string, BanCounts>()
  for (const row of rows) {
    if (!row.place) continue
    const counts = out.get(row.place) ?? {}
    counts[row.app] = row.count
    out.set(row.place, counts)
  }
  return out
}

const NUMBER_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"]
const numberWords = (count: number) => NUMBER_WORDS[count] ?? String(count)

/** The refusal for a phone kept off an app (part 3), the same words on every screen and on the server. */
function phoneKeptOffWords(app: string, count: number): string {
  const name = appName(app)
  return `This phone lost ${numberWords(count)} ${name} accounts. Use another phone for ${name}.`
}

/** What a place's bans say about a new account of `app` going there. */
export type PlaceBanCheck = {
  /** Why it is refused, or null. */
  refusal: string | null
  /** What it warns about, each a sentence. Saving still goes through. */
  warnings: string[]
  /** The same in a few words, for beside the phone or profile in a picker. Empty when there is nothing. */
  note: string
}

/**
 * Whether a new account of `app` may go on this phone or browser profile,
 * from the bans there (parts 3, 5 and 13):
 *
 * - the phone after one counted ban of the app warns, after two it is
 *   refused for that app and stays open to the others;
 * - a browser profile that held an account lost to a counted ban of the
 *   app is refused for that app after one, and stays open to the others;
 * - a proxy that was in a counted ban of the app is refused for that app,
 *   on a Wi-Fi phone and on a browser profile alike;
 * - a SIM that was in a counted ban of the app is refused for that app until
 *   the phone has another SIM (Tyler, 26 Nov 2026: "It should refuse").
 */
export async function placeBanCheck(
  userId: string,
  place: { phoneId: string | null; profileId: string | null },
  app: string,
  db: CustomShellDb = defaultDb
): Promise<PlaceBanCheck> {
  if (place.phoneId) {
    const [phone] = await db
      .select({ id: promoPhones.id, proxyId: promoPhones.proxyId, connection: promoPhones.connection, simNumber: promoPhones.simNumber })
      .from(promoPhones)
      .where(and(eq(promoPhones.id, place.phoneId), eq(promoPhones.userId, userId)))
      .limit(1)
    if (!phone) return { refusal: null, warnings: [], note: "" }
    return (await phonesBanChecks(userId, [phone], app, db)).get(phone.id) ?? { refusal: null, warnings: [], note: "" }
  }
  if (!place.profileId) return { refusal: null, warnings: [], note: "" }
  const [profile] = await db
    .select({ proxyId: promoProfiles.proxyId })
    .from(promoProfiles)
    .where(and(eq(promoProfiles.id, place.profileId), eq(promoProfiles.userId, userId)))
    .limit(1)
  if (!profile) return { refusal: null, warnings: [], note: "" }
  const proxyId = profile.proxyId ?? null
  const proxy = proxyId && ((await proxyBanCounts(userId, [proxyId], db)).get(proxyId)?.[app] ?? 0) > 0 ? await proxyName(proxyId, db) : null
  const profileCount = (await profileBanCounts(userId, [place.profileId], db)).get(place.profileId)?.[app] ?? 0
  return describePlace(app, { phoneCount: 0, profileCount, simBanned: false, proxy, proxyOn: "profile" })
}

type PhonePlace = { id: string; proxyId: string | null; connection: string; simNumber: string }

/**
 * The same check for many phones at once, three reads in all, for the phone
 * pickers (`phonesFreeFor`), which list every phone each time they open.
 */
export async function phonesBanChecks(userId: string, phones: readonly PhonePlace[], app: string, db: CustomShellDb = defaultDb): Promise<Map<string, PlaceBanCheck>> {
  const proxyOf = (phone: PhonePlace) => (phone.connection === "wifi" ? phone.proxyId : null)
  const simOf = (phone: PhonePlace) => (phone.connection === "sim" ? phone.simNumber.trim() : "")
  const [byPhone, byProxy, bySim] = await Promise.all([
    phoneBanCounts(userId, phones.map((phone) => phone.id), db),
    proxyBanCounts(userId, phones.flatMap((phone) => proxyOf(phone) ?? []), db),
    simBanCounts(userId, phones.map(simOf), db),
  ])
  const out = new Map<string, PlaceBanCheck>()
  for (const phone of phones) {
    const proxyId = proxyOf(phone)
    const sim = simOf(phone)
    const proxyBanned = Boolean(proxyId && (byProxy.get(proxyId)?.[app] ?? 0) > 0)
    out.set(
      phone.id,
      describePlace(app, {
        phoneCount: byPhone.get(phone.id)?.[app] ?? 0,
        profileCount: 0,
        simBanned: Boolean(sim && (bySim.get(sim)?.[app] ?? 0) > 0),
        proxy: proxyBanned && proxyId ? await proxyName(proxyId, db) : null,
        proxyOn: "phone",
      })
    )
  }
  return out
}

async function proxyName(proxyId: string, db: CustomShellDb): Promise<string> {
  const [proxy] = await db.select({ label: promoProxies.label, host: promoProxies.host }).from(promoProxies).where(eq(promoProxies.id, proxyId)).limit(1)
  return proxy ? proxy.label || proxy.host : "its proxy"
}

/** The words for one place, from what its bans add up to. One place for them, so the picker and the refusal never differ. */
function describePlace(
  app: string,
  found: { phoneCount: number; profileCount: number; simBanned: boolean; proxy: string | null; proxyOn: "phone" | "profile" }
): PlaceBanCheck {
  const name = appName(app)
  const article = isNetwork(app) ? aNetwork(app).split(" ")[0] : "a"
  const warnings: string[] = []
  const notes: string[] = []
  let refusal: string | null = null
  if (found.phoneCount >= PHONE_KEPT_OFF_AFTER) {
    refusal = phoneKeptOffWords(app, found.phoneCount)
    notes.push(`banned ${timesWords(found.phoneCount)}, kept off ${name}`)
  } else if (found.phoneCount > 0) {
    warnings.push(`Banned on ${name} ${timesWords(found.phoneCount)}.`)
    notes.push(`banned on ${name} ${timesWords(found.phoneCount)}`)
  }
  if (found.profileCount > 0) {
    refusal = `This browser profile held a banned ${name} account. Use another browser profile for ${name}.`
    notes.push(`held a banned ${name} account`)
  }
  if (found.simBanned) {
    refusal ??= `This SIM was used by a banned ${name} account. Put another SIM in the phone and type its number on the phone's Settings tab before it takes ${article} ${name} account.`
    notes.push(`its SIM was in ${article} ${name} ban`)
  }
  if (!refusal && found.proxy) {
    refusal =
      found.proxyOn === "phone"
        ? `The proxy ${found.proxy} was used by a banned ${name} account. Pick another proxy on the phone's Settings tab before it takes ${article} ${name} account.`
        : `The proxy ${found.proxy} was used by a banned ${name} account. Pick another proxy for this browser profile in the Anti Detect dashboard's Profiles before it takes ${article} ${name} account.`
    notes.push(`its proxy was in ${article} ${name} ban`)
  }
  return { refusal, warnings, note: notes.join(", ") }
}

/**
 * Refuses a new account of `app` on a place its bans keep it off, with
 * words naming what to do (parts 3 and 5). The account already there keeps
 * it, so saving its own settings again is never refused.
 */
export async function refuseBannedPlace(
  userId: string,
  place: { phoneId: string | null; profileId: string | null },
  app: string,
  accountId: string | null,
  db: CustomShellDb = defaultDb
): Promise<void> {
  if (!place.phoneId && !place.profileId) return
  if (accountId) {
    const [already] = await db
      .select({ id: promoAccounts.id })
      .from(promoAccounts)
      .where(
        and(
          eq(promoAccounts.id, accountId),
          place.phoneId ? eq(promoAccounts.phoneId, place.phoneId) : eq(promoAccounts.profileId, place.profileId ?? "")
        )
      )
      .limit(1)
    if (already) return
  }
  const check = await placeBanCheck(userId, place, app, db)
  if (check.refusal) throw new Error(check.refusal)
}

/** Where an account runs now: its phone, the proxy it shows, its SIM number, its email and its bought number. */
type AccountPlace = { id: string; phoneId: string | null; proxyId: string | null; simNumber: string; emailId: string | null; numberId: string | null }

async function accountPlaces(userId: string, accountIds: string[], db: CustomShellDb): Promise<AccountPlace[]> {
  if (!accountIds.length) return []
  const rows = await db
    .select({
      id: promoAccounts.id,
      phoneId: promoAccounts.phoneId,
      emailId: promoAccounts.emailId,
      numberId: promoAccounts.phoneNumberId,
      phoneProxy: promoPhones.proxyId,
      connection: promoPhones.connection,
      sim: promoPhones.simNumber,
      profileProxy: promoProfiles.proxyId,
    })
    .from(promoAccounts)
    .leftJoin(promoPhones, eq(promoPhones.id, promoAccounts.phoneId))
    .leftJoin(promoProfiles, eq(promoProfiles.id, promoAccounts.profileId))
    .where(and(eq(promoAccounts.userId, userId), inArray(promoAccounts.id, accountIds)))
  return rows.map((row) => ({
    id: row.id,
    phoneId: row.phoneId,
    proxyId: row.phoneId ? (row.connection === "wifi" ? row.phoneProxy : null) : row.profileProxy,
    simNumber: row.phoneId && row.connection === "sim" ? (row.sim ?? "").trim() : "",
    emailId: row.emailId,
    numberId: row.numberId,
  }))
}

/**
 * A ban that touched an account's phone, proxy, SIM, email or bought number
 * in the last 2 days, by another account (part 24; Emails task, part 4;
 * Numbers task, part 5).
 */
type NeighbourBan = { on: "phone" | "proxy" | "SIM" | "email" | "phone number"; at: Date; app: string }

/** Each account's newest neighbour ban in the last 2 days, if any (parts 21 and 24). */
export async function neighbourBans(
  userId: string,
  accountIds: string[],
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<Map<string, NeighbourBan>> {
  const out = new Map<string, NeighbourBan>()
  const places = await accountPlaces(userId, accountIds, db)
  const phones = places.flatMap((place) => (place.phoneId ? [place.phoneId] : []))
  const proxies = places.flatMap((place) => (place.proxyId ? [place.proxyId] : []))
  const sims = places.flatMap((place) => (place.simNumber ? [place.simNumber] : []))
  const emails = places.flatMap((place) => (place.emailId ? [place.emailId] : []))
  const numbers = places.flatMap((place) => (place.numberId ? [place.numberId] : []))
  if (!phones.length && !proxies.length && !sims.length && !emails.length && !numbers.length) return out
  const bans = await db
    .select({
      accountId: promoBans.accountId,
      phoneId: promoBans.phoneId,
      proxyId: promoBans.proxyId,
      simNumber: promoBans.simNumber,
      emailId: promoBans.emailId,
      numberId: promoBans.phoneNumberId,
      at: promoBans.at,
      app: promoBans.app,
    })
    .from(promoBans)
    .where(
      and(
        eq(promoBans.userId, userId),
        gte(promoBans.at, new Date(now.getTime() - NEIGHBOUR_SLOW_MS)),
        or(
          ...(phones.length ? [inArray(promoBans.phoneId, phones)] : []),
          ...(proxies.length ? [inArray(promoBans.proxyId, proxies)] : []),
          ...(sims.length ? [and(ne(promoBans.simNumber, ""), inArray(promoBans.simNumber, sims))] : []),
          ...(emails.length ? [inArray(promoBans.emailId, emails)] : []),
          ...(numbers.length ? [inArray(promoBans.phoneNumberId, numbers)] : [])
        )
      )
    )
  for (const place of places) {
    for (const ban of bans) {
      if (ban.accountId === place.id) continue
      const on: NeighbourBan["on"] | null =
        place.phoneId && ban.phoneId === place.phoneId
          ? "phone"
          : place.proxyId && ban.proxyId === place.proxyId
            ? "proxy"
            : place.simNumber && ban.simNumber === place.simNumber
              ? "SIM"
              : place.emailId && ban.emailId === place.emailId
                ? "email"
                : place.numberId && ban.numberId === place.numberId
                  ? "phone number"
                  : null
      if (!on) continue
      const known = out.get(place.id)
      if (!known || known.at < ban.at) out.set(place.id, { on, at: ban.at, app: ban.app })
    }
  }
  return out
}

const dayWords = (at: Date) => at.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })

/** What an account needs to know whether it goes at half pace. */
export type SlowFields = { id: string; platform: string; shadowbanned: boolean | null; slowUntil: Date | null }

/**
 * Why each account goes at half pace, in the words its row shows, or no
 * entry when it runs at full pace (parts 20, 23 and 24):
 *
 * - "Half pace while shadowbanned" until a clear reading;
 * - "Half pace until 10 Nov" for 7 days after "Let it run again";
 * - "Half pace: an account on the same phone was banned" for 2 days after a
 *   ban on its phone, proxy or SIM.
 *
 * Half pace never queues anything: nothing posts without a person pressing Post.
 */
export async function slowReasons(
  userId: string,
  accounts: readonly SlowFields[],
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  const rest: string[] = []
  for (const account of accounts) {
    if (account.shadowbanned === true) out.set(account.id, "Half pace while shadowbanned")
    else if (account.slowUntil && account.slowUntil > now) out.set(account.id, `Half pace until ${dayWords(account.slowUntil)}`)
    else rest.push(account.id)
  }
  const neighbours = await neighbourBans(userId, rest, db, now)
  for (const [accountId, ban] of neighbours) out.set(accountId, `Half pace: an account on the same ${ban.on} was banned`)
  return out
}

/** One account's half-pace reason, or null at full pace. */
export async function slowReason(
  userId: string,
  account: SlowFields,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<string | null> {
  return (await slowReasons(userId, [account], db, now)).get(account.id) ?? null
}

/** The fields the At risk signs read (part 21). */
export type RiskFields = { id: string; platform: string; shadowbanned: boolean | null; xReach: string; linkedinSeen: string }

/**
 * Why each account is At risk, in the words under its status, or no entry
 * (part 21): shadowbanned, its X reach read hidden or folded or its
 * LinkedIn read hidden, a locked or "confirm it's you" screen in the last 7
 * days, another account on its phone, proxy or SIM banned in the last 2
 * days, or its mailbox's own provider warning about it in the last 7. Banned wins over all of these; the caller decides that.
 */
export async function atRiskSigns(
  userId: string,
  accounts: readonly RiskFields[],
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  if (!accounts.length) return out
  const ids = accounts.map((account) => account.id)
  const screens = await db
    .select({ accountId: promoBans.accountId, kind: promoBans.kind, at: promoBans.at })
    .from(promoBans)
    .where(
      and(
        eq(promoBans.userId, userId),
        inArray(promoBans.accountId, ids),
        inArray(promoBans.kind, ["locked", "confirm"]),
        gte(promoBans.at, new Date(now.getTime() - AT_RISK_SCREEN_MS))
      )
    )
  const lastScreen = new Map<string, { kind: string; at: Date }>()
  for (const row of screens) {
    if (!row.accountId) continue
    const known = lastScreen.get(row.accountId)
    if (!known || known.at < row.at) lastScreen.set(row.accountId, { kind: row.kind, at: row.at })
  }
  const neighbours = await neighbourBans(userId, ids, db, now)
  const lostOnEmail = await emailLostSameApp(userId, accounts, db)
  const warnedEmails = await emailWarned(userId, ids, db, now)
  for (const account of accounts) {
    const screen = lastScreen.get(account.id)
    const neighbour = neighbours.get(account.id)
    const emailLost = lostOnEmail.get(account.id)
    const warned = warnedEmails.get(account.id)
    const sign =
      account.shadowbanned === true
        ? "At risk: shadowbanned"
        : account.platform === "x" && (account.xReach === "hidden" || account.xReach === "folded")
          ? `At risk: X reads its replies as ${account.xReach}`
          : account.platform === "linkedin" && account.linkedinSeen === "hidden"
            ? "At risk: its LinkedIn comments read as hidden"
            : screen
              ? `At risk: ${screen.kind === "confirm" ? "a \"confirm it's you\"" : "a locked"} screen on ${dayWords(screen.at)}`
              : neighbour
                ? `At risk: an account on the same ${neighbour.on} was banned on ${dayWords(neighbour.at)}`
                : emailLost
                  ? `At risk: its email ${emailLost} lost ${isNetwork(account.platform) ? aNetwork(account.platform) : "an"} account`
                  : warned
                    ? `At risk: its mailbox ${warned.address} got a warning from ${warned.from} on ${dayWords(warned.at)}`
                    : null
    if (sign) out.set(account.id, sign)
  }
  return out
}

/**
 * Each account whose email lost another account of the same app to a
 * counted ban, any time, with the email's address (Emails task, part 3). New
 * accounts of that app are refused on that email; one already there, or one
 * whose email the browser read later (part 2), reads At risk instead.
 */
async function emailLostSameApp(userId: string, accounts: readonly RiskFields[], db: CustomShellDb): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  if (!accounts.length) return out
  const rows = await db
    .select({ id: promoAccounts.id, emailId: promoAccounts.emailId, address: promoEmails.address })
    .from(promoAccounts)
    .innerJoin(promoEmails, eq(promoEmails.id, promoAccounts.emailId))
    .where(and(eq(promoAccounts.userId, userId), inArray(promoAccounts.id, accounts.map((account) => account.id))))
  if (!rows.length) return out
  const bans = await db
    .select({ emailId: promoBans.emailId, accountId: promoBans.accountId, app: promoBans.app })
    .from(promoBans)
    .where(and(eq(promoBans.userId, userId), counted, inArray(promoBans.emailId, [...new Set(rows.flatMap((row) => (row.emailId ? [row.emailId] : [])))])))
  const platformOf = new Map(accounts.map((account) => [account.id, account.platform]))
  for (const row of rows) {
    const hit = bans.some((ban) => ban.emailId === row.emailId && ban.app === platformOf.get(row.id) && ban.accountId !== row.id)
    if (hit) out.set(row.id, row.address)
  }
  return out
}

/** Each account whose mailbox Google or Microsoft warned about in the last 7 days (Emails task 02, part 21). */
async function emailWarned(userId: string, accountIds: readonly string[], db: CustomShellDb, now: Date): Promise<Map<string, { address: string; from: string; at: Date }>> {
  const rows = await db
    .select({ id: promoAccounts.id, address: promoEmails.address, at: promoEmails.warnedAt })
    .from(promoAccounts)
    .innerJoin(promoEmails, eq(promoEmails.id, promoAccounts.emailId))
    .where(and(eq(promoAccounts.userId, userId), inArray(promoAccounts.id, [...accountIds]), isNotNull(promoAccounts.profileId), gte(promoEmails.warnedAt, new Date(now.getTime() - MAIL_RECENT_MS))))
  return new Map(rows.flatMap((row) => (row.at ? [[row.id, { address: row.address, from: webInboxOf(row.address) === "outlook" ? "Microsoft" : "Google", at: row.at }] as const] : [])))
}

/** The apps the brake is on for (part 11). */
export async function brakedApps(userId: string, db: CustomShellDb = defaultDb): Promise<Map<string, Date>> {
  const rows = await db.select({ app: promoAppBrakes.app, at: promoAppBrakes.brakedAt }).from(promoAppBrakes).where(eq(promoAppBrakes.userId, userId))
  return new Map(rows.map((row) => [row.app, row.at]))
}

/** Whether the brake holds this app's accounts (part 11). */
export async function isBraked(userId: string, app: string, db: CustomShellDb = defaultDb): Promise<boolean> {
  const [row] = await db
    .select({ app: promoAppBrakes.app })
    .from(promoAppBrakes)
    .where(and(eq(promoAppBrakes.userId, userId), eq(promoAppBrakes.app, app)))
    .limit(1)
  return Boolean(row)
}
