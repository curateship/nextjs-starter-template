import { beatTimelineTimes } from "./beats"
import type { ClipPreviewRecipe, PreviewSound } from "./clip-preview-recipe"
import { MAX_FADE_MS, MIN_FADE_MS } from "./clip-fades"
import { clipMsAt, clipSpeed, playbackSourceMsAt } from "./clip-playback"
import { TRANSITION_ADJACENCY_EPS_MS } from "./clip-transitions"
import { slowZoomFor } from "./punch-ins"
import { MAX_TIMELINE_TRACKS, MAX_TRACK_CLIPS, type ProjectTimeline } from "./timeline-schema"

/**
 * The Clip preview tool (`workspace/docs/clip-preview.md`). Tyler, 8 Dec
 * 2026: "I drag the playhead where I want to clip the preview (I can set how
 * many second for the preview) after I click, the clip automatically gets
 * placed in front of the timeline".
 *
 * The preview is the run of marked clips laid end to end from 0:00. Each
 * change here is plain maths on the lanes, so the editor makes it one Undo
 * step, and the subtitles follow it the way they follow every edit. After
 * every change `relay` lays the parts that keep in step with it: a crossfade
 * into every clip but the first, the words over the whole preview, the
 * fade into the video proper, the sound, and the music under it.
 */

type Track = ProjectTimeline["tracks"][number]
type Clip = Track["clips"][number]
type MakeId = () => string

/** Two clips this close count as touching, as they do for a crossfade. */
const EPS_MS = TRANSITION_ADJACENCY_EPS_MS
/** The short fade on each preview clip's own sound, so the cuts don't click. */
export const PREVIEW_SOUND_FADE_MS = MIN_FADE_MS
/** The music under the preview fades out as the video proper starts. */
export const PREVIEW_MUSIC_FADE_MS = 300
/** A preview clip shorter than this is flagged before an export. */
export const PREVIEW_SHORTEST_MS = 1000
/** The look of the words over the preview, as Tyler set them on 6 Dec 2026. */
export const PREVIEW_TEXT_LOOK = { fontId: "inter", fontSize: 56, color: "#ffffff", x: 0.17, y: 0.9 } as const

export const INSIDE_PREVIEW_MESSAGE = "Move the playhead past the preview first."
export const NO_VIDEO_MESSAGE = "There's no video under the playhead."
export const NOTHING_PICKED_MESSAGE = "Pick a clip of the preview first, in its list or on the timeline."
export const LANE_FULL_MESSAGE = `A track holds at most ${MAX_TRACK_CLIPS} clips. Delete one from the video's track first.`

export function tooLittleLeftMessage(leftMs: number) {
  const seconds = Math.max(0, Math.floor(leftMs / 100) / 10)
  if (seconds === 0) return "The playhead is at the very end of this clip. Move it back a little or into the next clip."
  return `Only ${seconds} ${seconds === 1 ? "second is" : "seconds are"} left in this clip. Move the playhead back or ask for fewer seconds.`
}

export type PreviewPart = { clip: Clip; lane: number }

export type Preview = {
  /** Its clips in play order, laid end to end from 0:00. */
  pieces: PreviewPart[]
  /** Where it ends; 0 with no preview. */
  endMs: number
  /** The lane its first clip is on, or null with no preview. */
  lane: number | null
  /** Clips marked as preview that were moved away from the run by hand. */
  stray: PreviewPart[]
  text: PreviewPart | null
  music: PreviewPart | null
  /** The first clip of the video proper, straight after the preview on its lane. */
  after: PreviewPart | null
}

