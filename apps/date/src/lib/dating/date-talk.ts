/**
 * What a message says about when to meet (task "features/10", Parts 2 and 3).
 * The AI may offer the member's free times and confirm a date the member
 * set, and only the member sends those, so Date reads a draft for a day
 * itself and never takes the AI's word that there is none. The times
 * themselves are in `date-slots.ts`.
 */

/** A day of the week, whole or cut short, and the words for a day near today. */
const NAMES_A_DAY =
  /(?<![\p{L}\p{N}])(?:(?:mon|tues|wednes|thurs|fri|satur|sun)days?|mon|tues?|weds?|thurs?|thu|fri|sat|sun|today|tonight|tonite|tomorrow|tmrw?|weekend)(?![\p{L}\p{N}])/iu

/** Whether a message names a day. A word that only looks like one, such as "sat", counts: holding a draft is the safe side. */
export function namesADay(text: string): boolean {
  return NAMES_A_DAY.test(text)
}

/** Why a held draft waits, under it. A draft that offers only a place says so. */
export function heldDraftWords(draft: string): string {
  return `This draft names a ${namesADay(draft) ? "day" : "place"}. It waits for your Send.`
}
