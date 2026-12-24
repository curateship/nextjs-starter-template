import { createHmac, timingSafeEqual } from "node:crypto"

import { and, asc, eq, inArray, sql, type SQL } from "drizzle-orm"
import type { PgColumn } from "drizzle-orm/pg-core"

import { formatEventShortDay, toClock, wallClockAt } from "@/lib/events/event-time"
import type { PublicRealEstateCard } from "@/lib/real-estate/real-estate-card"
import {
  openHouseTag,
  clockText,
  openHouseText,
  openHousesProblem,
  timeHasPassed,
  viewingTimeText,
  viewingTimesProblem,
  type OpenHouseInput,
  type PublicOpenHouse,
  type PublicViewingTime,
  type RealEstateTimes,
  type SavedRealEstateTimes,
  type ViewingTimeInput,
} from "@/lib/real-estate/real-estate-times"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { siteTimeZone } from "@/server/directory/settings"
import { linkSigningKey } from "@/server/promotions/follows"
import { isAProperty } from "@/server/real-estate/lister"
import { REAL_ESTATE_ERRORS } from "@/server/real-estate/real-estate"
import type { SendRealEstateMail } from "@/server/real-estate/real-estate-mail"
import {
  realEstateOpenHouses,
  realEstateViewingBookings,
  realEstateViewingTimes,
  siteRealEstate,
} from "@/server/real-estate/schema"
import { mailViewingCalledOff, mailViewingMoved } from "@/server/real-estate/visitor-mail"

/**
 * A property's open houses and viewing times (task real-estate/01, Parts 34
 * to 36): what the editor opens with, what saving one does, and what a
 * visitor's page and a card read.
 *
 * Days and clock times are the site's own, as events keep theirs. A time that
 * has passed drops off every list by itself: each read asks the site's clock.
 */

/** What the clock on the site's wall reads, as "2027-01-09T14:05", with its day. */
export async function siteClock(siteId: string, database: CustomShellDb = db, at: Date = now()) {
  const timeZone = await siteTimeZone(siteId, database)
  const wallClock = wallClockAt(timeZone, at)
  return { timeZone, wallClock, today: wallClock.slice(0, 10) }
}

/** Still to come by the site's clock: a later day, or today at a later time. */
export function stillToCome(day: PgColumn, clock: PgColumn, wallClock: string): SQL {
  return sql`(${day}, ${clock}) > (${wallClock.slice(0, 10)}::date, ${wallClock.slice(11)}::time)`
}

const bookedCount = sql<number>`(
  select count(*)::int from real_estate_viewing_bookings
  where real_estate_viewing_bookings.time_id = "real_estate_viewing_times"."id"
)`

