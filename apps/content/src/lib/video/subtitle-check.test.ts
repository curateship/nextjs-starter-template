import { describe, expect, it } from "vitest"

import { DEFAULT_SUBTITLE_CHECK, subtitleProblems, wrappedLineCount } from "@/lib/video/subtitle-check"
import type { Subtitle } from "@/lib/video/subtitles"
import { STARTING_WORDS_TO_AVOID, type WordsToAvoid } from "@/lib/video/words-to-avoid"

const NO_WORDS: WordsToAvoid = { words: [], anyYear: false }

const line = (id: string, startMs: number, endMs: number, text: string): Subtitle => ({ id, startMs, endMs, text })

describe("the subtitle check", () => {
  it("marks a 60 character line shown for 1 second as too fast, and a high enough speed clears it", () => {
    const sixty = "a".repeat(9).concat(" ").repeat(6).trim().padEnd(60, "b")
    expect(sixty).toHaveLength(60)
    const lines = [line("fast", 0, 1_000, sixty)]
    expect(subtitleProblems(lines, DEFAULT_SUBTITLE_CHECK, NO_WORDS).get("fast")).toContain("Too fast to read: 60 characters in 1 second")
    expect(subtitleProblems(lines, { ...DEFAULT_SUBTITLE_CHECK, charsPerSecond: 60 }, NO_WORDS).has("fast")).toBe(false)
  })

  it("marks a line with no words, one that ends before it starts, and one that runs into the next", () => {
    const problems = subtitleProblems(
      [line("empty", 0, 1_000, " "), line("backwards", 5_000, 4_000, "Back"), line("runs", 1_000, 3_000, "On"), line("next", 2_000, 2_500, "Hi")],
      DEFAULT_SUBTITLE_CHECK, NO_WORDS
    )
    expect(problems.get("empty")).toEqual(["No words"])
    expect(problems.get("backwards")).toContain("Ends before it starts")
    expect(problems.get("runs")).toEqual(["Runs into the next line"])
  })

  it("marks words that need more than two lines of 42 characters", () => {
    const words = "word ".repeat(20).trim()
    expect(wrappedLineCount(words, 42)).toBe(3)
    expect(subtitleProblems([line("long", 0, 10_000, words)], DEFAULT_SUBTITLE_CHECK, NO_WORDS).get("long")).toEqual([
      "Longer than 2 lines of 42 characters",
    ])
    expect(subtitleProblems([line("ok", 0, 10_000, "Short and sweet")], DEFAULT_SUBTITLE_CHECK, NO_WORDS).size).toBe(0)
  })

  it("names the words to avoid in a line", () => {
    const problems = subtitleProblems(
      [line("stale", 0, 10_000, "Filmed in December 2026"), line("fine", 10_000, 20_000, "Look at the bay")],
      DEFAULT_SUBTITLE_CHECK,
      STARTING_WORDS_TO_AVOID
    )
    expect(problems.get("stale")).toEqual(["Words to avoid: December, 2026"])
    expect(problems.has("fine")).toBe(false)
  })
})
