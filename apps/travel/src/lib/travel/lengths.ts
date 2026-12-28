/** How long an activity is: the lengths offered, and reading one that was typed (Travel features 9, part 35). */

export const LENGTHS: readonly number[] = [30, 60, 90, 120, 180, 240, 300, 360, 480]
const LONGEST = 24 * 60
/** A number typed on its own is hours up to this, and minutes over it. */
const MOST_BARE_HOURS = 12

/**
 * "1h 45m", "1:45", "1.5h", "45m" and "45" as minutes, and "4" as four hours (Tyler, 27 Dec 2026: "set lenght does not
 * work more than 2h"). Null for anything else, and for one over a day long.
 */
export function parseLength(text: string): number | null {
  const typed = text.trim().toLowerCase().replaceAll(",", ".")
  const bare = /^\d+(?:\.\d+)?$/.test(typed) ? Number(typed) : null
  if (bare !== null && bare > 0 && bare <= MOST_BARE_HOURS) return parseLength(`${bare}h`)
  const clock = /^(\d{1,2}):([0-5]\d)$/.exec(typed)
  const words = /^(?:(\d+(?:\.\d+)?)\s*h(?:ours?|rs?|r)?)?\s*(?:(\d+)\s*(?:m(?:in(?:ute)?s?)?)?)?$/.exec(typed)
  const minutes = clock
    ? Number(clock[1]) * 60 + Number(clock[2])
    : typed && words
      ? Math.round(Number(words[1] ?? 0) * 60) + Number(words[2] ?? 0)
      : 0
  return minutes >= 5 && minutes <= LONGEST ? minutes : null
}
