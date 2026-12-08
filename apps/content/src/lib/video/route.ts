import { z } from "zod"

import type { Subtitle } from "./subtitles"

/**
 * A walk's route (`workspace/docs/route-map.md`). The camera (a DJI Osmo
 * Pocket 3) saves no location, so the route comes from the tour subtitles:
 * every subtitle whose first line starts with 📍 is a place, and its start is
 * when the walk was there (Tyler, 8 Dec 2026: "It should use the subtitles
 * markers to determine its location"). The route follows every cut for free,
 * because the subtitles do.
 */

const ROUTE_PIN = "📍"
/** Google's price for one place looked up: $5 for 1,000. */
export const GEOCODE_CENTS = 0.5
/** Google's price for one map picture: $2 for 1,000. */
export const STATIC_MAP_CENTS = 0.2
/** The most places one walk keeps. */
const MAX_ROUTE_PLACES = 200
/** The most names one Find places looks up. */
export const MAX_NAMES_PER_FIND = 50
/** How long the whole route shows at the start, after the Clip preview. */
export const ROUTE_OPENING_MS = 3000

export type RouteStop = { name: string; atMs: number }

/** The places in the tour subtitles, in time order. A name may come up twice. */
export function routeStops(subtitles: Subtitle[]): RouteStop[] {
  const stops: RouteStop[] = []
  for (const line of [...subtitles].sort((a, b) => a.startMs - b.startMs)) {
    const first = line.text.split("\n")[0]?.trim() ?? ""
    if (!first.startsWith(ROUTE_PIN)) continue
    const name = first.slice(ROUTE_PIN.length).trim().replace(/[.,;:!]+$/, "")
    if (name) stops.push({ name, atMs: line.startMs })
  }
  return stops.slice(0, MAX_ROUTE_PLACES)
}

/** One name's key, so "Union Station" and "union station " are one place. */
export function placeKey(name: string) {
  return name.trim().replace(/\s+/g, " ").toLowerCase()
}

const routePlaceSchema = z.union([
  z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      // Found by Google, or put there by hand with Move. A place put by hand is never looked up again.
      by: z.enum(["google", "hand"]),
    })
    .strict(),
  z.object({ missing: z.literal(true) }).strict(),
])
export type RoutePlace = z.infer<typeof routePlaceSchema>

export const routeSchema = z
  .object({
    /** Typed in the Route card, so "Union Station" is looked up in Toronto. */
    city: z.string().max(120),
    /** By placeKey. */
    places: z
      .record(z.string().max(200), routePlaceSchema)
      .refine((places) => Object.keys(places).length <= MAX_ROUTE_PLACES, "Too many places"),
    corner: z.boolean(),
    opening: z.boolean(),
  })
  .strict()
export type RouteRecord = z.infer<typeof routeSchema>

export const EMPTY_ROUTE: RouteRecord = { city: "", places: {}, corner: true, opening: true }

export type RoutePoint = RouteStop & { lat: number; lng: number }

/** The stops that have a place on the map, in time order. */
export function routePoints(stops: RouteStop[], places: RouteRecord["places"]): RoutePoint[] {
  return stops.flatMap((stop) => {
    const place = places[placeKey(stop.name)]
    return place && !("missing" in place) ? [{ ...stop, lat: place.lat, lng: place.lng }] : []
  })
}

/** The names not looked up yet, each once. */
export function namesToFind(stops: RouteStop[], places: RouteRecord["places"]) {
  const seen = new Set<string>()
  return stops.filter((stop) => {
    const key = placeKey(stop.name)
    if (places[key] || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** "about 2¢" for this many cents, never "0¢". */
export function centsWords(cents: number) {
  return cents < 1 ? "under 1¢" : `about ${Math.round(cents)}¢`
}

// Web Mercator, as Google's maps draw it: the world is 256 points across at zoom 0.
function mercator(point: { lat: number; lng: number }) {
  const sin = Math.min(Math.max(Math.sin((point.lat * Math.PI) / 180), -0.9999), 0.9999)
  return { x: (point.lng + 180) / 360, y: 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI) }
}
function fromMercator(x: number, y: number) {
  const lng = x * 360 - 180
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI
  return { lat, lng }
}

export type MapView = { center: { lat: number; lng: number }; zoom: number; width: number; height: number }

/** The centre and the closest zoom that fits every point inside a picture this size, with room at the edges. */
export function mapView(points: { lat: number; lng: number }[], width: number, height: number, padding = 24): MapView {
  const projected = points.map(mercator)
  const xs = projected.map((p) => p.x)
  const ys = projected.map((p) => p.y)
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const spanX = Math.max(maxX - minX, 1e-6)
  const spanY = Math.max(maxY - minY, 1e-6)
  const fit = Math.min((width - padding * 2) / (spanX * 256), (height - padding * 2) / (spanY * 256))
  const zoom = Math.max(1, Math.min(18, Math.floor(Math.log2(fit))))
  return { center: fromMercator((minX + maxX) / 2, (minY + maxY) / 2), zoom, width, height }
}

/** Where a point lands on a map picture drawn with this view, in shares of the picture across and down. */
export function pointOnMap(point: { lat: number; lng: number }, view: MapView) {
  const scale = 256 * 2 ** view.zoom
  const p = mercator(point)
  const c = mercator(view.center)
  return { x: ((p.x - c.x) * scale + view.width / 2) / view.width, y: ((p.y - c.y) * scale + view.height / 2) / view.height }
}

/**
 * Google's static map of the route: the places joined in time order, drawn
 * at twice the size for a sharp picture. https://developers.google.com/maps/documentation/maps-static
 */
export function staticMapUrl(points: RoutePoint[], view: MapView, key: string) {
  const path = ["color:0xef4444ff", "weight:5", ...points.map((point) => `${point.lat.toFixed(6)},${point.lng.toFixed(6)}`)].join("|")
  const params = new URLSearchParams({
    center: `${view.center.lat.toFixed(6)},${view.center.lng.toFixed(6)}`,
    zoom: String(view.zoom),
    size: `${view.width}x${view.height}`,
    scale: "2",
    maptype: "roadmap",
    path,
    key,
  })
  if (points.length) params.append("markers", `size:small|color:0xef4444|${points[0].lat.toFixed(6)},${points[0].lng.toFixed(6)}`)
  return `https://maps.googleapis.com/maps/api/staticmap?${params}`
}

/** The corner picture, square, in points (drawn at twice this). */
export const CORNER_MAP_POINTS = 320
/** The opening picture, wide, in points. */
export const OPENING_MAP_SIZE = { width: 640, height: 360 }

/** Where the walk is at a moment of the timeline: between two stops, on the straight line joining them. */
export function walkAt(points: RoutePoint[], atMs: number) {
  if (!points.length) return null
  if (atMs <= points[0].atMs) return points[0]
  for (let index = 1; index < points.length; index++) {
    const [a, b] = [points[index - 1], points[index]]
    if (atMs <= b.atMs) {
      const share = b.atMs === a.atMs ? 1 : (atMs - a.atMs) / (b.atMs - a.atMs)
      return { lat: a.lat + (b.lat - a.lat) * share, lng: a.lng + (b.lng - a.lng) * share }
    }
  }
  return points[points.length - 1]
}
