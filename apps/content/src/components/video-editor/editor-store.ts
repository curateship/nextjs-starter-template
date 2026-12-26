import * as React from "react"

import {
  clipSpeed,
  DEFAULT_CLIP_SPEED,
  MAX_CLIP_SPEED,
  MIN_CLIP_SPEED,
  playbackSourceMsAt,
  sourceMsAt,
  sourceSpanMs,
  storedPlaybackValue,
} from "@/lib/video/clip-playback"
import {
  landBriefScenes,
  relayBriefScene,
  type BriefLanding,
  type SceneWithFiles,
} from "@/lib/video/brief"
import {
  changeAd,
  isAd,
  layAd,
  moveAd,
  removeAd,
  respaceAds,
} from "@/lib/video/ads"
import type { CaptionLook, CaptionPlacement } from "@/lib/video/caption-look"
import type { ClipboardClip } from "@/lib/video/clip-clipboard"
import { lookPatchFor, type CopiedLook } from "@/lib/video/copied-look"
import { splitFollow } from "@/lib/video/follow-track"
import { fixSpokenWords, type NewWords } from "@/lib/video/fix-a-word"
import {
  addToPreview,
  applyRecipe,
  moveInPreview,
  previewOf,
  removeFromPreview,
  replaceInPreview,
  type Laid,
} from "@/lib/video/clip-preview"
import { hasRouteLanes, layRoute, type RouteLaying, withoutRouteLanes } from "@/lib/video/route-lanes"
import type { ClipPreviewRecipe } from "@/lib/video/clip-preview-recipe"
import { LEFT_OF_CUT, RIGHT_OF_CUT } from "@/lib/video/clip-fades"
import { closeGaps, closeStretch, followsFootage, footageCovers, isFootageClip, openStretch } from "@/lib/video/close-gaps"
import { landMovingShot, type MovingPiece } from "@/lib/video/moving-still"
import { landVoiceLine, type SpokenLine } from "@/lib/video/remake-clip"
import { layVoiceover, voiceoverRefusal } from "@/lib/video/saved-voiceovers"
import { PlaybackClock } from "@/lib/video/playback-clock"
import type { ProgressBar } from "@/lib/video/progress-bar"
import type { RenderFrameRate } from "@/lib/video/render"
import type { Subtitle } from "@/lib/video/subtitles"
import { subtitlesFollowEdit } from "@/lib/video/subtitle-follow"
import type { FinderId } from "@/lib/video/walk-edit-settings"
import { markBetween, savedReview, withChoice, withoutChoices, type ReviewChoices, type ReviewMark } from "@/lib/video/review-marks"
import { layCover, withoutCover, type CoveredStretch, type CoverPiece } from "@/lib/video/cover-music"
import { AD_BREAK_MINUTES } from "@/lib/video/ad-breaks"
import { musicRefusal } from "@/lib/video/background-music"
import type { EndScreenBackdrop } from "@/lib/video/end-screen-backdrop"
import { withoutClips } from "@/lib/video/songs-in-video"
import { findTurnOnCc, newTurnOnCcClip } from "@/lib/video/turn-on-cc"
import { soundsOnTheirPress } from "@/lib/video/press-sounds"
import { BELL_PRESS_MS, newBellSoundClip, type SocialPlatform } from "@/lib/video/social-stickers"
import { patchClipStretch } from "@/lib/video/review-list"
import {
  MAX_TIMELINE_TRACKS,
  MAX_TRACK_CLIPS,
  type AspectRatio,
  type ProjectTimeline,
} from "@/lib/video/timeline-schema"
import {
  DEFAULT_PX_PER_SECOND,
  editorId,
  MIN_CLIP_MS,
} from "@/lib/video/timeline-utils"

/**
 * The editor's state and the one function that changes it.
 *
 * A clip and a track are exactly what the timeline schema allows — the types
 * are read off it rather than written out again, so what is on screen and what
 * is saved can never drift apart.
 *
 * The state lives in a small store of its own rather than React state because
 * playback touches it sixty times a second; components subscribe to the one
 * slice they draw.
 */

export type EditorTrack = ProjectTimeline["tracks"][number]
export type EditorClip = EditorTrack["clips"][number]
export type { AspectRatio }

export type EditorState = {
  tracks: EditorTrack[]
  // The clip the inspector shows. It is always the last of `selectedClipIds`,
  // which is every clip picked with Shift or Cmd held or with a box drawn on
  // the timeline, for copying, deleting or moving as a group.
  selectedClipId: string | null
  selectedClipIds: string[]
  pxPerSecond: number
  aspect: AspectRatio
  // The bar that fills along one edge as the video plays, or none. Like the
  // shape, it belongs to the project and is not part of undo.
  progressBar: ProgressBar | null
  // Frames a second picked in the Frame rate card, or null to follow the
  // footage (frame-rate.md). Like the shape, it is not part of undo.
  frameRate: RenderFrameRate | null
  // The video's subtitles, in time order (subtitles.ts). Undone with the
  // lanes, because they follow the clips under them (subtitle-follow.ts).
  subtitles: Subtitle[]
  // The subtitles as they were before a run of edits still under way, such
  // as typing a line's words or dragging its block, so one Undo takes the
  // whole run back. Not saved.
  subtitlesBefore: Subtitle[] | null
  // The Review list's marks, stretches marked with I and O, and the finders'
  // finds kept (review-marks.ts). Undone with the lanes, because a mark
  // follows the clips under it as a subtitle does.
  marks: ReviewMark[]
  reviewKept: string[]
  reviewChoices: ReviewChoices
  // How many minutes apart the Ads tool looks for YouTube ad breaks, or null
  // for the usual 8 (ad-breaks.ts). Undone with the lanes.
  adBreakMinutes: number | null
  // The backdrop under YouTube's end screen, or none (end-screen-backdrop.ts).
  // Undone with the lanes. `endScreenBefore` is how it was before a run of
  // typing still under way, as `subtitlesBefore` is; null outside one.
  endScreenBackdrop: EndScreenBackdrop | null
  endScreenBefore: { was: EndScreenBackdrop | null } | null
  // Where I was pressed, while its O is still to come. Not saved and not
  // undone: it is a mark being made.
  markStartMs: number | null
  // The look Copy look took from a clip, ready for Paste look
  // (copied-look.ts). Not saved and not undone: it is a clipboard.
  copiedLook: CopiedLook | null
  // The cut tool: clicking a clip splits it where the pointer is.
  cutMode: boolean
  // Undo and redo hold whole copies of `tracks` and `subtitles`, the only parts
  // that are undoable. Selection and zoom are where you are looking, not what
  // you did.
  past: EditorHistoryEntry[]
  future: EditorHistoryEntry[]
}

/** Everything Undo puts back. */
export type EditorHistoryEntry = Pick<
  EditorState,
  "tracks" | "subtitles" | "marks" | "reviewKept" | "reviewChoices" | "adBreakMinutes" | "endScreenBackdrop"
>

