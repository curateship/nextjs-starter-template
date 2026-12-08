import { describe, expect, it } from "vitest"

import { mapView, namesToFind, placeKey, pointOnMap, routePoints, routeStops, staticMapUrl, walkAt } from "./route"
import { followOffsetAt } from "./follow-track"
import { layRoute, ROUTE_LANE_PREFIX, withoutRouteLanes } from "./route-lanes"

const line = (startMs: number, text: string) => ({ id: `s${startMs}`, startMs, endMs: startMs + 2000, text })

describe("route stops", () => {
  it("reads 📍 first lines in time order and leaves other subtitles alone", () => {
    const stops = routeStops([
      line(9000, "📍 Union Station.\nBuilt in 1927"),
      line(1000, "📍 Front Street"),
      line(5000, "A quiet morning"),
      line(7000, "Next 📍 is not a place"),
    ] as never)
    expect(stops).toEqual([
      { name: "Front Street", atMs: 1000 },
      { name: "Union Station", atMs: 9000 },
    ])
  })

  it("looks each name up once and never again once known", () => {
    const stops = [
      { name: "Front Street", atMs: 0 },
      { name: "front street ", atMs: 5000 },
      { name: "Union Station", atMs: 9000 },
    ]
    expect(namesToFind(stops, {}).map((stop) => stop.name)).toEqual(["Front Street", "Union Station"])
    expect(namesToFind(stops, { [placeKey("Union Station")]: { missing: true } }).map((stop) => stop.name)).toEqual(["Front Street"])
    const places = { [placeKey("Front Street")]: { lat: 43.6, lng: -79.4, by: "hand" as const } }
    expect(routePoints(stops, places)).toHaveLength(2)
  })
})

describe("the map's view", () => {
  const points = [
    { name: "A", atMs: 0, lat: 43.645, lng: -79.38 },
    { name: "B", atMs: 60_000, lat: 43.655, lng: -79.39 },
  ]

  it("keeps every place inside the picture", () => {
    const view = mapView(points, 320, 320, 28)
    for (const point of points) {
      const at = pointOnMap(point, view)
      expect(at.x).toBeGreaterThan(0)
      expect(at.x).toBeLessThan(1)
      expect(at.y).toBeGreaterThan(0)
      expect(at.y).toBeLessThan(1)
    }
    expect(view.zoom).toBeGreaterThan(10)
  })

  it("walks the straight line between two places", () => {
    const half = walkAt(points, 30_000)!
    expect(half.lat).toBeCloseTo(43.65, 6)
    expect(half.lng).toBeCloseTo(-79.385, 6)
    expect(walkAt(points, 90_000)).toMatchObject({ lat: 43.655 })
  })

  it("asks Google only for its own static map address", () => {
    const url = new URL(staticMapUrl(points, mapView(points, 320, 320), "KEY"))
    expect(url.origin + url.pathname).toBe("https://maps.googleapis.com/maps/api/staticmap")
    expect(url.searchParams.get("path")).toContain("43.645000,-79.380000|43.655000,-79.390000")
  })
})

describe("laying the route on the timeline", () => {
  const points = [
    { name: "A", atMs: 10_000, lat: 43.645, lng: -79.38 },
    { name: "B", atMs: 70_000, lat: 43.655, lng: -79.39 },
  ]
  const view = mapView(points, 320, 320, 28)
  let next = 0
  const makeId = () => `id${next++}`
  const footage = { id: "lane", muted: false, clips: [] }
  const ads = { id: "ads", muted: false, ads: true, clips: [] }

  it("puts the opening after the preview, then the corner and its moving dot, under the Ads lanes", () => {
    const tracks = layRoute([ads, footage] as never, {
      aspect: "16:9",
      startMs: 5000,
      endMs: 100_000,
      points,
      corner: { mediaId: "m1", url: "u1", view },
      opening: { mediaId: "m2", url: "u2" },
    }, makeId)
    expect(tracks.map((track) => track.id.startsWith(ROUTE_LANE_PREFIX))).toEqual([false, true, true, false])
    const [dotLane, mapLane] = [tracks[1], tracks[2]]
    expect(mapLane.clips.map((clip) => [clip.name, clip.startMs, clip.durationMs])).toEqual([
      ["Route map", 5000, 3000],
      ["Route corner", 8000, 92_000],
    ])
    const corner = mapLane.clips[1]
    // Top right: its right edge 3% of the height in from the frame's right edge.
    expect(corner.x! + (0.28 * 9) / 16 / 2).toBeCloseTo(1 - (0.03 * 9) / 16)
    const dot = dotLane.clips[0]
    expect(dot.shape).toBe("circle")
    // At B's time the dot has moved from A's place on the corner to B's.
    const from = pointOnMap(points[0], view)
    const to = pointOnMap(points[1], view)
    const moved = followOffsetAt(dot, 70_000 - 8000)
    expect(moved.x).toBeCloseTo((to.x - from.x) * ((0.28 * 9) / 16), 4)
    expect(moved.y).toBeCloseTo((to.y - from.y) * 0.28, 4)
  })

  it("replaces what it laid before, and can take it away", () => {
    const laying = { aspect: "9:16", startMs: 0, endMs: 60_000, points, corner: { mediaId: "m1", url: "u1", view }, opening: null }
    const once = layRoute([footage] as never, laying, makeId)
    const twice = layRoute(once, laying, makeId)
    expect(twice.filter((track) => track.id.startsWith(ROUTE_LANE_PREFIX))).toHaveLength(2)
    expect(withoutRouteLanes(twice)).toEqual([footage])
  })
})
