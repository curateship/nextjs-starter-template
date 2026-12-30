import { and, eq, inArray, or, sql } from "drizzle-orm"

import type { TrackerDate, TrackerExact } from "@/lib/city-tracker/tracker-date"
import type { TrackerHistory, TrackerNews, TrackerNewsKind } from "@/lib/city-tracker/tracker-numbers"
import { placesOnSite } from "@/server/city-tracker/access"
import { IS_BEING_BUILT } from "@/server/city-tracker/public-filters"
import { cityTrackerPlaces, cityTrackerSteps, TRACKER_CONTENT_TYPE } from "@/server/city-tracker/schema"
import { isOverdue } from "@/server/city-tracker/status-now"
import { db, type CustomShellDb } from "@/server/db"
import { cachedPublicDirectoryRead } from "@/server/directory/public-cache"
import { categoryRelationships } from "@/server/directory/schema"
import { siteNeighbourhoods } from "@/server/directory-people/people"

/**
 * The published places' timelines, as the news every number is counted from
 * (`lib/city-tracker/tracker-numbers.ts`, task city-tracker/01, Part 34). It
 * holds no names, so a page reads the few places it shows by itself.
 */
export function readTrackerHistory(siteId: string, today: string, database: CustomShellDb = db): Promise<TrackerHistory> {
  return cachedPublicDirectoryRead(siteId, "tracker-history", { today }, () => readHistory(siteId, today, database))
}

async function readHistory(siteId: string, today: string, database: CustomShellDb): Promise<TrackerHistory> {
  const areas = await siteNeighbourhoods(siteId, database)
  const [steps, places, filed] = await Promise.all([
    database
      .select({
        placeId: cityTrackerSteps.placeId,
        status: cityTrackerSteps.status,
        cancelled: cityTrackerSteps.cancelled,
        start: cityTrackerSteps.happenedStart,
        exact: cityTrackerSteps.happenedExact,
      })
      .from(cityTrackerSteps)
      .innerJoin(cityTrackerPlaces, eq(cityTrackerPlaces.id, cityTrackerSteps.placeId))
      .where(
        and(
          placesOnSite(siteId),
          // A date that moved is a step too, and nothing opened, closed or started that day.
          inArray(cityTrackerSteps.what, ["status", "stage"]),
          or(inArray(cityTrackerSteps.status, ["open", "closed"]), eq(cityTrackerSteps.stage, "building"))
        )
      ),
    database
      .select({
        id: cityTrackerPlaces.id,
        beingBuilt: sql<boolean>`coalesce(${IS_BEING_BUILT}, false)`,
        // Closed since its last day, whether or not the background job has written the step yet.
        closedOn: sql<string | null>`(case when ${isOverdue(today)} then "city_tracker_places"."last_day"::text end)`,
      })
      .from(cityTrackerPlaces)
      .where(and(placesOnSite(siteId), or(IS_BEING_BUILT, isOverdue(today)))),
    areas.length
      ? database
          .select({ placeId: categoryRelationships.contentId, areaId: categoryRelationships.categoryId })
          .from(categoryRelationships)
          .where(
            and(
              eq(categoryRelationships.workspaceId, siteId),
              eq(categoryRelationships.contentType, TRACKER_CONTENT_TYPE),
              inArray(
                categoryRelationships.categoryId,
                areas.map((area) => area.id)
              )
            )
          )
      : [],
  ])
  const areaOf = new Map(filed.map((row) => [row.placeId, row.areaId]))
  const news = (placeId: string, what: TrackerNewsKind, date: TrackerDate): TrackerNews => ({
    placeId,
    neighbourhoodId: areaOf.get(placeId) ?? null,
    what,
    date,
  })
  return {
    news: [
      ...steps.map((step) =>
        news(
          step.placeId,
          step.cancelled ? "cancelled" : step.status === "open" ? "opened" : step.status === "closed" ? "closed" : "started",
          { start: step.start, exact: step.exact as TrackerExact }
        )
      ),
      ...places.flatMap((place) => (place.closedOn ? [news(place.id, "closed", { start: place.closedOn, exact: "day" })] : [])),
    ],
    beingBuilt: places.filter((place) => place.beingBuilt).map((place) => areaOf.get(place.id) ?? null),
  }
}
