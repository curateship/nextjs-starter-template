import { eventCalendarFile } from "@/lib/events/calendar-file"
import { db, type CustomShellDb } from "@/server/db"
import type { VisitorSite } from "@/server/directory/public"
import { festivalsAccessFor } from "@/server/events/open-festivals"
import { readFestivalCalendar } from "@/server/events/public-festivals"
import {
  eventsAccessFor,
  readCalendarFeed,
  readPublicEvent,
} from "@/server/events/public"

/**
 * The three calendar files a visitor's calendar app reads: one event's file at
 * /events/<address>/calendar.ics, one festival's at
 * /festivals/<address>/calendar.ics, and the whole site's subscription at
 * /events.ics. The file itself is written by `src/lib/events/calendar-file.ts`.
 */

const CALENDAR_CONTENT_TYPE = "text/calendar; charset=utf-8"

function notFound(): Response {
  return new Response("Not found", { status: 404 })
}

/**
 * One published event's file. It follows the event page's own rule, so a
 * member who is signed in can save an event from a members-only site. The
 * answer depends on who asks, so no shared cache may keep it.
 */
export async function eventCalendarFileResponse(input: {
  site: VisitorSite | null
  slug: string
  isSignedIn: () => Promise<boolean>
  now?: Date
  database?: CustomShellDb
}): Promise<Response> {
  const database = input.database ?? db
  const { site } = input
  if (!site) return notFound()
  if (!(await eventsAccessFor(site.id, input.isSignedIn, database))) {
    return notFound()
  }
  const page = await readPublicEvent(site, input.slug, database)
  if (!page) return notFound()

  const { event } = page
  const file = eventCalendarFile(
    [
      {
        ...event,
        url: `${site.url}/events/${event.slug}`,
        cancelled: event.scheduleStatus === "cancelled",
      },
    ],
    {
      siteName: site.name,
      timeZone: page.timeZone,
      now: input.now ?? new Date(),
    }
  )
  return new Response(file, {
    headers: {
      "Cache-Control": "private, no-cache",
      "Content-Disposition": `attachment; filename="${event.slug}.ics"`,
      "Content-Type": CALENDAR_CONTENT_TYPE,
    },
  })
}

/**
 * The site's subscription: every published event not over yet. Only while
 * the Events page is open to everyone, because a calendar app is never signed
 * in. A calendar app checks back every few hours, so five minutes of caching
 * costs a subscriber nothing.
 */
export async function siteCalendarFeedResponse(input: {
  site: VisitorSite | null
  now?: Date
  database?: CustomShellDb
}): Promise<Response> {
  const { site } = input
  if (!site) return notFound()
  const now = input.now ?? new Date()
  const feed = await readCalendarFeed(site.id, now, input.database ?? db)
  if (!feed) return notFound()

  const file = eventCalendarFile(
    feed.events.map((event) => ({
      ...event,
      url: `${site.url}/events/${event.slug}`,
    })),
    { siteName: site.name, timeZone: feed.timeZone, now, feed: true }
  )
  return new Response(file, {
    headers: {
      "Cache-Control": "public, max-age=300",
      "Content-Type": CALENDAR_CONTENT_TYPE,
    },
  })
}

/**
 * Every event of one festival, over or not, in one file. The same address is
 * what a calendar app subscribes to while the page is open to everyone, so it
 * is written as a feed and a changed time comes along at the app's next check.
 * A signed-in member of a members-only site still gets the file, and no shared
 * cache may keep that one.
 */
export async function festivalCalendarFileResponse(input: {
  site: VisitorSite | null
  slug: string
  isSignedIn: () => Promise<boolean>
  now?: Date
  database?: CustomShellDb
}): Promise<Response> {
  const database = input.database ?? db
  const { site } = input
  if (!site) return notFound()
  const access = await festivalsAccessFor(site.id, input.isSignedIn, database)
  if (!access) return notFound()
  const festival = await readFestivalCalendar(site.id, input.slug, database)
  if (!festival) return notFound()

  const file = eventCalendarFile(
    festival.events.map((event) => ({
      ...event,
      url: `${site.url}/events/${event.slug}`,
    })),
    {
      siteName: site.name,
      timeZone: festival.timeZone,
      now: input.now ?? new Date(),
      feed: true,
      calendarName: festival.title,
    }
  )
  return new Response(file, {
    headers: {
      "Cache-Control": access === "everyone" ? "public, max-age=300" : "private, no-cache",
      "Content-Disposition": `attachment; filename="${festival.slug}.ics"`,
      "Content-Type": CALENDAR_CONTENT_TYPE,
    },
  })
}
