import { and, desc, eq, inArray, isNull, lt, ne, or, sql } from "drizzle-orm"

import { EMAIL_PROVIDER_NAMES } from "@/lib/account-emails/tasks"
import { appName } from "@/lib/bans/options"
import {
  dollars,
  NUMBER_SERVICE_NAMES,
  numberAppForNetwork,
  numberIsLive,
  numberWords,
  serviceForCountry,
  type NumberApp,
  type NumberKind,
  type NumberService,
  type NumberStatus,
} from "@/lib/phone-numbers/options"
import { NOTICE_HEADINGS } from "@/lib/social/notice-words"
import { handleWords } from "@/lib/social/networks"
import { promoEmailTasks } from "@/server/account-emails/schema"
import { uuid } from "@/server/auth/security"
import { numberBanCounts } from "@/server/bans/rules"
import { promoProfiles, promoProxies } from "@/server/browser/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { queueScreenInput } from "@/server/phones/screens"
import { promoPhones } from "@/server/phones/schema"
import { refuseMixedNumber } from "@/server/social/apart"
import { queueJob } from "@/server/social/jobs"
import { ringBell } from "@/server/social/notices"
import { promoAccounts, promoJobs } from "@/server/social/schema"

import { promoPhoneNumbers } from "./schema"
import type { NumberClient, NumberReading, ReceivedText } from "./services"
import { numberClientFor, readBalance } from "./settings"

/**
 * Phone numbers for texted codes (workspace/tasks/Numbers/01-texted-code-numbers.md).
 *
 * A throwaway on a browser profile or a Wi-Fi phone gets a number from the
 * box on its right panel, or from the add-account window. The number's
 * country is the account's proxy's (Tyler, 14 Dec 2026: "Always the
 * proxy's"): the US comes from TextVerified, every other country from SMSPool.
 * Important accounts and accounts on a SIM phone never get one: they have a
 * real SIM.
 *
 * When a code comes, it shows in the box, rings the bell, and is typed for
 * you (Tyler: all three): into the account's browser by a job, or on a Wi-Fi
 * phone through its screen while a person has control of it.
 */

export type NumberRow = typeof promoPhoneNumbers.$inferSelect

/** Where a number is wanted: an account that exists, a mailbox being made in a profile (Emails task 02, part 5), or the profile or phone picked in the add-account window. */
export type NumberTarget = { accountId: string } | { emailTaskId: string } | { profileId: string | null; phoneId: string | null; platform: string }

const NUMBER_WORDS = {
  gone: "That number is not there any more. Refresh the page.",
  important: "Important accounts run on a phone with its own SIM, so they never get a bought number.",
  sim: "This account's phone has its own SIM, so its codes come to the phone's Messages. It needs no bought number.",
  retired: "This account is retired. Bring it back before getting it a number.",
  nowhere: "Pick where the account runs first: a browser profile or a Wi-Fi phone.",
  noProxy: "Pick a proxy for it first. The number comes from the proxy's country.",
  network: (network: string) => `Numbers are bought for Instagram, Threads, TikTok, YouTube and Reddit accounts. ${appName(network)} is not one of them.`,
  banned: (network: string) => `This number was used by a banned ${appName(network)} account. Get a new number for this ${appName(network)} account.`,
  priceUp: (cents: number, kind: NumberKind) => `The price went up to ${dollars(cents)}. Press ${kind === "rented" ? "Rent" : "Get a number"} again to pay that.`,
} as const

/** What the box needs to know about where a number is wanted. */
type Place = { platform: string; importance: "important" | "throwaway"; movingToPhoneId: string | null; accountId: string | null; handle: string; country: string }

/** The two letters of the country a profile's or a Wi-Fi phone's proxy comes out in, from its last test or as typed. '' when not known. */
async function proxyCountry(proxyId: string | null, db: CustomShellDb): Promise<string> {
  if (!proxyId) return ""
  const [proxy] = await db.select({ country: promoProxies.country, test: promoProxies.lastTestResult }).from(promoProxies).where(eq(promoProxies.id, proxyId)).limit(1)
  const country = (proxy?.test?.country || proxy?.country || "").trim().toUpperCase().slice(0, 2)
  return /^[A-Z]{2}$/.test(country) ? country : ""
}

