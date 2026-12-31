import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm"

import {
  eventRowText,
  eventTimesText,
  formatEventClock,
  formatEventMonthDay,
  formatEventShortDay,
  spansSeveralDays,
  toClock,
} from "@/lib/events/event-time"
import { eventsListHref } from "@/lib/events/events-page"
import { readScheduleStatus } from "@/lib/events/schedule-status"
import { siteSearchPattern } from "@/lib/pages/site-search"
import { directoryListings } from "@/server/directory/schema"
import { eventIsFeatured } from "@/server/directory/featured"
import { lastDayOfEvent, listedEventsOnSite, notOverAt } from "@/server/events/listed-events"
import { festivalSpans } from "@/server/events/open-festivals"
import { listingOfEvent, livePlaceName } from "@/server/events/place"
import { readFestivalEvents } from "@/server/events/public"
import { eventFestivals, siteEvents, EVENT_CONTENT_TYPE } from "@/server/events/schema"
import { aboutText, bodyText, categorySlug, filedUnderCategory, found, idsIn, notThese, reasons, type PlaceSource } from "@/server/newsletters/sources/shared"

const longDay = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" })
/** "Saturday", from one of the site's own days. */
const weekdayName = (day: string) => longDay.format(new Date(`${day}T12:00:00Z`))

/**
 * Events in the days asked for, soonest first. One that runs for several days
 * counts on its first day inside them, and comes after the ones that start that
 * day, so a three-month exhibition never takes the top of every newsletter. A
 * weekly event shows once: its next date.
 */
export const eventsSource: PlaceSource = {
  pages: ["/events"],

  async find({ narrow, window, limit, leaveOut, used, only, words }, context) {
    const { site, database, today, clock } = context
    const from = window?.ahead && window.from > today ? window.from : today
    const firstDay = sql<string>`greatest(${siteEvents.startDate}, ${from}::date)::text`
    const series = idsIn("series", leaveOut, used)
    const rows = await database
      .select({
        id: siteEvents.id,
        title: siteEvents.title,
        slug: siteEvents.slug,
        summary: siteEvents.summary,
        body: siteEvents.body,
        photo: siteEvents.coverImage,
        startDate: siteEvents.startDate,
        startTime: siteEvents.startTime,
        endDate: siteEvents.endDate,
        endTime: siteEvents.endTime,
        placeName: livePlaceName,
        seriesId: siteEvents.seriesId,
        featured: eventIsFeatured,
        day: firstDay,
      })
      .from(siteEvents)
      .leftJoin(directoryListings, listingOfEvent)
      .where(
        and(
          listedEventsOnSite(site.id),
          notOverAt(today, clock),
          eq(siteEvents.scheduleStatus, "scheduled"),
          window?.ahead ? and(sql`${siteEvents.startDate} <= ${window.to}::date`, sql`${lastDayOfEvent} >= ${window.from}::date`) : undefined,
          narrow.category ? filedUnderCategory(EVENT_CONTENT_TYPE, siteEvents.id, narrow.category, context) : undefined,
          only ? inArray(siteEvents.id, [...only]) : undefined,
          words ? ilike(siteEvents.title, siteSearchPattern(words)) : undefined,
          notThese(siteEvents.id, idsIn("events", leaveOut, used)),
          series.length ? or(sql`${siteEvents.seriesId} is null`, notThese(siteEvents.seriesId, series)) : undefined,
          // Of a repeating event only its next date, unless one was asked for by name.
          only || words
            ? undefined
            : sql`(${siteEvents.seriesId} is null or not exists (
                select 1 from ${siteEvents} sooner
                where sooner.series_id = ${siteEvents.seriesId} and sooner.workspace_id = ${siteEvents.workspaceId}
                  and sooner.status = 'published' and sooner.visibility = 'public' and sooner.schedule_status = 'scheduled'
                  and sooner.start_date >= ${from}::date and sooner.start_date < ${siteEvents.startDate}
                  and coalesce(sooner.end_date, sooner.start_date) >= ${today}::date))`
        )
      )
      .orderBy(firstDay, desc(siteEvents.startDate), siteEvents.startTime, siteEvents.id)
      .limit(limit)
    return rows.map((row) => {
      const when = { ...row, startTime: toClock(row.startTime), endTime: row.endTime && toClock(row.endTime) }
      const several = spansSeveralDays(when) && row.endDate
      const starts = row.day === row.startDate ? formatEventClock(when.startTime) : ""
      return found(
        {
          block: "events",
          id: row.id,
          name: row.title,
          path: `/events/${row.slug}`,
          photo: row.photo,
          when: eventRowText(when),
          // "until Sunday" within a week, and "until Jan 24" beyond it.
          underDay: several
            ? [starts, `until ${daysApart(row.day, several) < 7 ? weekdayName(several) : formatEventMonthDay(several)}`].filter(Boolean).join(", ")
            : eventTimesText(when),
          facts: [row.placeName ?? ""],
          own: row.summary,
          about: aboutText(row.summary, bodyText(row.body)),
          featured: row.featured,
          why: `On ${daysApart(today, row.day) < 7 ? weekdayName(row.day) : formatEventShortDay(row.day)}`,
          day: row.day,
          calendar: `/events/${row.slug}/calendar.ics`,
          same: row.seriesId ? [`series:${row.seriesId}`] : [],
          stamp: [when.startDate, when.startTime, when.endDate, when.endTime, row.placeName].join("|"),
        },
        context
      )
    })
  },

  async gone(ids, { site, database, today, clock }) {
    const rows = await database
      .select({
        id: siteEvents.id,
        status: siteEvents.status,
        visibility: siteEvents.visibility,
        schedule: siteEvents.scheduleStatus,
        coming: sql<boolean>`${notOverAt(today, clock)}`,
      })
      .from(siteEvents)
      .where(and(eq(siteEvents.workspaceId, site.id), inArray(siteEvents.id, ids)))
    return reasons(ids, rows, (row) => {
      const schedule = readScheduleStatus(row.schedule)
      if (schedule !== "scheduled") return `was ${schedule}`
      if (row.status !== "published") return "was taken down"
      if (row.visibility !== "public") return "is private now"
      return row.coming ? "was taken down" : "is over"
    })
  },

  async seeAll({ category }, context) {
    const slug = await categorySlug(category, context)
    return eventsListHref(slug ? { category: slug } : {})
  },
}

