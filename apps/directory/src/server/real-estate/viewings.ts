import { and, count, eq, ilike, or, sql, type SQL } from "drizzle-orm"

import { type VisitorSort } from "@/lib/directory/visitor-sort"
import { toClock } from "@/lib/events/event-time"
import { cleanApplicantLine } from "@/lib/jobs/application-fields"
import { ENQUIRY_EMAIL_MAX, ENQUIRY_NAME_MAX, isOneEmail } from "@/lib/real-estate/enquiry-fields"
import {
  timeHasPassed,
  VIEWING_ALREADY_YOURS,
  VIEWING_CLOSED,
  VIEWING_PERSON_BUSY,
  VIEWING_TAKEN,
  viewingTimeText,
  type RealEstateViewing,
  type ViewingBookingInput,
} from "@/lib/real-estate/real-estate-times"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { visitorOrder } from "@/server/directory/visitor-order"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { ringBell } from "@/server/my-dashboard/notices"
import { posterLinkFor } from "@/server/real-estate/enquiries"
import type { SendRealEstateMail } from "@/server/real-estate/real-estate-mail"
import { realEstateViewingBookings, realEstateViewingTimes, siteRealEstate } from "@/server/real-estate/schema"
import { buildViewingCancelUrl, cancelTokenMatches, siteClock, stillToCome } from "@/server/real-estate/times"
import { activePropertyForVisitor, countVisitorTry, PER_PERSON_PER_HOUR } from "@/server/real-estate/visitor-forms"
import { mailViewingBooked, mailViewingCancelledByVisitor, mailViewingToPoster } from "@/server/real-estate/visitor-mail"

/**
 * Booking a time to see a property (task real-estate/01, Part 36).
 *
 * **Who can read a booking:** an admin of the site, and the agent who posted
 * the property while their claim is approved.
 *
 * **How long it is kept:** with the enquiries, 90 days after the property
 * ends (`forgetOldEnquiries`).
 */

export type ViewingProblems = Partial<Record<"name" | "email", string>>

export type BookViewingResult =
  | { booked: true; when: string }
  | { booked: false; problem?: string; problems?: ViewingProblems }

/**
 * One visitor booking one time, in this order: the name and email are
 * checked, the hourly limit is counted, then the place is taken. Two people
 * after the last place get one place between them: the second waits on the
 * time's row until the first has counted and written.
 */