export type EditorAction =
  | { type: "ADD_CLIP"; clip: EditorClip; atMs: number; trackId?: string }
  | { type: "ADD_CLIP_TO_NEW_TRACK"; clip: EditorClip; atMs: number }
  // Several files dragged out of Media together (lay-files.ts works the
  // tracks out, so it can say why when it cannot), as one undo step.
  | { type: "LAY_FILES"; tracks: EditorTrack[]; clipIds: string[] }
  // Words or a sticker from the Elements panel. Unlike ADD_CLIP it never lands
  // under a picture that would hide it.
  | { type: "ADD_OVERLAY"; clip: EditorClip; atMs: number }
  // A sticker and the sounds that go with it (the Subscribe button's click and
  // its bell's ding), laid down together as one Undo step. Each sound gets a
  // lane of its own.
  | {
      type: "ADD_OVERLAY_WITH_SOUNDS"
      clip: EditorClip
      atMs: number
      sounds: { clip: EditorClip; atMs: number }[]
    }
  // `ripple` is a drag on the timeline: footage moved along its own lane
  // closes the hole it left and opens room where it lands (close-gaps.md).
  | { type: "MOVE_CLIP"; clipId: string; toTrackId: string; startMs: number; ripple?: boolean }
  // Picked clips dragged together, by one time and one lane offset
  // (planGroupMove).
  | { type: "MOVE_CLIPS"; clipIds: string[]; deltaMs: number; deltaLanes: number }
  // Which app's button a Subscribe sticker is. YouTube's has a bell, so its
  // ding comes and goes with it (social-stickers.md).
  | { type: "SET_SUBSCRIBE_APP"; clipId: string; platform: SocialPlatform }
  // `transient` skips the undo snapshot — for edits that arrive in a stream
  // (typing into a text clip, dragging a slider) so one undo does not step
  // back a single character.
  // `ripple` is a trim grip let go on the timeline: footage made shorter
  // closes the gap, and made longer moves what follows along (close-gaps.md).
  | {
      type: "UPDATE_CLIP"
      clipId: string
      patch: Partial<EditorClip>
      transient?: boolean
      ripple?: boolean
    }
  // Several clips changed together as one undo step, such as the two halves
  // of a split laid out at once (video-layouts.ts).
  | {
      type: "UPDATE_CLIPS"
      patches: { clipId: string; patch: Partial<EditorClip> }[]
    }
  // Playing a clip faster or slower changes how much timeline room it needs,
  // which is why it is its own action rather than a patch on UPDATE_CLIP.
  | { type: "SET_CLIP_SPEED"; clipId: string; speed: number; transient?: boolean }
  | { type: "SPLIT_CLIP"; clipId: string; atMs: number }
  // Several cuts in one clip as one undo step, such as its scene changes.
  | { type: "SPLIT_CLIP_AT_MANY"; clipId: string; atMs: number[] }
  | { type: "DUPLICATE_CLIP"; clipId: string }
  // Swap the footage in a clip; it keeps its place and (clamped) length.
  | {
      type: "REPLACE_CLIP_MEDIA"
      clipId: string
      media: {
        mediaId: string
        url: string
        name: string
        fileType: "video" | "image" | "audio"
        sourceDurationMs: number
      }
    }
  // A finished moving shot taking its picture's place, or the place of the
  // moving clip it was made again for (moving-still.ts). One action, so one
  // Undo brings the old clip back.
  | {
      type: "LAND_MOVING_SHOT"
      clipId: string
      clipMediaId: string | null
      pieces: MovingPiece[]
      loop?: boolean
    }
  // A voice line read again, swapped in with its words (remake-clip.ts). One
  // action, so one Undo brings the old line and its captions back together.
  | {
      type: "REMAKE_VOICE_LINE"
      clipId: string
      line: SpokenLine
      look: CaptionLook
    }
  // A brief's made scenes, each a still, its voice and its captions, laid in
  // order on the brief's lanes (brief.ts). One action, one Undo.
  | {
      type: "LAND_BRIEF_SCENES"
      scenes: SceneWithFiles[]
      landing: BriefLanding
      /** Null for a template with captions off (templates.md). */
      captions: CaptionPlacement | null
    }
  // Scenes read again after their words were edited, swapped in where they
  // sit with the later scenes moved along (templates.md, part 35). One
  // action, one Undo.
  | {
      type: "RELAY_BRIEF_SCENES"
      landing: BriefLanding
      changes: Parameters<typeof relayBriefScene>[2][]
      captions: CaptionPlacement | null
    }
  | { type: "ADD_TRACK" }
  // Cut several pieces out of one clip at once, closing the gaps. What comes
  // after on the same lane shuffles back by however much was taken out.
  | {
      type: "APPLY_JUMP_CUTS"
      clipId: string
      removals: { clipStartMs: number; clipEndMs: number }[]
      rippleClipIds: string[]
    }
  // The opening line, rewritten across the clips it was read from. One action
  // so one undo puts the old words back.
  | {
      type: "REWRITE_HOOK"
      lines: { clipId: string; text: string }[]
      /**
       * When the opening line is spoken, what to do about it: swap a voice
       * clip's sound outright, or quieten the opening of a piece of footage
       * and lay the new line over it.
       */
      spoken?:
        | { how: "swap"; clipId: string; media: Partial<EditorClip> }
        | {
            how: "quieten"
            clipId: string
            /** How far into the timeline the footage stops being silent. */
            untilMs: number
            voice: EditorClip
          }
    }
  // A voiceover and the words it says, dropped on together: the sound on a
  // lane of its own and the captions above it. One action, one undo.
  | {
      type: "INSERT_VOICEOVER"
      audio: EditorClip
      captions: EditorClip[]
      /**
       * A clip whose own sound is turned down under the new voice, as a
       * translation read over the original. It stays where it is.
       */
      quieten?: { clipId: string; volume: number }
    }
  // Every caption at once, onto a lane of their own. One action so one press
  // of undo takes the whole lot back off again.
  | { type: "INSERT_CAPTIONS"; captions: EditorClip[] }
  // A music track under the whole project, on a lane of its own at the bottom
  // with ducking on (see background-music.ts). One action, one undo.
  // `blended` is the second lane of a track laid with Blend the repeats, or of
  // Music one after another (background-music.ts layAudioRepeats): both lanes
  // go in as one Undo. `replacing` is the music it takes the place of.
  | { type: "ADD_MUSIC_TRACK"; clips: EditorClip[]; blended?: EditorClip[]; replacing?: string[] }
  // Swap a song (songs-in-video.ts works the tracks out, so it can say why
  // when it cannot), as one undo step.
  | { type: "SWAP_SONG"; tracks: EditorTrack[] }
  | { type: "DELETE_CLIP"; clipId: string }
  // Every clip picked with Shift or Cmd at once, as one undo step.
  | { type: "DELETE_CLIPS"; clipIds: string[] }
  // Every stretch where nothing plays closed up (close-gaps.md).
  | { type: "CLOSE_GAPS" }
  | { type: "DELETE_TRACK"; trackId: string }
  | { type: "MOVE_TRACK"; trackId: string; toIndex: number }
  | { type: "TOGGLE_TRACK_MUTE"; trackId: string }
  | { type: "TOGGLE_TRACK_DUCK"; trackId: string }
  // The lock on the Ads lane: its ads are not dragged, cut or moved by an
  // edit elsewhere. Undoable, because it changes what later edits do.
  | { type: "TOGGLE_TRACK_LOCK"; trackId: string }
  // Anything the Ads panel does to the ads (ads.ts works the lanes out, so
  // it can say why when it cannot), as one undo step.
  | { type: "EDIT_ADS"; tracks: EditorTrack[]; selectClipId?: string }
  // Clips copied out of a project (see clip-clipboard.ts), dropped as one
  // block: each keeps its distance from the others and its lane relative to
  // them. One action, one undo.
  | { type: "PASTE_CLIPS"; clips: ClipboardClip[]; atMs: number; trackId?: string }
  // `additive` is a click with Shift or Cmd held: the clip joins the group, or
  // leaves it if it was already in.
  | { type: "SELECT_CLIP"; clipId: string | null; additive?: boolean }
  // The clips a box drawn on the timeline touches, in the order picked.
  | { type: "SELECT_CLIPS"; clipIds: string[] }
  | { type: "SET_CUT_MODE"; on: boolean }
  | { type: "SET_ZOOM"; pxPerSecond: number }
  | { type: "SET_ASPECT"; aspect: AspectRatio }
  | { type: "SET_PROGRESS_BAR"; progressBar: ProgressBar | null }
  | { type: "SET_FRAME_RATE"; frameRate: RenderFrameRate | null }
  | { type: "SET_AD_BREAK_MINUTES"; minutes: number }
  // Put on, taken off (null), or its words changed. `transient` is a letter
  // typed: the whole run of typing is one undo step.
  | { type: "SET_END_SCREEN_BACKDROP"; backdrop: EndScreenBackdrop | null; transient?: boolean }
  // Every change to the subtitles made by hand (subtitles.ts works the new
  // list out). `transient` is typing or a drag still under way: one Undo
  // takes the whole run back.
  | { type: "SET_SUBTITLES"; subtitles: Subtitle[]; transient?: boolean }
  // Marking a stretch while playing (review-list.md): I where it starts, O
  // where it ends, Escape to drop one still open.
  | { type: "MARK_IN"; atMs: number }
  | { type: "MARK_OUT"; atMs: number }
  | { type: "MARK_CANCEL" }
  // The Review list: stretches of the timeline cut and their gaps closed, and
  // finds kept or marks taken away. Each press is one Undo step.
  | { type: "REVIEW_CUT"; stretches: { startMs: number; endMs: number }[]; markIds?: string[]; kind?: FinderId }
  /** The "Turn on CC" text at this moment, or the one already on the video picked (turn-on-cc.ts). */
  | { type: "ADD_TURN_ON_CC"; atMs: number }
  | { type: "REVIEW_KEEP"; keys: string[]; markIds: string[]; kind?: FinderId }
  /** The offer of a stricter level was taken or put off, so that kind's count starts again. */
  | { type: "REVIEW_CHOICES_CLEAR"; kind: FinderId }
  // Lower (a loud burst) and Steady (shake), on or off: the find's stretch
  // split off its clip and changed. The find stays listed until Keep or Cut.
  | { type: "REVIEW_PATCH"; clipId: string; startMs: number; endMs: number; patch: { volume?: number; steady?: boolean; wind?: "medium" } }
  // Cover (a Music row): the stretch silenced, and street sound laid over it
  // in place of any cover it already had (cover-music.ts).
  | ({ type: "REVIEW_COVER"; pieces: CoverPiece[] } & CoveredStretch)
  // Copy look and Paste look (copied-look.ts). A paste onto several clips,
  // speed included, is one Undo step.
  | { type: "COPY_LOOK"; look: CopiedLook }
  // The Clip preview tool (clip-preview.ts): a clip of the video from the
  // playhead put at the end of the preview at the start, one taken out, one
  // dragged to a new place, one swapped for other footage, or the recipe
  // laid again. Each is one Undo step, the parts kept in step included.
  | { type: "CLIP_PREVIEW_ADD"; atMs: number; durationMs: number; recipe: ClipPreviewRecipe }
  | { type: "CLIP_PREVIEW_REMOVE"; clipId: string; recipe: ClipPreviewRecipe }
  | { type: "CLIP_PREVIEW_MOVE"; clipId: string; toIndex: number; recipe: ClipPreviewRecipe }
  | { type: "CLIP_PREVIEW_REPLACE"; clipId: string; atMs: number; recipe: ClipPreviewRecipe }
  | { type: "CLIP_PREVIEW_APPLY"; recipe: ClipPreviewRecipe }
  // The route map's corner, dot and opening (route-lanes.ts), replacing any
  // laid before, or taken away. One Undo step each.
  | { type: "ROUTE_LAY"; laying: RouteLaying }
  | { type: "ROUTE_REMOVE" }
  // Fix a word you said wrong (fix-a-word.ts): the new words swapped into
  // the sound, and everything after moved along, as one Undo step.
  | {
      type: "FIX_SPOKEN_WORDS"
      clipId: string
      clipStartMs: number
      clipEndMs: number
      oldText: string
      newText: string
      words: NewWords
    }
  | { type: "PASTE_LOOK"; clipIds: string[] }
  // Match others to this (match-colour.md): each clip's own numbers, one Undo step for all.
  | { type: "SET_CLIP_COLOURS"; colours: { clipId: string; patch: Partial<EditorClip> }[] }
  // An earlier version from History, put on screen as one edit. Undo takes
  // back the clips; the shape, like SET_ASPECT, is not part of undo.
  | { type: "RESTORE_TIMELINE"; timeline: ProjectTimeline }
  | { type: "UNDO" }
  | { type: "REDO" }
  // A drag that wrote as it went, let go of with Escape: back to the undo step
  // it started, which is dropped rather than kept for Redo (editor-keys.md).
  | { type: "DROP_LAST_STEP" }

const UNDO_LIMIT = 50

function newTrack(): EditorTrack {
  return { id: editorId(), muted: false, clips: [] }
}

// A saved project opens exactly as it was left; an empty one gets three lanes
// to drop footage onto, because a screen with nowhere to drop is a puzzle.
export function createInitialEditorState(
  timeline?: ProjectTimeline
): EditorState {
  const hasSavedTracks = timeline && timeline.tracks.length > 0
  return {
    tracks: hasSavedTracks
      ? timeline.tracks
      : [newTrack(), newTrack(), newTrack()],
    selectedClipId: null,
    selectedClipIds: [],
    pxPerSecond: DEFAULT_PX_PER_SECOND,
    aspect: timeline?.aspect ?? "9:16",
    progressBar: timeline?.progressBar ?? null,
    frameRate: timeline?.frameRate ?? null,
    subtitles: timeline?.subtitles ?? [],
    subtitlesBefore: null,
    marks: timeline?.review?.marks ?? [],
    reviewKept: timeline?.review?.kept ?? [],
    reviewChoices: timeline?.review?.choices ?? {},
    adBreakMinutes: timeline?.adBreakMinutes ?? null,
    endScreenBackdrop: timeline?.endScreenBackdrop ?? null,
    endScreenBefore: null,
    markStartMs: null,
    copiedLook: null,
    cutMode: false,
    past: [],
    future: [],
  }
}

// Where the last clip ends — the length of the whole project.
export function timelineDurationMs(tracks: EditorTrack[]) {
  let max = 0
  for (const track of tracks) {
    for (const clip of track.clips) {
      max = Math.max(max, clip.startMs + clip.durationMs)
    }
  }
  return max
}

/**
 * What a piece of a cut clip remembers about how the AI made it. A picture
 * or a moving clip cut in two is still that recipe, so either half can be
 * made again. A voice line cut in two is not: reading it again would say
 * the whole script from where the piece starts, over the other piece.
 */
function keptOrigin(clip: EditorClip) {
  return clip.kind === "audio" ? undefined : clip.origin
}

export function findClip(tracks: EditorTrack[], clipId: string) {
  for (const track of tracks) {
    const clip = track.clips.find((candidate) => candidate.id === clipId)
    if (clip) return { clip, track }
  }
  return null
}

function sortClips(clips: EditorClip[]) {
  return [...clips].sort((a, b) => a.startMs - b.startMs)
}

// True when [startMs, startMs+durationMs) overlaps no other clip on the lane.
function fitsAt(
  track: EditorTrack,
  excludeId: string | null,
  startMs: number,
  durationMs: number
) {
  const end = startMs + durationMs
  return track.clips.every(
    (clip) =>
      clip.id === excludeId ||
      end <= clip.startMs ||
      startMs >= clip.startMs + clip.durationMs
  )
}

// The closest position to `desired` where the clip fits on this lane: it slides
// into the nearest gap, so clips butt against their neighbours instead of
// refusing to land. Null when no gap is big enough.
function resolveStart(
  track: EditorTrack,
  excludeId: string | null,
  desired: number,
  durationMs: number
): number | null {
  const others = sortClips(track.clips.filter((clip) => clip.id !== excludeId))

  let gapStart = 0
  const gaps: { start: number; end: number }[] = []
  for (const clip of others) {
    gaps.push({ start: gapStart, end: clip.startMs })
    gapStart = clip.startMs + clip.durationMs
  }
  gaps.push({ start: gapStart, end: Number.POSITIVE_INFINITY })

  let best: number | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  for (const gap of gaps) {
    if (gap.end - gap.start < durationMs) continue
    const clamped = Math.min(Math.max(desired, gap.start), gap.end - durationMs)
    const distance = Math.abs(clamped - desired)
    if (distance < bestDistance) {
      best = clamped
      bestDistance = distance
    }
  }
  return best
}

