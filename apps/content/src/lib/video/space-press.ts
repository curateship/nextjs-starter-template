/**
 * A press that deletes a video's files after a day's wait, as `video_space_frees`
 * keeps it. Archived (`workspace/docs/archived-videos.md`) is the one that runs.
 * Free up space's rows, from before it was removed on 19 Dec 2026
 * (`workspace/docs/free-up-space.md`), are kept beside them.
 */

/** "preparing" is only on Free up space's old rows. */
export type SpacePressStatus = "preparing" | "waiting" | "deleting" | "done" | "undone" | "failed"

/** What the window showed when it was pressed. An old Free up space row holds more. */
export type SpacePressPlan = {
  videoId: string
  name: string
  /** The video files, and why each one that stays does. */
  originals: { mediaId: string; name: string; sizeBytes: number; skipped: string | null }[]
}

/** Something kept on the way, with why, for the bell's receipt. */
export type SpacePressKept = { name: string; reason: string }

/** "tomorrow at 3:40 PM" in the presser's own time zone, for the bell and the panel. */
export function pressWhenText(deleteAfter: Date, timeZone: string, nowAt: Date = new Date()) {
  const zone = validTimeZone(timeZone)
  const day = (at: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at)
  const time = new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(deleteAfter)
  if (day(deleteAfter) === day(nowAt)) return `today at ${time}`
  if (day(deleteAfter) === day(new Date(nowAt.getTime() + 24 * 60 * 60_000))) return `tomorrow at ${time}`
  const date = new Intl.DateTimeFormat("en-US", { timeZone: zone, month: "short", day: "numeric" }).format(deleteAfter)
  return `${date} at ${time}`
}

/** A time zone Intl knows, or UTC. */
export function validTimeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone })
    return timeZone
  } catch {
    return "UTC"
  }
}
