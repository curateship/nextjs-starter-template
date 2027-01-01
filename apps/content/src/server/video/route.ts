import { and, eq, isNull } from "drizzle-orm"

import {
  CORNER_MAP_POINTS,
  EMPTY_ROUTE,
  mapView,
  MAX_NAMES_PER_FIND,
  OPENING_MAP_SIZE,
  placeKey,
  routePoints,
  routeSchema,
  routeStops,
  staticMapUrl,
  type MapView,
  type RoutePlace,
  type RoutePoint,
  type RouteRecord,
} from "@/lib/video/route"
import { timelineSchema } from "@/lib/video/timeline-schema"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { getOwnedVideo } from "@/server/video/project-videos"
import { storeProjectFile } from "@/server/video/project-uploads"
import { videoProjectVideos, videoRoutes } from "@/server/video/schema"
import { getGoogleMapsKey } from "@/server/video/settings"

/**
 * The route map's server side (`workspace/docs/route-map.md`): each video's
 * route record, looking 📍 places up with Google, and the two map pictures.
 * Every Google call is one the person pressed, after the card showed its
 * price. Only Google's own address is ever fetched.
 */

const NO_MAPS_KEY_MESSAGE = "Paste a Google Maps key first, in the ⋮ of Projects, under Google Maps."
const GOOGLE_TIMEOUT_MS = 15_000

async function requireKey(database: CustomShellDb) {
  const key = await getGoogleMapsKey(database)
  if (!key) throw new Error(NO_MAPS_KEY_MESSAGE)
  return key
}

function readRoute(value: unknown): RouteRecord {
  const parsed = routeSchema.safeParse(value)
  return parsed.success ? parsed.data : EMPTY_ROUTE
}

/** The video's route record, or the empty one. */
export async function getOwnedRoute(userId: string, videoId: string, database: CustomShellDb = db): Promise<RouteRecord> {
  await getOwnedVideo(userId, videoId, database)
  const [row] = await database.select({ route: videoRoutes.route }).from(videoRoutes).where(eq(videoRoutes.videoId, videoId)).limit(1)
  return readRoute(row?.route)
}

export async function saveOwnedRoute(userId: string, videoId: string, route: RouteRecord, database: CustomShellDb = db) {
  await getOwnedVideo(userId, videoId, database)
  const clean = routeSchema.parse(route)
  const updatedAt = now()
  await database
    .insert(videoRoutes)
    .values({ videoId, route: clean, updatedAt })
    .onConflictDoUpdate({ target: videoRoutes.videoId, set: { route: clean, updatedAt } })
  return clean
}

async function fetchGoogle(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS), redirect: "error" })
  if (response.status === 403) {
    throw new Error("Google Maps refused the key. Check it is right and allows the Geocoding and Maps Static APIs.")
  }
  if (!response.ok) throw new Error(`Google Maps answered ${response.status}. Try again in a moment.`)
  return response
}

/** One name looked up near the city: its place, or missing when Google knows none. */
async function geocode(name: string, city: string, key: string): Promise<RoutePlace> {
  const params = new URLSearchParams({ address: city ? `${name}, ${city}` : name, key })
  const response = await fetchGoogle(`https://maps.googleapis.com/maps/api/geocode/json?${params}`)
  const body = (await response.json()) as {
    status?: string
    error_message?: string
    results?: { geometry?: { location?: { lat?: number; lng?: number } } }[]
  }
  if (body.status === "ZERO_RESULTS") return { missing: true }
  if (body.status !== "OK") {
    throw new Error(`Google Maps refused the lookup: ${body.error_message ?? body.status ?? "no reason given"}.`)
  }
  const location = body.results?.[0]?.geometry?.location
  if (typeof location?.lat !== "number" || typeof location.lng !== "number") return { missing: true }
  return { lat: location.lat, lng: location.lng, by: "google" }
}

/**
 * Find places: each name not found before is looked up near the city and
 * kept. A name already found, put there by hand or not found is never looked
 * up again, so a second press costs nothing.
 */