/**
 * Picked clips dragged together (timeline-box-select.md): every clip moves by
 * the same time and the same number of lanes. The offsets are pulled in so
 * the earliest clip stays at 0:00 or later and the group stays between the
 * first and last lane it may use. A group that would land on a clip outside
 * it snaps against that clip instead, at the nearest time where every clip
 * fits (Tyler, 8 Dec 2026: "if i mass slect and drag over a clip. it should
 * snap to the front of the clip instead of saying it would land on another
 * clip", replacing his 6 Dec "The group springs back if any clip would land
 * on another"). The group still lands whole, keeping its own spacing.
 *
 * Refused, with `fits` false, when no such time exists on those lanes, when
 * any clip sits on or would land on a locked lane, or when a clip
 * other than an ad would land on the Ads lane. An ad moves in time only, so a
 * group holding one keeps every lane. A pause ad re-lays every lane after it
 * when it moves, which no fixed offset can follow, so a group holding one
 * does not move. The drag preview and MOVE_CLIPS both read this, so the
 * warning drawn while dragging and what happens on letting go agree.
 */
export function planGroupMove(
  tracks: EditorTrack[],
  clipIds: string[],
  deltaMs: number,
  deltaLanes: number
): { fits: boolean; deltaMs: number; deltaLanes: number; tracks: EditorTrack[]; why: string | null } {
  const ids = new Set(clipIds)
  const group = tracks.flatMap((track, lane) =>
    track.clips.filter((clip) => ids.has(clip.id)).map((clip) => ({ clip, lane }))
  )
  const refused = { fits: false, deltaMs: 0, deltaLanes: 0, tracks, why: null }
  if (group.length === 0) return refused

  const earliest = Math.min(...group.map(({ clip }) => clip.startMs))
  const timeOffset = Math.max(deltaMs, -earliest)
  // The lanes a clip other than an ad may use: every lane but the Ads lane,
  // which sits on top (adsOnTop).
  const holdsAd = group.some(({ clip }) => isAd(clip))
  const firstLane = tracks.findIndex((track) => !track.ads)
  const lanes = group.map(({ lane }) => lane)
  const laneOffset = holdsAd
    ? 0
    : Math.min(
        Math.max(deltaLanes, firstLane - Math.min(...lanes)),
        tracks.length - 1 - Math.max(...lanes)
      )
  const planned = { deltaMs: timeOffset, deltaLanes: laneOffset }

  // The first reason found is the one said when the group springs back (Polish/10 Part 12).
  for (const { clip, lane } of group) {
    const target = tracks[lane + laneOffset]
    const why =
      isAd(clip) && clip.ad.mode === "pause"
        ? GROUP_MOVE_WHY.pauseAd
        : tracks[lane].locked || target?.locked
          ? GROUP_MOVE_WHY.locked
          : !target
            ? GROUP_MOVE_WHY.clash
            : target.ads && !isAd(clip)
              ? GROUP_MOVE_WHY.adsTrack
              : null
    if (why) return { ...refused, ...planned, why }
  }

  const without = tracks.map((track) => track.clips.filter((clip) => !ids.has(clip.id)))
  const fitsWith = (offset: number) =>
    group.every(({ clip, lane }) =>
      fitsAt({ ...tracks[lane + laneOffset], clips: without[lane + laneOffset] }, null, clip.startMs + offset, clip.durationMs)
    )
  const offset = fitsWith(timeOffset) ? timeOffset : snappedOffset(group, without, laneOffset, timeOffset, -earliest, fitsWith)
  if (offset === null) return { ...refused, ...planned, why: GROUP_MOVE_WHY.clash }

  const landed = tracks.map((track, lane) => ({ ...track, clips: [...without[lane]] }))
  for (const { clip, lane } of group) {
    const startMs = clip.startMs + offset
    // Moved by hand, an ad is no longer one Place ads looks after, as moveAd.
    const moved = isAd(clip)
      ? { ...clip, startMs, ad: { ...clip.ad, auto: undefined } }
      : { ...clip, startMs }
    landed[lane + laneOffset].clips.push(moved)
  }
  // Moved clips were added after the ones already there, so each lane they
  // reached is put back in time order. The others keep their own arrays.
  const next = landed.map((track, lane) =>
    track.clips.length === tracks[lane].clips.length &&
    track.clips.every((clip, index) => clip === tracks[lane].clips[index])
      ? tracks[lane]
      : { ...track, clips: sortClips(track.clips) }
  )
  return { fits: true, deltaMs: offset, deltaLanes: laneOffset, tracks: next, why: null }
}

/**
 * The time offset nearest the one asked for at which a picked clip sits
 * against a clip outside the group, just after its end or just before its
 * start, and every picked clip fits. Null when none does.
 */
function snappedOffset(
  group: { clip: EditorClip; lane: number }[],
  without: EditorClip[][],
  laneOffset: number,
  asked: number,
  earliest: number,
  fits: (offset: number) => boolean
): number | null {
  const candidates = new Set<number>()
  for (const { clip, lane } of group) {
    for (const other of without[lane + laneOffset]) {
      candidates.add(other.startMs + other.durationMs - clip.startMs)
      candidates.add(other.startMs - (clip.startMs + clip.durationMs))
    }
  }
  const nearest = [...candidates]
    .filter((offset) => offset >= earliest)
    // A tie goes to the smaller move: dragged into a clip, the group stops on the side it came from.
    .sort((a, b) => Math.abs(a - asked) - Math.abs(b - asked) || Math.abs(a) - Math.abs(b))
  return nearest.find(fits) ?? null
}

/** Why picked clips sprang back, said when they are let go (timeline-box-select.md). */
export const GROUP_MOVE_WHY = {
  clash: "There is no room for the whole group there, so nothing moved.",
  locked: "A track in the move is locked, so nothing moved.",
  adsTrack: "Only ads go on the ads track, so nothing moved.",
  pauseAd: "A pause ad moves every track after it, so drag it on its own.",
} as const

function withTrack(
  tracks: EditorTrack[],
  trackId: string,
  update: (track: EditorTrack) => EditorTrack
) {
  return tracks.map((track) => (track.id === trackId ? update(track) : track))
}

// Remember the tracks as they were, so this edit can be undone.
/**
 * The pieces to cut, tidied: inside the clip, in order, joined where they
 * overlap, and with anything too short to bother with dropped.
 */
function normalizeJumpCutRemovals(
  removals: { clipStartMs: number; clipEndMs: number }[],
  durationMs: number
) {
  const sorted = removals
    .map((removal) => ({
      startMs: Math.max(0, Math.min(removal.clipStartMs, durationMs)),
      endMs: Math.max(0, Math.min(removal.clipEndMs, durationMs)),
    }))
    .filter((removal) => removal.endMs - removal.startMs >= MIN_CLIP_MS)
    .sort((a, b) => a.startMs - b.startMs)
  const merged: { startMs: number; endMs: number }[] = []
  for (const removal of sorted) {
    const previous = merged.at(-1)
    if (previous && removal.startMs <= previous.endMs) {
      previous.endMs = Math.max(previous.endMs, removal.endMs)
    } else {
      merged.push({ ...removal })
    }
  }
  return merged
}

function historyEntry(state: EditorState): EditorHistoryEntry {
  return {
    tracks: state.tracks,
    subtitles: state.subtitlesBefore ?? state.subtitles,
    marks: state.marks,
    reviewKept: state.reviewKept,
    reviewChoices: state.reviewChoices,
    adBreakMinutes: state.adBreakMinutes,
    endScreenBackdrop: state.endScreenBefore ? state.endScreenBefore.was : state.endScreenBackdrop,
  }
}

// Remember the lanes as they were, so this edit can be undone.
function pushUndo(state: EditorState, tracks: EditorTrack[]): EditorState {
  return {
    ...state,
    tracks,
    subtitlesBefore: null,
    endScreenBefore: null,
    past: [...state.past.slice(-UNDO_LIMIT + 1), historyEntry(state)],
    future: [],
  }
}

/**
 * One clip played at a new speed. The clip keeps pointing at the same stretch
 * of the recording; only the room it needs to play it changes. Slowing a clip
 * down can run it into whatever is next on its lane, so it takes the space up
 * to that clip and no more, which means a slowed clip may show less of the
 * recording than it did. Speeding up always fits. The same tracks come back
 * when nothing changes.
 */
function withClipSpeed(
  tracks: EditorTrack[],
  clipId: string,
  wanted: number
): EditorTrack[] {
  const found = findClip(tracks, clipId)
  if (!found) return tracks
  const { clip } = found
  const speed = Math.min(Math.max(wanted, MIN_CLIP_SPEED), MAX_CLIP_SPEED)
  if (speed === clipSpeed(clip)) return tracks
  const wantedMs = sourceSpanMs(clip) / speed
  const nextOnLane = found.track.clips
    .filter((other) => other.id !== clip.id && other.startMs >= clip.startMs)
    .reduce<number | null>(
      (closest, other) =>
        closest === null ? other.startMs : Math.min(closest, other.startMs),
      null
    )
  const roomMs = nextOnLane === null ? wantedMs : nextOnLane - clip.startMs
  const durationMs = Math.max(MIN_CLIP_MS, Math.min(wantedMs, roomMs))
  return withTrack(tracks, found.track.id, (track) => ({
    ...track,
    clips: track.clips.map((candidate) =>
      candidate.id === clip.id
        ? {
            ...candidate,
            speed: storedPlaybackValue(speed, DEFAULT_CLIP_SPEED),
            durationMs,
          }
        : candidate
    ),
  }))
}

function placeClipInNewTrack(
  state: EditorState,
  clip: EditorClip,
  atMs: number
): EditorState {
  const track = { ...newTrack(), clips: [{ ...clip, startMs: Math.max(0, atMs) }] }
  return {
    ...pushUndo(state, [...state.tracks, track]),
    selectedClipId: clip.id,
  }
}

// Put a clip as close to `atMs` as it will go: the lane it was aimed at slides
// it into the nearest gap, any other lane takes it only at that exact time, and
// if none will have it a new lane is added. The clip ends up selected.
function placeClip(
  state: EditorState,
  clip: EditorClip,
  atMs: number,
  preferredTrackId?: string
): EditorState {
  const desired = Math.max(0, atMs)
  // The Ads lane holds ads only (ads.ts), whatever lane a drop was aimed at.
  const lanes = state.tracks.filter((track) => !track.ads)
  const candidates = preferredTrackId
    ? [
        ...lanes.filter((track) => track.id === preferredTrackId),
        ...lanes.filter((track) => track.id !== preferredTrackId),
      ]
    : lanes

  for (const track of candidates) {
    const start =
      preferredTrackId === track.id
        ? resolveStart(track, null, desired, clip.durationMs)
        : fitsAt(track, null, desired, clip.durationMs)
          ? desired
          : null
    if (start !== null) {
      const tracks = withTrack(state.tracks, track.id, (lane) => ({
        ...lane,
        clips: sortClips([...lane.clips, { ...clip, startMs: start }]),
      }))
      return { ...pushUndo(state, tracks), selectedClipId: clip.id }
    }
  }

  return placeClipInNewTrack(state, clip, desired)
}

/**
 * Put words or a sticker where they will be seen. The top lane covers the ones
 * below it, so a clip dropped onto a lower lane under a video or a picture is
 * hidden behind it. This takes the highest lane with room at `atMs` that has
 * no picture above it at those moments, and otherwise adds a new lane at the
 * top. Sound on a lane above does not count: it has nothing to cover with.
 */
