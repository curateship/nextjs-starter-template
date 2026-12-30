import { and, desc, eq, sql } from "drizzle-orm"

import { trackerListHref } from "@/lib/city-tracker/city-tracker-page"
import { monthLine } from "@/lib/city-tracker/tracker-numbers"
import { cleanTrackerRowSettings } from "@/lib/directory/front-page-kinds"
import type { TrackerKindsRowData, TrackerNumbersRowData, TrackerRowData } from "@/lib/directory/front-page-row-data"
import { findCurrentUser } from "@/server/auth/security"
import { trackerAccessFor } from "@/server/city-tracker/access"
import { trackerCards } from "@/server/city-tracker/cards"
import { readTrackerHistory } from "@/server/city-tracker/history"
import { listTrackerKinds } from "@/server/city-tracker/kinds"
import { pickTrackerPlaces, trackerMatching } from "@/server/city-tracker/public-filters"
import { cityTrackerPlaces } from "@/server/city-tracker/schema"
import { readTrackerSettings } from "@/server/city-tracker/settings"
import { trackerClock, trackerToday } from "@/server/city-tracker/status-now"
import { placeViewTotals } from "@/server/city-tracker/views"
import { db, type CustomShellDb } from "@/server/db"
import { cachedPublicDirectoryRead } from "@/server/directory/public-cache"

/**
 * What fills the home page's three City tracker rows (task city-tracker/01,
 * Parts 51 to 53). Every card and number leads to a page behind the City
 * tracker page's switch, so a visitor who may not open it gets none of them.
 */

const isSignedIn = async () => Boolean(await findCurrentUser().catch(() => null))

const SEE_ALL = { label: "City tracker", href: "/city-tracker" }

/** A row of places: one status or every one, one kind or every one. */
export async function readTrackerRow(
  workspaceId: string,
  settings: Record<string, unknown>,
  database: CustomShellDb = db,
  signedIn: () => Promise<boolean> = isSignedIn,
  at?: Date
): Promise<TrackerRowData | null> {
  const row = cleanTrackerRowSettings(settings)
  if (!(await trackerAccessFor(workspaceId, signedIn, database))) return null
  const clock = await trackerClock(workspaceId, database, at)
  const found = await cachedPublicDirectoryRead(
    workspaceId,
    "front-page-tracker-row",
    { ...row, today: clock.today },
    async () => {
      const [kinds, site] = await Promise.all([listTrackerKinds(workspaceId, database), readTrackerSettings(workspaceId, database)])
      const kind = kinds.find((each) => each.id === row.kindId) ?? null
      // A kind deleted since leaves the row off rather than filling it with everything.
      if (row.kindId && !kind) return null
      const status = row.status ?? undefined
      const ids = await pickTrackerPlaces(
        workspaceId,
        trackerMatching(workspaceId, { status, kindId: kind?.id, upcoming: row.order === "soonest" }, clock.today),
        { order: row.order, today: clock.today, limit: row.count },
        database
      )
      return {
        places: await trackerCards(workspaceId, ids, clock, database),
        style: (kind ?? site).cardStyle,
        href: trackerListHref({ status, kind: kind?.slug, sort: row.order === "soonest" ? "soonest" : undefined }),
      }
    },
    () => true
  )
  if (!found?.places.length) return null
  const { href, ...rest } = found
  return { action: { ...SEE_ALL, href }, clock, ...rest }
}

/** A card for each kind with something on the page, in the Kinds list's order, with its most viewed place's photo. */
export async function readTrackerKindsRow(
  workspaceId: string,
  database: CustomShellDb = db,
  signedIn: () => Promise<boolean> = isSignedIn,
  at?: Date
): Promise<TrackerKindsRowData | null> {
  if (!(await trackerAccessFor(workspaceId, signedIn, database))) return null
  const today = await trackerToday(workspaceId, database, at)
  const found = await cachedPublicDirectoryRead(
    workspaceId,
    "front-page-tracker-kinds-row",
    { today },
    async () => {
      const onPage = trackerMatching(workspaceId, {}, today)
      const totals = placeViewTotals(workspaceId, 30, database, at)
      const [kinds, counts, faces] = await Promise.all([
        listTrackerKinds(workspaceId, database),
        database
          .select({ kindId: cityTrackerPlaces.kindId, places: sql<number>`count(*)::int` })
          .from(cityTrackerPlaces)
          .where(onPage)
          .groupBy(cityTrackerPlaces.kindId),
        database
          .selectDistinctOn([cityTrackerPlaces.kindId], {
            kindId: cityTrackerPlaces.kindId,
            photo: cityTrackerPlaces.photo,
            x: cityTrackerPlaces.photoFocusX,
            y: cityTrackerPlaces.photoFocusY,
          })
          .from(cityTrackerPlaces)
          .leftJoin(totals, eq(totals.slug, cityTrackerPlaces.slug))
          .where(and(onPage, sql`${cityTrackerPlaces.photo} <> ''`))
          .orderBy(cityTrackerPlaces.kindId, desc(sql`coalesce(${totals.views}, 0)`), cityTrackerPlaces.id),
      ])
      const placesOf = new Map(counts.map((row) => [row.kindId, row.places]))
      const faceOf = new Map(faces.map((face) => [face.kindId, face]))
      return kinds.flatMap(({ id, pluralName, slug, icon, color }) => {
        const places = placesOf.get(id)
        const face = faceOf.get(id)
        if (!places) return []
        return [
          {
            id,
            pluralName,
            slug,
            icon,
            color,
            places,
            photo: face?.photo ?? "",
            photoFocus: face && face.x !== null && face.y !== null ? { x: face.x, y: face.y } : null,
          },
        ]
      })
    },
    () => true
  )
  return found?.length ? { action: SEE_ALL, kinds: found } : null
}

/** "In December: 12 opened, 5 closed." Left off while neither this month nor the last has anything. */
export async function readTrackerNumbersRow(
  workspaceId: string,
  database: CustomShellDb = db,
  signedIn: () => Promise<boolean> = isSignedIn,
  at?: Date
): Promise<TrackerNumbersRowData | null> {
  if (!(await trackerAccessFor(workspaceId, signedIn, database))) return null
  const today = await trackerToday(workspaceId, database, at)
  const line = monthLine(await readTrackerHistory(workspaceId, today, database), today)
  return line && line.opened + line.closed ? { action: SEE_ALL, line, today } : null
}
