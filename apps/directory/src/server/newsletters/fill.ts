import type { BroadcastBlock } from "@/lib/broadcasts/blocks"
import {
  asContent,
  blockIsEmpty,
  emptiedContent,
  isNewsletterBlock,
  isPlaceBlock,
  isPlaceKind,
  newsletterBlocksOf,
  PLACE_BLOCK_SETUP,
  readNumbersContent,
  readPlacesContent,
  readSendUsContent,
  type NewsletterPlace,
  type PlaceBlock,
  type PlaceKind,
  type PlacesContent,
} from "@/lib/newsletters/block-types"
import { liveNarrowing, type NarrowOptions } from "@/lib/newsletters/narrow-options"
import { blockWindow, type IssueDates } from "@/lib/newsletters/windows"
import { keysOf, lastSentIssues } from "@/server/newsletters/issues"
import { readNarrowOptions } from "@/server/newsletters/narrow-options"
import { readPicks, type NewsletterPick } from "@/server/newsletters/picks"
import { openForms, readSiteCounts } from "@/server/newsletters/site-counts"
import { openBlocks, PLACE_SOURCES } from "@/server/newsletters/sources"
import { wholeAddress, type AiNotes, type Found, type SourceContext } from "@/server/newsletters/sources/shared"

/**
 * **The one place that decides what a newsletter shows** (task newsletters/01,
 * Parts 12, 24 and 31 to 33). A template's view of real places, a test of a
 * template and a real draft all come through here, so a template never promises
 * something its draft doesn't hold. Only the draft goes on to the AI.
 */

/** How many the AI may choose from while a block has "AI picks" on (Part 39). */
const AI_CANDIDATES = 30

/** Chooses from the candidates, best first, or null when it couldn't, and then the block's own order stands. */
export type Choose = (block: PlaceBlock, content: PlacesContent, candidates: Found[], count: number) => Promise<{ key: string; why: string }[] | null>

export type Filled = {
  blocks: BroadcastBlock[]
  /** Blocks with nothing to show, by their heading. */
  leftOut: string[]
  /** What the AI reads about each place, by its key. */
  notes: Map<string, AiNotes>
}

/** A place with the site's own words. The AI's replace them afterwards. */
export function toPlace({ about: _about, featured: _featured, ...found }: Found): NewsletterPlace {
  return { ...found, words: found.own, names: [], typed: false }
}

/** What a site's right-clicks and its last newsletters say about the next one. */
type Rules = {
  open: Set<PlaceBlock>
  options: NarrowOptions
  picks: NewsletterPick[]
  used: Set<string>
}

async function readRules(neverRepeat: number, context: SourceContext): Promise<Rules> {
  const { site, database } = context
  const [open, options, picks, issues] = await Promise.all([
    openBlocks(site.id, database),
    readNarrowOptions(context),
    readPicks(site.id, database),
    lastSentIssues(site.id, neverRepeat, database),
  ])
  return { open, options, picks, used: keysOf(issues) }
}

export const keptOut = (picks: NewsletterPick[]) =>
  new Set(picks.filter((pick) => pick.choice === "out").map((pick) => `${pick.kind}:${pick.recordId}`))

const putIn = (picks: NewsletterPick[], kind: PlaceKind) => picks.filter((pick) => pick.choice === "in" && pick.kind === kind).map((pick) => pick.recordId)

type PlacesBlock = { id: string; kind: PlaceBlock; content: PlacesContent }

/**
 * Which block each "Put in" goes to: the first of its type whose narrowing it
 * fits, or else the first of its type. A place kept out or taken down since is
 * in none.
 */
async function givePicks(blocks: PlacesBlock[], rules: Rules, context: SourceContext): Promise<Map<string, Found[]>> {
  const given = new Map<string, Found[]>()
  const kinds = [...new Set(blocks.map((block) => block.kind))].filter(isPlaceKind).filter((kind) => rules.open.has(kind))
  for (const kind of kinds) {
    let left = putIn(rules.picks, kind)
    const mine = blocks.filter((block) => block.kind === kind)
    const take = async (block: PlacesBlock, narrow: PlacesContent["narrow"]) => {
      if (!left.length) return
      const found = await PLACE_SOURCES[kind].find({ narrow, window: null, limit: left.length, only: left }, context)
      const ids = new Set(found.map((each) => each.id))
      left = left.filter((id) => !ids.has(id))
      given.set(block.id, [...(given.get(block.id) ?? []), ...found.map((each) => ({ ...each, why: "You picked it" }))])
    }
    for (const block of mine) await take(block, liveNarrowing(kind, block.content, rules.options).narrow)
    if (mine[0]) await take(mine[0], {})
  }
  return given
}

