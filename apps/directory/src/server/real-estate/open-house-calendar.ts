import { and, asc, eq } from "drizzle-orm"

import { eventCalendarFile, type CalendarEvent } from "@/lib/events/calendar-file"
import { toClock } from "@/lib/events/event-time"
import { priceText, shownAddressText } from "@/lib/real-estate/real-estate-fields"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import type { VisitorSite } from "@/server/directory/public"
import { activeRealEstateOnSite } from "@/server/real-estate/public-filters"
import { realEstateAccessFor } from "@/server/real-estate/public"
import { realEstateOpenHouses, siteRealEstate } from "@/server/real-estate/schema"
import { siteClock, stillToCome } from "@/server/real-estate/times"

/**
 * The two calendar files for open houses (task real-estate/01, Parts 34 and
 * 35): one open house's file at /real-estate/<address>/open-house.ics, and
 * the site's subscription at /real-estate/open-houses.ics. The file itself is
 * written by `src/lib/events/calendar-file.ts`, the one events use.
 *
 * Open houses are not events: they never show on the Events page or in its
 * calendar.
 */

const CALENDAR_CONTENT_TYPE = "text/calendar; charset=utf-8"

const notFound = () => new Response("Not found", { status: 404 })

/** The open houses still to come on this site's active properties, soonest first, as calendar entries. */
async function openHouseEntries(
  site: VisitorSite,
  wallClock: string,
  at: Date,
  database: CustomShellDb,
  only?: { slug: string; openHouseId: string }
): Promise<CalendarEvent[]> {
  const rows = await database
    .select({
      id: realEstateOpenHouses.id,
      day: realEstateOpenHouses.day,
      starts: realEstateOpenHouses.starts,
      ends: realEstateOpenHouses.ends,
      title: siteRealEstate.title,
      slug: siteRealEstate.slug,
      deal: siteRealEstate.deal,
      priceCents: siteRealEstate.priceCents,
      address: siteRealEstate.address,
      unit: siteRealEstate.unit,
      hideAddress: siteRealEstate.hideAddress,
    })
    .from(realEstateOpenHouses)
    .innerJoin(siteRealEstate, eq(siteRealEstate.id, realEstateOpenHouses.propertyId))
    .where(
      and(
        activeRealEstateOnSite(site.id, at),
        stillToCome(realEstateOpenHouses.day, realEstateOpenHouses.ends, wallClock),
        only ? eq(siteRealEstate.slug, only.slug) : undefined,
        only ? eq(realEstateOpenHouses.id, only.openHouseId) : undefined
      )
    )
    .orderBy(asc(realEstateOpenHouses.day), asc(realEstateOpenHouses.starts))
    .limit(500)
  return rows.map((row) => ({
    id: row.id,
    title: `Open house: ${row.title}`,
    summary: priceText({ deal: row.deal === "rent" ? "rent" : "sale", priceCents: row.priceCents }),
    placeName: "",
    // The street with no number when its poster hid the exact address.
    placeAddress: shownAddressText(row),
    url: `${site.url}/real-estate/${row.slug}`,
    startDate: row.day,
    startTime: toClock(row.starts),
    endDate: row.day,
    endTime: toClock(row.ends),
  }))
}

/**
 * One open house as a file Apple Calendar and Outlook open. It follows the
 * property page's own rule, so a member who is signed in can save one from a
 * members-only site. The answer depends on who asks, so no shared cache may
 * keep it.
 */
export async function openHouseCalendarResponse(input: {
  site: VisitorSite | null
  slug: string
  openHouseId: string
  isSignedIn: () => Promise<boolean>
  now?: Date
  database?: CustomShellDb
}): Promise<Response> {
  const database = input.database ?? db
  const { site } = input
  const at = input.now ?? new Date()
  if (!site || !(await realEstateAccessFor(site.id, input.isSignedIn, database))) return notFound()
  const { timeZone, wallClock } = await siteClock(site.id, database, at)
  const [entry] = await openHouseEntries(site, wallClock, at, database, { slug: input.slug, openHouseId: input.openHouseId })
  if (!entry) return notFound()
  return new Response(eventCalendarFile([entry], { siteName: site.name, timeZone, now: at }), {
    headers: {
      "Cache-Control": "private, no-cache",
      "Content-Disposition": `attachment; filename="open-house-${input.slug}.ics"`,
      "Content-Type": CALENDAR_CONTENT_TYPE,
    },
  })
}

/**
 * The site's subscription: every open house still to come. Only while the
 * Real estate page is open to everyone, because a calendar app is never
 * signed in. A calendar app checks back every few hours, so five minutes of
 * caching costs a subscriber nothing.
 */
export async function openHousesFeedResponse(input: {
  site: VisitorSite | null
  now?: Date
  database?: CustomShellDb
}): Promise<Response> {
  const database = input.database ?? db
  const { site } = input
  const at = input.now ?? new Date()
  if (!site || (await readPageVisibility(site.id, "/real-estate", database)) !== "everyone") return notFound()
  const { timeZone, wallClock } = await siteClock(site.id, database, at)
  const entries = await openHouseEntries(site, wallClock, at, database)
  const file = eventCalendarFile(entries, {
    siteName: site.name,
    timeZone,
    now: at,
    feed: true,
    calendarName: `${site.name} open houses`,
  })
  return new Response(file, {
    headers: { "Cache-Control": "public, max-age=300", "Content-Type": CALENDAR_CONTENT_TYPE },
  })
}
