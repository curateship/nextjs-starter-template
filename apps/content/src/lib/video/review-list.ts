import { clipMsAt, sourceEndMs } from "./clip-playback"
import { cutPiece, isFootageClip } from "./close-gaps"
import { LEFT_OF_CUT } from "./clip-fades"
import type { ProjectTimeline } from "./timeline-schema"
import { MIN_CLIP_MS } from "./timeline-utils"
import type { ReviewMark } from "./review-marks"
import { FINDER_LEVELS, type FinderId, type WalkEditSettings } from "./walk-edit-settings"
import { findStretches } from "./walk-finders"
import type { WalkScanMetrics } from "./walk-scan"

/**
 * The Review list (`workspace/docs/review-list.md`): every stretch worth a
 * look, the finders' finds and the stretches marked with I and O, in time
 * order on the timeline. Nothing is cut until Tyler presses Cut.
 */

type Track = ProjectTimeline["tracks"][number]
type Clip = Track["clips"][number]

export type ReviewKind = FinderId | "marked"

export type ReviewRow = {
  /** Stays the same however the footage is cut: the file, the kind and the moment of it, or the mark's own id. */
  key: string
  kind: ReviewKind
  /** On the timeline. */
  startMs: number
  endMs: number
  /** The clip it was found in; none for a mark. */
  clipId?: string
  markId?: string
  /** Music with street sound over it already (cover-music.ts). */
  covered?: boolean
  /** A loud burst or music Lower has turned down, or a windy stretch with Lower wind noise on. */
  lowered?: boolean
  /** Shake on footage with Steady on. Its copy may still be being made. */
  steadied?: boolean
}

/** How loud a stretch plays after Lower: a quarter of its level, about 12 dB down. */
export const LOWERED_VOLUME = 0.25

/** What the row says the find is, short, for the list and the warning. */
export const REVIEW_KIND_LABELS: Record<ReviewKind, string> = {
  still: "Still",
  fumble: "Fumble",
  loud: "Loud",
  dark: "Dark",
  bright: "Bright",
  shaky: "Shaky",
  blurry: "Blurry",
  music: "Music",
  windy: "Windy",
  marked: "Marked",
}

/**
 * The count of stretches not cut or kept yet, in the same words on the Trim
 * clips tile, its heading and the Export window (Tyler, 9 Dec 2026, "19 to check").
 */
export function toCheckWords(count: number) {
  return `${count.toLocaleString()} to check`
}

/** The rows nothing has been done about: one covered, lowered or steadied is not, though it stays listed until Keep or Cut. */
export function rowsToCheck(rows: ReviewRow[]) {
  return rows.filter((row) => !row.covered && !row.lowered && !row.steadied)
}

/** The order the list's kind buttons stand in, so a cut never moves them about. */
const KIND_ORDER: ReviewKind[] = ["music", "loud", "windy", "shaky", "still", "fumble", "dark", "bright", "blurry", "marked"]

/** The kinds these rows hold, with how many of each. */
export function countKinds(rows: ReviewRow[]): [ReviewKind, number][] {
  return KIND_ORDER.map((kind): [ReviewKind, number] => [kind, rows.filter((row) => row.kind === kind).length]).filter(([, count]) => count > 0)
}

/** A find's key: the file, the kind and where in the file it starts. */
export function findKey(mediaId: string, kind: FinderId, fromMs: number) {
  return `${mediaId}:${kind}:${Math.round(fromMs)}`
}

/** The finds of one scan by the settings they were worked out with: the list asks again on every edit of the lanes. */
const foundBefore = new WeakMap<WalkScanMetrics, Map<string, ReturnType<typeof findStretches>>>()

function findsWith(scan: WalkScanMetrics, settings: WalkEditSettings) {
  const bySettings = foundBefore.get(scan) ?? new Map<string, ReturnType<typeof findStretches>>()
  foundBefore.set(scan, bySettings)
  const key = JSON.stringify([settings.finders, settings.stillSeconds, settings.musicSeconds])
  let finds = bySettings.get(key)
  if (!finds) bySettings.set(key, (finds = findStretches(scan, settings)))
  return finds
}

/**
 * The finds not kept yet. A find's key holds where it starts, and a stricter
 * level starts the same shake a little later, so a kept find is looked up at
 * every level of its finder: one mostly inside a kept stretch is kept too.
 */
function findsNotKept(mediaId: string, scan: WalkScanMetrics, settings: WalkEditSettings, kept: ReadonlySet<string>) {
  const keptRanges = new Map<FinderId, { fromMs: number; toMs: number }[]>()
  const rangesOf = (kind: FinderId) => {
    let ranges = keptRanges.get(kind)
    if (!ranges) {
      const anyKept = [...kept].some((key) => key.startsWith(`${mediaId}:${kind}:`))
      ranges = !anyKept
        ? []
        : FINDER_LEVELS.flatMap((level) =>
            findsWith(scan, { ...settings, finders: { ...settings.finders, [kind]: { ...settings.finders[kind], level } } })
          ).filter((find) => find.kind === kind && kept.has(findKey(mediaId, kind, find.fromMs)))
      keptRanges.set(kind, ranges)
    }
    return ranges
  }
  return findsWith(scan, settings).filter(
    (find) =>
      !kept.has(findKey(mediaId, find.kind, find.fromMs)) &&
      !rangesOf(find.kind).some((range) => Math.min(range.toMs, find.toMs) - Math.max(range.fromMs, find.fromMs) > (find.toMs - find.fromMs) / 2)
  )
}

