import {
  layAudioRepeats,
  MUSIC_NO_ROOM_MESSAGE,
  MUSIC_TOO_SHORT_TO_LOOP_MESSAGE,
  planMusicClips,
  type MusicSource,
} from "./background-music"
import { MIN_FADE_MS } from "./clip-fades"
import type { ProjectTimeline } from "./timeline-schema"
import { MAX_TIMELINE_TRACKS, MAX_TRACK_CLIPS } from "./timeline-schema"
import { MIN_CLIP_MS } from "./timeline-utils"

/**
 * The songs already in a video: listing them, taking them out for Replace the
 * music, and Swap a song (`workspace/docs/background-music.md`).
 */

type Track = ProjectTimeline["tracks"][number]
type Clip = Track["clips"][number]
type NewId = () => string

/** Gaps shorter than one frame at 25 frames a second are rounding, not gaps, as in close-gaps.ts. */
const SMALLEST_GAP_MS = 40

/**
 * A song: a sound whose file is on the Music list, or that sits on a track
 * that ducks under the voice. Clip preview's music is one too. Never an AI
 * voice, a starter sound, an ad, Cover's street sound or a Subscribe
 * sticker's click.
 */
function isSong(clip: Clip, track: Track, musicIds: ReadonlySet<string>) {
  if (clip.kind !== "audio" || !clip.mediaId || track.ads) return false
  if (clip.ad || clip.cover || clip.pressFor || clip.origin) return false
  return clip.preview === "music" || track.duck === true || musicIds.has(clip.mediaId)
}

export type SongInVideo = { mediaId: string; name: string; playsMs: number }

/** Each song in the video once, the first heard first, with how long it plays in all. */
export function songsInVideo(tracks: Track[], musicIds: ReadonlySet<string>): SongInVideo[] {
  const clips = tracks
    .flatMap((track) => track.clips.filter((clip) => isSong(clip, track, musicIds)))
    .sort((a, b) => a.startMs - b.startMs)
  const songs = new Map<string, SongInVideo & { endMs: number }>()
  for (const clip of clips) {
    const endMs = clip.startMs + clip.durationMs
    const song = songs.get(clip.mediaId!)
    if (!song) {
      songs.set(clip.mediaId!, { mediaId: clip.mediaId!, name: clip.name, playsMs: clip.durationMs, endMs })
      continue
    }
    // Two repeats blending into each other are heard once where they overlap.
    song.playsMs += Math.max(0, endMs - Math.max(clip.startMs, song.endMs))
    song.endMs = Math.max(song.endMs, endMs)
  }
  return [...songs.values()].map(({ mediaId, name, playsMs }) => ({ mediaId, name, playsMs }))
}

/** The clips Replace the music takes out: every song but Clip preview's, which its own tool looks after. */
export function songClipIds(tracks: Track[], musicIds: ReadonlySet<string>): string[] {
  return tracks.flatMap((track) =>
    track.clips.filter((clip) => !clip.preview && isSong(clip, track, musicIds)).map((clip) => clip.id)
  )
}

/** The tracks without these clips, and without a track they leave empty. */
export function withoutClips(tracks: Track[], clipIds: Iterable<string>): Track[] {
  const gone = new Set(clipIds)
  return tracks.flatMap((track) => {
    const clips = track.clips.filter((clip) => !gone.has(clip.id))
    if (clips.length === track.clips.length) return [track]
    return clips.length ? [{ ...track, clips }] : []
  })
}

type Piece = { clip: Clip; lane: number }

const endOf = (clip: Clip) => clip.startMs + clip.durationMs

/** Whether the song carries on from `last` into `next`: end to end, or blending across two tracks. */
function carriesOn(last: Piece, next: Piece) {
  const gapMs = next.clip.startMs - endOf(last.clip)
  if (gapMs > SMALLEST_GAP_MS) return false
  if (gapMs >= -SMALLEST_GAP_MS) return true
  const blendMs = Math.max(last.clip.fadeOutMs ?? 0, next.clip.fadeInMs ?? 0)
  return last.lane !== next.lane && -gapMs <= blendMs + SMALLEST_GAP_MS
}