/** The preview on these lanes, worked out from the timeline as it is now. */
export function previewOf(tracks: Track[]): Preview {
  const marked: PreviewPart[] = []
  let text: PreviewPart | null = null
  let music: PreviewPart | null = null
  tracks.forEach((track, lane) => {
    for (const clip of track.clips) {
      if (clip.preview === "clip") marked.push({ clip, lane })
      else if (clip.preview === "text") text ??= { clip, lane }
      else if (clip.preview === "music") music ??= { clip, lane }
    }
  })
  marked.sort((a, b) => a.clip.startMs - b.clip.startMs || a.lane - b.lane)
  const pieces: PreviewPart[] = []
  const stray: PreviewPart[] = []
  let cursor = 0
  for (const part of marked) {
    if (Math.abs(part.clip.startMs - cursor) <= EPS_MS) {
      pieces.push(part)
      cursor = part.clip.startMs + part.clip.durationMs
    } else stray.push(part)
  }
  const lane = pieces[0]?.lane ?? null
  return { pieces, endMs: pieces.length ? cursor : 0, lane, stray, text, music, after: firstAfter(tracks, lane, cursor) }
}

function firstAfter(tracks: Track[], lane: number | null, endMs: number): PreviewPart | null {
  if (lane === null) return null
  const clip = tracks[lane]?.clips
    .filter((one) => !one.preview && Math.abs(one.startMs - endMs) <= EPS_MS)
    .sort((a, b) => a.startMs - b.startMs)[0]
  return clip ? { clip, lane } : null
}

/** The video clip on top under the playhead that isn't part of the preview, or null. */
export function videoUnder(tracks: Track[], atMs: number): PreviewPart | null {
  for (let lane = 0; lane < tracks.length; lane += 1) {
    const track = tracks[lane]
    if (track.ads) continue
    const clip = track.clips.find(
      (one) =>
        one.kind === "video" &&
        one.mediaId &&
        !one.preview &&
        !one.ad &&
        atMs >= one.startMs &&
        atMs < one.startMs + one.durationMs
    )
    if (clip) return { clip, lane }
  }
  return null
}

/** How much of the clip under the playhead is left from the playhead on. */
export function footageLeftMs(tracks: Track[], atMs: number) {
  const under = videoUnder(tracks, atMs)
  return under ? under.clip.startMs + under.clip.durationMs - atMs : 0
}

type Pick = { source: PreviewPart; trimStartMs: number }

/** The footage a clip of this length from the playhead would show, or why there's none. */
export function pickAt(tracks: Track[], atMs: number, durationMs: number): Pick | { refusal: string } {
  if (atMs < previewOf(tracks).endMs - EPS_MS) return { refusal: INSIDE_PREVIEW_MESSAGE }
  const source = videoUnder(tracks, atMs)
  if (!source) return { refusal: NO_VIDEO_MESSAGE }
  const leftMs = source.clip.startMs + source.clip.durationMs - atMs
  if (leftMs + EPS_MS < durationMs) return { refusal: tooLittleLeftMessage(leftMs) }
  return { source, trimStartMs: playbackSourceMsAt(source.clip, atMs - source.clip.startMs) }
}

/** A preview clip showing the picked footage: the video's own clip, cut down and marked. */
function previewClip(source: Clip, trimStartMs: number, startMs: number, durationMs: number, zoom: boolean, makeId: MakeId): Clip {
  const clip: Clip = {
    ...source,
    id: makeId(),
    startMs,
    durationMs: Math.round(durationMs),
    trimStartMs: Math.round(trimStartMs),
    transition: undefined,
    fadeInMs: undefined,
    fadeOutMs: undefined,
    pictureFadeInMs: undefined,
    pictureFadeOutMs: undefined,
    followTrack: undefined,
    ad: undefined,
    origin: undefined,
    previewFadeIn: undefined,
    preview: "clip",
  }
  return zoom ? withSlowZoom(clip, true) : clip
}

/** The clip with the slow zoom on or off. Zooms put on by hand stay. */
function withSlowZoom(clip: Clip, on: boolean): Clip {
  const kept = (clip.punchIns ?? []).filter((punch) => punch.ease !== "slow")
  const slow = on ? slowZoomFor(clip) : null
  const punchIns = slow ? [slow] : kept
  return { ...clip, punchIns: punchIns.length ? punchIns : undefined }
}

