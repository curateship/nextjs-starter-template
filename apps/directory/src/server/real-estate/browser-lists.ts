import { and, inArray } from "drizzle-orm"

import { wallClockAt } from "@/lib/events/event-time"
import { COMPARE_MOST, type ComparedRealEstate } from "@/lib/real-estate/real-estate-compare"
import {
  bathroomsText,
  bedroomsText,
  freeFromText,
  includesText,
  leaseText,
  priceText,
  sizeText,
  unitsFreeText,
  yesNoText,
} from "@/lib/real-estate/real-estate-fields"
import { RECENT_REAL_ESTATE_KEPT } from "@/lib/real-estate/real-estate-browser-lists"
import { db, type CustomShellDb } from "@/server/db"
import { siteTimeZone } from "@/server/directory/settings"
import { cardOf, realEstatePagesOnSite, type PublicRealEstateCard } from "@/server/real-estate/public"
import { activeRealEstateOnSite } from "@/server/real-estate/public-filters"
import { readRealEstate } from "@/server/real-estate/real-estate"
import { tagOpenHouses } from "@/server/real-estate/times"
import { siteRealEstate } from "@/server/real-estate/schema"

/**
 * The reads behind the two lists a visitor's browser keeps (task
 * real-estate/01, Parts 27 and 29): Recently viewed and Compare. The browser
 * holds ids only. Every card and every column is read fresh here, for the
 * visited site, so a hand-edited list brings back nothing a visitor could not
 * already open.
 */

const VARIES = "Varies by unit"

const inOrder = <Row extends { id: string }>(ids: string[], rows: Row[]) => {
  const byId = new Map(rows.map((row) => [row.id, row]))
  return ids.flatMap((id) => byId.get(id) ?? [])
}

/** Recently viewed: these properties as cards, in the order asked. One that is no longer up is left out. */
export async function recentRealEstateCards(
  siteId: string,
  ids: string[],
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<PublicRealEstateCard[]> {
  const wanted = [...new Set(ids)].slice(0, RECENT_REAL_ESTATE_KEPT)
  if (!wanted.length) return []
  const rows = await readRealEstate(and(activeRealEstateOnSite(siteId, at), inArray(siteRealEstate.id, wanted)), database)
  return tagOpenHouses(
    siteId,
    inOrder(wanted, rows).map((row) => cardOf(row, at)),
    database,
    at
  )
}

/**
 * Compare: up to four properties side by side, in the order they were ticked.
 * An ended one stays and says so, with no price, unit, rent or free day, and
 * with no photo once it is no longer available, which is what its own page
 * shows too.
 */
export async function comparedRealEstate(
  siteId: string,
  ids: string[],
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<ComparedRealEstate[]> {
  const wanted = [...new Set(ids)].slice(0, COMPARE_MOST)
  if (!wanted.length) return []
  const [rows, timeZone] = await Promise.all([
    readRealEstate(and(realEstatePagesOnSite(siteId), inArray(siteRealEstate.id, wanted)), database),
    siteTimeZone(siteId, database),
  ])
  const today = wallClockAt(timeZone, at).slice(0, 10)
  return inOrder(wanted, rows).map((property) => {
    const active = property.status === "active" && property.endsAt !== null && property.endsAt > at
    const shown = !active && property.showAsEnded && (property.endReason === "sold" || property.endReason === "rented")
    const ended = active ? "" : shown ? (property.endReason === "sold" ? "Sold" : "Rented") : "No longer available"
    const building = property.units.length > 0
    const rent = property.deal === "rent"
    return {
      id: property.id,
      slug: property.slug,
      title: property.title,
      deal: property.deal,
      ended,
      image: active || shown ? property.featuredImage || property.gallery[0] || "" : "",
      building,
      price: active ? priceText(property) : "",
      // A building's rooms are each unit's own, and they are listed on its page.
      beds: building ? VARIES : bedroomsText(property.beds),
      baths: building ? VARIES : bathroomsText(property.baths),
      size: building ? VARIES : sizeText(property.sizeSqft),
      kind: property.kind?.name ?? "",
      neighbourhood: property.neighbourhood?.name ?? "",
      units: building && active ? unitsFreeText(property.units) : "",
      freeFrom: rent && active && !building ? freeFromText(property.freeFrom, today) : "",
      lease: rent ? leaseText(property) : "",
      furnished: rent ? yesNoText(property.furnished) : "",
      pets: rent ? yesNoText(property.pets) : "",
      includes: rent ? includesText(property.includes) : "",
    }
  })
}