export async function findOwnedPlaces(
  userId: string,
  videoId: string,
  city: string,
  names: string[],
  database: CustomShellDb = db
): Promise<RouteRecord> {
  // A bare name can be found in another country, and a found place is never looked up again.
  if (!city.trim()) throw new Error("Type the city first.")
  const route = await getOwnedRoute(userId, videoId, database)
  const key = await requireKey(database)
  let saved = await saveOwnedRoute(userId, videoId, { ...route, city: city.trim() }, database)
  const wanted = [...new Set(names.map(placeKey))].filter((name) => name && !saved.places[name]).slice(0, MAX_NAMES_PER_FIND)
  const byKey = new Map(names.map((name) => [placeKey(name), name.trim()]))
  for (const name of wanted) {
    // Kept one at a time, so a refusal part way keeps every lookup already paid for.
    const place = await geocode(byKey.get(name) ?? name, saved.city, key)
    saved = await saveOwnedRoute(userId, videoId, { ...saved, places: { ...saved.places, [name]: place } }, database)
  }
  return saved
}

/** One Google map picture of the route, kept in the project's media. */
async function mapPicture(userId: string, projectId: string, videoId: string, points: RoutePoint[], view: MapView, key: string, name: string) {
  const response = await fetchGoogle(staticMapUrl(points, view, key))
  const type = response.headers.get("content-type") ?? ""
  if (!type.startsWith("image/")) throw new Error("Google Maps sent no image. Check the key allows the Maps Static API.")
  const bytes = new Uint8Array(await response.arrayBuffer())
  return storeProjectFile(userId, projectId, new File([bytes], name, { type: type.split(";")[0] }), videoId)
}

export type RoutePictures = {
  corner: { mediaId: string; url: string; view: MapView } | null
  opening: { mediaId: string; url: string } | null
}

/**
 * The pictures Put on the video lays on the timeline: the square corner map
 * and the wide opening map, each only when its switch is on. The route is
 * read from the saved subtitles, so the editor saves first.
 */
export async function makeOwnedRoutePictures(userId: string, videoId: string, database: CustomShellDb = db): Promise<RoutePictures> {
  const video = await getOwnedVideo(userId, videoId, database)
  const route = await getOwnedRoute(userId, videoId, database)
  const key = await requireKey(database)
  const timeline = timelineSchema.safeParse(video.timeline)
  const points = routePoints(routeStops(timeline.success ? (timeline.data.subtitles ?? []) : []), route.places)
  if (points.length < 2) throw new Error("The route needs at least two places on the map.")
  const corner = route.corner ? mapView(points, CORNER_MAP_POINTS, CORNER_MAP_POINTS, 28) : null
  const opening = route.opening ? mapView(points, OPENING_MAP_SIZE.width, OPENING_MAP_SIZE.height, 40) : null
  const cornerFile = corner ? await mapPicture(userId, video.projectId, videoId, points, corner, key, `${video.name} route corner.png`) : null
  const openingFile = opening ? await mapPicture(userId, video.projectId, videoId, points, opening, key, `${video.name} route.png`) : null
  return {
    corner: cornerFile && corner ? { mediaId: cornerFile.id, url: cornerFile.url, view: corner } : null,
    opening: openingFile ? { mediaId: openingFile.id, url: openingFile.url } : null,
  }
}

export type ProjectRoute = { videoId: string; name: string; points: { lat: number; lng: number }[] }

/** Every video of the project with a route of two places or more, for the Content tab's Map. */
export async function listProjectRoutes(userId: string, projectId: string, database: CustomShellDb = db): Promise<ProjectRoute[]> {
  // Only videos with a route row are read, so a project of walks without routes reads no timelines.
  const rows = await database
    .select({ id: videoProjectVideos.id, name: videoProjectVideos.name, timeline: videoProjectVideos.timeline, route: videoRoutes.route })
    .from(videoRoutes)
    .innerJoin(videoProjectVideos, eq(videoProjectVideos.id, videoRoutes.videoId))
    .where(and(eq(videoProjectVideos.projectId, projectId), eq(videoProjectVideos.userId, userId), isNull(videoProjectVideos.deletedAt)))
  return rows.flatMap((video) => {
    const route = readRoute(video.route)
    const timeline = timelineSchema.safeParse(video.timeline)
    const points = routePoints(routeStops(timeline.success ? (timeline.data.subtitles ?? []) : []), route.places)
    return points.length >= 2 ? [{ videoId: video.id, name: video.name, points: points.map(({ lat, lng }) => ({ lat, lng })) }] : []
  })
}