function withClip(tracks: Track[], lane: number, clip: Clip): Track[] {
  return tracks.map((track, index) => (index === lane ? { ...track, clips: [...track.clips, clip] } : track))
}

/** Every clip starting at or after `fromMs` moved by `byMs`, on every lane. */
function shiftFrom(tracks: Track[], fromMs: number, byMs: number, keep: (clip: Clip) => boolean = () => false): Track[] {
  return tracks.map((track) => ({
    ...track,
    clips: track.clips.map((clip) =>
      clip.startMs >= fromMs - EPS_MS && !keep(clip) ? { ...clip, startMs: Math.max(0, clip.startMs + byMs) } : clip
    ),
  }))
}

export type Laid = { tracks: Track[] } | { refusal: string }

/**
 * Add to preview: `durationMs` of the video from the playhead, laid at the end
 * of the preview (0:00 with none yet), with everything from there on moved
 * later by its length.
 */
export function addToPreview(
  tracks: Track[],
  { atMs, durationMs }: { atMs: number; durationMs: number },
  recipe: ClipPreviewRecipe,
  makeId: MakeId
): Laid {
  const picked = pickAt(tracks, atMs, durationMs)
  if ("refusal" in picked) return picked
  const preview = previewOf(tracks)
  const lane = preview.lane ?? picked.source.lane
  if (tracks[lane].clips.length >= MAX_TRACK_CLIPS) return { refusal: LANE_FULL_MESSAGE }
  const clip = previewClip(picked.source.clip, picked.trimStartMs, preview.endMs, durationMs, recipe.zoom, makeId)
  const moved = shiftFrom(tracks, preview.endMs, clip.durationMs)
  return { tracks: relay(withClip(moved, lane, clip), recipe, makeId) }
}

/** × on a row: the clip goes and everything after it moves up into its place. */
export function removeFromPreview(tracks: Track[], clipId: string, recipe: ClipPreviewRecipe, makeId: MakeId): Laid {
  const preview = previewOf(tracks)
  const piece = preview.pieces.find((part) => part.clip.id === clipId)
  const stray = preview.stray.find((part) => part.clip.id === clipId)
  if (!piece && !stray) return { refusal: NOTHING_PICKED_MESSAGE }
  const without = tracks.map((track) => ({ ...track, clips: track.clips.filter((clip) => clip.id !== clipId) }))
  if (!piece) return { tracks: relay(without, recipe, makeId) }
  const endMs = piece.clip.startMs + piece.clip.durationMs
  return { tracks: relay(shiftFrom(without, endMs, -piece.clip.durationMs), recipe, makeId) }
}

/** A row dragged to a new place: the clips swap places, and nothing else moves. */
export function moveInPreview(tracks: Track[], clipId: string, toIndex: number, recipe: ClipPreviewRecipe, makeId: MakeId): Laid {
  const { pieces } = previewOf(tracks)
  const from = pieces.findIndex((part) => part.clip.id === clipId)
  if (from < 0) return { refusal: NOTHING_PICKED_MESSAGE }
  const order = [...pieces]
  const [moving] = order.splice(from, 1)
  order.splice(Math.max(0, Math.min(order.length, toIndex)), 0, moving)
  const starts = new Map<string, number>()
  let cursor = 0
  for (const part of order) {
    starts.set(part.clip.id, cursor)
    cursor += part.clip.durationMs
  }
  const next = tracks.map((track) => ({
    ...track,
    clips: track.clips.map((clip) => (starts.has(clip.id) ? { ...clip, startMs: starts.get(clip.id)! } : clip)),
  }))
  return { tracks: relay(next, recipe, makeId) }
}