export async function bookViewing(
  site: { id: string; name: string; url: string },
  timeId: string,
  input: ViewingBookingInput,
  from: { ip: string; userId: string | null },
  options: { database?: CustomShellDb; send?: SendRealEstateMail; at?: Date } = {}
): Promise<BookViewingResult> {
  const database = options.database ?? db
  const send = options.send ?? sendDirectoryEmail
  const at = options.at ?? now()

  const name = cleanApplicantLine(input.name, ENQUIRY_NAME_MAX)
  const problems: ViewingProblems = {}
  if (!name) problems.name = "Add your name."
  if (!isOneEmail(input.email)) problems.email = "Add an email the confirmation can go to."
  if (Object.keys(problems).length) return { booked: false, problems }
  const email = input.email.trim().toLowerCase().slice(0, ENQUIRY_EMAIL_MAX)

  try {
    await countVisitorTry(`real-estate-viewing-ip:${site.id}:${from.ip}`, PER_PERSON_PER_HOUR, VIEWING_PERSON_BUSY, database)
    await countVisitorTry(`real-estate-viewing-email:${site.id}:${email}`, PER_PERSON_PER_HOUR, VIEWING_PERSON_BUSY, database)
  } catch (error) {
    return { booked: false, problem: (error as Error).message }
  }

  const { wallClock } = await siteClock(site.id, database, at)
  const id = uuid()
  // Made before anything is written, so a server that cannot sign links books nothing.
  const cancelUrl = buildViewingCancelUrl(site.url, id)

  const taken = await database.transaction(async (tx) => {
    // The lock: a second booking of this time waits here.
    const [time] = await tx
      .select({
        propertyId: realEstateViewingTimes.propertyId,
        day: realEstateViewingTimes.day,
        starts: realEstateViewingTimes.starts,
        places: realEstateViewingTimes.places,
      })
      .from(realEstateViewingTimes)
      .where(and(eq(realEstateViewingTimes.id, timeId), eq(realEstateViewingTimes.workspaceId, site.id)))
      .for("update")
    if (!time || timeHasPassed(time.day, time.starts, wallClock)) return { refused: VIEWING_CLOSED }
    const property = await activePropertyForVisitor(site.id, time.propertyId, at, tx)
    if (!property) return { refused: VIEWING_CLOSED }
    const booked = await tx
      .select({ email: realEstateViewingBookings.email })
      .from(realEstateViewingBookings)
      .where(eq(realEstateViewingBookings.timeId, timeId))
    if (booked.some((booking) => booking.email === email)) return { refused: VIEWING_ALREADY_YOURS }
    if (booked.length >= time.places) return { refused: VIEWING_TAKEN }
    await tx.insert(realEstateViewingBookings).values({
      id,
      workspaceId: site.id,
      propertyId: property.id,
      timeId,
      userId: from.userId,
      name,
      email,
      createdAt: at,
    })
    return { property, when: viewingTimeText({ day: time.day, starts: toClock(time.starts) }) }
  })
  if ("refused" in taken) return { booked: false, problem: taken.refused }
  clearPublicDirectoryCache(site.id)

  const { property, when } = taken
  await ringBell(
    {
      siteId: site.id,
      to: { userId: property.ownerUserId },
      text: `New viewing booked at ${property.title}`,
      href: `/my/business/properties?viewings=${property.id}`,
    },
    database
  )
  const inMail = { workspaceId: site.id, title: property.title }
  if (property.enquiryEmail) {
    await mailViewingToPoster(
      {
        site,
        property: inMail,
        to: property.enquiryEmail,
        visitor: { name, email },
        when,
        open: posterLinkFor(site, property, "viewings", "Open the viewings"),
      },
      send,
      database
    )
  }
  await mailViewingBooked(
    { property: inMail, to: email, when, pageUrl: `${site.url}/real-estate/${property.slug}`, cancelUrl },
    send,
    database
  )
  return { booked: true, when }
}

/** What the page a cancel link opens says. `gone` covers a booking already cancelled and a link nobody sent. */
export type ViewingCancelLink =
  | { state: "ready" | "passed" | "cancelled"; title: string; slug: string; when: string }
  | { state: "gone" }

async function bookingFor(siteId: string, bookingId: string, database: CustomShellDb) {
  const [row] = await database
    .select({
      id: realEstateViewingBookings.id,
      name: realEstateViewingBookings.name,
      day: realEstateViewingTimes.day,
      starts: realEstateViewingTimes.starts,
      title: siteRealEstate.title,
      slug: siteRealEstate.slug,
      enquiryEmail: siteRealEstate.enquiryEmail,
    })
    .from(realEstateViewingBookings)
    .innerJoin(realEstateViewingTimes, eq(realEstateViewingTimes.id, realEstateViewingBookings.timeId))
    .innerJoin(siteRealEstate, eq(siteRealEstate.id, realEstateViewingBookings.propertyId))
    .where(and(eq(realEstateViewingBookings.id, bookingId), eq(realEstateViewingBookings.workspaceId, siteId)))
    .limit(1)
  return row ?? null
}

