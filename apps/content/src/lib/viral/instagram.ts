/**
 * What IG Research knows about Instagram (`workspace/docs/ig-research.md`;
 * Tyler, 30 Nov 2026: "This feature now focus on instagram only"). The
 * browser and the server both read these rules, so a keyword typed in the
 * New project window and one added later are cleaned the same way.
 */

/** `home` is a Content project's own row; `research` an IG Research project of the tool's own. */
export type ViralProjectKind = "home" | "research"

/** A find is a reel or a carousel. Single photos are skipped. */
export const FIND_KINDS = ["reel", "carousel"] as const
export type FindKind = (typeof FIND_KINDS)[number]
export const FIND_KIND_LABELS: Record<FindKind, string> = { reel: "Reels", carousel: "Carousels" }

/**
 * One box takes all three (Tyler, 30 Nov 2026: "In the keyword box"): a plain
 * word uses Instagram's keyword search, "#word" reads the hashtag's top posts,
 * and "@handle" watches a creator.
 */
export type KeywordKind = "word" | "hashtag" | "creator"
export const KEYWORD_KIND_LABELS: Record<KeywordKind, string> = { word: "Word", hashtag: "Hashtag", creator: "Creator" }

/** The most a keyword may be: Instagram's handles stop at 30 letters, its hashtags well before 100. */
const KEYWORD_MAX = 100
const HANDLE = /^@[A-Za-z0-9._]{1,30}$/
const HASHTAG = /^#[\p{L}\p{N}_]{1,99}$/u

export function keywordKind(keyword: string): KeywordKind {
  if (keyword.startsWith("#")) return "hashtag"
  if (keyword.startsWith("@")) return "creator"
  return "word"
}

/** The value Instagram is asked for: the word, the hashtag without "#", the handle without "@". */
export function keywordValue(keyword: string): string {
  return keywordKind(keyword) === "word" ? keyword : keyword.slice(1)
}

/**
 * A typed keyword as it is kept, or a sentence saying why it can't be:
 * spaces squeezed, a hashtag or a handle in lower case, so "#MealPrep" and
 * "#mealprep" are one hashtag.
 */
export function cleanKeyword(typed: string): { keyword: string } | { refused: string } {
  const squeezed = typed.trim().replace(/\s+/g, " ")
  if (!squeezed) return { refused: "Type a keyword, a #hashtag or an @handle." }
  if (squeezed.length > KEYWORD_MAX) return { refused: `A keyword can be at most ${KEYWORD_MAX} letters.` }
  if (squeezed.startsWith("#")) {
    const tag = squeezed.toLowerCase()
    if (!HASHTAG.test(tag)) return { refused: `"${squeezed}" is not a hashtag. A hashtag is letters, numbers and _ after #, with no spaces.` }
    return { keyword: tag }
  }
  if (squeezed.startsWith("@")) {
    const handle = squeezed.toLowerCase()
    if (!HANDLE.test(handle)) return { refused: `"${squeezed}" is not an Instagram handle. A handle is up to 30 letters, numbers, . and _ after @.` }
    return { keyword: handle }
  }
  return { keyword: squeezed }
}

/**
 * Several keywords typed at once, one a line or split by commas, each
 * cleaned, the same one twice kept once. Refusals come back with the line.
 */
export function splitKeywords(typed: string): { keywords: string[]; refused: string[] } {
  const keywords: string[] = []
  const refused: string[] = []
  const seen = new Set<string>()
  for (const part of typed.split(/[\n,]/)) {
    if (!part.trim()) continue
    const cleaned = cleanKeyword(part)
    if ("refused" in cleaned) {
      refused.push(cleaned.refused)
      continue
    }
    const key = cleaned.keyword.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    keywords.push(cleaned.keyword)
  }
  return { keywords, refused }
}

/** How many posts one read may put in front of a reading account at most. */
export const KEYWORD_READ_POSTS = 30
export const CREATOR_READ_POSTS = 12
/** A reel's comments read on a press (Tyler: "On a press"). */
export const COMMENTS_READ = 20
/** The daily re-check leaves this many of the day's posts for searches somebody presses. */
export const RECHECK_RESERVE = 60

/** The posts a reading account may see in a day (Tyler, 30 Nov 2026: "200 a day"). */
export const IG_POSTS_PER_DAY = { start: 200, min: 20, max: 2000 } as const

