import { and, eq, isNull, or, sql } from "drizzle-orm"

import { siteEvents } from "@/server/events/schema"

/**
 * Which events a visitor may be shown, and which are over: the filters every
 * public read of events is built on. They have a file of their own so that
 * `public.ts` and the festivals' reads in `public-festivals.ts` use the same
 * ones and neither has to load the other.
 */

/**
 * Published, on this site. What a visitor with an event's link may open,
 * private events included. Only a read of one event by its address uses this.
 */
export function publishedEventsOnSite(siteId: string) {
  return and(
    eq(siteEvents.workspaceId, siteId),
    eq(siteEvents.status, "published")
  )
}

/**
 * Published, on this site, and not private: what a visitor may find without
 * the link. Every list of events goes through this one filter.
 */
export function listedEventsOnSite(siteId: string) {
  return and(publishedEventsOnSite(siteId), eq(siteEvents.visibility, "public"))
}

/** An event's last day: its end day, or its start day when it has none. */
export const lastDayOfEvent = sql`coalesce(${siteEvents.endDate}, ${siteEvents.startDate})`

/**
 * Not over yet by the site's clock: the last day is after today, or it is
 * today and the end time, if there is one, has not come. The same rule as
 * `eventHasEnded`, written for the database.
 */
export function notOverAt(nowDay: string, nowTime: string) {
  return or(
    sql`${lastDayOfEvent} > ${nowDay}::date`,
    and(
      sql`${lastDayOfEvent} = ${nowDay}::date`,
      or(
        isNull(siteEvents.endTime),
        sql`${siteEvents.endTime} > ${nowTime}::time`
      )
    )
  )
}
