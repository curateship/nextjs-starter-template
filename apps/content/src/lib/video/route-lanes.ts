import type { ProjectTimeline } from "./timeline-schema"
import { pointOnMap, ROUTE_OPENING_MS, walkAt, type MapView, type RoutePoint } from "./route"

/**
 * The route map on the timeline (`workspace/docs/route-map.md`): two lanes of
 * its own, under any Ads lanes and over everything else. The upper one holds
 * the walk's dot, a small filled circle that moves along the route; the lower
 * one the opening map, then the corner map for the rest of the walk. Both are
 * ordinary clips (a picture and a shape that follows a track), so the export
 * draws them with nothing new. Put on the video again replaces them; the
 * lanes are known by their names' start.
 */

type Track = ProjectTimeline["tracks"][number]
type Clip = Track["clips"][number]

export const ROUTE_LANE_PREFIX = "route-lane-"
/** The corner map's side, as a share of the frame's shorter side. */
const CORNER_SIDE = 0.28
/** Its gap from the top and right edges, as a share of the shorter side. */
const CORNER_MARGIN = 0.03
/** The dot's width, as a share of the shorter side. */
const DOT_SIZE = 0.012
const DOT_COLOR = "#2563eb"
const FADE_MS = 300

export type RouteLaying = {
  aspect: string
  /** Where the Clip preview ends: the opening starts there. */
  startMs: number
  /** The video's end: the corner runs to it. */
  endMs: number
  points: RoutePoint[]
  corner: { mediaId: string; url: string; view: MapView } | null
  opening: { mediaId: string; url: string } | null
}

function frameOf(aspect: string) {
  const [across, down] = aspect.split(":").map(Number)
  return across > 0 && down > 0 ? { width: across, height: down } : { width: 16, height: 9 }
}

/** The tracks with the route's lanes taken away. */
export function withoutRouteLanes(tracks: Track[]) {
  return tracks.filter((track) => !track.id.startsWith(ROUTE_LANE_PREFIX))
}

export function hasRouteLanes(tracks: Track[]) {
  return tracks.some((track) => track.id.startsWith(ROUTE_LANE_PREFIX))
}

/** The route's clips, laid on two new lanes under the Ads lanes, replacing any laid before. */
export function layRoute(tracks: Track[], laying: RouteLaying, makeId: () => string): Track[] {
  const rest = withoutRouteLanes(tracks)
  const frame = frameOf(laying.aspect)
  const short = Math.min(frame.width, frame.height)
  const mapClips: Clip[] = []
  const dotClips: Clip[] = []

  let cornerStart = laying.startMs
  if (laying.opening) {
    const durationMs = Math.min(ROUTE_OPENING_MS, Math.max(0, laying.endMs - laying.startMs))
    if (durationMs > 0) {
      mapClips.push({
        id: makeId(),
        kind: "image",
        name: "Route map",
        mediaId: laying.opening.mediaId,
        url: laying.opening.url,
        trimStartMs: 0,
        startMs: laying.startMs,
        durationMs,
        pictureFadeInMs: FADE_MS,
        pictureFadeOutMs: FADE_MS,
      })
      cornerStart += durationMs
    }
  }

  if (laying.corner && laying.endMs > cornerStart) {
    const durationMs = laying.endMs - cornerStart
    // A square picture fitted to the frame fills its shorter side; the scale shrinks it to CORNER_SIDE of that.
    const across = (CORNER_SIDE * short) / frame.width
    const down = (CORNER_SIDE * short) / frame.height
    const marginX = (CORNER_MARGIN * short) / frame.width
    const marginY = (CORNER_MARGIN * short) / frame.height
    const left = 1 - marginX - across
    const top = marginY
    mapClips.push({
      id: makeId(),
      kind: "image",
      name: "Route corner",
      mediaId: laying.corner.mediaId,
      url: laying.corner.url,
      scale: CORNER_SIDE,
      x: left + across / 2,
      y: top + down / 2,
      trimStartMs: 0,
      startMs: cornerStart,
      durationMs,
      pictureFadeInMs: FADE_MS,
    })

    const view = laying.corner.view
    const onFrame = (atMs: number) => {
      const here = walkAt(laying.points, atMs)!
      const share = pointOnMap(here, view)
      return { x: clamp(left + share.x * across), y: clamp(top + share.y * down) }
    }
    const times = [cornerStart, ...laying.points.map((point) => point.atMs).filter((at) => at > cornerStart && at < laying.endMs), laying.endMs]
    const followTrack = times.map((atMs) => ({ atMs: atMs - cornerStart, ...onFrame(atMs) }))
    const first = followTrack[0]
    const dotX = (DOT_SIZE * short) / frame.width / 2
    const dotY = (DOT_SIZE * short) / frame.height / 2
    dotClips.push({
      id: makeId(),
      kind: "shape",
      name: "Walk dot",
      shape: "circle",
      x: clamp(first.x - dotX),
      y: clamp(first.y - dotY),
      toX: clamp(first.x + dotX),
      toY: clamp(first.y + dotY),
      color: DOT_COLOR,
      // A line as thick as the circle is wide fills it.
      lineWidth: Math.round(DOT_SIZE * 1080),
      followTrack,
      trimStartMs: 0,
      startMs: cornerStart,
      durationMs,
    })
  }

  if (!mapClips.length) return rest
  const lanes: Track[] = [
    ...(dotClips.length ? [{ id: `${ROUTE_LANE_PREFIX}${makeId()}`, muted: false, clips: dotClips }] : []),
    { id: `${ROUTE_LANE_PREFIX}${makeId()}`, muted: false, clips: mapClips },
  ]
  const under = rest.filter((track) => track.ads).length
  return [...rest.slice(0, under), ...lanes, ...rest.slice(under)]
}

function clamp(value: number) {
  return Math.min(1, Math.max(0, value))
}
