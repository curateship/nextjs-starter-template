import type { UsedName } from "@/lib/newsletters/block-types"

/**
 * Finds names and banned words inside a newsletter's text (task newsletters/01,
 * Parts 42 and 43). Whole words only, in any capitals: "delve" is found in
 * "Delve in" and not in "delved". One place, so the email's links, the marks in
 * the editor and the lists under To check always find the same words.
 */

/** A stretch of text, and what it is. */
type WordPiece = {
  text: string
  /** Its page, when it is a name the site knows. */
  href?: string
  /** A name that matches nothing on the site and nobody has said is fine. */
  unknown?: boolean
  banned?: boolean
}

type Span = { start: number; end: number }

/** Straight and curly quotes are one letter here, because the AI writes both. */
const pattern = (words: string) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])${words
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      .replace(/['‘’]/g, "['‘’]")
      .replace(/\s+/g, "\\s+")}(?![\\p{L}\\p{N}])`,
    "giu"
  )

/** Where these words are in the text, whole and in any capitals. */
export function findWords(text: string, words: string): Span[] {
  if (!words.trim()) return []
  return [...text.matchAll(pattern(words))].map((match) => ({ start: match.index, end: match.index + match[0].length }))
}

const overlaps = (span: Span, taken: Span[]) => taken.some((each) => span.start < each.end && each.start < span.end)

/**
 * The banned words in a text, each once, as they are on the list. One inside a
 * record's real name is let through: "Vibrant Yoga" is what the place is called.
 */
export function bannedIn(text: string, banned: readonly string[], realNames: readonly string[]): string[] {
  const names = realNames.flatMap((name) => findWords(text, name))
  return banned.filter((word) => findWords(text, word).some((span) => !overlaps(span, names)))
}

/** Whether a word starts with a vowel's sound: "evening" and "hour", not "university" or "one". */
const VOWEL_SOUND = /^(?:hour|honest|hono|heir|(?!one\b|once\b|eu|uni|us[aei]|ut[ei])[aeiou])/i

/** "a vibrant evening" without its word reads "an evening". */
const withArticle = (before: string, after: string) =>
  before.replace(/(^|\s)(a)n?(\s+)$/i, (_, space: string, a: string, gap: string) => `${space}${a}${VOWEL_SOUND.test(after.trimStart()) ? "n" : ""}${gap}`)

/** The text without a word, tidied where it was. */
export function withoutWords(text: string, words: string, realNames: readonly string[] = []): string {
  const names = realNames.flatMap((name) => findWords(text, name))
  let out = ""
  let at = 0
  for (const span of findWords(text, words)) {
    if (overlaps(span, names)) continue
    out = withArticle(out + text.slice(at, span.start), text.slice(span.end))
    at = span.end
  }
  out += text.slice(at)
  const tidy = out.replace(/[ \t]{2,}/g, " ").replace(/ +([.,;:!?])/g, "$1").trim()
  // A sentence that lost its first word starts with a capital again.
  return /^\p{Ll}/u.test(tidy) && /^\p{Lu}/u.test(text.trim()) ? tidy.charAt(0).toUpperCase() + tidy.slice(1) : tidy
}

/**
 * A text cut into pieces: each known name links once, where it is first said;
 * each name nobody knows is marked wherever it is; and each banned word is
 * marked. The longest name wins, so "The Rex Hotel" is never linked as "The Rex".
 */
export function wordPieces(
  text: string,
  names: readonly UsedName[],
  marks: { banned: readonly string[]; realNames: readonly string[] } = { banned: [], realNames: [] }
): WordPiece[] {
  const found: (Span & Omit<WordPiece, "text">)[] = []
  for (const each of [...names].sort((a, b) => b.name.length - a.name.length)) {
    const spans = findWords(text, each.name).filter((span) => !overlaps(span, found))
    if (each.href) {
      if (spans[0]) found.push({ ...spans[0], href: each.href })
    } else if (!each.ok) {
      found.push(...spans.map((span) => ({ ...span, unknown: true })))
    }
  }
  const real = marks.realNames.flatMap((name) => findWords(text, name))
  for (const word of marks.banned) {
    for (const span of findWords(text, word)) {
      if (!overlaps(span, real) && !overlaps(span, found)) found.push({ ...span, banned: true })
    }
  }
  const pieces: WordPiece[] = []
  let at = 0
  for (const { start, end, ...what } of found.sort((a, b) => a.start - b.start)) {
    if (start > at) pieces.push({ text: text.slice(at, start) })
    pieces.push({ text: text.slice(start, end), ...what })
    at = end
  }
  if (at < text.length) pieces.push({ text: text.slice(at) })
  return pieces
}