/** The old song's pieces, one list for each unbroken run of it, in time order. */
function stretchesOf(pieces: Piece[]): Piece[][] {
  const stretches: Piece[][] = []
  for (const piece of [...pieces].sort((a, b) => a.clip.startMs - b.clip.startMs || a.lane - b.lane)) {
    const open = stretches.filter((stretch) => carriesOn(stretch.at(-1)!, piece))
    const own = open.find((stretch) => stretch.at(-1)!.lane === piece.lane) ?? open[0]
    if (own) own.push(piece)
    else stretches.push([piece])
  }
  return stretches
}

/** Only the parts of a clip that say how loud it plays, left out where the old piece had none. */
function loudnessOf(piece: Clip): Partial<Clip> {
  return {
    ...(piece.volume !== undefined ? { volume: piece.volume } : {}),
    ...(piece.muted !== undefined ? { muted: piece.muted } : {}),
  }
}

/** A new clip cut wherever the old song's volume changed, each part as loud as the old song was there. */
function asLoudAs(clip: Clip, pieces: Piece[], newId: NewId): Clip[] {
  const { volume: _volume, ...bare } = clip
  const parts: Clip[] = [{ ...bare, ...loudnessOf(pieces[0].clip) }]
  for (const [index, { clip: piece }] of pieces.slice(1).entries()) {
    const part = parts.at(-1)!
    const before = pieces[index].clip
    if ((piece.volume ?? 1) === (before.volume ?? 1) && !piece.muted === !before.muted) continue
    const atMs = piece.startMs - part.startMs
    if (atMs < MIN_CLIP_MS) {
      // The change came before this clip did, so the whole of it plays the new way.
      const { volume: _was, muted: _wasMuted, ...rest } = part
      parts[parts.length - 1] = { ...rest, ...loudnessOf(piece) }
      continue
    }
    if (part.durationMs - atMs < MIN_CLIP_MS) break
    const { fadeOutMs, ...left } = part
    const { fadeInMs: _in, volume: _was, muted: _wasMuted, ...right } = left
    parts[parts.length - 1] = { ...left, durationMs: atMs }
    parts.push({
      ...right,
      ...loudnessOf(piece),
      id: newId(),
      startMs: part.startMs + atMs,
      durationMs: part.durationMs - atMs,
      trimStartMs: part.trimStartMs + atMs,
      ...(fadeOutMs ? { fadeOutMs } : {}),
    })
  }
  return parts
}

/** A fade no longer than the clip it is on, or none when that leaves too little to be one. */
function fadeOn(clip: Clip, fadeMs: number | undefined) {
  const ms = Math.min(fadeMs ?? 0, clip.durationMs)
  return ms >= MIN_FADE_MS ? ms : undefined
}

/**
 * The new song over one stretch of the old one: from its top, cut where the
 * stretch ends or repeated until it does, with the old song's volume, its
 * first fade in and its last fade out. Two lists when the old repeats blended
 * across two tracks and the new song has to repeat too.
 */