/** The shortest piece of a find worth a row: a sliver left by a cut is not. */
const SHORTEST_ROW_MS = 300

/** The strength Lower wind sets on a windy stretch (Tyler, 23 Dec 2026: "Lower wind, Medium"). */
export const WINDY_FIX_STRENGTH = "medium"

/**
 * How far a clip may reach past a windy find, in milliseconds of the file,
 * and still be the piece Lower wind split off for it: a scan step, since a
 * sliver too short to be a clip stays joined to the piece.
 */
const WIND_PIECE_SLACK_MS = 500

/**
 * Every row for these lanes: the finds of each scanned file, placed where the
 * footage clips play them, and the marks. A find kept once never shows again.
 */
export function reviewRows({
  tracks,
  scans,
  settings,
  marks,
  kept,
}: {
  tracks: Track[]
  scans: ReadonlyMap<string, WalkScanMetrics>
  settings: WalkEditSettings
  marks: ReviewMark[]
  kept: string[]
}): ReviewRow[] {
  const keptSet = new Set(kept)
  const covers = tracks.flatMap((track) => track.clips.filter((clip) => clip.cover))
  const findsOf = new Map<string, ReturnType<typeof findStretches>>()
  const rows: ReviewRow[] = []
  for (const track of tracks) {
    for (const clip of track.clips) {
      if (!clip.mediaId || !isFootageClip(clip, track)) continue
      const scan = scans.get(clip.mediaId)
      if (!scan) continue
      if (!findsOf.has(clip.mediaId)) findsOf.set(clip.mediaId, findsNotKept(clip.mediaId, scan, settings, keptSet))
      const fileFrom = clip.trimStartMs
      const fileTo = sourceEndMs(clip)
      for (const find of findsOf.get(clip.mediaId)!) {
        const key = findKey(clip.mediaId, find.kind, find.fromMs)
        // Wind lowered on the piece split off for this stretch keeps its row. A clip whose wind was lowered as a
        // whole, in its Sound card, has dealt with its wind already and lists none.
        const windLowered = find.kind === "windy" && !!clip.wind
        if (windLowered && (find.fromMs > fileFrom + WIND_PIECE_SLACK_MS || find.toMs < fileTo - WIND_PIECE_SLACK_MS)) continue
        const from = Math.max(find.fromMs, fileFrom)
        const to = Math.min(find.toMs, fileTo)
        if (to - from <= 0) continue
        const startMs = Math.round(clip.startMs + clipMsAt(clip, from))
        const endMs = Math.round(clip.startMs + clipMsAt(clip, to))
        if (endMs - startMs < SHORTEST_ROW_MS) continue
        const covered = find.kind === "music" && covers.some((cover) => cover.startMs < endMs && cover.startMs + cover.durationMs > startMs)
        // Silent footage is muted or covered, not lowered.
        const lowered = windLowered || ((find.kind === "loud" || find.kind === "music") && !!clip.volume && clip.volume <= LOWERED_VOLUME)
        const steadied = find.kind === "shaky" && !!clip.steady
        rows.push({
          key,
          kind: find.kind,
          startMs,
          endMs,
          clipId: clip.id,
          ...(covered ? { covered } : {}),
          ...(lowered ? { lowered } : {}),
          ...(steadied ? { steadied } : {}),
        })
      }
    }
  }
  for (const mark of marks) {
    rows.push({ key: `mark:${mark.id}`, kind: "marked", startMs: mark.startMs, endMs: mark.endMs, markId: mark.id })
  }
  return rows.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs)
}

/**
 * One clip's stretch of the timeline split off and changed, as Lower (a loud
 * burst, quieter), Lower wind (a windy stretch, its rumble taken down) and
 * Steady (shake, its steadied copy) do: the clip is cut
 * where the stretch starts and ends, and only the middle piece takes the
 * change. The same lanes come back when the clip is not there or the stretch
 * misses it.
 */
export function patchClipStretch(
  tracks: Track[],
  clipId: string,
  startMs: number,
  endMs: number,
  patch: Partial<Clip>,
  newId: () => string
): Track[] {
  let changed = false
  const next = tracks.map((track) => {
    const clip = track.clips.find((candidate) => candidate.id === clipId)
    if (!clip) return track
    const from = Math.max(startMs, clip.startMs)
    const to = Math.min(endMs, clip.startMs + clip.durationMs)
    if (to - from < MIN_CLIP_MS) return track
    const pieces: Clip[] = []
    // The left piece keeps the clip's id; a piece too short to be a clip joins the middle.
    const leftMs = from - clip.startMs >= MIN_CLIP_MS ? from - clip.startMs : 0
    const rightMs = clip.startMs + clip.durationMs - to >= MIN_CLIP_MS ? clip.startMs + clip.durationMs - to : 0
    let middle: Clip = clip
    if (leftMs) {
      pieces.push({ ...clip, ...LEFT_OF_CUT, durationMs: leftMs })
      middle = cutPiece(clip, leftMs, clip.startMs + leftMs, newId)
    }
    const middleMs = middle.durationMs - rightMs
    if (rightMs) {
      const right = cutPiece(middle, middleMs, middle.startMs + middleMs, newId)
      pieces.push({ ...middle, ...LEFT_OF_CUT, durationMs: middleMs, ...patch })
      pieces.push(right)
    } else {
      pieces.push({ ...middle, ...patch })
    }
    changed = true
    return { ...track, clips: track.clips.flatMap((candidate) => (candidate.id === clipId ? pieces : [candidate])) }
  })
  return changed ? next : tracks
}
