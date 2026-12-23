import { createHmac, timingSafeEqual } from "node:crypto"

import { and, asc, eq, isNotNull, sql } from "drizzle-orm"

import { wallClockAt } from "@/lib/events/event-time"
import { dayText, readDeal, REAL_ESTATE_DAYS, type Deal } from "@/lib/real-estate/real-estate-fields"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { fitPropertySpots } from "@/server/directory/featured"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { siteTimeZone } from "@/server/directory/settings"
import { siteForJobs } from "@/server/jobs/site"
import { linkSigningKey } from "@/server/promotions/follows"
import { feeText } from "@/lib/real-estate/real-estate-settings"
import { keepFeeFor, startPostingCheckout, type PostingStripe } from "@/server/real-estate/posting-fee"
import { returnUnpaidAndTell } from "@/server/real-estate/decisions"
import { forgetOldEnquiries } from "@/server/real-estate/enquiries"
import { isAProperty } from "@/server/real-estate/lister"
import { endActiveRealEstate, thisRealEstate } from "@/server/real-estate/real-estate"
import { mailEndingSoon, type SendRealEstateMail } from "@/server/real-estate/real-estate-mail"
import { forgetOldRentalApplications } from "@/server/real-estate/rental-applications"
import { siteRealEstate } from "@/server/real-estate/schema"
import { sweepUnconfirmedRealEstate } from "@/server/real-estate/submissions"
import { customShellUsers } from "@/server/schema"

/**
 * What the background does for properties by itself (task real-estate/01,
 * Parts 6 and 7): ends a property when its days run out, and emails its poster
 * seven days before that with a way to keep it up. It also deletes enquiries
 * and viewing bookings 90 days after a property ends, and rental applications
 * 30 days after (Parts 32, 36 and 37).
 */

const DAY_MS = 24 * 60 * 60 * 1000

/** How long before the end the reminder goes. */
const REMINDER_DAYS = 7

/** Ends every property whose days have run out, on every site. Public pages check the time themselves. */
export function endDueRealEstate(database: CustomShellDb = db, at: Date = now()) {
  return endActiveRealEstate(sql`${siteRealEstate.endsAt} <= ${at.toISOString()}::timestamptz`, "expired", database, at)
}

// ---------------------------------------------------------------------------
// Keep it up
// ---------------------------------------------------------------------------

/**
 * A signature over the property and the end date the reminder was about.
 * Without it anybody who guessed an id could keep a property up. The end date
 * is part of it, so a link works once: keeping the property up moves the date,
 * and the old link stops matching.
 */
function keepToken(propertyId: string, endsAt: Date) {
  return createHmac("sha256", linkSigningKey())
    .update(`real-estate-keep:${propertyId}:${endsAt.toISOString()}`, "utf8")
    .digest("hex")
    .slice(0, 32)
}

function tokenMatches(propertyId: string, endsAt: Date, token: string) {
  const expected = Buffer.from(keepToken(propertyId, endsAt), "utf8")
  const provided = Buffer.from(token, "utf8")
  // Constant time, so the answer cannot be worked out a character at a time.
  return expected.length === provided.length && timingSafeEqual(expected, provided)
}

/** The link in the reminder email, on the site the email is from. */
export function buildKeepUrl(siteUrl: string, propertyId: string, endsAt: Date) {
  const params = new URLSearchParams({ p: propertyId, t: keepToken(propertyId, endsAt) })
  return `${siteUrl}/real-estate/keep?${params.toString()}`
}

/** What the page the link opens says. `used` covers a link that was already used and one nobody sent. */
export type KeepLink =
  | {
      state: "ready"
      title: string
      deal: Deal
      days: number
      endDay: string
      newEndDay: string
      /** What another stretch costs, as "$40", for a property its poster pays for. Empty for a free one. */
      price: string
    }
  | { state: "kept"; title: string; newEndDay: string }
  /** A paid property: where to pay for the next stretch. The days are added when the payment arrives. */
  | { state: "pay"; url: string }
  | { state: "used" }
  | { state: "problem"; words: string }