/** A property's open houses and viewing times still to come, soonest first. */
export async function readRealEstateTimes(
  workspaceId: string,
  propertyId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<RealEstateTimes> {
  const { wallClock, today } = await siteClock(workspaceId, database, at)
  const [openHouses, viewingTimes] = await Promise.all([
    database
      .select({
        id: realEstateOpenHouses.id,
        day: realEstateOpenHouses.day,
        starts: realEstateOpenHouses.starts,
        ends: realEstateOpenHouses.ends,
      })
      .from(realEstateOpenHouses)
      .where(
        and(
          eq(realEstateOpenHouses.workspaceId, workspaceId),
          eq(realEstateOpenHouses.propertyId, propertyId),
          stillToCome(realEstateOpenHouses.day, realEstateOpenHouses.ends, wallClock)
        )
      )
      .orderBy(asc(realEstateOpenHouses.day), asc(realEstateOpenHouses.starts)),
    database
      .select({
        id: realEstateViewingTimes.id,
        day: realEstateViewingTimes.day,
        starts: realEstateViewingTimes.starts,
        minutes: realEstateViewingTimes.minutes,
        places: realEstateViewingTimes.places,
        booked: bookedCount,
      })
      .from(realEstateViewingTimes)
      .where(
        and(
          eq(realEstateViewingTimes.workspaceId, workspaceId),
          eq(realEstateViewingTimes.propertyId, propertyId),
          stillToCome(realEstateViewingTimes.day, realEstateViewingTimes.starts, wallClock)
        )
      )
      .orderBy(asc(realEstateViewingTimes.day), asc(realEstateViewingTimes.starts)),
  ])
  return {
    today,
    openHouses: openHouses.map((row) => ({ ...row, starts: toClock(row.starts), ends: toClock(row.ends) })),
    viewingTimes: viewingTimes.map((row) => ({ ...row, starts: toClock(row.starts), booked: Number(row.booked) })),
  }
}

/** What a visitor's page shows of them. A full viewing time reads "Taken". */
export async function publicTimesOf(
  siteId: string,
  propertyId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<{ openHouses: PublicOpenHouse[]; viewingTimes: PublicViewingTime[] }> {
  const times = await readRealEstateTimes(siteId, propertyId, database, at)
  return {
    openHouses: times.openHouses.map((time) => ({ ...time, text: openHouseText(time) })),
    viewingTimes: times.viewingTimes.map((time) => ({
      id: time.id,
      text: viewingTimeText(time),
      day: formatEventShortDay(time.day),
      clock: clockText(time.starts),
      minutes: time.minutes,
      taken: time.booked >= time.places,
    })),
  }
}

/** Gives each card its "Open house Sat" tag, from the next open house its property has to come. */
export async function tagOpenHouses(
  siteId: string,
  cards: PublicRealEstateCard[],
  database: CustomShellDb = db,
  at: Date = now()
): Promise<PublicRealEstateCard[]> {
  if (!cards.length) return cards
  const { wallClock, today } = await siteClock(siteId, database, at)
  const rows = await database
    .select({ propertyId: realEstateOpenHouses.propertyId, day: sql<string>`min(${realEstateOpenHouses.day})::text` })
    .from(realEstateOpenHouses)
    .where(
      and(
        eq(realEstateOpenHouses.workspaceId, siteId),
        inArray(
          realEstateOpenHouses.propertyId,
          cards.map((card) => card.id)
        ),
        stillToCome(realEstateOpenHouses.day, realEstateOpenHouses.ends, wallClock)
      )
    )
    .groupBy(realEstateOpenHouses.propertyId)
  if (!rows.length) return cards
  const next = new Map(rows.map((row) => [row.propertyId, row.day]))
  return cards.map((card) => {
    const day = next.get(card.id)
    return day ? { ...card, openHouse: openHouseTag(day, today) } : card
  })
}

// ---------------------------------------------------------------------------
// The link that cancels a booking
// ---------------------------------------------------------------------------

/**
 * A signature over the booking's own id, so the link in an email is the only
 * key to cancelling it and nothing of the link is stored.
 */
function cancelToken(bookingId: string) {
  return createHmac("sha256", linkSigningKey()).update(`real-estate-viewing:${bookingId}`, "utf8").digest("hex").slice(0, 32)
}

export function cancelTokenMatches(bookingId: string, token: string) {
  const expected = Buffer.from(cancelToken(bookingId), "utf8")
  const provided = Buffer.from(token, "utf8")
  // Constant time, so the answer cannot be worked out a character at a time.
  return expected.length === provided.length && timingSafeEqual(expected, provided)
}

/** The link in a visitor's email. It opens a page with one button, because an email scanner opens links. */
export function buildViewingCancelUrl(siteUrl: string, bookingId: string) {
  const params = new URLSearchParams({ b: bookingId, t: cancelToken(bookingId) })
  return `${siteUrl}/real-estate/viewing?${params.toString()}`
}

// ---------------------------------------------------------------------------
// Saving them
// ---------------------------------------------------------------------------

const ENDED = "This property has come off the site, so it takes no new times."
const OPEN_HOUSE_PASSED = "One of those open houses has already ended. Pick a time that is still to come."
const VIEWING_PASSED = "One of those viewing times has already started. Pick a time that is still to come."

type MovedOrCalledOff =
  | { kind: "moved"; bookingId: string; to: string; was: string; when: string }
  | { kind: "off"; to: string; when: string }

/**
 * Saves a property's open houses and viewing times as the editor shows them:
 * the lists sent are the times to come, and anything to come that is not in
 * them is taken away. Nothing is reviewed.
 *
 * Everybody who booked a viewing time that moved or was taken away is emailed
 * after the save has gone through, and the answer says whose email did not go.
 * A time that has started already is left as it is, with its bookings, until
 * those are deleted with the enquiries.
 */
export async function saveRealEstateTimes(
  site: { id: string; url: string },
  propertyId: string,
  input: { openHouses: OpenHouseInput[]; viewingTimes: ViewingTimeInput[] },
  options: { database?: CustomShellDb; send?: SendRealEstateMail; at?: Date } = {}
): Promise<SavedRealEstateTimes> {
  const database = options.database ?? db
  const at = options.at ?? now()
  const [property] = await database
    .select({ id: siteRealEstate.id, title: siteRealEstate.title, slug: siteRealEstate.slug, status: siteRealEstate.status })
    .from(siteRealEstate)
    .where(and(eq(siteRealEstate.workspaceId, site.id), eq(siteRealEstate.id, propertyId), isAProperty))
    .limit(1)
  if (!property) throw new Error(REAL_ESTATE_ERRORS.gone)

  const { wallClock, today } = await siteClock(site.id, database, at)
  const openHouses = [
    ...new Map(
      input.openHouses
        .map((time) => ({ day: time.day, starts: toClock(time.starts), ends: toClock(time.ends) }))
        .map((time) => [`${time.day}|${time.starts}|${time.ends}`, time] as const)
    ).values(),
  ]
  const viewingTimes = input.viewingTimes.map((time) => ({ ...time, starts: toClock(time.starts) }))
  if (property.status === "ended" && (openHouses.length || viewingTimes.length)) throw new Error(ENDED)
  const problem = openHousesProblem(openHouses, today) ?? viewingTimesProblem(viewingTimes, today)
  if (problem) throw new Error(problem)

  const mails: MovedOrCalledOff[] = []
  await database.transaction(async (tx) => {
    const ofProperty = and(eq(realEstateOpenHouses.workspaceId, site.id), eq(realEstateOpenHouses.propertyId, propertyId))
    const kept = await tx
      .select({
        id: realEstateOpenHouses.id,
        day: realEstateOpenHouses.day,
        starts: realEstateOpenHouses.starts,
        ends: realEstateOpenHouses.ends,
      })
      .from(realEstateOpenHouses)
      .where(ofProperty)
    const keyOf = (time: OpenHouseInput) => `${time.day}|${toClock(time.starts)}|${toClock(time.ends)}`
    const had = new Set(kept.map(keyOf))
    const wanted = new Set(openHouses.map(keyOf))
    const fresh = openHouses.filter((time) => !had.has(keyOf(time)))
    // One that was up already may be ending as this is saved. A new one has to be to come.
    if (fresh.some((time) => timeHasPassed(time.day, time.ends, wallClock))) throw new Error(OPEN_HOUSE_PASSED)
    // One that stays keeps its id, so a calendar that saved it still knows which one it is.
    const dropped = kept.filter((row) => !wanted.has(keyOf(row)) || timeHasPassed(row.day, toClock(row.ends), wallClock))
    if (dropped.length) {
      await tx.delete(realEstateOpenHouses).where(
        inArray(
          realEstateOpenHouses.id,
          dropped.map((row) => row.id)
        )
      )
    }
    if (fresh.length) {
      await tx
        .insert(realEstateOpenHouses)
        // The moment it was added is what tells the people who saved the property, once (Part 41).
        .values(fresh.map((time) => ({ id: uuid(), workspaceId: site.id, propertyId, ...time, createdAt: at })))
    }

    // Locked, so a booking made as this is saved waits and then sees the time as it now is.
    const stored = await tx
      .select({
        id: realEstateViewingTimes.id,
        day: realEstateViewingTimes.day,
        starts: realEstateViewingTimes.starts,
        minutes: realEstateViewingTimes.minutes,
        places: realEstateViewingTimes.places,
      })
      .from(realEstateViewingTimes)
      .where(and(eq(realEstateViewingTimes.workspaceId, site.id), eq(realEstateViewingTimes.propertyId, propertyId)))
      .for("update")
    const toCome = stored
      .map((row) => ({ ...row, starts: toClock(row.starts) }))
      .filter((row) => !timeHasPassed(row.day, row.starts, wallClock))
    // One that started while the editor was open stays as it is, whatever was sent for it.
    const started = new Set(stored.filter((row) => !toCome.some((each) => each.id === row.id)).map((row) => row.id))
    const bookings = toCome.length
      ? await tx
          .select({
            id: realEstateViewingBookings.id,
            timeId: realEstateViewingBookings.timeId,
            email: realEstateViewingBookings.email,
          })
          .from(realEstateViewingBookings)
          .where(
            inArray(
              realEstateViewingBookings.timeId,
              toCome.map((row) => row.id)
            )
          )
      : []
    const bookedFor = (timeId: string) => bookings.filter((booking) => booking.timeId === timeId)

    const sent = new Set<string>()
    for (const time of viewingTimes) {
      if (time.id && started.has(time.id)) continue
      const before = time.id ? toCome.find((row) => row.id === time.id) : undefined
      const moved = !before || before.day !== time.day || before.starts !== time.starts
      if (moved && timeHasPassed(time.day, time.starts, wallClock)) throw new Error(VIEWING_PASSED)
      if (!before) {
        await tx.insert(realEstateViewingTimes).values({
          id: uuid(),
          workspaceId: site.id,
          propertyId,
          day: time.day,
          starts: time.starts,
          minutes: time.minutes,
          places: time.places,
          createdAt: at,
        })
        continue
      }
      sent.add(before.id)
      const booked = bookedFor(before.id)
      if (time.places < booked.length) {
        throw new Error(
          `${booked.length === 1 ? "1 person has" : `${booked.length} people have`} booked ${viewingTimeText(before)}, so it can't take fewer than that.`
        )
      }
      if (!moved && before.minutes === time.minutes && before.places === time.places) continue
      await tx
        .update(realEstateViewingTimes)
        .set({ day: time.day, starts: time.starts, minutes: time.minutes, places: time.places })
        .where(eq(realEstateViewingTimes.id, before.id))
      if (moved) {
        for (const booking of booked) {
          mails.push({
            kind: "moved",
            bookingId: booking.id,
            to: booking.email,
            was: viewingTimeText(before),
            when: viewingTimeText(time),
          })
        }
      }
    }
    const gone = toCome.filter((row) => !sent.has(row.id))
    if (gone.length) {
      for (const row of gone) {
        for (const booking of bookedFor(row.id)) mails.push({ kind: "off", to: booking.email, when: viewingTimeText(row) })
      }
      // Their bookings go with them.
      await tx.delete(realEstateViewingTimes).where(
        inArray(
          realEstateViewingTimes.id,
          gone.map((row) => row.id)
        )
      )
    }
  })
  clearPublicDirectoryCache(site.id)

  const send = options.send ?? sendDirectoryEmail
  const inMail = { workspaceId: site.id, title: property.title }
  const pageUrl = `${site.url}/real-estate/${property.slug}`
  const notEmailed = new Set<string>()
  for (const mail of mails) {
    const emailed =
      mail.kind === "moved"
        ? await mailViewingMoved(
            { property: inMail, to: mail.to, was: mail.was, when: mail.when, cancelUrl: buildViewingCancelUrl(site.url, mail.bookingId) },
            send,
            database
          )
        : await mailViewingCalledOff({ property: inMail, to: mail.to, when: mail.when, pageUrl }, send, database)
    if (!emailed) notEmailed.add(mail.to)
  }
  return { ...(await readRealEstateTimes(site.id, propertyId, database, at)), notEmailed: [...notEmailed] }
}
