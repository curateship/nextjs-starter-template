import { and, inArray } from "drizzle-orm"

import type { PublicTrackerCard, TrackerCardList, TrackerClock } from "@/lib/city-tracker/tracker-card"
import { cardFact, sectionsFor, type CustomSection } from "@/lib/directory/custom-fields"
import { siteDay } from "@/lib/posts/site-day"
import { placesOnSite } from "@/server/city-tracker/access"
import { placesByIds, type TrackerPlace } from "@/server/city-tracker/places"
import { cityTrackerPlaces } from "@/server/city-tracker/schema"
import { readTrackerSettings } from "@/server/city-tracker/settings"
import { trackerClock } from "@/server/city-tracker/status-now"
import { db, type CustomShellDb } from "@/server/db"
import { listCustomSections } from "@/server/directory/custom-sections"

/** Places as the cards visitors see (task city-tracker/01, Parts 26 to 29). */

/** The one answer the place's kind shows on the card, or "". */
export const factOf = (place: Pick<TrackerPlace, "kind" | "customValues">, sections: CustomSection[]) =>
  cardFact(sectionsFor(sections, place.kind ? [place.kind.id] : []), place.customValues)

function cardOf(place: TrackerPlace, sections: CustomSection[], timeZone: string): PublicTrackerCard {
  const { id, slug, name, photo, photoFocus, status, stage, cancelled, date, lastDay, kind, neighbourhood, changedAt } = place
  return {
    id,
    slug,
    name,
    photo,
    photoFocus,
    status,
    stage,
    cancelled,
    date,
    lastDay,
    kind: kind && { name: kind.name, slug: kind.slug, icon: kind.icon },
    neighbourhood: neighbourhood?.name ?? "",
    fact: factOf(place, sections),
    changedDay: changedAt && siteDay(timeZone, changedAt),
  }
}

/** Cards for these places, in the order given. The caller has picked only published ones. */
export async function trackerCards(siteId: string, ids: string[], clock: TrackerClock, database: CustomShellDb = db): Promise<PublicTrackerCard[]> {
  if (!ids.length) return []
  const [places, sections] = await Promise.all([
    placesByIds(siteId, ids, clock.today, database),
    listCustomSections(siteId, database, "tracker"),
  ])
  return places.map((place) => cardOf(place, sections, clock.timeZone))
}

/** Which of these are published, in the order asked. A visitor's browser named them. */
async function publishedAmong(siteId: string, ids: string[], database: CustomShellDb): Promise<string[]> {
  const wanted = [...new Set(ids)]
  if (!wanted.length) return []
  const rows = await database
    .select({ id: cityTrackerPlaces.id })
    .from(cityTrackerPlaces)
    .where(and(placesOnSite(siteId), inArray(cityTrackerPlaces.id, wanted)))
  const found = new Set(rows.map((row) => row.id))
  return wanted.filter((id) => found.has(id))
}

/** Fresh cards for places a browser remembers (Part 38). One deleted or unpublished drops out. */
export async function trackerCardsByIds(siteId: string, ids: string[], database: CustomShellDb = db, at?: Date): Promise<TrackerCardList> {
  const [clock, { cardStyle }, published] = await Promise.all([
    trackerClock(siteId, database, at),
    readTrackerSettings(siteId, database),
    publishedAmong(siteId, ids, database),
  ])
  return { places: await trackerCards(siteId, published, clock, database), style: cardStyle, clock }
}