/** One block's places, after everything above it has taken its own. */
async function choosePlaces(
  { kind, content }: PlacesBlock,
  picked: Found[],
  taken: Set<string>,
  rules: Rules,
  dates: IssueDates,
  context: SourceContext,
  choose?: Choose
): Promise<Found[]> {
  const narrow = liveNarrowing(kind, content, rules.options).narrow
  const room = content.count - picked.length
  if (room < 1) return picked.slice(0, Math.max(content.count, picked.length))
  const window = PLACE_BLOCK_SETUP[kind].from === null ? null : blockWindow(content.from, dates)
  const ask = {
    narrow,
    window,
    leaveOut: new Set([...taken, ...keptOut(rules.picks), ...picked.flatMap((each) => each.same)]),
    used: rules.used,
  }
  const wide = Boolean(content.aiPicks && choose)
  const candidates = await PLACE_SOURCES[kind].find({ ...ask, limit: wide ? AI_CANDIDATES : room }, context)
  if (!wide || candidates.length <= room) return [...picked, ...candidates.slice(0, room)]
  const chosen = await choose!(kind, content, candidates, room)
  if (!chosen) return [...picked, ...candidates.slice(0, room)]
  const byKey = new Map(candidates.map((each) => [each.key, each]))
  const best = chosen.flatMap(({ key, why }) => {
    const place = byKey.get(key)
    byKey.delete(key)
    return place ? [{ ...place, why: why ? `The AI picked it: ${why}` : "The AI picked it" }] : []
  })
  return [...picked, ...best.slice(0, room)]
}

/**
 * Fills every Newsletters block of an email. `notes` come back beside the
 * blocks because they are only for the AI and are never kept in an email.
 *
 * A block with nothing to show stays in the list here, empty. A draft leaves it
 * out, and a template says there is nothing to show today.
 */
export async function fillBlocks(
  blocks: BroadcastBlock[],
  dates: IssueDates,
  neverRepeat: number,
  context: SourceContext,
  choose?: Choose,
  /** Keys already shown elsewhere in the email, while one block of a draft is filled again. */
  elsewhere: Iterable<string> = []
): Promise<Filled> {
  const mine = newsletterBlocksOf(blocks)
  const rules = await readRules(neverRepeat, context)
  const placeBlocks = mine.flatMap(({ id, kind, content }): PlacesBlock[] =>
    isPlaceBlock(kind) ? [{ id, kind, content: readPlacesContent(kind, content) }] : []
  )
  const given = await givePicks(placeBlocks, rules, context)
  // A place picked by hand belongs to its own block, so no block above may take it.
  const taken = new Set([...elsewhere, ...[...given.values()].flat().flatMap((each) => each.same)])
  const notes = new Map<string, AiNotes>()
  const filled = new Map<string, PlacesContent>()
  for (const block of placeBlocks) {
    const { id, kind, content } = block
    const places = rules.open.has(kind) ? await choosePlaces(block, given.get(id) ?? [], taken, rules, dates, context, choose) : []
    const shown = withoutRepeats(places)
    for (const place of shown) {
      notes.set(place.key, { about: place.about, featured: place.featured })
      place.same.forEach((key) => taken.add(key))
    }
    const { narrow } = liveNarrowing(kind, content, rules.options)
    filled.set(id, {
      ...content,
      places: shown.map(toPlace),
      seeAllHref: wholeAddress(await PLACE_SOURCES[kind].seeAll(narrow, context), context.site.url),
      changed: false,
      before: null,
    })
  }

  const has = (kind: "numbers" | "send-us") => mine.some((block) => block.kind === kind)
  const [counts, links] = await Promise.all([
    has("numbers") ? readSiteCounts(dates, rules.open, context) : {},
    has("send-us") ? openForms(context) : [],
  ])

  const out = blocks.map((block): BroadcastBlock => {
    if (block.kind !== "app" || !isNewsletterBlock(block.appKind)) return block
    if (block.appKind === "numbers") return { ...block, content: asContent({ ...readNumbersContent(block.content), counts }) }
    if (block.appKind === "send-us") return { ...block, content: asContent({ ...readSendUsContent(block.content), links }) }
    const places = filled.get(block.id)
    return { ...block, content: places ? asContent(places) : emptiedContent(block.appKind, block.content) }
  })
  return { blocks: out, leftOut: emptyBlockNames(out), notes }
}

function withoutRepeats(places: Found[]): Found[] {
  const seen = new Set<string>()
  return places.filter((place) => {
    const repeated = place.same.some((key) => seen.has(key))
    place.same.forEach((key) => seen.add(key))
    return !repeated
  })
}

/** The blocks with nothing to show, by their heading. The Intro is the AI's own and is not counted here. */
function emptyBlockNames(blocks: BroadcastBlock[]): string[] {
  return newsletterBlocksOf(blocks).flatMap(({ kind, content }) => {
    if (kind === "intro" || !blockIsEmpty(kind, content)) return []
    const heading = typeof content.heading === "string" ? content.heading.trim() : ""
    return [heading || (isPlaceBlock(kind) ? PLACE_BLOCK_SETUP[kind].label : kind === "numbers" ? "Numbers" : "Send us something")]
  })
}

/**
 * The email with its empty blocks taken out. An Intro the AI couldn't write stays,
 * so it can be written later. While it is empty it takes no room in the email.
 */
export const withoutEmptyBlocks = (blocks: BroadcastBlock[]) =>
  blocks.filter(
    (block) => block.kind !== "app" || !isNewsletterBlock(block.appKind) || block.appKind === "intro" || !blockIsEmpty(block.appKind, block.content)
  )

/** Right-click picks no block of the template can show, by kind (Parts 9 and 33). */
export function picksWithoutBlock(picks: NewsletterPick[], blocks: BroadcastBlock[]): NewsletterPick[] {
  const kinds = new Set<string>(newsletterBlocksOf(blocks).map((block) => block.kind))
  return picks.filter((pick) => pick.choice === "in" && !kinds.has(pick.kind))
}
