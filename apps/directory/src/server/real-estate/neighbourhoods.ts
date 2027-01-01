import { and, asc, eq } from "drizzle-orm"

import { db, type CustomShellDb } from "@/server/db"
import { categories, directorySettings } from "@/server/directory/schema"

/**
 * The neighbourhoods a property can be in (task real-estate/01, Part 18): the
 * children of the category the site named for its neighbourhoods in the
 * left ⋮ of Listings. A site that named none has no neighbourhoods, and then nothing
 * about them shows anywhere.
 */

export type RealEstateNeighbourhood = { id: string; name: string; slug: string }

type Reader = Pick<CustomShellDb, "select">

export async function siteNeighbourhoods(workspaceId: string, database: Reader = db): Promise<RealEstateNeighbourhood[]> {
  const [settings] = await database
    .select({ parentId: directorySettings.neighbourhoodCategoryId })
    .from(directorySettings)
    .where(eq(directorySettings.workspaceId, workspaceId))
    .limit(1)
  if (!settings?.parentId) return []
  return database
    .select({ id: categories.id, name: categories.name, slug: categories.slug })
    .from(categories)
    .where(and(eq(categories.workspaceId, workspaceId), eq(categories.parentId, settings.parentId)))
    .orderBy(asc(categories.name), asc(categories.id))
}

/** One of this site's neighbourhoods, or a refusal in words. Null stays null. */
export async function requireNeighbourhood(
  workspaceId: string,
  id: string | null,
  database: Reader = db
): Promise<string | null> {
  if (id === null) return null
  const known = await siteNeighbourhoods(workspaceId, database)
  if (!known.some((each) => each.id === id)) throw new Error("That neighbourhood is not one of this site's. Pick another one.")
  return id
}

const plain = (name: string) => name.toLocaleLowerCase("en-CA").replace(/[^\p{L}\p{N}]+/gu, " ").trim()

/**
 * The site's neighbourhood that one of these names means, or null. Capitals,
 * spacing and punctuation are ignored, so "Trinity-Bellwoods" matches "Trinity
 * Bellwoods". The first name that matches wins, and Google gives the smallest
 * part of town first.
 */
export function neighbourhoodNamed(
  known: readonly RealEstateNeighbourhood[],
  names: readonly string[]
): RealEstateNeighbourhood | null {
  for (const name of names) {
    const found = known.find((each) => plain(each.name) === plain(name))
    if (found) return found
  }
  return null
}

/** How far a hidden property's marker sits from its door, in metres. */
const HIDDEN_SPOT_METRES = { least: 150, most: 400 } as const

const METRES_PER_DEGREE = 111_320

/**
 * A spot near a door and never on it, for the marker of a property whose
 * address is hidden (Part 19). `chance` gives two numbers from 0 to 1, for the
 * direction and the distance.
 */
export function hiddenSpotNear(
  door: { latitude: number; longitude: number },
  chance: () => number = Math.random
): { latitude: number; longitude: number } {
  const bearing = chance() * 2 * Math.PI
  const metres = HIDDEN_SPOT_METRES.least + chance() * (HIDDEN_SPOT_METRES.most - HIDDEN_SPOT_METRES.least)
  const round = (value: number) => Math.round(value * 1_000_000) / 1_000_000
  const northSouth = (metres * Math.cos(bearing)) / METRES_PER_DEGREE
  const eastWest =
    (metres * Math.sin(bearing)) / (METRES_PER_DEGREE * Math.max(0.01, Math.cos((door.latitude * Math.PI) / 180)))
  return { latitude: round(door.latitude + northSouth), longitude: round(door.longitude + eastWest) }
}

/** Metres between two points that are close together, which is all this file measures. */
export function metresBetween(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number }
): number {
  const northSouth = (a.latitude - b.latitude) * METRES_PER_DEGREE
  const eastWest = (a.longitude - b.longitude) * METRES_PER_DEGREE * Math.cos((a.latitude * Math.PI) / 180)
  return Math.hypot(northSouth, eastWest)
}

/** A saved spot still belongs to this door while it is no farther than a marker is ever moved. */
export const spotBelongsTo = (
  spot: { latitude: number; longitude: number },
  door: { latitude: number; longitude: number }
) => metresBetween(spot, door) <= HIDDEN_SPOT_METRES.most + 50
