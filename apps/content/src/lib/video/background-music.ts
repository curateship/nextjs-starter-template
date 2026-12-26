import { MAX_FADE_MS, MIN_FADE_MS } from "./clip-fades"
import type { ProjectTimeline } from "./timeline-schema"
import { MAX_TIMELINE_TRACKS, MAX_TRACK_CLIPS } from "./timeline-schema"
import { editorId } from "./timeline-utils"

/**
 * Laying a music track under a whole project.
 *
 * The music goes on a lane of its own at the bottom, with "duck under voice"
 * already on, and runs exactly as long as everything else. A track shorter
 * than the project plays again from the top until the project is covered. A
 * track that runs past the end is cut there and faded out, so the music never
 * stops mid-note.
 *
 * All of it is worked out here as plain clips, so the preview, the export and
 * undo treat the result like any clips somebody laid down by hand.
 */

type Track = ProjectTimeline["tracks"][number]
type Clip = Track["clips"][number]

/** How long the music takes to fade away when it is cut short. */
export const MUSIC_FADE_OUT_MS = 2_000

/**
 * A piece left over at the end that is shorter than this is dropped rather
 * than played. Two seconds of the opening bars, faded out as they start, sound
 * like a mistake; the copy before it ending on its own final note does not.
 */
export const MUSIC_SHORTEST_TAIL_MS = 2_000

/**
 * How loud music starts, as a share of the file's own level. Finished music is
 * mastered far louder than somebody talking: a sample track measured -12 LUFS
 * against -20 for a voiceover. A quarter is 12 dB down, which puts the music a
 * little under the voice between sentences and, with the duck, 10 to 13 dB
 * under it while somebody talks, measured on a test export. The Volume slider changes it per clip.
 */
export const MUSIC_START_VOLUME = 0.25

export const MUSIC_TOO_SHORT_TO_LOOP_MESSAGE =
  "This track is too short to repeat under a video this long."
export const MUSIC_PICK_TWO_MESSAGE = "Tick two or more songs."
export const MUSIC_UNREADABLE_MESSAGE =
  "The length of this track could not be read."
export const MUSIC_NO_ROOM_MESSAGE =
  "The timeline already has as many tracks as it can hold."

export type MusicSource = {
  mediaId: string
  name: string
  url: string
  sourceDurationMs: number
}

/**
 * The clips that cover `projectMs` with one music file, back to back from the
 * start. An empty project has no length to cover, so the track is laid once at
 * its own length.
 */
export function planMusicClips(
  source: MusicSource,
  projectMs: number
): Clip[] {
  const trackMs = source.sourceDurationMs
  if (!(trackMs > 0)) return []
  const clip = (startMs: number, durationMs: number): Clip => ({
    id: editorId(),
    kind: "audio",
    name: source.name,
    mediaId: source.mediaId,
    url: source.url,
    sourceDurationMs: trackMs,
    trimStartMs: 0,
    startMs,
    durationMs,
    volume: MUSIC_START_VOLUME,
  })
  const fadedAtEnd = (piece: Clip): Clip => ({
    ...piece,
    fadeOutMs: Math.min(MUSIC_FADE_OUT_MS, piece.durationMs),
  })

  if (projectMs <= 0 || trackMs === projectMs) return [clip(0, trackMs)]
  if (trackMs > projectMs) return [fadedAtEnd(clip(0, projectMs))]

  const clips: Clip[] = []
  let startMs = 0
  // Past a lane's limit the answer is already a refusal, so there is no point
  // making the rest: a one-millisecond file under ten minutes would be 600,000.
  while (projectMs - startMs >= trackMs && clips.length <= MAX_TRACK_CLIPS) {
    clips.push(clip(startMs, trackMs))
    startMs += trackMs
  }
  const tailMs = projectMs - startMs
  if (tailMs >= MUSIC_SHORTEST_TAIL_MS) {
    clips.push(fadedAtEnd(clip(startMs, tailMs)))
  }
  return clips
}

/** How long two repeats of a track, or two songs one after another, overlap and blend. */
export const MUSIC_BLEND_MS = 3_000

/**
 * How long one song overlaps the next: never more than a third of the shorter
 * of the two, so each is mostly heard whole. A file too short for the shortest
 * fade cuts to the next instead.
 */
function blendBetween(song: MusicSource, next: MusicSource, wantedMs: number) {
  const thirdMs = Math.floor(Math.min(song.sourceDurationMs, next.sourceDurationMs) / 3)
  if (thirdMs < MIN_FADE_MS) return 0
  return Math.max(MIN_FADE_MS, Math.min(wantedMs, MAX_FADE_MS, thirdMs))
}