function placeOverlay(
  state: EditorState,
  clip: EditorClip,
  atMs: number
): EditorState {
  const start = Math.max(0, atMs)
  const end = start + clip.durationMs
  const placed = { ...clip, startMs: start }
  for (const track of state.tracks) {
    // The Ads lane holds ads only; words go on the lanes under it.
    if (track.ads) continue
    if (fitsAt(track, null, start, clip.durationMs)) {
      const tracks = withTrack(state.tracks, track.id, (lane) => ({
        ...lane,
        clips: sortClips([...lane.clips, placed]),
      }))
      return { ...pushUndo(state, tracks), selectedClipId: clip.id }
    }
    const covers = track.clips.some(
      (other) =>
        (other.kind === "video" || other.kind === "image") &&
        other.startMs < end &&
        other.startMs + other.durationMs > start
    )
    if (covers) break
  }
  // A project already at the most lanes a save allows takes it wherever it
  // fits, the ordinary way, rather than a lane the save would refuse.
  if (state.tracks.length >= MAX_TIMELINE_TRACKS) {
    return placeClip(state, clip, start)
  }
  const track = { ...newTrack(), clips: [placed] }
  // Under the Ads lanes, which stay on top.
  const under = state.tracks.filter((lane) => lane.ads).length
  return {
    ...pushUndo(state, [
      ...state.tracks.slice(0, under),
      track,
      ...state.tracks.slice(under),
    ]),
    selectedClipId: clip.id,
  }
}

/** A Clip preview edit as one Undo step, or the state unchanged when it was refused. */
function withPreviewEdit(state: EditorState, laid: Laid, selectedClipId: string | null): EditorState {
  if ("refusal" in laid) return state
  return {
    ...pushUndo(state, laid.tracks),
    selectedClipId,
    selectedClipIds: selectedClipId ? [selectedClipId] : [],
  }
}

/** An ad edit from ads.ts, or the state unchanged when it was refused. */
function withAdEdit(
  state: EditorState,
  result: EditorTrack[] | { refusal: string }
): EditorState {
  return Array.isArray(result) && result !== state.tracks
    ? pushUndo(state, result)
    : state
}

// Drop a copied group at `atMs`, starting on the lane `trackId` names. The
// group lands only where every clip fits on the lane it is headed for; if any
// one would overlap something, the whole group goes onto new lanes at the
// bottom instead, so the gaps between the clips are never squeezed.
function pasteClips(
  state: EditorState,
  clips: ClipboardClip[],
  atMs: number,
  trackId?: string
): EditorState {
  if (!clips.length) return state
  const desired = Math.max(0, atMs)
  const laneCount = Math.max(...clips.map((entry) => entry.lane)) + 1
  // A paste aimed at the Ads lane starts on the first lane under it: the
  // Ads lane holds ads only, and a pasted clip is never an ad.
  const aimed = state.tracks.findIndex((track) => track.id === trackId && !track.ads)
  const firstLane = Math.max(
    0,
    aimed !== -1 ? aimed : state.tracks.findIndex((track) => !track.ads)
  )
  const fitsInPlace = clips.every(({ clip, lane }) => {
    const track = state.tracks[firstLane + lane]
    return !track || fitsAt(track, null, desired + clip.startMs, clip.durationMs)
  })

  const start = fitsInPlace ? firstLane : state.tracks.length
  // A timeline holds so many lanes, and a lane so many clips. A paste that
  // would pass either is refused whole, because the save would refuse it.
  if (start + laneCount > MAX_TIMELINE_TRACKS) return state
  const tracks = [...state.tracks]
  while (tracks.length < start + laneCount) tracks.push(newTrack())
  for (let lane = 0; lane < laneCount; lane++) {
    const landing = clips
      .filter((entry) => entry.lane === lane)
      .map(({ clip }) => ({ ...clip, startMs: desired + clip.startMs }))
    if (!landing.length) continue
    const track = tracks[start + lane]
    if (track.clips.length + landing.length > MAX_TRACK_CLIPS) return state
    tracks[start + lane] = {
      ...track,
      clips: sortClips([...track.clips, ...landing]),
    }
  }
  const pastedIds = clips.map(({ clip }) => clip.id)
  return {
    ...pushUndo(state, tracks),
    selectedClipId: pastedIds.at(-1) ?? null,
    selectedClipIds: pastedIds,
  }
}

/**
 * Actions the subtitles and the Review marks never follow. Undo, Redo and an
 * earlier version bring their own back, and a change of music moves no footage.
 */
const LINES_STAY = new Set<EditorAction["type"]>([
  "UNDO",
  "REDO",
  "DROP_LAST_STEP",
  "RESTORE_TIMELINE",
  "ADD_MUSIC_TRACK",
  "SWAP_SONG",
])

/** Actions that are an edit to the ads themselves, so the placed ads are not spread out again after them. */
const AD_EDITS = new Set<EditorAction["type"]>([
  "EDIT_ADS",
  "UNDO",
  "REDO",
  "RESTORE_TIMELINE",
  "TOGGLE_TRACK_LOCK",
])

/** Ads lanes first, so ads cover the video whatever lane was added on top since. */
function adsOnTop(tracks: EditorTrack[]) {
  const firstOther = tracks.findIndex((track) => !track.ads)
  const misplaced =
    firstOther !== -1 && tracks.slice(firstOther).some((track) => track.ads)
  if (!misplaced) return tracks
  return [
    ...tracks.filter((track) => track.ads),
    ...tracks.filter((track) => !track.ads),
  ]
}

/**
 * After an edit makes the video longer or shorter, the ads Place ads put down
 * move to keep their share of the way through (ads.ts, respaceAds), inside
 * the same undo step. A stream of small edits (a slider, typing) waits for
 * the edit that ends it.
 */
function afterEdit(state: EditorState, action: EditorAction, next: EditorState) {
  if (next.tracks === state.tracks || action.type === "DROP_LAST_STEP") return next
  const transient = "transient" in action && action.transient
  const spread =
    transient || AD_EDITS.has(action.type)
      ? next.tracks
      : respaceAds(state.tracks, next.tracks, editorId)
  const tracks = adsOnTop(spread)
  return tracks === next.tracks ? next : { ...next, tracks }
}

/**
 * The subtitles over the clips an edit moved, cut or deleted, moved, cut or
 * deleted with them (subtitle-follow.ts), after the ads have taken their
 * places.
 */
function withSubtitlesFollowing(state: EditorState, action: EditorAction, next: EditorState) {
  if (
    next.tracks === state.tracks ||
    next.subtitles !== state.subtitles ||
    LINES_STAY.has(action.type)
  ) {
    return next
  }
  const subtitles = subtitlesFollowEdit(state.tracks, next.tracks, state.subtitles, {
    transient: "transient" in action && action.transient === true,
    makeId: editorId,
  })
  return subtitles === next.subtitles ? next : { ...next, subtitles }
}

/**
 * The marks over the clips an edit moved, cut or deleted, moved, cut or
 * deleted with them, by the same rule as the subtitles (review-marks.ts).
 */
function withMarksFollowing(state: EditorState, action: EditorAction, next: EditorState) {
  if (
    !next.marks.length ||
    next.tracks === state.tracks ||
    LINES_STAY.has(action.type)
  ) {
    return next
  }
  // The marks the edit kept (a Review cut takes its own away), followed over
  // the lanes as they were before it.
  const lines = next.marks.map((mark) => ({ ...mark, text: "" }))
  const followed = subtitlesFollowEdit(state.tracks, next.tracks, lines, {
    transient: "transient" in action && action.transient === true,
    makeId: editorId,
  })
  if (followed === lines) return next
  return { ...next, marks: followed.map(({ id, startMs, endMs }) => ({ id, startMs, endMs })) }
}

/**
 * One clip cut in two at a point on the timeline: the left half keeps the
 * clip's id, the right half gets a new one. Null when either half would be
 * shorter than the shortest clip allowed. Shared by SPLIT_CLIP and
 * SPLIT_CLIP_AT_MANY, so a cut made either way is the same cut.
 */
function splitClipIn(tracks: EditorTrack[], trackId: string, clip: EditorClip, atMs: number): { tracks: EditorTrack[]; rightId: string } | null {
  const offset = atMs - clip.startMs
  // Neither half may end up shorter than the shortest clip allowed.
  if (offset < MIN_CLIP_MS || clip.durationMs - offset < MIN_CLIP_MS) {
    return null
  }

  // The left half keeps the blend coming into it — its seam with the clip
  // before is untouched. The right half's new edge is a cut through the
  // middle of one piece of footage, so it must not carry that blend. The
  // fades split the same way: the left half keeps the fades in, the right
  // half the fades out, because a fade at the new edge would be a dip.
  // A following item's places are shared out so neither piece jumps
  // at the cut (follow-track.ts).
  const followed = splitFollow(clip, offset)
  const left: EditorClip = {
    ...clip,
    ...LEFT_OF_CUT,
    ...followed.left,
    durationMs: offset,
    origin: keptOrigin(clip),
  }
  const right: EditorClip = {
    ...clip,
    ...RIGHT_OF_CUT,
    id: editorId(),
    startMs: clip.startMs + offset,
    durationMs: clip.durationMs - offset,
    // A looped clip's right half starts where the loop had got to.
    trimStartMs: playbackSourceMsAt(clip, offset),
    transition: undefined,
    origin: keptOrigin(clip),
    // Only the first piece stays a Subscribe sticker's click.
    pressFor: undefined,
    ...followed.right,
  }
  const next = withTrack(tracks, trackId, (track) => ({
    ...track,
    clips: sortClips([
      ...track.clips.filter((candidate) => candidate.id !== clip.id),
      left,
      right,
    ]),
  }))
  return { tracks: next, rightId: right.id }
}

/** The clip swapped for its new self, its lane kept in time order. */
function withClipReplaced(tracks: EditorTrack[], next: EditorClip): EditorTrack[] {
  return tracks.map((track) =>
    track.clips.some((clip) => clip.id === next.id)
      ? { ...track, clips: sortClips(track.clips.map((clip) => (clip.id === next.id ? next : clip))) }
      : track
  )
}

/**
 * A trim grip let go on a piece of footage (close-gaps.md, Part 2). Made
 * shorter, the gap it leaves closes, unless other footage still shows there.
 * Made longer, what follows moves along by the same amount, so nothing ends up
 * on top of anything: a left edge pulled back keeps the clip where it starts,
 * and everything from there on moves later.
 */
function rippleTrim(tracks: EditorTrack[], clip: EditorClip, patch: Partial<EditorClip>): EditorTrack[] {
  const next: EditorClip = { ...clip, ...patch }
  const startBefore = clip.startMs
  const endBefore = startBefore + clip.durationMs
  const endAfter = next.startMs + next.durationMs
  if (next.startMs > startBefore) {
    const trimmed = withClipReplaced(tracks, next)
    return footageCovers(trimmed, startBefore, next.startMs)
      ? trimmed
      : closeStretch(trimmed, startBefore, next.startMs - startBefore, editorId)
  }
  if (next.startMs < startBefore) {
    const room = openStretch(tracks, startBefore, startBefore - next.startMs, editorId, new Set([clip.id]))
    return withClipReplaced(room, { ...next, startMs: startBefore })
  }
  const trimmed = withClipReplaced(tracks, next)
  if (endAfter < endBefore) {
    return footageCovers(trimmed, endAfter, endBefore)
      ? trimmed
      : closeStretch(trimmed, endAfter, endBefore - endAfter, editorId)
  }
  if (endAfter > endBefore) {
    return openStretch(trimmed, endBefore, endAfter - endBefore, editorId, new Set([clip.id]))
  }
  return trimmed
}

/**
 * A piece of footage dragged along its own lane (close-gaps.md, Part 3). The
 * hole it leaves closes, and it lands at the clip edge nearest where it was
 * let go, with room opened for it there. Text, stickers and pictures wholly
 * over it go with it. Null when it would land back where it was.
 */
