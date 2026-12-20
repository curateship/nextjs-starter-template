import { z } from "zod"

import { sortSubtitles, type Subtitle } from "./subtitles"
import { wordFinder, wordsFoundLine, type WordsToAvoid } from "./words-to-avoid"

/**
 * The subtitle check (`workspace/docs/subtitles.md`, Part 10): marks a line a
 * viewer cannot read before it reaches YouTube. It only warns; a download
 * never waits for it.
 *
 * The three numbers are settings on Settings → Subtitles. The starting ones
 * are the planning session's, not Tyler's: 42 characters a line and 2 lines
 * are what most subtitle guides ask for, and 20 characters a second is a
 * comfortable reading speed.
 */

export const subtitleCheckSchema = z
  .object({
    charsPerLine: z.number().int().min(10).max(200),
    linesPerSubtitle: z.number().int().min(1).max(5),
    charsPerSecond: z.number().min(5).max(100),
  })
  .strict()

export type SubtitleCheck = z.infer<typeof subtitleCheckSchema>

export const DEFAULT_SUBTITLE_CHECK: SubtitleCheck = {
  charsPerLine: 42,
  linesPerSubtitle: 2,
  charsPerSecond: 20,
}

/** The saved numbers, each one the starting number when it is missing or out of range. */
export function readSubtitleCheck(value: unknown): SubtitleCheck {
  const saved = value && typeof value === "object" ? (value as Record<string, unknown>) : {}
  const check = { ...DEFAULT_SUBTITLE_CHECK }
  for (const key of Object.keys(DEFAULT_SUBTITLE_CHECK) as (keyof SubtitleCheck)[]) {
    const read = subtitleCheckSchema.shape[key].safeParse(saved[key])
    if (read.success) check[key] = read.data
  }
  return check
}

/** How many lines the words take on screen, wrapped at spaces. A single word longer than a line takes a line of its own. */
export function wrappedLineCount(text: string, charsPerLine: number) {
  let count = 0
  for (const part of text.split("\n")) {
    const words = part.trim().split(/\s+/).filter(Boolean)
    if (!words.length) continue
    let used = 0
    count += 1
    for (const word of words) {
      if (used === 0) used = word.length
      else if (used + 1 + word.length <= charsPerLine) used += 1 + word.length
      else {
        count += 1
        used = word.length
      }
    }
  }
  return count
}

/**
 * Each line that needs a look, by its id, with what is wrong in a few words:
 * the check's three numbers, and the words to avoid (words-to-avoid.ts).
 */
export function subtitleProblems(lines: Subtitle[], check: SubtitleCheck, avoid: WordsToAvoid): Map<string, string[]> {
  const findWords = wordFinder(avoid)
  const sorted = sortSubtitles(lines)
  const problems = new Map<string, string[]>()
  sorted.forEach((line, index) => {
    const found: string[] = []
    const text = line.text.trim()
    const lengthMs = line.endMs - line.startMs
    if (!text) found.push("No words")
    if (lengthMs <= 0) found.push("Ends before it starts")
    const next = sorted[index + 1]
    if (next && next.startMs < line.endMs) found.push("Runs into the next line")
    if (text && wrappedLineCount(text, check.charsPerLine) > check.linesPerSubtitle) {
      found.push(`Longer than ${check.linesPerSubtitle} ${check.linesPerSubtitle === 1 ? "line" : "lines"} of ${check.charsPerLine} characters`)
    }
    const characters = text.replace(/\s+/g, " ").length
    if (text && lengthMs > 0 && (characters * 1000) / lengthMs > check.charsPerSecond) {
      found.push(`Too fast to read: ${characters} characters in ${formatSeconds(lengthMs)}`)
    }
    const words = findWords(text)
    if (words.length) found.push(wordsFoundLine(words))
    if (found.length) problems.set(line.id, found)
  })
  return problems
}

function formatSeconds(ms: number) {
  const seconds = Math.round(ms / 100) / 10
  return `${seconds} ${seconds === 1 ? "second" : "seconds"}`
}