/**
 * The clips that cover `fromMs` to `toMs` with these songs in this order,
 * starting again from the first when they run out, each fading into the next
 * instead of cutting. One song on its own is Blend the repeats, several are
 * Music one after another (background-music.md). The clips alternate between
 * two lanes, each starting before the one before it ends, so one fades out
 * while the next fades in over the same stretch. Sound has no transitions of
 * its own (clip-transitions.ts), so the blend is two fades on two lanes; the
 * preview and the export already play both. The first clip starts at full, and
 * the last fades out over `MUSIC_FADE_OUT_MS` where it is cut. Returns the two
 * lanes' clips, the second empty when one clip covers it all.
 */
export function layAudioRepeats(
  songs: MusicSource[],
  options: { fromMs: number; toMs: number; crossfadeMs?: number; volume?: number }
): [Clip[], Clip[]] {
  if (!songs.length || songs.some((song) => !(song.sourceDurationMs > 0)) || !(options.toMs > options.fromMs)) {
    return [[], []]
  }
  const lanes: [Clip[], Clip[]] = [[], []]
  let startMs = options.fromMs
  let blendInMs = 0
  for (let index = 0; startMs < options.toMs && index <= 2 * MAX_TRACK_CLIPS; index += 1) {
    const song = songs[index % songs.length]
    const blendOutMs = blendBetween(song, songs[(index + 1) % songs.length], options.crossfadeMs ?? MUSIC_BLEND_MS)
    const durationMs = Math.min(song.sourceDurationMs, options.toMs - startMs)
    const last = startMs + durationMs >= options.toMs
    // A short leftover past the last full copy is dropped, as planMusicClips does.
    const cutShort = durationMs < song.sourceDurationMs
    if (last && cutShort && index > 0 && durationMs < MUSIC_SHORTEST_TAIL_MS + blendInMs) {
      const previous = lanes[(index - 1) % 2].at(-1)!
      // The clip before it then runs on to the end and fades there.
      const runsTo = Math.min(previous.startMs + previous.sourceDurationMs!, options.toMs)
      previous.durationMs = runsTo - previous.startMs
      previous.fadeOutMs = Math.min(MUSIC_FADE_OUT_MS, previous.durationMs)
      break
    }
    const fadeOutMs = last ? Math.min(MUSIC_FADE_OUT_MS, durationMs) : blendOutMs
    lanes[index % 2].push({
      id: editorId(),
      kind: "audio",
      name: song.name,
      mediaId: song.mediaId,
      url: song.url,
      sourceDurationMs: song.sourceDurationMs,
      trimStartMs: 0,
      startMs,
      durationMs,
      volume: options.volume ?? MUSIC_START_VOLUME,
      ...(blendInMs ? { fadeInMs: blendInMs } : {}),
      ...(fadeOutMs ? { fadeOutMs } : {}),
    })
    if (last) break
    startMs += song.sourceDurationMs - blendOutMs
    blendInMs = blendOutMs
  }
  return lanes
}

/**
 * Music one after another: the songs in the order they were ticked, under the
 * whole video. An empty video has no length to cover, so each plays once.
 */
export function laySongList(songs: MusicSource[], projectMs: number): [Clip[], Clip[]] {
  const onceThroughMs = songs.reduce(
    (total, song, index) =>
      total + song.sourceDurationMs - (index > 0 ? blendBetween(songs[index - 1], song, MUSIC_BLEND_MS) : 0),
    0
  )
  return layAudioRepeats(songs, { fromMs: 0, toMs: projectMs > 0 ? projectMs : onceThroughMs })
}

/**
 * Why music cannot be laid down, or null when it can. Asked before the edit,
 * so the person hears the reason instead of the click doing nothing. `blended`
 * is the second lane of a blend: both lanes go in or neither does, because one
 * alone would lose every other song.
 */
export function musicRefusal(tracks: Track[], clips: Clip[], blended: Clip[] = []): string | null {
  if (!clips.length) return MUSIC_UNREADABLE_MESSAGE
  if (tracks.length + (blended.length ? 2 : 1) > MAX_TIMELINE_TRACKS) return MUSIC_NO_ROOM_MESSAGE
  if (Math.max(clips.length, blended.length) > MAX_TRACK_CLIPS) return MUSIC_TOO_SHORT_TO_LOOP_MESSAGE
  return null
}

/** The music shelf's own messages, which the browser may show as they are. */
export const MUSIC_NOT_SOUND_MESSAGE = "Only sound files can go on the music shelf."
export const MUSIC_FILE_NOT_FOUND_MESSAGE = "That sound file no longer exists."