function rippleMove(tracks: EditorTrack[], clip: EditorClip, trackId: string, wantedMs: number): EditorTrack[] | null {
  const from = clip.startMs
  const to = from + clip.durationMs
  const riders = tracks.flatMap((track) =>
    track.id === trackId || !followsFootage(track)
      ? []
      : track.clips
          .filter((rider) => rider.startMs >= from && rider.startMs + rider.durationMs <= to)
          .map((rider) => ({ rider, trackId: track.id }))
  )
  const leaving = new Set([clip.id, ...riders.map(({ rider }) => rider.id)])
  let next = tracks.map((track) =>
    track.clips.some((candidate) => leaving.has(candidate.id))
      ? { ...track, clips: track.clips.filter((candidate) => !leaving.has(candidate.id)) }
      : track
  )
  const closes = !footageCovers(next, from, to)
  let wanted = Math.max(0, wantedMs)
  if (closes) {
    next = closeStretch(next, from, clip.durationMs, editorId, { keepMusic: true })
    wanted = wanted >= to ? wanted - clip.durationMs : wanted > from ? from : wanted
  }
  const lane = next.find((track) => track.id === trackId)
  if (!lane) return null
  const edges = [0, ...lane.clips.map((other) => other.startMs), lane.clips.reduce((end, other) => Math.max(end, other.startMs + other.durationMs), 0)]
  const atMs = edges.reduce((best, edge) => (Math.abs(edge - wanted) < Math.abs(best - wanted) ? edge : best), edges[0])
  if (closes && atMs === from) return null
  next = openStretch(next, atMs, clip.durationMs, editorId)
  const landing = new Map<string, EditorClip[]>([[trackId, [{ ...clip, startMs: atMs }]]])
  for (const { rider, trackId: riderLane } of riders) {
    landing.set(riderLane, [...(landing.get(riderLane) ?? []), { ...rider, startMs: atMs + rider.startMs - from }])
  }
  return next.map((track) => {
    const landed = landing.get(track.id)
    return landed ? { ...track, clips: sortClips([...track.clips, ...landed]) } : track
  })
}

/**
 * The clicks and dings of the Subscribe stickers just moved, moved in time by
 * as much as their sticker (social-stickers.md). They keep their lanes, and
 * slide past a clip in the way as any clip does. All leave their lanes before
 * any lands, so two on one lane never block each other. A sound picked with
 * its sticker has moved already.
 */
function withPressSoundsFollowing(before: EditorTrack[], after: EditorTrack[], movedIds: string[]): EditorTrack[] {
  const riders = soundsOnTheirPress(before, movedIds).flatMap(({ sound, sticker, trackId }) => {
    const byMs = (findClip(after, sticker.id)?.clip.startMs ?? sticker.startMs) - sticker.startMs
    return byMs === 0 || movedIds.includes(sound.id) ? [] : [{ sound, trackId, toMs: sound.startMs + byMs }]
  })
  if (!riders.length) return after
  const leaving = new Set(riders.map(({ sound }) => sound.id))
  const without = after.map((track) =>
    track.clips.some((clip) => leaving.has(clip.id)) ? { ...track, clips: track.clips.filter((clip) => !leaving.has(clip.id)) } : track
  )
  return riders.reduce(
    (tracks, { sound, trackId, toMs }) =>
      withTrack(tracks, trackId, (track) => {
        const startMs = resolveStart(track, null, Math.max(0, toMs), sound.durationMs) ?? sound.startMs
        return { ...track, clips: sortClips([...track.clips, { ...sound, startMs }]) }
      }),
    without
  )
}

/** The picked clips that are still on the timeline, the last picked kept while it is one of them. */
function picksStillOn(state: EditorState, tracks: EditorTrack[]) {
  const onTimeline = new Set(tracks.flatMap((track) => track.clips.map((clip) => clip.id)))
  const selectedClipIds = state.selectedClipIds.filter((id) => onTimeline.has(id))
  const selectedClipId =
    state.selectedClipId && onTimeline.has(state.selectedClipId) ? state.selectedClipId : (selectedClipIds.at(-1) ?? null)
  return { selectedClipId, selectedClipIds }
}

export function editorReducer(
  state: EditorState,
  action: EditorAction
): EditorState {
  const edited = afterEdit(state, action, reduceEditor(state, action))
  const next = withMarksFollowing(state, action, withSubtitlesFollowing(state, action, edited))
  // Every action that moves the selection without saying what the group is —
  // a new clip dropped on, a delete, an undo — leaves just that one clip
  // selected, so the group can never name a clip the inspector is not on.
  if (
    next.selectedClipId !== state.selectedClipId &&
    next.selectedClipIds === state.selectedClipIds
  ) {
    return {
      ...next,
      selectedClipIds: next.selectedClipId ? [next.selectedClipId] : [],
    }
  }
  return next
}