/** The place's country, or a sentence saying why it gets no number. */
async function placeFor(userId: string, target: NumberTarget, db: CustomShellDb): Promise<Place> {
  let profileId: string | null
  let phoneId: string | null
  let place: Omit<Place, "country">
  if ("accountId" in target) {
    const [account] = await db
      .select()
      .from(promoAccounts)
      .where(and(eq(promoAccounts.id, target.accountId), eq(promoAccounts.userId, userId)))
      .limit(1)
    if (!account) throw new Error("That account is not there any more.")
    if (account.retiredAt) throw new Error(NUMBER_WORDS.retired)
    if (account.importance === "important" || account.movingToPhoneId) throw new Error(NUMBER_WORDS.important)
    profileId = account.profileId
    phoneId = account.phoneId
    place = { platform: account.platform, importance: account.importance, movingToPhoneId: account.movingToPhoneId, accountId: account.id, handle: account.handle }
  } else if ("emailTaskId" in target) {
    const [task] = await db
      .select({ profileId: promoEmailTasks.profileId, provider: promoEmailTasks.provider })
      .from(promoEmailTasks)
      .where(and(eq(promoEmailTasks.id, target.emailTaskId), eq(promoEmailTasks.userId, userId), eq(promoEmailTasks.kind, "sign_up")))
      .limit(1)
    if (!task) throw new Error("That is finished or was dropped already. Start it again.")
    profileId = task.profileId
    phoneId = null
    place = { platform: task.provider, importance: "throwaway", movingToPhoneId: null, accountId: null, handle: "" }
  } else {
    profileId = target.profileId
    phoneId = target.phoneId
    place = { platform: target.platform, importance: "throwaway", movingToPhoneId: null, accountId: null, handle: "" }
  }
  if (!numberAppForNetwork(place.platform)) throw new Error(NUMBER_WORDS.network(place.platform))
  if (phoneId) {
    const [phone] = await db
      .select({ connection: promoPhones.connection, proxyId: promoPhones.proxyId })
      .from(promoPhones)
      .where(and(eq(promoPhones.id, phoneId), eq(promoPhones.userId, userId)))
      .limit(1)
    if (!phone) throw new Error("That phone is not there any more.")
    if (phone.connection !== "wifi") throw new Error(NUMBER_WORDS.sim)
    const country = await proxyCountry(phone.proxyId, db)
    if (!country) throw new Error(NUMBER_WORDS.noProxy)
    return { ...place, country }
  }
  if (!profileId) throw new Error(NUMBER_WORDS.nowhere)
  const [profile] = await db
    .select({ proxyId: promoProfiles.proxyId })
    .from(promoProfiles)
    .where(and(eq(promoProfiles.id, profileId), eq(promoProfiles.userId, userId)))
    .limit(1)
  if (!profile) throw new Error("That browser profile is not there any more.")
  const country = await proxyCountry(profile.proxyId, db)
  if (!country) throw new Error(NUMBER_WORDS.noProxy)
  return { ...place, country }
}

/** The people the low-balance bell rings for: whoever has bought a number. */
async function numberOwners(db: CustomShellDb): Promise<string[]> {
  const rows = await db.selectDistinct({ userId: promoPhoneNumbers.userId }).from(promoPhoneNumbers)
  return rows.map((row) => row.userId)
}

export type NumberQuote = {
  service: NumberService
  country: string
  priceCents: number
  /** The service's balance just read, or null when it would not say. */
  balanceCents: number | null
}

/** What the box shows before buying: the service, the country, the price and the balance. Nothing is bought. */
export async function quoteNumber(
  userId: string,
  target: NumberTarget,
  app: NumberApp,
  kind: NumberKind,
  db: CustomShellDb = defaultDb,
  client?: NumberClient
): Promise<NumberQuote> {
  const place = await placeFor(userId, target, db)
  const service = serviceForCountry(place.country)
  const using = client ?? (await numberClientFor(service, db))
  const priceCents = await using.quoteCents(app, kind, place.country)
  const balanceCents = await readBalance(service, [userId], db, new Date(), using).catch(() => null)
  return { service, country: place.country, priceCents, balanceCents }
}

/**
 * A number refused for this account: one an account of the same network
 * lost to a counted ban (part 5; Tyler, 14 Dec 2026: "Refuse for that app"),
 * or one holding an account of the other group.
 */
