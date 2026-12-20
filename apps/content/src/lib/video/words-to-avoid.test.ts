import { describe, expect, it } from "vitest"

import {
  readWordsToAvoid,
  STARTING_WORDS_TO_AVOID,
  wordFinder,
  wordsFoundInVideo,
  wordsFoundLine,
} from "@/lib/video/words-to-avoid"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"

const find = wordFinder(STARTING_WORDS_TO_AVOID)

describe("the words to avoid", () => {
  it("counts May and March only with a capital, and never inside another word", () => {
    expect(find("The Mayor of San Francisco")).toEqual([])
    expect(find("You may see sea lions")).toEqual([])
    expect(find("Filmed in May, in MAY")).toEqual(["May"])
    expect(find("They march up the hill")).toEqual([])
    expect(find("In March the hills are green")).toEqual(["March"])
  })

  it("takes any other month however it is typed", () => {
    expect(find("filmed in december")).toEqual(["December"])
    expect(find("DECEMBER lights")).toEqual(["December"])
  })

  it("takes both apostrophes as one", () => {
    expect(find("this year's tree")).toEqual(["this year's"])
    expect(find("This year’s tree")).toEqual(["this year's"])
    expect(wordFinder({ words: ["this year’s"], anyYear: false })("this year's tree")).toEqual(["this year’s"])
  })

  it("takes a year standing alone, not digits inside a longer number", () => {
    expect(find("San Francisco 2026 walk")).toEqual(["2026"])
    expect(find("Summer 2031.")).toEqual(["2031"])
    expect(find("12026 steps, 20260 views, 1906 earthquake")).toEqual([])
    expect(wordFinder({ words: ["December"], anyYear: false })("December 2026")).toEqual(["December"])
  })

  it("finds a phrase over two lines", () => {
    expect(find("The new ferry is coming\nsoon")).toEqual(["coming soon"])
  })

  it("names each word once, in the order they come", () => {
    expect(find("2026, December, the biggest ever, 2026")).toEqual(["2026", "December", "biggest ever"])
    expect(wordsFoundLine(["December"])).toBe("Word to avoid: December")
    expect(wordsFoundLine(["December", "2026"])).toBe("Words to avoid: December, 2026")
  })

  it("reads words with marks in them as they are typed", () => {
    expect(wordFinder({ words: ["c++ (new)", "pop-up"], anyYear: false })("A pop-up for c++ (new) fans")).toEqual(["pop-up", "c++ (new)"])
  })

  it("starts with the starting list, and an emptied list stays empty", () => {
    expect(readWordsToAvoid(null)).toEqual(STARTING_WORDS_TO_AVOID)
    const emptied = readWordsToAvoid({ words: [], anyYear: false })
    expect(emptied).toEqual({ words: [], anyYear: false })
    expect(wordFinder(emptied)("December 2026, coming soon")).toEqual([])
  })

  it("names every word in a video and where it is, a name and a text clip made before the list included", () => {
    const tracks = [
      {
        id: "words",
        muted: false,
        clips: [
          { id: "t", kind: "text", name: "Title", text: "Biggest ever tree", startMs: 0, durationMs: 1_000, trimStartMs: 0 },
          { id: "v", kind: "video", name: "December.mp4", startMs: 0, durationMs: 1_000, trimStartMs: 0 },
        ],
      },
    ] as unknown as ProjectTimeline["tracks"]
    expect(
      wordsFoundInVideo(
        { name: "Union Square, December 2026", description: "A quiet walk", subtitles: [{ text: "Ice rink on now" }, { text: "on now" }], tracks },
        STARTING_WORDS_TO_AVOID
      )
    ).toEqual([
      { place: "Name", words: ["December", "2026"] },
      { place: "Subtitles", words: ["on now"] },
      { place: "Text on the picture", words: ["biggest ever"] },
    ])
  })
})