/** Replace: new footage from the playhead in a preview clip's place, at its length. */
export function replaceInPreview(
  tracks: Track[],
  clipId: string,
  atMs: number,
  recipe: ClipPreviewRecipe,
  makeId: MakeId
): Laid {
  const preview = previewOf(tracks)
  const old = [...preview.pieces, ...preview.stray].find((part) => part.clip.id === clipId)
  if (!old) return { refusal: NOTHING_PICKED_MESSAGE }
  const picked = pickAt(tracks, atMs, old.clip.durationMs)
  if ("refusal" in picked) return picked
  const zoom = (old.clip.punchIns ?? []).some((punch) => punch.ease === "slow")
  const clip = previewClip(picked.source.clip, picked.trimStartMs, old.clip.startMs, old.clip.durationMs, zoom, makeId)
  const next = tracks.map((track, lane) => ({
    ...track,
    clips: lane === old.lane ? track.clips.map((one) => (one.id === clipId ? clip : one)) : track.clips,
  }))
  return { tracks: relay(next, recipe, makeId) }
}

/** The recipe laid over the preview as it is, the slow zoom included. */
export function applyRecipe(tracks: Track[], recipe: ClipPreviewRecipe, makeId: MakeId): Track[] {
  const ids = new Set(previewOf(tracks).pieces.map((part) => part.clip.id))
  const zoomed = tracks.map((track) => ({
    ...track,
    clips: track.clips.map((clip) => (ids.has(clip.id) ? withSlowZoom(clip, recipe.zoom) : clip)),
  }))
  return relay(zoomed, recipe, makeId)
}

/** Whether the preview already looks the way the recipe lays it, so Apply has nothing to do. */
export function matchesRecipe(tracks: Track[], recipe: ClipPreviewRecipe, makeId: MakeId): boolean {
  if (!previewOf(tracks).pieces.length) return true
  return sameLanes(tracks, applyRecipe(tracks, recipe, makeId))
}

function sameLanes(a: Track[], b: Track[]) {
  const strip = (tracks: Track[]) =>
    JSON.stringify(
      tracks.map((track) =>
        track.clips
          .map((clip) => (clip.preview === "text" || clip.preview === "music" ? { ...clip, id: "" } : clip))
          .sort((x, y) => x.startMs - y.startMs || x.id.localeCompare(y.id))
      )
    )
  return a.length === b.length && strip(a) === strip(b)
}

/** The sound the preview gets: music only when there is a music clip to play under it. */
export function previewSound(tracks: Track[], recipe: ClipPreviewRecipe): PreviewSound {
  if (recipe.sound !== "music") return recipe.sound
  return previewOf(tracks).music || musicSource(tracks) ? "music" : "own"
}

/** The music a preview plays under it: the first sound clip with a file that isn't the preview's own. */
export function musicSource(tracks: Track[]): Clip | null {
  for (const track of tracks) {
    if (track.ads) continue
    const clip = track.clips.find((one) => one.kind === "audio" && one.mediaId && !one.preview && !one.ad && !one.cover)
    if (clip) return clip
  }
  return null
}

/**
 * The parts that keep in step with the preview, laid again after every
 * change: crossfades, sound, the words over it, the fade into the video
 * proper and the music under it. With no preview left, the words and the
 * music go, and so does the fade the tool put in.
 */
export function relay(tracks: Track[], recipe: ClipPreviewRecipe, makeId: MakeId): Track[] {
  const preview = previewOf(tracks)
  const sound = previewSound(tracks, recipe)
  const order = new Map(preview.pieces.map((part, index) => [part.clip.id, index]))
  let next = tracks.map((track) => ({
    ...track,
    clips: track.clips.map((clip) => {
      const index = order.get(clip.id)
      if (index === undefined) return clip
      return {
        ...clip,
        transition: index > 0 && recipe.crossfadeMs > 0 ? { kind: "crossfade" as const, durationMs: recipe.crossfadeMs } : undefined,
        muted: sound === "own" ? undefined : true,
        fadeInMs: sound === "own" ? PREVIEW_SOUND_FADE_MS : undefined,
        fadeOutMs: sound === "own" ? PREVIEW_SOUND_FADE_MS : undefined,
      }
    }),
  }))
  next = layFadeIn(next, recipe)
  next = layText(next, recipe, makeId)
  next = layMusic(next, sound, makeId)
  return next.map((track) => ({ ...track, clips: [...track.clips].sort((a, b) => a.startMs - b.startMs) }))
}