async function refuseNumberFor(userId: string, place: Place, numberId: string, db: CustomShellDb): Promise<void> {
  const counts = (await numberBanCounts(userId, [numberId], db)).get(numberId) ?? {}
  if ((counts[place.platform] ?? 0) > 0) throw new Error(NUMBER_WORDS.banned(place.platform))
  await refuseMixedNumber(userId, { id: place.accountId, handle: place.handle, platform: place.platform, importance: place.importance, movingToPhoneId: place.movingToPhoneId }, numberId, db)
}

/**
 * Buys a number (part 3). The price is read again on the server and must not
 * be over what the box showed, and the purchase itself is capped at that
 * price. The box sends one purchase key per price it shows and keeps it until
 * that purchase succeeds, so pressing again after a request that failed on
 * the way back gets the same order from the service, and the same order is
 * never saved or counted twice. A number the service hands out that is refused for this account
 * (banned on its network, or holding the other group) is given straight back:
 * a one-time one is cancelled for the money back, a rented one is told not to
 * renew, and the sentence says so.
 *
 * Returns the number's id. For an account that exists, or a mailbox being
 * made, the number goes onto it at once; from the add-account window it waits for Add account.
 */
export async function buyNumber(
  userId: string,
  target: NumberTarget,
  app: NumberApp,
  kind: NumberKind,
  shownCents: number,
  purchaseKey: string,
  db: CustomShellDb = defaultDb,
  now: Date = new Date(),
  client?: NumberClient
): Promise<string> {
  const place = await placeFor(userId, target, db)
  // A number still live on the account is the answer: most often a press repeated after the first one worked.
  const live = place.accountId ? await liveOrKeptNumber(userId, place.accountId, db) : "emailTaskId" in target ? await liveTaskNumber(userId, target.emailTaskId, db) : null
  if (live) return live
  const service = serviceForCountry(place.country)
  const using = client ?? (await numberClientFor(service, db))
  const price = await using.quoteCents(app, kind, place.country)
  if (price > shownCents) throw new Error(NUMBER_WORDS.priceUp(price, kind))
  const purchase = await using.buy(app, kind, place.country, shownCents, purchaseKey)

  const [old] = await db
    .select()
    .from(promoPhoneNumbers)
    .where(and(eq(promoPhoneNumbers.userId, userId), eq(promoPhoneNumbers.digits, purchase.digits)))
    .limit(1)
  // The same order answered again for a repeated press: already saved, and counted once.
  if (old && old.service === service && old.externalId === purchase.externalId) {
    await putNumberOn(target, place, old.id, db, now)
    return old.id
  }
  if (old) {
    try {
      await refuseNumberFor(userId, place, old.id, db)
    } catch (refusal) {
      const words = refusal instanceof Error ? refusal.message : String(refusal)
      if (kind === "one_time") {
        const back = await using.cancel(purchase.externalId).catch(() => false)
        throw new Error(
          `${NUMBER_SERVICE_NAMES[service]} gave ${numberWords(purchase.digits)}, and Content refused it: ${words} ${back ? "Content cancelled it and the money went back to your balance." : `Content could not cancel it, so cancel it on ${NUMBER_SERVICE_NAMES[service]}.`} Press Get a number again.`
        )
      }
      await using.stopRenewing(purchase.externalId).catch(() => undefined)
      throw new Error(
        `${NUMBER_SERVICE_NAMES[service]} gave ${numberWords(purchase.digits)}, and Content refused it: ${words} Content told it not to renew; ask ${NUMBER_SERVICE_NAMES[service]} for a refund of this month. Press Rent again.`
      )
    }
  }

  const status: NumberStatus = kind === "rented" ? (purchase.renewing ? "active" : "ending") : "waiting"
  const values = {
    service,
    externalId: purchase.externalId,
    kind,
    status,
    country: place.country,
    endsAt: purchase.endsAt,
    renewing: purchase.renewing,
    lastCode: "",
    lastCodeAt: null,
    lastSmsId: "",
    codeTypedTo: "",
    readAt: now,
    updatedAt: now,
  }
  let numberId: string
  if (old) {
    numberId = old.id
    await db
      .update(promoPhoneNumbers)
      .set({ ...values, apps: [...new Set([...old.apps, app])], costCents: old.costCents + purchase.costCents })
      .where(eq(promoPhoneNumbers.id, old.id))
  } else {
    numberId = uuid()
    await db.insert(promoPhoneNumbers).values({ id: numberId, userId, digits: purchase.digits, apps: [app], costCents: purchase.costCents, createdAt: now, ...values })
  }
  await putNumberOn(target, place, numberId, db, now)
  // The balance just changed; reading it again keeps the box and the low-balance bell right.
  await readBalance(service, [userId], db, now, using).catch(() => undefined)
  return numberId
}