async function keepRow(siteId: string, propertyId: string, database: CustomShellDb) {
  const [row] = await database
    .select({
      title: siteRealEstate.title,
      deal: siteRealEstate.deal,
      status: siteRealEstate.status,
      endReason: siteRealEstate.endReason,
      endsAt: siteRealEstate.endsAt,
      pays: siteRealEstate.pays,
      posterEmail: siteRealEstate.posterEmail,
      enquiryEmail: siteRealEstate.enquiryEmail,
    })
    .from(siteRealEstate)
    .where(and(thisRealEstate(siteId, propertyId), isAProperty))
    .limit(1)
  return row ?? null
}

/**
 * Whether this link can still keep its property up, and until when. It can
 * while the property is active, and after its days ran out for as long as the
 * new end date is still ahead. A property that sold, was rented or was taken
 * down stays down.
 */
function keepable(row: NonNullable<Awaited<ReturnType<typeof keepRow>>>, token: string, propertyId: string, at: Date) {
  if (!row.endsAt || !tokenMatches(propertyId, row.endsAt, token)) return null
  const ranOut = row.status === "ended" && row.endReason === "expired"
  if (row.status !== "active" && !ranOut) return null
  const deal = readDeal(row.deal)
  const newEndsAt = new Date(row.endsAt.getTime() + REAL_ESTATE_DAYS[deal] * DAY_MS)
  return newEndsAt > at ? { deal, endsAt: row.endsAt, newEndsAt } : null
}