/** The fade into the video proper, on the first clip after the preview. A fade set by hand is left alone. */
function layFadeIn(tracks: Track[], recipe: ClipPreviewRecipe): Track[] {
  const { after, endMs } = previewOf(tracks)
  const target = endMs > 0 && recipe.fadeInMs > 0 ? after : null
  const handSet = target && !target.clip.previewFadeIn && (target.clip.pictureFadeInMs || target.clip.fadeInMs)
  const fadeMs = target ? Math.min(recipe.fadeInMs, MAX_FADE_MS, target.clip.durationMs) : 0
  const lays = target && !handSet && fadeMs >= MIN_FADE_MS
  return tracks.map((track) => ({
    ...track,
    clips: track.clips.map((clip) => {
      if (lays && clip.id === target.clip.id) {
        const sound = clip.kind === "video" || clip.kind === "audio"
        return { ...clip, pictureFadeInMs: fadeMs, fadeInMs: sound ? fadeMs : clip.fadeInMs, previewFadeIn: true }
      }
      if (!clip.previewFadeIn) return clip
      return { ...clip, pictureFadeInMs: undefined, fadeInMs: undefined, previewFadeIn: undefined }
    }),
  }))
}

/**
 * The words over the whole preview, on a lane above it. Words already there
 * keep their own text, typed over or not; the recipe's switch turned off
 * takes them away.
 */
function layText(tracks: Track[], recipe: ClipPreviewRecipe, makeId: MakeId): Track[] {
  const { text, endMs, lane } = previewOf(tracks)
  if (text && (!endMs || !recipe.text)) return removeClip(tracks, text.clip.id)
  if (text) return withChanged(tracks, text.clip.id, { startMs: 0, durationMs: endMs })
  if (!recipe.text || lane === null) return tracks
  const clip: Clip = {
    id: makeId(),
    kind: "text",
    name: recipe.words,
    startMs: 0,
    durationMs: endMs,
    trimStartMs: 0,
    text: recipe.words,
    ...PREVIEW_TEXT_LOOK,
    preview: "text",
  }
  const above = lane - 1
  const room =
    above >= 0 &&
    !tracks[above].ads &&
    tracks[above].clips.length < MAX_TRACK_CLIPS &&
    !tracks[above].clips.some((one) => one.startMs < endMs && one.startMs + one.durationMs > 0)
  if (room) return withClip(tracks, above, clip)
  if (tracks.length >= MAX_TIMELINE_TRACKS) return tracks
  return [...tracks.slice(0, lane), { id: toolLaneId(makeId), muted: false, clips: [clip] }, ...tracks.slice(lane)]
}

/** The music under the preview, from where its clip starts in the file, on a lane of its own at the bottom. */
function layMusic(tracks: Track[], sound: PreviewSound, makeId: MakeId): Track[] {
  const { music, endMs } = previewOf(tracks)
  if (music && (!endMs || sound !== "music")) return removeClip(tracks, music.clip.id)
  if (!endMs || sound !== "music") return tracks
  if (music) return withChanged(tracks, music.clip.id, { startMs: 0, durationMs: musicLength(music.clip, endMs) })
  const source = musicSource(tracks)
  if (!source || tracks.length >= MAX_TIMELINE_TRACKS) return tracks
  const clip: Clip = {
    ...source,
    id: makeId(),
    startMs: 0,
    durationMs: musicLength(source, endMs),
    transition: undefined,
    fadeInMs: undefined,
    fadeOutMs: PREVIEW_MUSIC_FADE_MS,
    muted: undefined,
    preview: "music",
  }
  return [...tracks, { id: toolLaneId(makeId), muted: false, clips: [clip] }]
}

