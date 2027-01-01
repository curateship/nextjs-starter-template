import { z } from "zod"

import { scriptBannedWordsSchema } from "@/lib/video/script-check"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"

/**
 * Words to avoid (`workspace/docs/words-to-avoid.md`): one list of words
 * marked wherever they turn up in a video's subtitles, description, name and
 * text clips. Tyler, 18 Dec 2026: "Remove any mentions of when (date) the
 * video was filmed from captions to discriptions". It only marks; an export
 * or a post never waits for it.
 *
 * Not the Banned words of the ⋮ of Projects, under Scripts, which are for a script an AI
 * voice reads out (`script-check.ts`).
 */

export const wordsToAvoidSchema = z
  .object({
    words: scriptBannedWordsSchema,
    /** Every year from 2000 to 2099, so the list needs no new year each January. */
    anyYear: z.boolean(),
  })
  .strict()

export type WordsToAvoid = z.infer<typeof wordsToAvoidSchema>

/** "Dates and stale words" (Tyler, 19 Dec 2026), until a list is saved. Once one is, it replaces these entirely. */
export const STARTING_WORDS_TO_AVOID: WordsToAvoid = {
  words: [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
    "coming soon",
    "on now",
    "this year's",
    "biggest ever",
  ],
  anyYear: true,
}

/** The saved list, an emptied one included, or the starting one when none was ever saved. */
export function readWordsToAvoid(value: unknown): WordsToAvoid {
  const parsed = wordsToAvoidSchema.safeParse(value)
  return parsed.success ? parsed.data : STARTING_WORDS_TO_AVOID
}

/** Ordinary words too ("you may", "a march"), so as months they count only with a capital. */
const CAPITAL_ONLY = new Set(["may", "march"])
const ANY_YEAR = "20\\d\\d"

/** One spelling for a word however it was typed: straight apostrophes, single spaces, no capitals. */
function plain(text: string) {
  return text.replace(/[‘’]/g, "'").replace(/\s+/g, " ").toLowerCase()
}

/**
 * Gives back a search for the words on the list, made once for a list and
 * used on every line of it. The search answers with the words found, each
 * once, in the order they come, spelled as the list spells them. Whole words
 * only, so "Mayor" is not "May" and 12026 is not a year.
 */
export function wordFinder({ words, anyYear }: WordsToAvoid): (text: string) => string[] {
  const spelled = new Map(words.map((word) => [plain(word), word]))
  // The longest first, so a phrase is found before a word it starts with.
  const choices = [...spelled.keys()]
    .sort((a, b) => b.length - a.length)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll(" ", "\\s+"))
  if (anyYear) choices.push(ANY_YEAR)
  if (!choices.length) return () => []
  const search = new RegExp(`(?<![\\p{L}\\p{N}])(?:${choices.join("|")})(?![\\p{L}\\p{N}])`, "giu")
  return (text) => {
    const found = new Set<string>()
    for (const [match] of text.replace(/[‘’]/g, "'").matchAll(search)) {
      const word = plain(match)
      if (CAPITAL_ONLY.has(word) && match[0] === match[0].toLowerCase()) continue
      found.add(spelled.get(word) ?? match)
    }
    return [...found]
  }
}

/** "Word to avoid: December", or "Words to avoid: December, 2026". */
export function wordsFoundLine(found: string[]) {
  return `${found.length === 1 ? "Word" : "Words"} to avoid: ${found.join(", ")}`
}

/** Where in a video words to avoid were found, for the Export window. */
export type WordsFoundPlace = { place: "Name" | "Description" | "Subtitles" | "Text on the video"; words: string[] }

/** Every word on the list this video still has, place by place. A place with none is left out. */
export function wordsFoundInVideo(
  video: { name: string; description: string; subtitles: { text: string }[]; tracks: ProjectTimeline["tracks"] },
  list: WordsToAvoid
): WordsFoundPlace[] {
  const find = wordFinder(list)
  const inEach = (texts: string[]) => [...new Set(texts.flatMap(find))]
  const places: WordsFoundPlace[] = [
    { place: "Name", words: find(video.name) },
    { place: "Description", words: find(video.description) },
    { place: "Subtitles", words: inEach(video.subtitles.map((line) => line.text)) },
    {
      place: "Text on the video",
      words: inEach(video.tracks.flatMap((track) => track.clips.flatMap((clip) => (clip.kind === "text" && clip.text ? [clip.text] : [])))),
    },
  ]
  return places.filter(({ words }) => words.length > 0)
}