/** Onto the account, or onto the mailbox being made. From the add-account window it waits for Add account. */
async function putNumberOn(target: NumberTarget, place: Place, numberId: string, db: CustomShellDb, now: Date): Promise<void> {
  if (place.accountId) await db.update(promoAccounts).set({ phoneNumberId: numberId, updatedAt: now }).where(eq(promoAccounts.id, place.accountId))
  else if ("emailTaskId" in target) await db.update(promoEmailTasks).set({ numberId, updatedAt: now }).where(eq(promoEmailTasks.id, target.emailTaskId))
}

/** The number a mailbox's sign-up already has, while it still takes texts. */
async function liveTaskNumber(userId: string, taskId: string, db: CustomShellDb): Promise<string | null> {
  const [current] = await db
    .select({ id: promoPhoneNumbers.id, status: promoPhoneNumbers.status })
    .from(promoEmailTasks)
    .innerJoin(promoPhoneNumbers, eq(promoPhoneNumbers.id, promoEmailTasks.numberId))
    .where(and(eq(promoEmailTasks.id, taskId), eq(promoEmailTasks.userId, userId)))
    .limit(1)
  return current && numberIsLive(current.status) ? current.id : null
}

/**
 * The number already on an account, when it gets no other: one still live is
 * returned as it is, and one a code came to is refused, because an account
 * keeps the number it signed up with (Part 1) and a later ban must copy the
 * number the network saw. A number that never got a code can be replaced.
 */
async function liveOrKeptNumber(userId: string, accountId: string, db: CustomShellDb): Promise<string | null> {
  const [current] = await db
    .select({ id: promoPhoneNumbers.id, digits: promoPhoneNumbers.digits, lastCode: promoPhoneNumbers.lastCode, status: promoPhoneNumbers.status })
    .from(promoAccounts)
    .innerJoin(promoPhoneNumbers, eq(promoPhoneNumbers.id, promoAccounts.phoneNumberId))
    .where(and(eq(promoAccounts.id, accountId), eq(promoAccounts.userId, userId)))
    .limit(1)
  if (!current) return null
  if (current.lastCode) throw new Error(`This account signed up with ${numberWords(current.digits)}, so it keeps that number.`)
  return numberIsLive(current.status) ? current.id : null
}

async function numberById(userId: string, numberId: string, db: CustomShellDb): Promise<NumberRow> {
  const [row] = await db
    .select()
    .from(promoPhoneNumbers)
    .where(and(eq(promoPhoneNumbers.id, numberId), eq(promoPhoneNumbers.userId, userId)))
    .limit(1)
  if (!row) throw new Error(NUMBER_WORDS.gone)
  return row
}

/**
 * Puts a number bought in the add-account window onto the account just
 * added (part 3). Refused, before anything is written, by the same rules a
 * purchase meets.
 */
export async function attachNumber(userId: string, accountId: string, numberId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  await numberById(userId, numberId, db)
  const place = await placeFor(userId, { accountId }, db)
  await refuseNumberFor(userId, place, numberId, db)
  await db.update(promoAccounts).set({ phoneNumberId: numberId, updatedAt: now }).where(eq(promoAccounts.id, accountId))
}

/** Refuses a number for an account about to be added, before the account is written. */
export async function refuseNumberForNewAccount(
  userId: string,
  numberId: string,
  target: { profileId: string | null; phoneId: string | null; platform: string },
  db: CustomShellDb = defaultDb
): Promise<void> {
  await numberById(userId, numberId, db)
  const place = await placeFor(userId, target, db)
  await refuseNumberFor(userId, place, numberId, db)
}

/**
 * Cancels a one-time number waiting for its code (part 3; Tyler, 14 Dec 2026:
 * "Only when I press Cancel"). The service gives the money back when no code
 * came. Returns whether it did.
 */
