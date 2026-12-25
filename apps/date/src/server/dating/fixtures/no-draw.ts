/**
 * Stands in for `draw.ts` in a test that is not about it: the schedule starts
 * at the first minute of its hours, and a break ends before it begins, so
 * there is none.
 */
export function draw(words: string): number {
  return words.includes("break length") ? -10 : 0
}