const daysApart = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)

const FESTIVAL_EVENTS_SHOWN = 3

/** Festivals starting in the block's days, each with its first events (Part 20). */
export const festivalSource: PlaceSource = {
  // Every line under a festival leads to an event, so both pages have to be open.
  pages: ["/festivals", "/events"],

  async find({ window, limit, leaveOut, used, only, words }, context) {
    const { site, database, today, clock } = context
    const spans = festivalSpans(site.id, today, clock, database)
    const rows = await database
      .select()
      .from(spans)
      .where(
        and(
          sql`${spans.toCome} > 0`,
          window?.ahead ? and(sql`${spans.firstDay} >= ${window.from}`, sql`${spans.firstDay} <= ${window.to}`) : undefined,
          only ? inArray(spans.id, [...only]) : undefined,
          words ? ilike(spans.title, siteSearchPattern(words)) : undefined,
          ...idsIn("festival", leaveOut, used).map((id) => sql`${spans.id} <> ${id}`)
        )
      )
      .orderBy(spans.firstDay, spans.id)
      .limit(limit)
    return Promise.all(
      rows.map(async (row) => {
        const events = (await readFestivalEvents(site.id, row.id, database)).filter(
          (event) => (event.endDate ?? event.startDate) >= today && readScheduleStatus(event.scheduleStatus) === "scheduled"
        )
        return found(
          {
            block: "festival",
            id: row.id,
            name: row.title,
            path: `/festivals/${row.slug}`,
            photo: row.coverImage,
            when: row.firstDay === row.lastDay ? formatEventShortDay(row.firstDay) : `${formatEventShortDay(row.firstDay)} to ${formatEventShortDay(row.lastDay)}`,
            own: row.summary,
            featured: row.featured,
            about: aboutText(row.summary, events.map((event) => event.title).join(", ")),
            why: `Starts ${formatEventShortDay(row.firstDay)}`,
            more: events.slice(0, FESTIVAL_EVENTS_SHOWN).map((event) => ({
              text: `${event.title}, ${eventRowText(event)}`,
              href: `${site.url}/events/${event.slug}`,
            })),
            stamp: `${row.firstDay}|${row.lastDay}`,
          },
          context
        )
      })
    )
  },

  async gone(ids, { site, database }) {
    const rows = await database
      .select({ id: eventFestivals.id, status: eventFestivals.status })
      .from(eventFestivals)
      .where(and(eq(eventFestivals.workspaceId, site.id), inArray(eventFestivals.id, ids)))
    return reasons(ids, rows, (row) => (row.status === "published" ? "is over" : "was taken down"))
  },

  seeAll: async () => "/festivals",
}
