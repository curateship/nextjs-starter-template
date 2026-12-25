import type { AspectRatio, ProjectTimeline } from "./timeline-schema"

/**
 * The "Turn on CC" text (`workspace/docs/social-stickers.md`): subtitles only
 * show for viewers who switch CC on, so one text on the picture tells them
 * to. Tyler, 17 Dec 2026: "Add a text elements on video to tell viewers to
 * turn on captions for discriptions on the screens after the previews". The
 * walking-tour skill laid it by hand on every walk; since 23 Dec 2026 it is
 * a tile in Elements and a line in the Export window (Features/15 Parts 2
 * and 5).
 */

type Track = ProjectTimeline["tracks"][number]
type Clip = Track["clips"][number]

export const TURN_ON_CC_NAME = "Turn on CC"
/** Where the Export window's "Add it" lays it: just after a preview's fade into the video, as the skill does. */
export const TURN_ON_CC_START_MS = 1_500

const TURN_ON_CC_WORDS = "Turn on CC (subtitles) for the stories along the way"
const TURN_ON_CC_DURATION_MS = 5_000

/** The text clip as the walking-tour skill lays it: white Inter 48 with a black outline, top middle, 5 seconds. */
export function newTurnOnCcClip(id: string): Clip {
  return {
    id,
    kind: "text",
    name: TURN_ON_CC_NAME,
    text: TURN_ON_CC_WORDS,
    fontId: "inter",
    fontSize: 48,
    color: "#ffffff",
    strokeColor: "#000000",
    strokeWidth: 4,
    x: 0.5,
    y: 0.12,
    trimStartMs: 0,
    startMs: 0,
    durationMs: TURN_ON_CC_DURATION_MS,
  }
}

/** The video's "Turn on CC" text: a text clip of that name, or one whose words hold it, such as one the skill laid. */
export function findTurnOnCc(tracks: Track[]): Clip | null {
  const wanted = TURN_ON_CC_NAME.toLowerCase()
  for (const track of tracks) {
    for (const clip of track.clips) {
      if (clip.kind !== "text") continue
      if (clip.name.trim().toLowerCase() === wanted || (clip.text ?? "").toLowerCase().includes(wanted)) return clip
    }
  }
  return null
}

/** Wider than it is tall. The text and its rules are for wide videos (Tyler, 23 Dec 2026: "Wide videos only"). */
export function isWide(aspect: AspectRatio) {
  const [across, down] = aspect.split(":").map(Number)
  return across > down
}

/**
 * Whether the Export window says the text is missing: a wide video with at
 * least one subtitle line and no "Turn on CC" text.
 */
export function lacksTurnOnCc({ aspect, subtitles, tracks }: { aspect: AspectRatio; subtitles: readonly unknown[]; tracks: Track[] }) {
  return isWide(aspect) && subtitles.length > 0 && !findTurnOnCc(tracks)
}