function reduceEditor(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case "ADD_CLIP":
      return placeClip(state, action.clip, action.atMs, action.trackId)

    case "ADD_CLIP_TO_NEW_TRACK":
      return placeClipInNewTrack(state, action.clip, action.atMs)

    case "LAY_FILES":
      return {
        ...pushUndo(state, action.tracks),
        selectedClipId: action.clipIds.at(-1) ?? null,
        selectedClipIds: action.clipIds,
      }

    case "ADD_OVERLAY":
      return placeOverlay(state, action.clip, action.atMs)

    case "ADD_TURN_ON_CC": {
      // One a video: a second click picks the text already there, and is not an edit.
      const there = findTurnOnCc(state.tracks)
      if (there) return state.selectedClipId === there.id ? state : { ...state, selectedClipId: there.id, selectedClipIds: [there.id] }
      return placeOverlay(state, newTurnOnCcClip(editorId()), action.atMs)
    }

    case "ADD_OVERLAY_WITH_SOUNDS": {
      const placed = placeOverlay(state, action.clip, action.atMs)
      const withSounds = action.sounds.reduce(
        (next, sound) =>
          next.tracks.length >= MAX_TIMELINE_TRACKS
            ? placeClip(next, sound.clip, sound.atMs)
            : placeClipInNewTrack(next, sound.clip, sound.atMs),
        placed
      )
      // One step back takes them all away, and the sticker stays the one picked.
      return { ...withSounds, past: placed.past, selectedClipId: action.clip.id }
    }

    case "SET_SUBSCRIBE_APP": {
      const sticker = findClip(state.tracks, action.clipId)?.clip
      if (!sticker || sticker.socialPlatform === action.platform) return state
      const isBell = (clip: EditorClip) => clip.bellPress && clip.pressFor === sticker.id
      const tracks = state.tracks
        // The ding's own lane goes with it, so switching back and forth never piles up empty lanes.
        .filter((track) => !track.clips.length || !track.clips.every(isBell))
        .map((track) => ({
          ...track,
          clips: track.clips
            .filter((clip) => !isBell(clip))
            .map((clip) => (clip.id === sticker.id ? { ...clip, socialPlatform: action.platform } : clip)),
        }))
      const changed = pushUndo(state, tracks)
      // A sticker gone before its bell is pressed has nothing to ring.
      if (action.platform !== "youtube" || sticker.durationMs <= BELL_PRESS_MS) return changed
      const bell = newBellSoundClip(editorId(), sticker.id)
      const atMs = sticker.startMs + BELL_PRESS_MS
      // Not on the click's lane: a longer click sound chosen later would run into it.
      const withBell =
        tracks.length >= MAX_TIMELINE_TRACKS
          ? placeClip(changed, bell, atMs)
          : placeClipInNewTrack(changed, bell, atMs)
      // One step back takes both away, and the sticker stays the one picked.
      return { ...withBell, past: changed.past, selectedClipId: state.selectedClipId }
    }

    case "ADD_TRACK":
      return pushUndo(state, [...state.tracks, newTrack()])

    case "PASTE_CLIPS":
      return pasteClips(state, action.clips, action.atMs, action.trackId)

    case "APPLY_JUMP_CUTS": {
      const found = findClip(state.tracks, action.clipId)
      if (
        !found ||
        (found.clip.kind !== "video" && found.clip.kind !== "audio")
      ) {
        return state
      }

      const removals = normalizeJumpCutRemovals(
        action.removals,
        found.clip.durationMs
      )
      if (!removals.length) return state

      // Walk the clip, keeping what is between the cuts. Each kept piece stays
      // pointing at the same moment of the original recording, so the picture
      // and the sound never drift.
      let sourceCursorMs = 0
      let timelineCursorMs = found.clip.startMs
      let first = true
      const clips: EditorClip[] = []
      const keepUpTo = (endMs: number) => {
        const durationMs = endMs - sourceCursorMs
        if (durationMs < MIN_CLIP_MS) return
        const isFirst = first
        first = false
        clips.push({
          ...found.clip,
          id: isFirst ? found.clip.id : editorId(),
          startMs: timelineCursorMs,
          durationMs,
          trimStartMs: sourceMsAt(found.clip, sourceCursorMs),
          // Only the first piece keeps the blend coming into it. The rest butt
          // against a cut in the same footage, where a dissolve makes no sense.
          transition: isFirst ? found.clip.transition : undefined,
          origin: keptOrigin(found.clip),
          pressFor: isFirst ? found.clip.pressFor : undefined,
        })
        timelineCursorMs += durationMs
      }

      for (const removal of removals) {
        keepUpTo(removal.startMs)
        sourceCursorMs = removal.endMs
      }
      keepUpTo(found.clip.durationMs)
      if (!clips.length) return state
      // The fades belong to the ends of the whole take, as a split leaves
      // them: the first piece fades in and the last fades out.
      clips.forEach((piece, index) => {
        if (index > 0) Object.assign(piece, RIGHT_OF_CUT)
        if (index < clips.length - 1) Object.assign(piece, LEFT_OF_CUT)
      })

      const removedDurationMs =
        found.clip.durationMs -
        clips.reduce((total, clip) => total + clip.durationMs, 0)
      const rippleClipIds = new Set(action.rippleClipIds)

      const tracks = withTrack(state.tracks, found.track.id, (track) => ({
        ...track,
        clips: sortClips([
          ...track.clips
            .filter((clip) => clip.id !== found.clip.id)
            .map((clip) =>
              rippleClipIds.has(clip.id)
                ? {
                    ...clip,
                    startMs: Math.max(
                      found.clip.startMs,
                      clip.startMs - removedDurationMs
                    ),
                  }
                : clip
            ),
          ...clips,
        ]),
      }))
      return { ...pushUndo(state, tracks), selectedClipId: clips[0].id }
    }

    case "REWRITE_HOOK": {
      const byId = new Map(action.lines.map((line) => [line.clipId, line.text]))
      const spoken = action.spoken
      if (!byId.size && !spoken) return state
      const spokenBy =
        spoken?.how === "swap" ? spoken.clipId : spoken?.how === "quieten" ? spoken.voice.id : null

      let tracks = state.tracks.map((track) => ({
        ...track,
        clips: track.clips.flatMap((clip) => {
          // A voice clip of its own: the same clip, now pointing at the new
          // sound. It keeps its place so nothing after it has to move.
          if (spoken?.how === "swap" && clip.id === spoken.clipId) {
            return [{ ...clip, ...spoken.media }]
          }

          // Footage talking: the take is cut where the opening line ends, and
          // only that first piece is silenced. The rest keeps its own sound,
          // and nothing moves — the two pieces still cover exactly what the
          // one did.
          if (spoken?.how === "quieten" && clip.id === spoken.clipId) {
            const openingMs = Math.min(
              Math.max(spoken.untilMs - clip.startMs, MIN_CLIP_MS),
              clip.durationMs
            )
            const rest = clip.durationMs - openingMs
            const opening = { ...clip, durationMs: openingMs, muted: true }
            if (rest < MIN_CLIP_MS) return [opening]
            return [
              { ...opening, ...LEFT_OF_CUT },
              {
                ...clip,
                ...RIGHT_OF_CUT,
                id: editorId(),
                startMs: clip.startMs + openingMs,
                durationMs: rest,
                trimStartMs: sourceMsAt(clip, openingMs),
                transition: undefined,
              },
            ]
          }

          const text = byId.get(clip.id)
          // Words the swapped voice used to say, outside the opening, are no
          // longer its words.
          if (text === undefined) {
            return [
              spokenBy && clip.spokenBy === spokenBy ? { ...clip, spokenBy: undefined } : clip,
            ]
          }
          // A clip whose share of the new line is empty keeps its place on the
          // timeline rather than leaving a hole; it simply says nothing. A
          // spoken line owns its words, so making the line again rewrites
          // them too (remake-clip.ts).
          return [
            {
              ...clip,
              text,
              name: text || clip.name,
              ...(spokenBy ? { spokenBy } : {}),
            },
          ]
        }),
      }))

      // The new line goes on a lane of its own, under the picture.
      if (spoken?.how === "quieten") {
        tracks = [...tracks, { ...newTrack(), clips: [spoken.voice] }]
      }
      return pushUndo(state, tracks)
    }

    case "INSERT_VOICEOVER": {
      // Past the most lanes a save allows, every later save would fail. The
      // callers ask voiceoverRefusal first, so this only guards the store.
      if (voiceoverRefusal(state.tracks, action.captions)) return state
      return {
        ...pushUndo(state, layVoiceover(state.tracks, action, editorId)),
        selectedClipId: action.audio.id,
      }
    }

    case "INSERT_CAPTIONS": {
      if (!action.captions.length) return state
      // A lane of their own, above everything: captions belong over the
      // picture, and keeping them together means they can be muted, moved or
      // deleted as one thing later.
      const track: EditorTrack = {
        ...newTrack(),
        clips: [...action.captions].sort((a, b) => a.startMs - b.startMs),
      }
      return {
        ...pushUndo(state, [track, ...state.tracks]),
        selectedClipId: null,
      }
    }

    case "ADD_MUSIC_TRACK": {
      const kept = action.replacing?.length ? withoutClips(state.tracks, action.replacing) : state.tracks
      // Both lanes of a blend or neither: one alone would lose every other song.
      if (musicRefusal(kept, action.clips, action.blended)) return state
      const music = [action.clips, action.blended ?? []]
        .filter((clips) => clips.length)
        .map((clips): EditorTrack => ({ ...newTrack(), duck: true, clips }))
      return {
        ...pushUndo(state, [...kept, ...music]),
        selectedClipId: action.clips[0].id,
      }
    }

    case "SWAP_SONG":
      return { ...pushUndo(state, action.tracks), selectedClipId: null }

    case "DUPLICATE_CLIP": {
      const found = findClip(state.tracks, action.clipId)
      if (!found) return state
      if (isAd(found.clip)) {
        // A copy of an ad is an ad put by hand, straight after this one.
        const { id: _id, startMs: _start, ...template } = found.clip
        const laid = layAd(
          state.tracks,
          { ...template, ad: { ...found.clip.ad, auto: undefined } },
          found.clip.startMs + found.clip.durationMs,
          editorId
        )
        return "refusal" in laid
          ? state
          : { ...pushUndo(state, laid.tracks), selectedClipId: laid.clipId }
      }
      // The copy goes straight after the original. It drops any blend coming
      // into it: a copy butts against the clip it came from, and a dissolve
      // between a clip and itself is never what was meant.
      return placeClip(
        state,
        // A copy of a Subscribe click is a sound of its own, not the sticker's.
        // A copy of a preview clip is an ordinary clip (clip-preview.md).
        {
          ...found.clip,
          id: editorId(),
          transition: undefined,
          pressFor: undefined,
          preview: undefined,
          previewFadeIn: undefined,
        },
        found.clip.startMs + found.clip.durationMs,
        found.track.id
      )
    }

    case "MOVE_CLIP": {
      const found = findClip(state.tracks, action.clipId)
      const target = state.tracks.find((track) => track.id === action.toTrackId)
      if (!found || !target) return state
      // A locked lane's clips stay where they are, and take no visitors.
      if (found.track.locked || target.locked) return state
      // An ad stays on the Ads lane, and moving it carries its pause with it.
      if (isAd(found.clip)) {
        return withAdEdit(
          state,
          moveAd(state.tracks, action.clipId, action.startMs, editorId)
        )
      }
      if (target.ads) return state
      if (action.ripple && target.id === found.track.id && isFootageClip(found.clip, found.track)) {
        const moved = rippleMove(state.tracks, found.clip, target.id, action.startMs)
        return moved ? pushUndo(state, moved) : state
      }

      const start = resolveStart(
        target,
        action.clipId,
        Math.max(0, action.startMs),
        found.clip.durationMs
      )
      if (start === null) return state // No room — the clip springs back.

      const removed = withTrack(state.tracks, found.track.id, (track) => ({
        ...track,
        clips: track.clips.filter((clip) => clip.id !== action.clipId),
      }))
      const tracks = withTrack(removed, target.id, (track) => ({
        ...track,
        clips: sortClips([...track.clips, { ...found.clip, startMs: start }]),
      }))
      return pushUndo(state, withPressSoundsFollowing(state.tracks, tracks, [action.clipId]))
    }

    case "MOVE_CLIPS": {
      const plan = planGroupMove(
        state.tracks,
        action.clipIds,
        action.deltaMs,
        action.deltaLanes
      )
      if (!plan.fits || (plan.deltaMs === 0 && plan.deltaLanes === 0)) {
        return state
      }
      return pushUndo(state, withPressSoundsFollowing(state.tracks, plan.tracks, action.clipIds))
    }

    case "REPLACE_CLIP_MEDIA": {
      const found = findClip(state.tracks, action.clipId)
      // Any footage clip; a text clip has nothing to replace. The picker only
      // offers files of a compatible kind, so nothing odd arrives here.
      if (!found || found.clip.kind === "text" || found.clip.kind === "shape") {
        return state
      }
      const { fileType } = action.media
      // Video and audio bring their own length, which caps the clip; a picture
      // fills whatever length the clip already had.
      const isTimed = fileType === "video" || fileType === "audio"
      const replaced: EditorClip = {
        ...found.clip,
        kind: fileType,
        mediaId: action.media.mediaId,
        url: action.media.url,
        name: action.media.name,
        sourceDurationMs: isTimed ? action.media.sourceDurationMs : undefined,
        // Only a picture moves, so a move does not carry over to footage.
        motion: fileType === "image" ? found.clip.motion : undefined,
        // Another file was not made by the AI, so there is nothing to make again.
        origin: undefined,
        // A zoom is kept in the old file's time, which means nothing in the new one.
        punchIns: undefined,
        // Speckle belongs to the footage it was set for, and a picture or a sound has no switch to turn it off.
        grain: fileType === "video" ? found.clip.grain : undefined,
        // The levelling was worked out for the old file's loudness.
        levelDb: undefined,
        // A starter sound swapped for a file is that file from now on.
        stockSound: undefined,
        // Only a picture can be smaller than the frame and placed on it, so a
        // swap to footage goes back to the full frame.
        ...(fileType === "image"
          ? {}
          : { scale: undefined, x: undefined, y: undefined }),
        // Sound has no picture, so colour does not carry over to it.
        ...(fileType === "audio"
          ? {
              brightness: undefined,
              contrast: undefined,
              saturation: undefined,
              warmth: undefined,
            }
          : {}),
        trimStartMs: 0,
        // The new file has to cover the clip at whatever speed it is set to:
        // a clip playing at 2x needs twice its own length of recording.
        // A looped clip keeps its length: the new file starts again too.
        durationMs: isTimed && !found.clip.loop
          ? Math.min(
              found.clip.durationMs,
              action.media.sourceDurationMs / clipSpeed(found.clip)
            )
          : found.clip.durationMs,
      }
      const tracks = withTrack(state.tracks, found.track.id, (track) => ({
        ...track,
        clips: track.clips.map((clip) =>
          clip.id === action.clipId ? replaced : clip
        ),
      }))
      return { ...pushUndo(state, tracks), selectedClipId: action.clipId }
    }

    case "LAND_MOVING_SHOT": {
      const landed = landMovingShot(state.tracks, { ...action, newId: editorId })
      if (landed.outcome === "gone") return state
      return pushUndo(state, landed.tracks)
    }

    case "LAND_BRIEF_SCENES": {
      const landed = landBriefScenes(state.tracks, action, editorId, action.captions)
      if (!landed?.placed.length) return state
      return pushUndo(state, landed.tracks)
    }

    case "RELAY_BRIEF_SCENES": {
      let tracks = state.tracks
      for (const change of action.changes) {
        tracks = relayBriefScene(tracks, action.landing, change, action.captions) ?? tracks
      }
      return tracks === state.tracks ? state : pushUndo(state, tracks)
    }

    case "REMAKE_VOICE_LINE": {
      const landed = landVoiceLine(state.tracks, { ...action, newId: editorId })
      if (!landed) return state
      return { ...pushUndo(state, landed.tracks), selectedClipId: action.clipId }
    }

    case "UPDATE_CLIP": {
      const found = findClip(state.tracks, action.clipId)
      if (!found) return state
      const reshapes =
        "startMs" in action.patch ||
        "durationMs" in action.patch ||
        "trimStartMs" in action.patch
      if (reshapes && found.track.locked) return state
      // A pause ad that gets longer or shorter takes its gap with it.
      if (reshapes && !action.transient && isAd(found.clip)) {
        const { startMs, ...patch } = action.patch
        const moved =
          startMs === undefined || startMs === found.clip.startMs
            ? state.tracks
            : moveAd(state.tracks, action.clipId, startMs, editorId)
        if (!Array.isArray(moved)) return state
        return withAdEdit(
          state,
          changeAd(moved, action.clipId, () => patch, editorId)
        )
      }
      if (action.ripple && reshapes && !action.transient && isFootageClip(found.clip, found.track)) {
        return pushUndo(state, rippleTrim(state.tracks, found.clip, action.patch))
      }
      const tracks = withTrack(state.tracks, found.track.id, (track) => ({
        ...track,
        clips: sortClips(
          track.clips.map((clip) =>
            clip.id === action.clipId ? { ...clip, ...action.patch } : clip
          )
        ),
      }))
      return action.transient ? { ...state, tracks } : pushUndo(state, tracks)
    }

    case "UPDATE_CLIPS": {
      const patches = new Map(
        action.patches.map(({ clipId, patch }) => [clipId, patch])
      )
      let changed = false
      const tracks = state.tracks.map((track) => {
        if (!track.clips.some((clip) => patches.has(clip.id))) return track
        changed = true
        return {
          ...track,
          clips: sortClips(
            track.clips.map((clip) => {
              const patch = patches.get(clip.id)
              return patch ? { ...clip, ...patch } : clip
            })
          ),
        }
      })
      return changed ? pushUndo(state, tracks) : state
    }

    case "SET_CLIP_SPEED": {
      const found = findClip(state.tracks, action.clipId)
      if (!found) return state
      const { clip } = found
      // An ad's new length moves the video after a pause ad (ads.ts).
      if (isAd(clip) && !action.transient) {
        const speed = Math.min(Math.max(action.speed, MIN_CLIP_SPEED), MAX_CLIP_SPEED)
        return withAdEdit(
          state,
          changeAd(
            state.tracks,
            clip.id,
            () => ({
              speed: storedPlaybackValue(speed, DEFAULT_CLIP_SPEED),
              durationMs: Math.max(MIN_CLIP_MS, sourceSpanMs(clip) / speed),
            }),
            editorId
          )
        )
      }
      const tracks = withClipSpeed(state.tracks, clip.id, action.speed)
      if (tracks === state.tracks) return state
      return action.transient
        ? { ...state, tracks }
        : pushUndo(state, tracks)
    }

    case "SPLIT_CLIP": {
      const found = findClip(state.tracks, action.clipId)
      if (!found || found.track.locked) return state
      const split = splitClipIn(state.tracks, found.track.id, found.clip, action.atMs)
      if (!split) return state
      return { ...pushUndo(state, split.tracks), selectedClipId: split.rightId }
    }

    // Split at scene changes (scene-splits.md): every cut at once, latest
    // first so the clip being cut keeps its id, and one Undo puts it back whole.
    case "SPLIT_CLIP_AT_MANY": {
      const found = findClip(state.tracks, action.clipId)
      if (!found || found.track.locked) return state
      let tracks = state.tracks
      for (const atMs of [...action.atMs].sort((a, b) => b - a)) {
        const current = findClip(tracks, action.clipId)
        if (!current) break
        const split = splitClipIn(tracks, found.track.id, current.clip, atMs)
        if (split) tracks = split.tracks
      }
      if (tracks === state.tracks) return state
      return { ...pushUndo(state, tracks), selectedClipId: action.clipId }
    }

    case "DELETE_CLIP":
    case "DELETE_CLIPS": {
      const asked = action.type === "DELETE_CLIP" ? [action.clipId] : action.clipIds
      // A Subscribe sticker takes its click and its ding with it (social-stickers.md).
      const pressSounds = soundsOnTheirPress(state.tracks, asked)
      const ids = [...asked, ...pressSounds.map(({ sound }) => sound.id)]
      let tracks = state.tracks
      const footage: EditorClip[] = []
      for (const clipId of ids) {
        const found = findClip(tracks, clipId)
        if (!found) continue
        if (isFootageClip(found.clip, found.track)) footage.push(found.clip)
        // Taking an ad off closes the gap a pause ad made.
        tracks = isAd(found.clip)
          ? removeAd(tracks, clipId)
          : withTrack(tracks, found.track.id, (track) => ({
              ...track,
              clips: track.clips.filter((clip) => clip.id !== clipId),
            }))
      }
      // Footage taken off leaves no gap (close-gaps.md, Part 1), unless other
      // footage still shows there. The last first, so each stretch is still
      // where it was when its turn comes.
      for (const clip of footage.sort((a, b) => b.startMs - a.startMs)) {
        const endMs = clip.startMs + clip.durationMs
        if (!footageCovers(tracks, clip.startMs, endMs)) {
          tracks = closeStretch(tracks, clip.startMs, clip.durationMs, editorId)
        }
      }
      if (tracks === state.tracks) return state
      // The lanes those sounds had to themselves go too, so none is left empty.
      const soundLanes = new Set(pressSounds.map(({ trackId }) => trackId))
      tracks = tracks.filter((track) => track.clips.length || !soundLanes.has(track.id))
      return {
        ...pushUndo(state, tracks),
        selectedClipId:
          state.selectedClipId && ids.includes(state.selectedClipId)
            ? null
            : state.selectedClipId,
      }
    }

    case "CLOSE_GAPS": {
      const tracks = closeGaps(state.tracks, editorId)
      return tracks === state.tracks ? state : pushUndo(state, tracks)
    }

    case "DELETE_TRACK": {
      const track = state.tracks.find((lane) => lane.id === action.trackId)
      if (!track) return state
      // An Ads lane's pause ads close their gaps on the way out.
      const cleared = track.ads
        ? track.clips.reduce(
            (lanes, clip) => removeAd(lanes, clip.id),
            state.tracks
          )
        : state.tracks
      const remaining = cleared.filter((lane) => lane.id !== action.trackId)
      // Always leave one lane to drop footage onto.
      const tracks = remaining.length ? remaining : [newTrack()]
      return {
        ...pushUndo(state, tracks),
        ...picksStillOn(state, tracks),
      }
    }

    case "MOVE_TRACK": {
      const from = state.tracks.findIndex((track) => track.id === action.trackId)
      if (from === -1) return state
      const to = Math.min(Math.max(action.toIndex, 0), state.tracks.length - 1)
      if (to === from) return state
      // Reordering changes what covers what on the preview, so it is undoable.
      const tracks = [...state.tracks]
      const [moved] = tracks.splice(from, 1)
      tracks.splice(to, 0, moved)
      return pushUndo(state, tracks)
    }

    case "TOGGLE_TRACK_MUTE":
      return {
        ...state,
        tracks: withTrack(state.tracks, action.trackId, (track) => ({
          ...track,
          muted: !track.muted,
        })),
      }

    case "TOGGLE_TRACK_DUCK":
      return {
        ...state,
        tracks: withTrack(state.tracks, action.trackId, (track) => ({
          ...track,
          duck: !track.duck,
        })),
      }

    case "TOGGLE_TRACK_LOCK":
      return pushUndo(
        state,
        withTrack(state.tracks, action.trackId, (track) => ({
          ...track,
          locked: track.locked ? undefined : true,
        }))
      )

    case "EDIT_ADS":
      return {
        ...pushUndo(state, action.tracks),
        selectedClipId: action.selectClipId ?? state.selectedClipId,
      }

    case "SELECT_CLIP": {
      const { clipId } = action
      if (!action.additive || !clipId) {
        return {
          ...state,
          selectedClipId: clipId,
          selectedClipIds: clipId ? [clipId] : [],
        }
      }
      const selectedClipIds = state.selectedClipIds.includes(clipId)
        ? state.selectedClipIds.filter((id) => id !== clipId)
        : [...state.selectedClipIds, clipId]
      return {
        ...state,
        selectedClipId: selectedClipIds.at(-1) ?? null,
        selectedClipIds,
      }
    }

    case "SELECT_CLIPS": {
      const { clipIds } = action
      // A box being drawn sends this on every pointer move; the same picks
      // keep the same state, so nothing re-renders.
      if (
        clipIds.length === state.selectedClipIds.length &&
        clipIds.every((id, index) => id === state.selectedClipIds[index])
      ) {
        return state
      }
      return {
        ...state,
        selectedClipId: clipIds.at(-1) ?? null,
        selectedClipIds: clipIds,
      }
    }

    case "SET_CUT_MODE":
      return { ...state, cutMode: action.on }

    case "SET_ZOOM":
      return { ...state, pxPerSecond: action.pxPerSecond }

    case "SET_ASPECT":
      return { ...state, aspect: action.aspect }

    case "SET_PROGRESS_BAR":
      return { ...state, progressBar: action.progressBar }

    case "SET_FRAME_RATE":
      return { ...state, frameRate: action.frameRate }

    case "SET_AD_BREAK_MINUTES":
      if (action.minutes === (state.adBreakMinutes ?? AD_BREAK_MINUTES)) return state
      return { ...pushUndo(state, state.tracks), adBreakMinutes: action.minutes }

    case "SET_END_SCREEN_BACKDROP":
      if (action.transient) {
        return {
          ...state,
          endScreenBackdrop: action.backdrop,
          endScreenBefore: state.endScreenBefore ?? { was: state.endScreenBackdrop },
        }
      }
      // Typed and typed back: nothing changed, so there is nothing to undo.
      if (state.endScreenBefore && JSON.stringify(state.endScreenBefore.was) === JSON.stringify(action.backdrop)) {
        return { ...state, endScreenBackdrop: state.endScreenBefore.was, endScreenBefore: null }
      }
      return { ...pushUndo(state, state.tracks), endScreenBackdrop: action.backdrop }

    case "SET_SUBTITLES":
      if (action.subtitles === state.subtitles) return state
      return action.transient
        ? {
            ...state,
            subtitles: action.subtitles,
            subtitlesBefore: state.subtitlesBefore ?? state.subtitles,
          }
        : { ...pushUndo(state, state.tracks), subtitles: action.subtitles }

    case "MARK_IN": {
      // An I while one is open ends that one here and starts the next.
      const open = state.markStartMs === null ? null : markBetween(editorId(), state.markStartMs, action.atMs)
      const marked = open ? { ...pushUndo(state, state.tracks), marks: [...state.marks, open] } : state
      return { ...marked, markStartMs: Math.max(0, action.atMs) }
    }

    case "MARK_OUT": {
      if (state.markStartMs === null) return state
      const mark = markBetween(editorId(), state.markStartMs, action.atMs)
      if (!mark) return { ...state, markStartMs: null }
      return { ...pushUndo(state, state.tracks), marks: [...state.marks, mark], markStartMs: null }
    }

    case "MARK_CANCEL":
      return state.markStartMs === null ? state : { ...state, markStartMs: null }

    case "REVIEW_CUT": {
      // The last first, so each stretch is still where it was found; overlaps
      // join so nothing is cut twice.
      const stretches = [...action.stretches]
        .filter((stretch) => stretch.endMs - stretch.startMs > 0)
        .sort((a, b) => a.startMs - b.startMs)
        .reduce<{ startMs: number; endMs: number }[]>((joined, stretch) => {
          const last = joined[joined.length - 1]
          if (last && stretch.startMs <= last.endMs) last.endMs = Math.max(last.endMs, stretch.endMs)
          else joined.push({ ...stretch })
          return joined
        }, [])
      let tracks = state.tracks
      for (const stretch of stretches.reverse()) {
        tracks = closeStretch(tracks, stretch.startMs, stretch.endMs - stretch.startMs, editorId)
      }
      if (tracks === state.tracks) return state
      const gone = new Set(action.markIds ?? [])
      return {
        ...pushUndo(state, tracks),
        marks: gone.size ? state.marks.filter((mark) => !gone.has(mark.id)) : state.marks,
        reviewChoices: withChoice(state.reviewChoices, action.kind, "c"),
        selectedClipId: null,
        selectedClipIds: [],
      }
    }

    case "REVIEW_PATCH": {
      // Lower on covered music plays the footage again, so the cover over it goes.
      const bare = action.patch.volume === undefined ? state.tracks : withoutCover(state.tracks, action)
      const tracks = patchClipStretch(bare, action.clipId, action.startMs, action.endMs, action.patch, editorId)
      if (tracks === state.tracks) return state
      return {
        ...pushUndo(state, tracks),
        selectedClipId: null,
        selectedClipIds: [],
      }
    }

    case "REVIEW_COVER": {
      const tracks = layCover(state.tracks, action, action.pieces, editorId)
      if (!tracks || tracks === state.tracks) return state
      return { ...pushUndo(state, tracks), selectedClipId: null, selectedClipIds: [] }
    }

    case "REVIEW_KEEP": {
      const gone = new Set(action.markIds)
      const keys = action.keys.filter((key) => !state.reviewKept.includes(key))
      if (!keys.length && !state.marks.some((mark) => gone.has(mark.id))) return state
      return {
        ...pushUndo(state, state.tracks),
        marks: state.marks.filter((mark) => !gone.has(mark.id)),
        reviewKept: [...state.reviewKept, ...keys],
        reviewChoices: withChoice(state.reviewChoices, keys.length ? action.kind : undefined, "k"),
      }
    }

    case "REVIEW_CHOICES_CLEAR": {
      // Not an edit. The steps Undo goes back to forget them too, or an Undo would bring the offer back.
      const forget = <T extends { reviewChoices: ReviewChoices }>(entry: T): T => ({ ...entry, reviewChoices: withoutChoices(entry.reviewChoices, action.kind) })
      return { ...forget(state), past: state.past.map(forget), future: state.future.map(forget) }
    }

    case "FIX_SPOKEN_WORDS": {
      const fixed = fixSpokenWords(state.tracks, { ...action, makeId: editorId })
      if ("refusal" in fixed) return state
      return { ...pushUndo(state, fixed.tracks), selectedClipId: null, selectedClipIds: [] }
    }

    case "CLIP_PREVIEW_ADD":
      return withPreviewEdit(state, addToPreview(state.tracks, action, action.recipe, editorId), null)

    case "CLIP_PREVIEW_REMOVE":
      return withPreviewEdit(state, removeFromPreview(state.tracks, action.clipId, action.recipe, editorId), null)

    case "CLIP_PREVIEW_MOVE":
      return withPreviewEdit(
        state,
        moveInPreview(state.tracks, action.clipId, action.toIndex, action.recipe, editorId),
        state.selectedClipId
      )

    case "CLIP_PREVIEW_REPLACE": {
      const index = previewOf(state.tracks).pieces.findIndex((part) => part.clip.id === action.clipId)
      const laid = replaceInPreview(state.tracks, action.clipId, action.atMs, action.recipe, editorId)
      // The new clip stays picked, so the next Replace works on it too.
      const picked = "tracks" in laid ? (previewOf(laid.tracks).pieces[index]?.clip.id ?? null) : null
      return withPreviewEdit(state, laid, picked)
    }

    case "CLIP_PREVIEW_APPLY":
      return withPreviewEdit(state, { tracks: applyRecipe(state.tracks, action.recipe, editorId) }, state.selectedClipId)

    case "ROUTE_LAY":
      return pushUndo(state, layRoute(state.tracks, action.laying, editorId))

    case "ROUTE_REMOVE":
      return hasRouteLanes(state.tracks) ? pushUndo(state, withoutRouteLanes(state.tracks)) : state

    case "COPY_LOOK":
      return { ...state, copiedLook: action.look }

    case "PASTE_LOOK": {
      const look = state.copiedLook
      if (!look) return state
      let tracks = state.tracks
      for (const clipId of action.clipIds) {
        const found = findClip(tracks, clipId)
        if (!found) continue
        const change = lookPatchFor(found.clip, look)
        if (!change) continue
        tracks = withTrack(tracks, found.track.id, (track) => ({
          ...track,
          clips: track.clips.map((candidate) =>
            candidate.id === clipId
              ? ({ ...candidate, ...change.patch } as EditorClip)
              : candidate
          ),
        }))
        // An ad keeps its own speed: its length moves the video after it.
        if (change.speed !== null && !isAd(found.clip)) {
          tracks = withClipSpeed(tracks, clipId, change.speed)
        }
      }
      return tracks === state.tracks ? state : pushUndo(state, tracks)
    }

    case "SET_CLIP_COLOURS": {
      const patches = new Map(action.colours.map((one) => [one.clipId, one.patch]))
      if (!state.tracks.some((track) => track.clips.some((clip) => patches.has(clip.id)))) return state
      return pushUndo(
        state,
        state.tracks.map((track) => ({
          ...track,
          clips: track.clips.map((clip) => (patches.has(clip.id) ? { ...clip, ...patches.get(clip.id) } : clip)),
        }))
      )
    }

    case "RESTORE_TIMELINE":
      return {
        ...pushUndo(state, action.timeline.tracks),
        subtitles: action.timeline.subtitles ?? [],
        marks: action.timeline.review?.marks ?? [],
        reviewKept: action.timeline.review?.kept ?? [],
        reviewChoices: action.timeline.review?.choices ?? {},
        adBreakMinutes: action.timeline.adBreakMinutes ?? null,
        endScreenBackdrop: action.timeline.endScreenBackdrop ?? null,
        aspect: action.timeline.aspect,
        progressBar: action.timeline.progressBar ?? null,
        frameRate: action.timeline.frameRate ?? null,
        selectedClipId: null,
        selectedClipIds: [],
      }

    case "DROP_LAST_STEP": {
      const previous = state.past[state.past.length - 1]
      if (!previous) return state
      return {
        ...state,
        ...previous,
        past: state.past.slice(0, -1),
      }
    }

    case "UNDO": {
      const previous = state.past[state.past.length - 1]
      if (!previous) return state
      return {
        ...state,
        ...previous,
        subtitlesBefore: null,
        endScreenBefore: null,
        past: state.past.slice(0, -1),
        future: [historyEntry(state), ...state.future],
        ...picksStillOn(state, previous.tracks),
      }
    }

    case "REDO": {
      const next = state.future[0]
      if (!next) return state
      return {
        ...state,
        ...next,
        subtitlesBefore: null,
        endScreenBefore: null,
        past: [...state.past, historyEntry(state)],
        future: state.future.slice(1),
        ...picksStillOn(state, next.tracks),
      }
    }
  }
}

