import { eq, sql, type SQL } from "drizzle-orm"

import type { TrackerClock } from "@/lib/city-tracker/tracker-card"
import type { TrackerDate } from "@/lib/city-tracker/tracker-date"
import type { TrackerStanding } from "@/lib/city-tracker/tracker-fields"
import type { TrackerStep } from "@/lib/city-tracker/tracker-timeline"
import { siteDay } from "@/lib/posts/site-day"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { cityTrackerPlaces } from "@/server/city-tracker/schema"
import { siteTimeZone } from "@/server/directory/settings"

/**
 * How a place stands today (task city-tracker/01, Part 20). An open place with
 * an announced last day is closed from the day after, whether or not the
 * background job has written it down yet. **Every read goes through here**, in
 * SQL or in code, so a late job never shows the wrong thing.
 */

/** The site's own day now. */
export async function trackerToday(
  workspaceId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<string> {
  return (await trackerClock(workspaceId, database, at)).today
}

/** The same with the zone it was read in, which a browser needs to keep a countdown right. */
export async function trackerClock(workspaceId: string, database: CustomShellDb = db, at: Date = now()): Promise<TrackerClock> {
  const timeZone = await siteTimeZone(workspaceId, database)
  return { today: siteDay(timeZone, at), timeZone }
}

/** Its last day is behind us, and the job has not run. For a query over `city_tracker_places`. */
export const isOverdue = (today: string): SQL<boolean> =>
  sql<boolean>`("city_tracker_places"."status" = 'open' and "city_tracker_places"."last_day" is not null and "city_tracker_places"."last_day" < ${today}::date)`

export const statusNow = (today: string): SQL<string | null> =>
  sql<string | null>`(case when ${isOverdue(today)} then 'closed' else "city_tracker_places"."status" end)`

/** The last day its date covers, for sorting and for "in the last 12 months". Null with no date. */
export const dateEndsNow = (today: string): SQL<string | null> => sql<string | null>`(case
  when ${isOverdue(today)} then "city_tracker_places"."last_day"
  else ${lastDaySql(sql.raw(`"city_tracker_places"."date_start"`), sql.raw(`"city_tracker_places"."date_exact"`))} end)`

/** `lastDayOf` in SQL. */
export function lastDaySql(start: SQL, exact: SQL): SQL<string | null> {
  return sql<string | null>`(case ${exact}
    when 'day' then ${start}
    when 'month' then (${start} + interval '1 month' - interval '1 day')::date
    when 'season' then (${start} + interval '3 months' - interval '1 day')::date
    when 'year' then (${start} + interval '1 year' - interval '1 day')::date
  end)`
}

/** The same rule for a place already read. */
export function standingToday(standing: TrackerStanding, today: string): TrackerStanding {
  if (standing.status !== "open" || !standing.lastDay || standing.lastDay >= today) return standing
  return { ...standing, status: "closed", date: closedOn(standing.lastDay), lastDay: null }
}

const closedOn = (lastDay: string): TrackerDate => ({ start: lastDay, exact: "day" })

/** A timeline with the closing the job has not written yet. */
export function stepsToday(
  steps: TrackerStep[],
  stored: TrackerStanding & { state: string },
  today: string
): TrackerStep[] {
  const standing = standingToday(stored, today)
  if (standing === stored || !standing.date) return steps
  const { status, stage, cancelled, date } = stored
  return [
    ...steps,
    {
      id: "last-day",
      what: "status",
      status: "closed",
      stage: null,
      cancelled: false,
      happened: standing.date,
      expected: null,
      before: { status, stage, cancelled, date },
      byHand: false,
      wasPublic: stored.state === "published",
      savedAt: new Date(`${standing.date.start}T00:00:00Z`),
    },
  ]
}

export const onSite = (workspaceId: string) => eq(cityTrackerPlaces.workspaceId, workspaceId)
