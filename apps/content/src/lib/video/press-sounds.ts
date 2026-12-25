import { BELL_PRESS_MS, SUBSCRIBE_PRESS_MS } from "./social-stickers"
import type { ProjectTimeline } from "./timeline-schema"

type Track = ProjectTimeline["tracks"][number]
type Clip = Track["clips"][number]

/** Less than a frame at 60 frames a second, so a sound nudged by one frame counts as moved. */
const ON_THE_PRESS_MS = 10

/**
 * The click and the ding of the named Subscribe stickers that still sit at
 * the moment the mouse clicks, each with its lane. Those go where their
 * sticker goes (social-stickers.md). A sound moved by hand sits somewhere
 * else, so it is left out, and so is one on a locked lane.
 */
export function soundsOnTheirPress(tracks: Track[], stickerIds: Iterable<string>): { sound: Clip; sticker: Clip; trackId: string }[] {
  const asked = new Set(stickerIds)
  const stickers = new Map(tracks.flatMap((track) => track.clips.filter((clip) => asked.has(clip.id)).map((clip) => [clip.id, clip])))
  return tracks.flatMap((track) =>
    track.locked
      ? []
      : track.clips.flatMap((sound) => {
          const sticker = sound.pressFor ? stickers.get(sound.pressFor) : undefined
          if (!sticker) return []
          const pressMs = sticker.startMs + (sound.bellPress ? BELL_PRESS_MS : SUBSCRIBE_PRESS_MS)
          return Math.abs(sound.startMs - pressMs) < ON_THE_PRESS_MS ? [{ sound, sticker, trackId: track.id }] : []
        })
  )
}
