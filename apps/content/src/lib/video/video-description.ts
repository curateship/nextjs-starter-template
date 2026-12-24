import { DESCRIPTION_MAX, type TemplateSection } from "@/lib/social/youtube/options"

/**
 * A video's YouTube description (`workspace/docs/youtube-description.md`):
 * the words typed in the editor's Tools panel, Description,
 * which are the whole description. Timestamps are typed in with Insert.
 */

/** The most a description's words may hold when saved; YouTube's own limit only warns. */
export const VIDEO_DESCRIPTION_STORE_MAX = 20_000

/** How much of what is said Write with AI sends: enough to know the video, not a transcript to rewrite. */
export const DESCRIPTION_SAID_CHARS = 6_000

/**
 * Write with AI pressed on a video with no subtitles and no recording written
 * down. Kept here, not in the server file, because the browser reads it to
 * show the message: an api file that used a server constant outside a
 * handler pulled the database driver into the page ("Buffer is not defined").
 */
export const NOTHING_SAID_MESSAGE =
  "There is nothing to write from yet. Add subtitles, or write down a recording in Tools, under Transcript, then click Write with AI again."

/** "[Hook]": where a template's "AI writes it" section goes until Write with AI fills it. */
function aiSectionLine(name: string) {
  return `[${name.trim()}]`
}

/** How long the description is, against YouTube's 5,000, and whether it is over. */
export function descriptionCount(words: string) {
  const full = words.trim()
  return { characters: full.length, over: full.length > DESCRIPTION_MAX, max: DESCRIPTION_MAX }
}

/** "1,240 of 5,000 characters", and past it what YouTube does: Tools' count, and the Description card's warning. */
export function descriptionCountWords(count: ReturnType<typeof descriptionCount>): string {
  const said = `${count.characters.toLocaleString("en-US")} of ${count.max.toLocaleString("en-US")} characters`
  return count.over ? `${said}. YouTube will refuse it until it is shorter.` : said
}

/**
 * A template laid out as words to type over: fixed words copied in and each
 * "AI writes it" section as "[Its name]", which Write with AI fills.
 */
export function layOutTemplate(sections: TemplateSection[]): string {
  const blocks = sections.map((section) =>
    section.kind === "fixed" ? section.text.trim() : aiSectionLine(section.name)
  )
  return blocks.filter(Boolean).join("\n\n")
}

/** The template's "AI writes it" sections still waiting in the words, as "[Name]" lines. */
export function waitingAiSections(words: string, sections: TemplateSection[]) {
  const rows = new Set(words.split("\n").map((row) => row.trim()))
  return sections.filter((section) => section.kind === "ai" && rows.has(aiSectionLine(section.name)))
}

/** The words with each waiting section's "[Name]" line replaced by what was written for it. */
export function fillAiSections(words: string, written: Array<{ name: string; text: string }>) {
  let rows = words.split("\n")
  for (const part of written) {
    const text = part.text.trim()
    if (!text) continue
    const at = rows.findIndex((row) => row.trim() === aiSectionLine(part.name))
    if (at >= 0) rows = [...rows.slice(0, at), ...text.split("\n"), ...rows.slice(at + 1)]
  }
  return rows.join("\n")
}

/**
 * The time a cursor sits in, such as "1:44" or "1:02:03", in milliseconds, or
 * null when it is not in one. A time is minutes and seconds, or hours,
 * minutes and seconds, standing alone (not part of a longer number).
 */
export function timeUnderCursor(text: string, at: number): number | null {
  for (const found of text.matchAll(/(?<![\d:])(\d{1,2}):([0-5]\d)(?::([0-5]\d))?(?![\d:])/g)) {
    const start = found.index ?? 0
    if (at < start || at > start + found[0].length) continue
    const [first, second, third] = [found[1], found[2], found[3]].map((part) => (part === undefined ? null : Number(part)))
    const seconds = third === null ? first! * 60 + second! : first! * 3600 + second! * 60 + third
    return seconds * 1000
  }
  return null
}