/** What the status bar says about the last save. */
export type SaveStatus = "saved" | "saving" | "error"

/**
 * Why this window has stopped saving, if it has. "read-only" is chosen when
 * the project is already being edited in another window. "conflict" is forced
 * when a save is refused because another window saved first.
 */
export type EditorLock = "read-only" | "conflict"

type EditorStoreSnapshot = {
  state: EditorState
  durationMs: number
  saveStatus: SaveStatus
  // Set, the timeline cannot be changed and nothing is sent until a reload.
  lock: EditorLock | null
  videoName: string
  // Goes up by one whenever something outside the media panel puts files on
  // this project's shelf, such as a paste, so the panel knows to read it again.
  mediaShelfVersion: number
  // The Media panel's file showing in the player in place of the timeline,
  // until a click anywhere else (media-preview.md). Never saved.
  previewMedia: PreviewMedia | null
}

/** A video or picture from the Media panel, shown in the player on its own. */
export type PreviewMedia = {
  id: string
  name: string
  kind: "video" | "image"
  url: string
}

export type EditorStore = {
  getSnapshot: () => EditorStoreSnapshot
  subscribe: (listener: () => void) => () => void
  dispatch: React.Dispatch<EditorAction>
  setSaveStatus: (status: SaveStatus) => void
  setLock: (lock: EditorLock) => void
  /**
   * True, and says why, when the window is locked. For work that costs
   * something before it reaches the timeline, such as an AI tool, so it is
   * stopped before it runs rather than refused after.
   */
  refuseIfLocked: () => boolean
  setVideoName: (name: string) => void
  refreshMediaShelf: () => void
  setPreviewMedia: (media: PreviewMedia | null) => void
}