/** Reads the link and changes nothing: an email scanner opens links too. */
export async function readKeepLink(
  siteId: string,
  propertyId: string,
  token: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<KeepLink> {
  const row = await keepRow(siteId, propertyId, database)
  const can = row && keepable(row, token, propertyId, at)
  if (!row || !can) return { state: "used" }
  const [timeZone, fee] = await Promise.all([
    siteTimeZone(siteId, database),
    keepFeeFor(siteId, { pays: row.pays, deal: can.deal }, database),
  ])
  const day = (moment: Date) => dayText(wallClockAt(timeZone, moment).slice(0, 10))
  return {
    state: "ready",
    title: row.title,
    deal: can.deal,
    days: REAL_ESTATE_DAYS[can.deal],
    endDay: day(can.endsAt),
    newEndDay: day(can.newEndsAt),
    price: fee ? feeText(fee.cents, fee.currency) : "",
  }
}

/**
 * The page's one button: adds the property's days to its old end date, 90 for
 * a sale and 30 for a rental. The end date it was signed for is part of the
 * write, so two clicks add the days once.
 *
 * A property its poster pays for goes to the payment first (Part 12), and the
 * days are added when the payment arrives. A free one is kept up free.
 */
export async function keepRealEstateUp(
  siteId: string,
  propertyId: string,
  token: string,
  database: CustomShellDb = db,
  at: Date = now(),
  client?: PostingStripe
): Promise<KeepLink> {
  const row = await keepRow(siteId, propertyId, database)
  const can = row && keepable(row, token, propertyId, at)
  if (!row || !can) return { state: "used" }
  if (await keepFeeFor(siteId, { pays: row.pays, deal: can.deal }, database, client ? async () => true : undefined)) {
    const site = await siteForJobs(siteId, database)
    const checkout = await startPostingCheckout(
      site,
      propertyId,
      "keep",
      { email: row.posterEmail || row.enquiryEmail, cancelUrl: buildKeepUrl(site.url, propertyId, can.endsAt) },
      { database, client, at }
    )
    if (checkout.outcome === "pay") return { state: "pay", url: checkout.url }
    if (checkout.outcome === "refused") return { state: "problem", words: checkout.problem }
    const timeZone = await siteTimeZone(siteId, database)
    return { state: "kept", title: row.title, newEndDay: dayText(wallClockAt(timeZone, can.newEndsAt).slice(0, 10)) }
  }
  const [kept] = await database
    .update(siteRealEstate)
    .set({ status: "active", endsAt: can.newEndsAt, endedAt: null, endReason: null, showAsEnded: false, updatedAt: at })
    .where(
      and(
        thisRealEstate(siteId, propertyId),
        isAProperty,
        sql`${siteRealEstate.endsAt} = ${can.endsAt.toISOString()}::timestamptz`,
        sql`(${siteRealEstate.status} = 'active' or (${siteRealEstate.status} = 'ended' and ${siteRealEstate.endReason} = 'expired'))`
      )
    )
    .returning({ id: siteRealEstate.id })
  if (!kept) return { state: "used" }
  clearPublicDirectoryCache(siteId)
  const timeZone = await siteTimeZone(siteId, database)
  return { state: "kept", title: row.title, newEndDay: dayText(wallClockAt(timeZone, can.newEndsAt).slice(0, 10)) }
}

// ---------------------------------------------------------------------------
// The reminder
// ---------------------------------------------------------------------------

/** How many reminders one pass sends, so a long list never holds the ticker. */
const REMINDERS_A_PASS = 25

/**
 * Emails the poster of every active property that ends within seven days and
 * has not been reminded for that end date. The date is written before the
 * email goes and only by the pass that wins the write, so two servers never
 * send two, and a failed email is not sent again and again.
 */
export async function sendEndingReminders(
  database: CustomShellDb = db,
  at: Date = now(),
  send?: SendRealEstateMail
): Promise<number> {
  const due = await database
    .select({
      id: siteRealEstate.id,
      workspaceId: siteRealEstate.workspaceId,
      title: siteRealEstate.title,
      deal: siteRealEstate.deal,
      endsAt: siteRealEstate.endsAt,
      enquiryEmail: siteRealEstate.enquiryEmail,
      formEmail: siteRealEstate.posterEmail,
      posterEmail: customShellUsers.email,
    })
    .from(siteRealEstate)
    .leftJoin(customShellUsers, eq(customShellUsers.id, siteRealEstate.createdByUserId))
    .where(
      and(
        eq(siteRealEstate.status, "active"),
        isAProperty,
        isNotNull(siteRealEstate.endsAt),
        sql`${siteRealEstate.endsAt} > ${at.toISOString()}::timestamptz`,
        sql`${siteRealEstate.endsAt} <= ${new Date(at.getTime() + REMINDER_DAYS * DAY_MS).toISOString()}::timestamptz`,
        sql`${siteRealEstate.remindedFor} is distinct from ${siteRealEstate.endsAt}`
      )
    )
    .orderBy(asc(siteRealEstate.endsAt), asc(siteRealEstate.id))
    .limit(REMINDERS_A_PASS)

  let sent = 0
  for (const property of due) {
    const endsAt = property.endsAt!
    const [mine] = await database
      .update(siteRealEstate)
      .set({ remindedFor: endsAt })
      .where(
        and(
          eq(siteRealEstate.id, property.id),
          eq(siteRealEstate.status, "active"),
          sql`${siteRealEstate.endsAt} = ${endsAt.toISOString()}::timestamptz`,
          sql`${siteRealEstate.remindedFor} is distinct from ${siteRealEstate.endsAt}`
        )
      )
      .returning({ id: siteRealEstate.id })
    const to = property.formEmail || property.posterEmail || property.enquiryEmail
    if (!mine || !to) continue
    const deal = readDeal(property.deal)
    const [site, timeZone] = await Promise.all([
      siteForJobs(property.workspaceId, database),
      siteTimeZone(property.workspaceId, database),
    ])
    const delivered = await mailEndingSoon(
      {
        site,
        property: { workspaceId: property.workspaceId, title: property.title, deal },
        to,
        endDay: dayText(wallClockAt(timeZone, endsAt).slice(0, 10)),
        days: REAL_ESTATE_DAYS[deal],
        keepUrl: buildKeepUrl(site.url, property.id, endsAt),
      },
      send,
      database
    )
    if (delivered) sent += 1
  }
  return sent
}

let lastRunAt = 0
const EVERY_MS = 60 * 1000

/** The background ticker's turn, at most once a minute on this server. Two servers together find nothing twice. */
export async function realEstateTick() {
  const at = Date.now()
  if (at - lastRunAt < EVERY_MS) return
  lastRunAt = at
  await endDueRealEstate()
  await sendEndingReminders()
  await returnUnpaidAndTell()
  await sweepUnconfirmedRealEstate()
  await forgetOldEnquiries()
  // Their files are queued by the database and deleted by the pass that deletes résumés.
  await forgetOldRentalApplications()
  // After the ends above, so a paid featured spot's stored end follows its property's (Part 42).
  await fitPropertySpots()
}