function coverStretch(pieces: Piece[], song: SwapSong, newId: NewId): { clips: Clip[]; lane: number }[] {
  const first = pieces[0]
  const last = pieces.reduce((latest, piece) => (endOf(piece.clip) > endOf(latest.clip) ? piece : latest))
  const fromMs = first.clip.startMs
  const toMs = endOf(last.clip)
  const blend = pieces.find((piece, index) => index > 0 && endOf(pieces[index - 1].clip) - piece.clip.startMs > SMALLEST_GAP_MS)
  const lanes =
    blend && song.sourceDurationMs < toMs - fromMs
      ? layAudioRepeats([song], { fromMs, toMs, crossfadeMs: blend.clip.fadeInMs })
      : [planMusicClips(song, toMs - fromMs).map((clip) => ({ ...clip, startMs: clip.startMs + fromMs }))]
  const all = lanes.flat()
  const opening = all.reduce((earliest, clip) => (clip.startMs < earliest.startMs ? clip : earliest))
  const closing = all.reduce((latest, clip) => (endOf(clip) > endOf(latest) ? clip : latest))
  opening.fadeInMs = fadeOn(opening, first.clip.fadeInMs)
  // With no fade of its own the old song just stopped, and a new one cut there keeps the fade it was cut with.
  if (last.clip.fadeOutMs) closing.fadeOutMs = fadeOn(closing, last.clip.fadeOutMs)
  const otherLane = pieces.find((piece) => piece.lane !== first.lane)?.lane ?? first.lane
  const levelled = pieces.some((piece) => piece.clip.levelDb !== undefined) && song.levelDb !== undefined
  return lanes
    .map((clips, index) => ({
      lane: index === 0 ? first.lane : otherLane,
      clips: clips.flatMap((clip) =>
        asLoudAs({ ...clip, id: newId(), ...(levelled ? { levelDb: song.levelDb } : {}) }, pieces, newId)
      ),
    }))
    .filter(({ clips }) => clips.length)
}

/** Clip preview's music with another song in it, at the same place and as long as it was. */
function previewSwapped(clip: Clip, song: SwapSong): Clip {
  const { trimStartMs: _trim, speed: _speed, levelDb: _level, loop: _loop, ...kept } = clip
  return {
    ...kept,
    name: song.name,
    mediaId: song.mediaId,
    url: song.url,
    sourceDurationMs: song.sourceDurationMs,
    trimStartMs: 0,
    ...(clip.levelDb !== undefined && song.levelDb !== undefined ? { levelDb: song.levelDb } : {}),
    ...(song.sourceDurationMs < clip.durationMs ? { loop: true } : {}),
  }
}

/** The song to swap in. `levelDb` is its own even loudness, used where the old song had one (clip-level.ts). */
export type SwapSong = MusicSource & { levelDb?: number }

/**
 * Swap a song: `fromMediaId` changed for another song everywhere in the video.
 * Each unbroken stretch of the old song is covered by the new one from its top
 * (Tyler, 26 Dec 2026: "Cover the same stretch"). The new clips go on the old
 * ones' tracks, so in Music one after another the songs either side still
 * blend into it.
 */
export function swapSong(
  tracks: Track[],
  fromMediaId: string,
  song: SwapSong,
  musicIds: ReadonlySet<string>,
  newId: NewId
): Track[] | { refusal: string } {
  const pieces: Piece[] = []
  let next = tracks.map((track, lane) => ({
    ...track,
    clips: track.clips.flatMap((clip): Clip[] => {
      if (clip.mediaId !== fromMediaId || !isSong(clip, track, musicIds)) return [clip]
      if (clip.preview) return [previewSwapped(clip, song)]
      pieces.push({ clip, lane })
      return []
    }),
  }))
  for (const stretch of stretchesOf(pieces)) {
    for (const { clips, lane } of coverStretch(stretch, song, newId)) {
      const clash = next[lane].clips.some((other) =>
        clips.some((clip) => clip.startMs < endOf(other) && other.startMs < endOf(clip))
      )
      if (clash) {
        // Something else sits where a repeat goes, so the song gets a track of its own, set as its old one was.
        const { muted, duck } = tracks[lane]
        next = [...next, { id: newId(), muted, ...(duck ? { duck } : {}), clips }]
      } else {
        next = next.map((track, index) => (index === lane ? { ...track, clips: [...track.clips, ...clips] } : track))
      }
    }
  }
  if (next.length > MAX_TIMELINE_TRACKS) return { refusal: MUSIC_NO_ROOM_MESSAGE }
  if (next.some((track) => track.clips.length > MAX_TRACK_CLIPS)) return { refusal: MUSIC_TOO_SHORT_TO_LOOP_MESSAGE }
  return next.map((track, lane) =>
    track.clips.every((clip, index) => clip === tracks[lane]?.clips[index]) && track.clips.length === tracks[lane]?.clips.length
      ? tracks[lane]
      : { ...track, clips: [...track.clips].sort((a, b) => a.startMs - b.startMs) }
  )
}