/**
 * `onLockedEdit` hears about every change to the timeline refused because the
 * window is locked. Selecting, zooming and moving the playhead are not changes
 * to the timeline and always go through.
 */
export function createEditorStore(
  state: EditorState,
  videoName: string,
  onLockedEdit: () => void = () => undefined
): EditorStore {
  let snapshot: EditorStoreSnapshot = {
    state,
    durationMs: timelineDurationMs(state.tracks),
    saveStatus: "saved",
    lock: null,
    videoName,
    mediaShelfVersion: 0,
    previewMedia: null,
  }
  const listeners = new Set<() => void>()
  const update = (next: EditorStoreSnapshot) => {
    snapshot = next
    listeners.forEach((listener) => listener())
  }

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    dispatch: (action) => {
      const nextState = editorReducer(snapshot.state, action)
      if (nextState === snapshot.state) return
      if (
        snapshot.lock &&
        (nextState.tracks !== snapshot.state.tracks ||
          nextState.aspect !== snapshot.state.aspect ||
          nextState.progressBar !== snapshot.state.progressBar ||
          nextState.frameRate !== snapshot.state.frameRate ||
          nextState.adBreakMinutes !== snapshot.state.adBreakMinutes ||
          nextState.endScreenBackdrop !== snapshot.state.endScreenBackdrop ||
          nextState.subtitles !== snapshot.state.subtitles)
      ) {
        onLockedEdit()
        return
      }
      update({
        ...snapshot,
        state: nextState,
        durationMs:
          nextState.tracks === snapshot.state.tracks
            ? snapshot.durationMs
            : timelineDurationMs(nextState.tracks),
      })
    },
    setSaveStatus: (saveStatus) => update({ ...snapshot, saveStatus }),
    setLock: (lock) => {
      // A clash outranks a choice, and neither is ever taken back in place.
      if (snapshot.lock === "conflict" || snapshot.lock === lock) return
      update({
        ...snapshot,
        lock,
        saveStatus: lock === "conflict" ? "error" : snapshot.saveStatus,
      })
    },
    refuseIfLocked: () => {
      if (!snapshot.lock) return false
      onLockedEdit()
      return true
    },
    setVideoName: (videoName) => update({ ...snapshot, videoName }),
    refreshMediaShelf: () =>
      update({
        ...snapshot,
        mediaShelfVersion: snapshot.mediaShelfVersion + 1,
      }),
    setPreviewMedia: (previewMedia) => {
      if (previewMedia?.id === snapshot.previewMedia?.id) return
      update({ ...snapshot, previewMedia })
    },
  }
}

type EditorContextValue = {
  store: EditorStore
  dispatch: React.Dispatch<EditorAction>
  clock: PlaybackClock
  /** The project the open video belongs to, which holds its shared pieces. */
  projectId: string
  /** The open video, whose timeline this editor saves. */
  videoId: string
  /** Sends any edit still waiting, so the server reads the timeline as it is. */
  saveNow: () => Promise<void>
  setVideoName: (name: string) => void
}

/** The timeline as the editor holds it now, as it is saved. */
export function timelineOf(store: EditorStore): ProjectTimeline {
  const { tracks, aspect, progressBar, subtitles, frameRate, marks, reviewKept, reviewChoices, adBreakMinutes, endScreenBackdrop } =
    store.getSnapshot().state
  const review = savedReview(marks, reviewKept, reviewChoices)
  return {
    tracks,
    aspect,
    ...(progressBar ? { progressBar } : {}),
    ...(subtitles.length ? { subtitles } : {}),
    ...(frameRate ? { frameRate } : {}),
    ...(review ? { review } : {}),
    ...(adBreakMinutes ? { adBreakMinutes } : {}),
    ...(endScreenBackdrop ? { endScreenBackdrop } : {}),
  }
}

// The provider itself lives in editor-provider.tsx: a file that exports a
// component may export only components, or fast refresh stops working.
export const EditorContext = React.createContext<EditorContextValue | null>(
  null
)

export function useEditorRuntime() {
  const context = React.useContext(EditorContext)
  if (!context) {
    throw new Error("Editor hooks must be used inside EditorProvider")
  }
  return context
}

export function useEditorStoreSelector<T>(
  store: EditorStore,
  selector: (snapshot: EditorStoreSnapshot) => T
) {
  return React.useSyncExternalStore(
    store.subscribe,
    () => selector(store.getSnapshot()),
    () => selector(store.getSnapshot())
  )
}

export function useEditorSelector<T>(selector: (state: EditorState) => T) {
  const { store } = useEditorRuntime()
  return useEditorStoreSelector(store, (snapshot) => selector(snapshot.state))
}

export function useEditorDurationMs() {
  const { store } = useEditorRuntime()
  return useEditorStoreSelector(store, (snapshot) => snapshot.durationMs)
}

export function useEditorSaveStatus() {
  const { store } = useEditorRuntime()
  return useEditorStoreSelector(store, (snapshot) => snapshot.saveStatus)
}

export function useEditorLock() {
  const { store } = useEditorRuntime()
  return useEditorStoreSelector(store, (snapshot) => snapshot.lock)
}

/** The Media panel's file showing in the player, or null for the timeline. */
export function useEditorPreviewMedia() {
  const { store } = useEditorRuntime()
  return useEditorStoreSelector(store, (snapshot) => snapshot.previewMedia)
}

export function useEditorVideoName() {
  const { store } = useEditorRuntime()
  return useEditorStoreSelector(store, (snapshot) => snapshot.videoName)
}
