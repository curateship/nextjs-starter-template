import { and, eq, inArray, isNull, or, sql } from "drizzle-orm"

import { trackerListHref } from "@/lib/city-tracker/city-tracker-page"
import { readTrackerStatus } from "@/lib/city-tracker/tracker-fields"
import { standingDateText } from "@/lib/city-tracker/tracker-timeline"
import { listTrackerKinds } from "@/server/city-tracker/kinds"
import { placesByIds } from "@/server/city-tracker/places"
import { pickTrackerPlaces, trackerMatching } from "@/server/city-tracker/public-filters"
import { cityTrackerPlaces } from "@/server/city-tracker/schema"
import { aboutText, bodyText, categorySlug, duringWindow, found, idsIn, newSince, notThese, reasons, type PlaceSource } from "@/server/newsletters/sources/shared"

/** When visitors last had something new to see: a change of status or date, or the place itself. */
const changedOrNew = sql`greatest(${cityTrackerPlaces.changedAt}, ${cityTrackerPlaces.firstPublishedAt})`

export const trackerSource: PlaceSource = {
  pages: ["/city-tracker"],

  async find({ narrow, window, limit, leaveOut, used, only, words }, context) {
    const { site, database, today } = context
    const listings = idsIn("listings", leaveOut, used)
    const where = and(
      trackerMatching(site.id, { q: words, status: readTrackerStatus(narrow.status) ?? undefined, kindId: narrow.kind, areaId: narrow.neighbourhood }, today),
      duringWindow(changedOrNew, window),
      only ? inArray(cityTrackerPlaces.id, [...only]) : undefined,
      notThese(cityTrackerPlaces.id, idsIn("tracker", leaveOut, used)),
      listings.length ? or(isNull(cityTrackerPlaces.listingId), notThese(cityTrackerPlaces.listingId, listings)) : undefined
    )!
    const ids = await pickTrackerPlaces(site.id, where, { order: "latest", today, limit }, database)
    const places = await placesByIds(site.id, ids, today, database)
    return places.map((place) => {
      const isNew = window && !window.ahead && place.firstPublishedAt && place.firstPublishedAt >= window.from
      return found(
        {
          block: "tracker",
          id: place.id,
          name: place.name,
          path: `/city-tracker/${place.slug}`,
          photo: place.photo,
          facts: [standingDateText(place, today), place.kind?.name ?? "", place.neighbourhood?.name ?? ""],
          own: place.summary,
          about: aboutText(place.summary, bodyText(place.body)),
          why: isNew ? newSince(window) : newSince(window).replace("New", "Changed"),
          same: place.listing ? [`listings:${place.listing.id}`] : [],
          stamp: `${place.status}|${place.stage}|${standingDateText(place, today)}`,
        },
        context
      )
    })
  },

  async gone(ids, { site, database }) {
    const rows = await database
      .select({ id: cityTrackerPlaces.id, state: cityTrackerPlaces.state })
      .from(cityTrackerPlaces)
      .where(and(eq(cityTrackerPlaces.workspaceId, site.id), inArray(cityTrackerPlaces.id, ids)))
    return reasons(ids, rows, (row) => (row.state === "published" ? "is no longer in the City tracker's list" : "was taken down"))
  },

  async seeAll({ status, kind, neighbourhood }, context) {
    const [area, kinds] = await Promise.all([
      categorySlug(neighbourhood, context),
      kind ? listTrackerKinds(context.site.id, context.database) : [],
    ])
    const slug = kinds.find((each) => each.id === kind)?.slug
    return trackerListHref({ status: readTrackerStatus(status) ?? undefined, ...(slug && { kind: slug }), ...(area && { area }) })
  },
}
