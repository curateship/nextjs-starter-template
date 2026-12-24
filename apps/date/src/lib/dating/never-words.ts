/**
 * Words the AI never uses (task "features/10", Part 8): the lines the member
 * typed under You, looked for in a draft as whole words, whatever their
 * capitals. "haha" on the list does not catch "hahaha".
 */

const LETTER = /[\p{L}\p{N}]/u

/** The first of the never-words a text holds, or null. */
export function neverWordIn(text: string, neverWords: readonly string[]): string | null {
  for (const raw of neverWords) {
    const word = raw.trim()
    if (!word) continue
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")
    // An emoji or a mark on the list has no word edge to look for.
    const before = LETTER.test(word[0]) ? "(?<![\\p{L}\\p{N}])" : ""
    const after = LETTER.test(word[word.length - 1]) ? "(?![\\p{L}\\p{N}])" : ""
    if (new RegExp(`${before}${escaped}${after}`, "iu").test(text)) return word
  }
  return null
}