export async function cancelNumber(userId: string, numberId: string, db: CustomShellDb = defaultDb, now: Date = new Date(), client?: NumberClient): Promise<boolean> {
  const number = await numberById(userId, numberId, db)
  if (number.kind !== "one_time") throw new Error("A rented number is not cancelled. Press Stop renewing, and it ends with its month.")
  if (number.status !== "waiting") throw new Error("This number is not waiting for a code any more, so there is nothing to cancel.")
  const back = await (client ?? (await numberClientFor(number.service, db))).cancel(number.externalId)
  await db.update(promoPhoneNumbers).set({ status: "cancelled", updatedAt: now }).where(eq(promoPhoneNumbers.id, number.id))
  await readBalance(number.service, [userId], db, now, client).catch(() => undefined)
  return back
}

/**
 * Tells a rented number not to renew (part 6). It still takes texts to the
 * end of its month. Pressed on the number, or done by the upkeep when every
 * account on it is retired.
 */
export async function stopRenewingNumber(userId: string, numberId: string, db: CustomShellDb = defaultDb, now: Date = new Date(), client?: NumberClient): Promise<void> {
  const number = await numberById(userId, numberId, db)
  if (number.kind !== "rented") throw new Error("Only a rented number renews.")
  if (number.status !== "active") return
  await (client ?? (await numberClientFor(number.service, db))).stopRenewing(number.externalId)
  await db.update(promoPhoneNumbers).set({ status: "ending", renewing: false, updatedAt: now }).where(eq(promoPhoneNumbers.id, number.id))
}

/**
 * Numbers' Select (part 7): Stop renewing or Cancel on every ticked number in
 * one request. A number it does not apply to, or that the service refused, is
 * kept as it was and counted as skipped. `unconfirmed` holds the cancelled ones
 * whose money the service did not say went back.
 */
export async function actOnNumbers(
  userId: string,
  ids: readonly string[],
  action: "stop" | "cancel",
  db: CustomShellDb = defaultDb,
  now: Date = new Date(),
  client?: NumberClient
): Promise<{ completed: string[]; skipped: string[]; unconfirmed: string[] }> {
  const completed: string[] = []
  const unconfirmed: string[] = []
  const skipped: string[] = []
  for (const id of new Set(ids)) {
    try {
      const number = await numberById(userId, id, db)
      const applies = action === "stop" ? number.kind === "rented" && number.status === "active" : number.status === "waiting"
      if (!applies) {
        skipped.push(id)
        continue
      }
      if (action === "stop") await stopRenewingNumber(userId, id, db, now, client)
      else if (!(await cancelNumber(userId, id, db, now, client))) unconfirmed.push(id)
      completed.push(id)
    } catch (error) {
      console.error(`Could not ${action === "stop" ? "stop renewing" : "cancel"} number ${id}`, error)
      skipped.push(id)
    }
  }
  return { completed, skipped, unconfirmed }
}

/** The status a reading leaves a number in. */
function statusAfter(number: NumberRow, reading: NumberReading, gotCode: boolean): NumberStatus {
  if (number.kind === "rented") return reading.state === "active" ? "active" : reading.state === "ending" ? "ending" : "ended"
  if (gotCode || reading.state === "done") return number.lastCode || gotCode ? "got_code" : "ended"
  if (reading.state === "cancelled") return "cancelled"
  if (reading.state === "ended") return "ended"
  return "waiting"
}

/** The newest text with a code that this number has not handled yet, or null. */
function newestNewCode(number: NumberRow, texts: readonly ReceivedText[]): (ReceivedText & { code: string }) | null {
  const withCode = texts.filter((text): text is ReceivedText & { code: string } => Boolean(text.code)).sort((a, b) => b.at.getTime() - a.at.getTime())
  const newest = withCode[0]
  if (!newest || newest.id === number.lastSmsId) return null
  // A text from before the number's current purchase belongs to an earlier buyer or an earlier code.
  if (number.lastCodeAt && newest.at.getTime() <= number.lastCodeAt.getTime()) return null
  return newest
}

/**
 * Asks the service about one number (the open box every few seconds, and the
 * upkeep), keeps what it says, and handles a new code: in the box, on the
 * bell, and typed for you (part 4).
 */