/** Reads a cancel link without changing anything, for the page with the one button. */
export async function readViewingCancelLink(
  siteId: string,
  bookingId: string,
  token: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<ViewingCancelLink> {
  return cancelTokenMatches(bookingId, token) ? readBooking(siteId, bookingId, database, at) : { state: "gone" }
}

async function readBooking(siteId: string, bookingId: string, database: CustomShellDb, at: Date): Promise<ViewingCancelLink> {
  const booking = await bookingFor(siteId, bookingId, database)
  if (!booking) return { state: "gone" }
  const { wallClock } = await siteClock(siteId, database, at)
  const shown = {
    title: booking.title,
    slug: booking.slug,
    when: viewingTimeText({ day: booking.day, starts: toClock(booking.starts) }),
  }
  return { state: timeHasPassed(booking.day, booking.starts, wallClock) ? "passed" : "ready", ...shown }
}

/** Cancels one booking with its link, and tells whoever posted the property that the time is free again. */
export async function cancelViewingBooking(
  site: { id: string },
  bookingId: string,
  token: string,
  options: CancelOptions = {}
): Promise<ViewingCancelLink> {
  if (!cancelTokenMatches(bookingId, token)) return { state: "gone" }
  return cancelBooking(site, bookingId, options)
}

type CancelOptions = { database?: CustomShellDb; send?: SendRealEstateMail; at?: Date }

/** A viewing this account booked, or that was booked with its confirmed email. */
export const bookedBy = (userId: string, email: string | null) =>
  or(eq(realEstateViewingBookings.userId, userId), email ? eq(realEstateViewingBookings.email, email) : undefined)

/** The viewings a member has booked and not been to yet, soonest first (task directory/52, Part 44). */
export async function myViewings(
  siteId: string,
  userId: string,
  email: string | null,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<Pick<RealEstateViewing, "id" | "propertyTitle" | "propertySlug" | "day" | "when">[]> {
  const { wallClock } = await siteClock(siteId, database, at)
  const found = await readViewings(
    and(
      eq(realEstateViewingBookings.workspaceId, siteId),
      bookedBy(userId, email),
      stillToCome(realEstateViewingTimes.day, realEstateViewingTimes.starts, wallClock)
    ),
    wallClock,
    database,
    { limit: 100 }
  )
  return found.map(({ id, propertyTitle, propertySlug, day, when }) => ({ id, propertyTitle, propertySlug, day, when }))
}

/** Cancels one of a member's own viewings, the same as the link in its email does. */
export async function cancelMyViewing(
  site: { id: string },
  bookingId: string,
  who: { userId: string; email: string | null },
  options: CancelOptions = {}
): Promise<ViewingCancelLink> {
  const [mine] = await (options.database ?? db)
    .select({ id: realEstateViewingBookings.id })
    .from(realEstateViewingBookings)
    .where(
      and(
        eq(realEstateViewingBookings.id, bookingId),
        eq(realEstateViewingBookings.workspaceId, site.id),
        bookedBy(who.userId, who.email)
      )
    )
    .limit(1)
  return mine ? cancelBooking(site, bookingId, options) : { state: "gone" }
}

/** The booking goes, the time is free again, and whoever posted the property is emailed. The caller has checked who asks. */
async function cancelBooking(site: { id: string }, bookingId: string, options: CancelOptions): Promise<ViewingCancelLink> {
  const database = options.database ?? db
  const at = options.at ?? now()
  const link = await readBooking(site.id, bookingId, database, at)
  if (link.state !== "ready") return link
  const booking = await bookingFor(site.id, bookingId, database)
  const [gone] = await database
    .delete(realEstateViewingBookings)
    .where(and(eq(realEstateViewingBookings.id, bookingId), eq(realEstateViewingBookings.workspaceId, site.id)))
    .returning({ id: realEstateViewingBookings.id })
  if (!gone || !booking) return { state: "gone" }
  clearPublicDirectoryCache(site.id)
  if (booking.enquiryEmail) {
    await mailViewingCancelledByVisitor(
      { property: { workspaceId: site.id, title: booking.title }, to: booking.enquiryEmail, name: booking.name, when: link.when },
      options.send ?? sendDirectoryEmail,
      database
    )
  }
  return { ...link, state: "cancelled" }
}

// ---------------------------------------------------------------------------
// Reading them
// ---------------------------------------------------------------------------

const viewingColumns = {
  id: realEstateViewingBookings.id,
  propertyId: realEstateViewingBookings.propertyId,
  propertyTitle: siteRealEstate.title,
  propertySlug: siteRealEstate.slug,
  propertyStatus: siteRealEstate.status,
  propertyEndedAt: siteRealEstate.endedAt,
  name: realEstateViewingBookings.name,
  email: realEstateViewingBookings.email,
  day: realEstateViewingTimes.day,
  starts: realEstateViewingTimes.starts,
  minutes: realEstateViewingTimes.minutes,
  bookedAt: realEstateViewingBookings.createdAt,
}

async function readViewings(
  where: SQL | undefined,
  wallClock: string,
  database: CustomShellDb,
  options: { latestFirst?: boolean; limit?: number; offset?: number } & VisitorSort = {}
): Promise<RealEstateViewing[]> {
  const { sort = "when", direction = sort === "when" && !options.latestFirst ? "asc" : undefined } = options
  let query = database
    .select(viewingColumns)
    .from(realEstateViewingBookings)
    .innerJoin(realEstateViewingTimes, eq(realEstateViewingTimes.id, realEstateViewingBookings.timeId))
    .innerJoin(siteRealEstate, eq(siteRealEstate.id, realEstateViewingBookings.propertyId))
    .where(where)
    .orderBy(
      ...visitorOrder(
        { sort, direction },
        {
          person: realEstateViewingBookings.name,
          about: siteRealEstate.title,
          when: sql`(${realEstateViewingTimes.day}, ${realEstateViewingTimes.starts})`,
          booked: realEstateViewingBookings.createdAt,
          id: realEstateViewingBookings.id,
        }
      )
    )
    .$dynamic()
  if (options.limit !== undefined) query = query.limit(options.limit)
  if (options.offset) query = query.offset(options.offset)
  return (await query).map(({ day, starts, propertyStatus, ...row }) => ({
    ...row,
    propertyEnded: propertyStatus === "ended",
    day,
    when: viewingTimeText({ day, starts: toClock(starts) }),
    passed: timeHasPassed(day, starts, wallClock),
  }))
}

/**
 * The Viewings row: bookings to come, soonest first, or the ones whose time
 * has passed, latest first.
 */
export async function listViewings(
  workspaceId: string,
  query: { passed?: boolean; propertyId?: string; search?: string; limit?: number; offset?: number } & VisitorSort,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<{ viewings: RealEstateViewing[]; total: number }> {
  const { wallClock } = await siteClock(workspaceId, database, at)
  const pattern = query.search?.trim() ? `%${query.search.trim()}%` : null
  const toCome = stillToCome(realEstateViewingTimes.day, realEstateViewingTimes.starts, wallClock)
  const where = and(
    eq(realEstateViewingBookings.workspaceId, workspaceId),
    query.passed ? sql`not ${toCome}` : toCome,
    query.propertyId ? eq(realEstateViewingBookings.propertyId, query.propertyId) : undefined,
    pattern
      ? or(
          ilike(realEstateViewingBookings.name, pattern),
          ilike(realEstateViewingBookings.email, pattern),
          ilike(siteRealEstate.title, pattern)
        )
      : undefined
  )
  const [viewings, [found]] = await Promise.all([
    readViewings(where, wallClock, database, {
      sort: query.sort,
      direction: query.direction,
      latestFirst: query.passed,
      limit: query.limit ?? 50,
      offset: query.offset,
    }),
    database
      .select({ total: count() })
      .from(realEstateViewingBookings)
      .innerJoin(realEstateViewingTimes, eq(realEstateViewingTimes.id, realEstateViewingBookings.timeId))
      .innerJoin(siteRealEstate, eq(siteRealEstate.id, realEstateViewingBookings.propertyId))
      .where(where),
  ])
  return { viewings, total: found?.total ?? 0 }
}

/**
 * Everybody who booked a time at one property, for its agent's window: the
 * ones to come, soonest first, then the ones that have passed, latest first.
 * The caller proves whose it is.
 */
export async function viewingsForProperty(
  workspaceId: string,
  propertyId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<RealEstateViewing[]> {
  const { wallClock } = await siteClock(workspaceId, database, at)
  const here = and(eq(realEstateViewingBookings.workspaceId, workspaceId), eq(realEstateViewingBookings.propertyId, propertyId))
  const toCome = stillToCome(realEstateViewingTimes.day, realEstateViewingTimes.starts, wallClock)
  const [next, passed] = await Promise.all([
    readViewings(and(here, toCome), wallClock, database, { limit: 500 }),
    readViewings(and(here, sql`not ${toCome}`), wallClock, database, { latestFirst: true, limit: 500 }),
  ])
  return [...next, ...passed]
}