/** As long as the preview, or as much of the file as is left after where it starts. */
function musicLength(music: Clip, endMs: number) {
  if (!music.sourceDurationMs || music.loop) return endMs
  const left = clipMsAt(music, music.sourceDurationMs)
  return Math.max(0, Math.min(endMs, Math.floor(left)))
}

function withChanged(tracks: Track[], clipId: string, change: Partial<Clip>): Track[] {
  return tracks.map((track) => ({
    ...track,
    clips: track.clips.map((clip) => (clip.id === clipId ? { ...clip, ...change } : clip)),
  }))
}

/** The clip taken out, and its lane with it when nothing else is on it. */
/**
 * A lane the tool adds for the words or the music is named so it can tell it
 * from the person's own: only its own lanes go when they are left empty.
 */
const TOOL_LANE_PREFIX = "preview-lane-"
const toolLaneId = (makeId: MakeId) => `${TOOL_LANE_PREFIX}${makeId()}`

function removeClip(tracks: Track[], clipId: string): Track[] {
  return tracks.flatMap((track) => {
    if (!track.clips.some((clip) => clip.id === clipId)) return [track]
    const clips = track.clips.filter((clip) => clip.id !== clipId)
    return clips.length || !track.id.startsWith(TOOL_LANE_PREFIX) ? [{ ...track, clips }] : []
  })
}

/**
 * How long a new clip runs with music under the preview: to the beat nearest
 * the seconds asked for, never under a second and never past the footage
 * left. Without beats it is the seconds asked for.
 */
export function beatLength(
  tracks: Track[],
  { seconds, leftMs, beats }: { seconds: number; leftMs: number; beats: Map<string, number[]> }
): number {
  const askedMs = seconds * 1000
  const { music, endMs } = previewOf(tracks)
  const under = music?.clip ?? musicSource(tracks)
  const found = under?.mediaId ? beats.get(under.mediaId) : undefined
  if (!under || !found?.length) return askedMs
  const times = beatTimelineTimes(
    { startMs: 0, durationMs: endMs + Math.max(askedMs, leftMs), trimStartMs: under.trimStartMs, speed: under.speed },
    found
  )
  const near = times
    .filter((time) => time - endMs >= PREVIEW_SHORTEST_MS && time - endMs <= leftMs)
    .sort((a, b) => Math.abs(a - endMs - askedMs) - Math.abs(b - endMs - askedMs))[0]
  return near === undefined ? askedMs : Math.round(near - endMs)
}

export type PreviewWarning = { text: string; clipIds: string[] }

/**
 * What the preview breaks of the walking-tour rules: a crossfade with no
 * footage before its clip to play, and a clip under a second. They only warn.
 */
export function previewWarnings(tracks: Track[]): PreviewWarning[] {
  const { pieces } = previewOf(tracks)
  const warnings: PreviewWarning[] = []
  pieces.forEach((part, index) => {
    const fade = part.clip.transition
    if (index > 0 && fade && part.clip.trimStartMs < fade.durationMs * clipSpeed(part.clip)) {
      warnings.push({
        text: `Clip ${index + 1} starts too near the start of its file for the crossfade.`,
        clipIds: [part.clip.id],
      })
    }
    if (part.clip.durationMs < PREVIEW_SHORTEST_MS) {
      warnings.push({ text: `Clip ${index + 1} is shorter than 1 second.`, clipIds: [part.clip.id] })
    }
  })
  return warnings
}

/**
 * Where a preview clip's footage plays in the video proper, on the timeline,
 * or null when no clip of the video plays that moment of its file.
 */
export function walkTimeOf(tracks: Track[], clip: Clip): number | null {
  for (const track of tracks) {
    for (const one of track.clips) {
      if (one.preview || one.mediaId !== clip.mediaId || one.kind !== "video") continue
      const into = clipMsAt(one, clip.trimStartMs)
      if (into >= 0 && into < one.durationMs) return Math.round(one.startMs + into)
    }
  }
  return null
}