/** A find's address on Instagram, from its shortcode. */
export function instagramPostUrl(code: string, kind: FindKind): string {
  return `https://www.instagram.com/${kind === "reel" ? "reel" : "p"}/${encodeURIComponent(code)}/`
}

/** A caption's first line, as a find's title. */
export function captionTitle(caption: string): string {
  const line = caption.split("\n").find((one) => one.trim()) ?? ""
  return line.trim().slice(0, 300)
}

/** The hashtags a caption uses, lower case, each once. */
function captionHashtags(caption: string): string[] {
  const found = caption.toLowerCase().match(/#[\p{L}\p{N}_]+/gu) ?? []
  return [...new Set(found)]
}

/** A project needs this many finds before its winning hashtags are named, as the tally's title words do. */
export const HASHTAGS_MIN_FINDS = 8

export type WinningHashtag = { tag: string; inBest: number; best: number }

/**
 * The hashtags in the captions of the best finds, the top quarter by plays,
 * that the rest use less (Part 11). A hashtag must be in at least two of the
 * best captions. Finds whose plays Instagram hides are left out. Empty with
 * too few finds. The same sum as the tally's title words that win.
 */
export function hashtagsThatWin(finds: readonly { caption: string; views: number | null }[], howMany = 10): WinningHashtag[] {
  const counted = finds
    .filter((find): find is { caption: string; views: number } => find.views !== null)
    .sort((a, b) => b.views - a.views)
  if (counted.length < HASHTAGS_MIN_FINDS) return []
  const bestCount = Math.max(2, Math.round(counted.length / 4))
  const best = counted.slice(0, bestCount)
  const rest = counted.slice(bestCount)
  const countIn = (list: typeof counted) => {
    const counts = new Map<string, number>()
    for (const find of list) for (const tag of captionHashtags(find.caption)) counts.set(tag, (counts.get(tag) ?? 0) + 1)
    return counts
  }
  const inBest = countIn(best)
  const inRest = countIn(rest)
  return [...inBest.entries()]
    .filter(([, count]) => count >= 2)
    .map(([tag, count]) => ({ tag, count, lift: count / best.length - (inRest.get(tag) ?? 0) / Math.max(1, rest.length) }))
    .filter((entry) => entry.lift > 0)
    .sort((a, b) => b.lift - a.lift || b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, howMany)
    .map((entry) => ({ tag: entry.tag, inBest: entry.count, best: best.length }))
}

export type FindSound = {
  soundId: string | null
  soundName: string | null
  soundArtist: string | null
  soundOriginal: boolean
  channelName: string
  views: number | null
}

export type SoundRow = {
  /** The sound's Instagram id, or `original:<creator>` for a creator's own audio with no id. */
  id: string
  name: string
  artist: string
  original: boolean
  reels: number
  /** The found reels' plays added up; hidden plays count as none. */
  plays: number
}

/**
 * The audio the found reels use, most-used first (Part 13). A reel's own
 * audio is listed under its creator and marked Original.
 */
export function soundsOf(finds: readonly FindSound[]): SoundRow[] {
  const rows = new Map<string, SoundRow>()
  for (const find of finds) {
    const original = find.soundOriginal
    if (!find.soundId && !original) continue
    const id = find.soundId ?? `original:${find.channelName.toLowerCase()}`
    const was = rows.get(id)
    if (was) {
      was.reels += 1
      was.plays += find.views ?? 0
      continue
    }
    rows.set(id, {
      id,
      name: original ? "Original audio" : find.soundName?.trim() || "Untitled sound",
      artist: original ? find.channelName : find.soundArtist?.trim() || find.channelName,
      original,
      reels: 1,
      plays: find.views ?? 0,
    })
  }
  return [...rows.values()].sort((a, b) => b.reels - a.reels || b.plays - a.plays || a.name.localeCompare(b.name))
}

/** The sound id a find counts under in `soundsOf`, so a sound's reels can be picked out again. */
export function soundKeyOf(find: Pick<FindSound, "soundId" | "soundOriginal" | "channelName">): string | null {
  if (find.soundId) return find.soundId
  return find.soundOriginal ? `original:${find.channelName.toLowerCase()}` : null
}
