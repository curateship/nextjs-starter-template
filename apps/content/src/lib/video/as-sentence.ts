/**
 * A reason from the server or a worker, as a sentence of its own: a capital
 * first letter and one full stop. Shown after a lead such as "The steadied
 * copy could not be made.", so a reason that already ends in a full stop
 * never reads "ready.." and one that starts with a capital never follows a
 * colon.
 */
export function asSentence(reason: string): string {
  const words = reason.trim().replace(/[.\s]+$/, "")
  if (!words) return ""
  const sentence = words[0].toUpperCase() + words.slice(1)
  return /[!?]$/.test(sentence) ? sentence : `${sentence}.`
}