export async function checkNumber(
  number: NumberRow,
  db: CustomShellDb = defaultDb,
  now: Date = new Date(),
  client?: NumberClient
): Promise<NumberRow> {
  const reading = await (client ?? (await numberClientFor(number.service, db))).read(number.externalId, number.kind)
  const fresh = newestNewCode(number, reading.texts)
  const set: Partial<NumberRow> = { readAt: now, updatedAt: now, status: statusAfter(number, reading, Boolean(fresh)) }
  if (reading.endsAt) set.endsAt = reading.endsAt
  if (number.kind === "rented") set.renewing = reading.state === "active"
  if (!fresh) {
    await db.update(promoPhoneNumbers).set(set).where(eq(promoPhoneNumbers.id, number.id))
    return { ...number, ...set }
  }
  // The code is claimed in one write, so the box and the upkeep checking at
  // the same moment never ring or type it twice.
  const smsId = fresh.id.slice(0, 80)
  const claim = { ...set, lastCode: fresh.code, lastCodeAt: fresh.at > now ? now : fresh.at, lastSmsId: smsId }
  const claimed = await db
    .update(promoPhoneNumbers)
    .set(claim)
    .where(and(eq(promoPhoneNumbers.id, number.id), ne(promoPhoneNumbers.lastSmsId, smsId)))
    .returning({ id: promoPhoneNumbers.id })
  if (!claimed.length) return { ...number, ...claim }
  const codeTypedTo = await deliverCode(number, fresh.code, fresh.id, db, now)
  await db.update(promoPhoneNumbers).set({ codeTypedTo }).where(eq(promoPhoneNumbers.id, number.id))
  return { ...number, ...claim, codeTypedTo }
}

/** Checks one of the person's numbers by id, for the box. */
export async function checkNumberById(userId: string, numberId: string, db: CustomShellDb = defaultDb, now: Date = new Date(), client?: NumberClient): Promise<NumberRow> {
  return checkNumber(await numberById(userId, numberId, db), db, now, client)
}

/** A code is typed only while it is this fresh. */
export const CODE_FRESH_MS = 10 * 60_000

/**
 * A new code (part 4): the bell rings, and the code is sent to be typed
 * into each account on the number that is still in use, in its browser by a
 * `texted_code` job, or on a Wi-Fi phone through its screen while a person
 * has control. Returns where it went: "browser", "phone" or ''.
 */
async function deliverCode(number: NumberRow, code: string, smsId: string, db: CustomShellDb, now: Date): Promise<string> {
  const accounts = await db
    .select({ id: promoAccounts.id, platform: promoAccounts.platform, handle: promoAccounts.handle, profileId: promoAccounts.profileId, phoneId: promoAccounts.phoneId })
    .from(promoAccounts)
    .where(and(eq(promoAccounts.phoneNumberId, number.id), isNull(promoAccounts.retiredAt)))
    .orderBy(desc(promoAccounts.createdAt))
  const first = accounts[0]
  // A mailbox being made in a profile: the code is never typed by itself there, so it shows and rings only (Emails task 02, part 5).
  const [making] = first
    ? []
    : await db.select({ profileId: promoEmailTasks.profileId, provider: promoEmailTasks.provider }).from(promoEmailTasks).where(eq(promoEmailTasks.numberId, number.id)).limit(1)
  const who = first
    ? handleWords(first.platform, first.handle) || `a new ${appName(first.platform)} account`
    : making
      ? `a new ${EMAIL_PROVIDER_NAMES[making.provider]} mailbox`
      : numberWords(number.digits)
  await ringBell(
    number.userId,
    {
      kind: "texted_code",
      // One notice per text, so a second code never takes the first one's place.
      targetId: `${number.id}:${smsId}`,
      message: `${NOTICE_HEADINGS.texted_code} ${who}${first ? ` on ${appName(first.platform)}` : ""}: ${code}`,
      detail: `Texted to ${numberWords(number.digits)}. ${making ? "Click in the box on the sign-up page, then click Type the code." : "It is in the Get a number box on the account's right panel too."}`,
      href: first ? `/admin/projects?section=accounts&open=${first.id}` : making ? `/admin/anti-detect?section=profiles&open=${making.profileId}&browser=${making.profileId}` : `/admin/anti-detect?section=numbers&open=${number.id}`,
    },
    db,
    now
  )
  let typedTo = ""
  for (const account of accounts) {
    if (account.profileId) {
      await queueTextedCode(number.userId, account.id, account.profileId, code, db, now)
      typedTo = "browser"
    } else if (account.phoneId) {
      const [phone] = await db
        .select({ controlUntil: promoPhones.controlUntil, connection: promoPhones.connection })
        .from(promoPhones)
        .where(eq(promoPhones.id, account.phoneId))
        .limit(1)
      // Only while a person has the phone's screen open with control on: they are signing it up there.
      if (phone?.connection === "wifi" && phone.controlUntil && phone.controlUntil > now) {
        try {
          queueScreenInput(account.phoneId, { kind: "text", text: code })
          typedTo = typedTo || "phone"
        } catch (error) {
          console.error(`Could not type a texted code on phone ${account.phoneId}`, error)
        }
      }
    }
  }
  return typedTo
}

/** Queues the code to be typed into the account's browser; a code still waiting there is replaced by the newer one. */
async function queueTextedCode(userId: string, accountId: string, profileId: string, code: string, db: CustomShellDb, now: Date): Promise<void> {
  await db
    .delete(promoJobs)
    .where(
      and(
        eq(promoJobs.userId, userId),
        eq(promoJobs.kind, "texted_code"),
        eq(promoJobs.status, "queued"),
        sql`${promoJobs.payload}->>'accountId' = ${accountId}`
      )
    )
  await queueJob(userId, "texted_code", { accountId, profileId, code, sentAt: now.toISOString() }, db)
}

/** How often the upkeep asks about a waiting one-time number, and about a rental. */
const WAITING_GAP_MS = 10_000
const RENTAL_GAP_MS = 60_000
const RENEWAL_GAP_MS = 10 * 60_000

let lastRenewalLookAt = 0

/**
 * The Numbers upkeep, on the ticker: every pass, each one-time number still
 * waiting for its code; each minute, each live rental. Every ten minutes, a
 * rental whose accounts are all retired is told not to renew (part 6; Tyler:
 * "Stop renewing"), and each service's balance is read for the bell (part 8).
 * One number that fails is logged and the rest carry on.
 */
export async function numbersUpkeep(db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const due = await db
    .select()
    .from(promoPhoneNumbers)
    .where(
      or(
        and(eq(promoPhoneNumbers.status, "waiting"), or(isNull(promoPhoneNumbers.readAt), lt(promoPhoneNumbers.readAt, new Date(now.getTime() - WAITING_GAP_MS)))),
        and(
          inArray(promoPhoneNumbers.status, ["active", "ending"]),
          or(isNull(promoPhoneNumbers.readAt), lt(promoPhoneNumbers.readAt, new Date(now.getTime() - RENTAL_GAP_MS)))
        )
      )
    )
    .orderBy(promoPhoneNumbers.readAt)
    .limit(30)
  for (const number of due) {
    try {
      await checkNumber(number, db, now)
    } catch (error) {
      console.error(`Could not read number ${number.id} from ${number.service}`, error)
      // Read again on a later pass, not on every one.
      await db.update(promoPhoneNumbers).set({ readAt: now }).where(eq(promoPhoneNumbers.id, number.id))
    }
  }
  if (now.getTime() - lastRenewalLookAt < RENEWAL_GAP_MS) return
  lastRenewalLookAt = now.getTime()
  await stopRetiredRentals(db, now)
  const owners = await numberOwners(db)
  if (!owners.length) return
  for (const service of ["textverified", "smspool"] as const) {
    await readBalance(service, owners, db, now).catch(() => undefined)
  }
}

/** Rentals still renewing whose accounts are all retired (an account added, then retired). A rental with no account at all is left. */
export async function stopRetiredRentals(db: CustomShellDb = defaultDb, now: Date = new Date(), client?: NumberClient): Promise<number> {
  const rentals = await db.select().from(promoPhoneNumbers).where(eq(promoPhoneNumbers.status, "active"))
  let stopped = 0
  for (const rental of rentals) {
    const accounts = await db.select({ retiredAt: promoAccounts.retiredAt }).from(promoAccounts).where(eq(promoAccounts.phoneNumberId, rental.id))
    if (!accounts.length || accounts.some((account) => !account.retiredAt)) continue
    try {
      await stopRenewingNumber(rental.userId, rental.id, db, now, client)
      stopped += 1
    } catch (error) {
      console.error(`Could not stop number ${rental.id} renewing`, error)
    }
  }
  return stopped
}
