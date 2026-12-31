import { and, desc, eq } from "drizzle-orm"

import type { BroadcastBlock } from "@/lib/broadcasts/blocks"
import {
  asContent,
  isPlaceBlock,
  newsletterBlocksOf,
  PLACE_KINDS,
  placesIn,
  readIntroContent,
  readPlacesContent,
  type IntroContent,
  type NewsletterPlace,
  type PlaceBlock,
  type PlacesContent,
} from "@/lib/newsletters/block-types"
import { withNewsletterAnswers, type PromptKey } from "@/lib/newsletters/settings"
import { issueDates, type IssueDates } from "@/lib/newsletters/windows"
import type { AppEmailBlockContent } from "@/lib/broadcasts/blocks"
import type { CustomShellDb } from "@/server/db"
import { NewsletterAiError } from "@/server/newsletters/ai-ask"
import { aiChoice, placesUnder, ruleSubject, writeIntro, writeLines, writeSubject, type WriterBrief } from "@/server/newsletters/ai-write"
import { siteContext } from "@/server/newsletters/context"
import { REAL_WRITER, writerBrief, writeWithAi, type WriterDependencies } from "@/server/newsletters/drafts"
import { fillBlocks, keptOut, toPlace } from "@/server/newsletters/fill"
import { nameMatcher } from "@/server/newsletters/names"
import { readPicks } from "@/server/newsletters/picks"
import { newsletterDrafts, newsletterJobs } from "@/server/newsletters/schema"
import { openBlocks, PLACE_SOURCES } from "@/server/newsletters/sources"
import type { AiNotes, SourceContext } from "@/server/newsletters/sources/shared"

/**
 * What the buttons on an open draft do (task newsletters/01, Parts 34, 44 and 48
 * to 50). **Each one hands its answer back to the editor and saves nothing:** the
 * editor holds what was typed since the last save, and a write from here would
 * undo it.
 */

export type OpenDraft = {
  workspaceId: string
  /** Who clicked, and pays the AI. */
  userId: string
  broadcastId: string
  /** The email as the editor holds it. */
  blocks: BroadcastBlock[]
}

type Made<Value> = Value & {
  /** Why the site's own words are in it, when the AI couldn't answer. */
  problem: string | null
}

async function start({ workspaceId, userId, broadcastId }: Omit<OpenDraft, "blocks">, database: CustomShellDb, writer: WriterDependencies) {
  const context = await siteContext(workspaceId, database)
  const brief = await writerBrief(context)
  return { context, brief, ai: writer.ai({ workspaceId, userId, draft: broadcastId }, brief.settings, database) }
}

/** The days the draft was written for, seen from today. */
async function datesOf(broadcastId: string, brief: WriterBrief): Promise<IssueDates> {
  const { site, database, at, timeZone } = brief.context
  const [job] = await database
    .select({ from: newsletterJobs.coversFrom, to: newsletterJobs.coversTo })
    .from(newsletterJobs)
    .where(and(eq(newsletterJobs.workspaceId, site.id), eq(newsletterJobs.broadcastId, broadcastId)))
    .orderBy(desc(newsletterJobs.createdAt))
    .limit(1)
  return issueDates(at, timeZone, brief.issues[0]?.writtenAt ?? null, job?.from && job.to ? { from: job.from, to: job.to } : null)
}

function blockIn(blocks: BroadcastBlock[], blockId: string) {
  const [block] = newsletterBlocksOf(blocks.filter((each) => each.id === blockId))
  if (!block) throw new Error("BLOCK_NOT_FOUND")
  return block
}

const placesOf = (blocks: BroadcastBlock[]) => placesIn(blocks).map(({ place }) => place)

/** What the AI reads about places that are in a draft already. */
async function notesOf(blocks: BroadcastBlock[], context: SourceContext): Promise<Map<string, AiNotes>> {
  const ids = new Map<PlaceBlock, string[]>()
  for (const { block, place } of placesIn(blocks)) ids.set(block, [...(ids.get(block) ?? []), place.id])
  const found = await Promise.all([...ids].map(([block, only]) => PLACE_SOURCES[block].find({ narrow: {}, window: null, limit: only.length, only }, context)))
  return new Map(found.flat().map(({ key, about, featured }) => [key, { about, featured }]))
}

/** Runs the AI's half, or hands back what there was before it with the reason. */
async function orOwnWords<Value>(without: Value, write: () => Promise<Value>): Promise<{ value: Value; problem: string | null }> {
  try {
    return { value: await write(), problem: null }
  } catch (error) {
    if (!(error instanceof NewsletterAiError)) throw error
    return { value: without, problem: error.message }
  }
}

/** Today's places for one block, with its settings and nothing that shows elsewhere in the draft (Part 48). */
export async function fillAgain(
  draft: OpenDraft & { blockId: string },
  database: CustomShellDb,
  writer: WriterDependencies = REAL_WRITER
): Promise<Made<{ content: AppEmailBlockContent }>> {
  const { context, brief, ai } = await start(draft, database, writer)
  const block = blockIn(draft.blocks, draft.blockId)
  const others = draft.blocks.filter((each) => each.id !== draft.blockId)
  const alone = draft.blocks.filter((each) => each.id === draft.blockId)
  const elsewhere = placesOf(others).flatMap((place) => place.same)
  const dates = await datesOf(draft.broadcastId, brief)
  const fill = (choose?: ReturnType<typeof aiChoice>) => fillBlocks(alone, dates, brief.settings.neverRepeat, context, choose, elsewhere)

  const picked = await orOwnWords(null, () => fill(aiChoice(brief, ai)))
  const { blocks, notes } = picked.value ?? (await fill())
  const filled = blockIn(blocks, draft.blockId)
  if (!isPlaceBlock(block.kind) || picked.problem) return { content: filled.content, problem: picked.problem }

  const content = readPlacesContent(block.kind, filled.content)
  const { value, problem } = await orOwnWords(content, async () => {
    const match = await nameMatcher([...content.places, ...placesOf(others)], [brief.city], context)
    return (await writeLines([{ id: block.id, content }], notes, brief, ai, match)).get(block.id) ?? content
  })
  return { content: asContent(value), problem }
}

/** One block's words written again. Its places stay, and the old words are kept for Put back (Parts 50 and 51). */
export async function writeAgain(
  draft: OpenDraft & { blockId: string; note: string },
  database: CustomShellDb,
  writer: WriterDependencies = REAL_WRITER
): Promise<AppEmailBlockContent> {
  const { context, brief, ai } = await start(draft, database, writer)
  const { id, kind, content } = blockIn(draft.blocks, draft.blockId)
  const match = await nameMatcher(placesOf(draft.blocks), [brief.city], context)
  // Something has to be asked for, or the AI sends the same words back.
  const note = draft.note.trim() || "Say it another way."
  if (kind === "intro") {
    const intro = readIntroContent(content)
    const below = placesUnder(draft.blocks, id)
    const [notes, weather] = await Promise.all([notesOf(draft.blocks, context), intro.weather ? writer.weather(brief.city, context.timeZone) : []])
    const words = await writeIntro(intro, below, notes, weather, brief, ai, match, intro.hello ? note : draft.note)
    return asContent({ ...intro, ...words, before: intro.hello ? wordsOf(intro) : null })
  }
  if (!isPlaceBlock(kind)) throw new Error("BLOCK_NOT_FOUND")
  const was = readPlacesContent(kind, content)
  const notes = await notesOf(draft.blocks.filter((each) => each.id === id), context)
  const again = (await writeLines([{ id, content: { ...was, wordsBy: "ai" } }], notes, brief, ai, match, note)).get(id)
  if (!again) return content
  const before = Object.fromEntries(was.places.map(({ key, words, names, typed }) => [key, { words, names, typed }]))
  return asContent({ ...again, wordsBy: was.wordsBy, before })
}

const wordsOf = ({ hello, paragraphs, lead, points, names }: IntroContent) => ({ hello, paragraphs, lead, points, names })

export type PlaceChoice = Pick<NewsletterPlace, "key" | "id" | "name" | "when" | "facts" | "photo" | "href">

const CHOICES_SHOWN = 12
const toChoice = ({ key, id, name, when, facts, photo, href }: PlaceChoice): PlaceChoice => ({ key, id, name, when, facts, photo, href })

/** What Swap and Add a place search: this type on the site, without what is kept out or in the draft already (Part 49). */
export async function searchPlaces(
  { workspaceId, block, words, inDraft }: { workspaceId: string; block: PlaceBlock; words: string; inDraft: string[] },
  database: CustomShellDb
): Promise<PlaceChoice[]> {
  const context = await siteContext(workspaceId, database)
  const leaveOut = new Set([...inDraft, ...keptOut(await readPicks(workspaceId, database))])
  const found = await PLACE_SOURCES[block].find({ narrow: {}, window: null, limit: CHOICES_SHOWN, leaveOut, words: words.trim() || undefined }, context)
  return found.map(toChoice)
}

/** Everything a marked name can be linked to, whatever type it is (Part 42). A page not open to everyone would be a dead link. */
export async function searchPages({ workspaceId, words }: { workspaceId: string; words: string }, database: CustomShellDb): Promise<PlaceChoice[]> {
  const [context, open] = await Promise.all([siteContext(workspaceId, database), openBlocks(workspaceId, database)])
  const kinds = PLACE_KINDS.filter((kind) => open.has(kind))
  const found = await Promise.all(kinds.map((kind) => PLACE_SOURCES[kind].find({ narrow: {}, window: null, limit: 3, words: words.trim() || undefined }, context)))
  return found.flat().map(toChoice)
}

/** One place ready to go into a block, with a line from the AI unless the block skips it (Part 49). */
export async function placeToAdd(
  draft: OpenDraft & { blockId: string; recordId: string },
  database: CustomShellDb,
  writer: WriterDependencies = REAL_WRITER
): Promise<Made<{ place: NewsletterPlace }>> {
  const { context, brief, ai } = await start(draft, database, writer)
  const { id, kind, content } = blockIn(draft.blocks, draft.blockId)
  if (!isPlaceBlock(kind)) throw new Error("BLOCK_NOT_FOUND")
  const [found] = await PLACE_SOURCES[kind].find({ narrow: {}, window: null, limit: 1, only: [draft.recordId] }, context)
  if (!found) throw new Error("PLACE_NOT_FOUND")
  const place = { ...toPlace(found), why: "You picked it" }
  const settings: PlacesContent = { ...readPlacesContent(kind, content), places: [place] }
  const { value, problem } = await orOwnWords(place, async () => {
    const match = await nameMatcher([place, ...placesOf(draft.blocks)], [brief.city], context)
    const written = await writeLines([{ id, content: settings }], new Map([[found.key, found]]), brief, ai, match)
    return written.get(id)?.places[0] ?? place
  })
  return { place: value, problem }
}

export type WrittenWithAi = { blocks: BroadcastBlock[]; subject: string; preheader: string }

/** Everything the AI would have written, for a draft it couldn't write at the time (Part 34). */
export async function writeDraftWithAi(
  draft: OpenDraft & { subject: string; preheader: string },
  database: CustomShellDb,
  writer: WriterDependencies = REAL_WRITER
): Promise<WrittenWithAi> {
  const { context, brief, ai } = await start(draft, database, writer)
  const notes = await notesOf(draft.blocks, context)
  const written = await writeWithAi({ blocks: draft.blocks, notes }, brief, ai, writer.weather)
  // A subject typed over by hand stays. The one built by rule always starts this way.
  const byRule = !draft.subject.trim() || draft.subject.startsWith(ruleSubject(brief.city, []).subject)
  return byRule
    ? { blocks: written.blocks, subject: written.subject, preheader: written.firstLine }
    : { blocks: written.blocks, subject: draft.subject, preheader: draft.preheader }
}

/** The AI's words are saved in the draft now, so To check stops offering them (Part 34). */
export async function keptAiWords(workspaceId: string, broadcastId: string, database: CustomShellDb): Promise<void> {
  await database
    .update(newsletterDrafts)
    .set({ withoutAi: null })
    .where(and(eq(newsletterDrafts.workspaceId, workspaceId), eq(newsletterDrafts.broadcastId, broadcastId)))
}

/** How many places Try it writes about. Enough to judge a prompt by, and about a cent. */
const TRY_PLACES = 3

export type TryPrompt = {
  workspaceId: string
  userId: string
  /** The emails' blocks to try it on: a template's. */
  blocks: BroadcastBlock[]
} & ({ prompt: PromptKey; text: string } | { blockId: string })

/** What the AI writes with a prompt as it is typed now. It makes no draft (Part 44). */
export async function tryPrompt(ask: TryPrompt, database: CustomShellDb, writer: WriterDependencies = REAL_WRITER): Promise<string[]> {
  const context = await siteContext(ask.workspaceId, database)
  const saved = await writerBrief(context)
  const brief: WriterBrief = "prompt" in ask ? { ...saved, settings: withNewsletterAnswers(saved.settings, { prompts: { [ask.prompt]: ask.text } }) } : saved
  const ai = writer.ai({ workspaceId: ask.workspaceId, userId: ask.userId, draft: null }, brief.settings, database)
  const dates = issueDates(context.at, context.timeZone, brief.issues[0]?.writtenAt ?? null)
  const { blocks, notes } = await fillBlocks(ask.blocks, dates, brief.settings.neverRepeat, context)
  const match = await nameMatcher([], [brief.city], context)

  const target = "blockId" in ask ? blockIn(blocks, ask.blockId) : null
  const introId = target?.kind === "intro" ? target.id : newsletterBlocksOf(blocks).find((block) => block.kind === "intro")?.id
  if (target?.kind === "intro" || ("prompt" in ask && ask.prompt === "intro")) {
    const intro = readIntroContent(introId ? blockIn(blocks, introId).content : undefined)
    const below = introId ? placesUnder(blocks, introId) : placesOf(blocks)
    const weather = intro.weather ? await writer.weather(brief.city, context.timeZone) : []
    const words = await writeIntro(intro, below, notes, weather, brief, ai, match)
    return [words.hello, ...words.paragraphs, words.lead, ...words.points.map((point) => `• ${point.text}`)].filter(Boolean)
  }
  if ("prompt" in ask && ask.prompt === "subject") {
    const { subject, firstLine } = await writeSubject(placesOf(blocks), brief, ai, match)
    return [subject, firstLine].filter(Boolean)
  }
  const one = target ?? newsletterBlocksOf(blocks).find(({ kind, content }) => isPlaceBlock(kind) && readPlacesContent(kind, content).places.length > 0)
  if (!one || !isPlaceBlock(one.kind)) throw new Error("NOTHING_TO_TRY")
  const content = readPlacesContent(one.kind, one.content)
  if (!content.places.length) throw new Error("NOTHING_TO_TRY")
  const written = await writeLines([{ id: one.id, content: { ...content, wordsBy: "ai", places: content.places.slice(0, TRY_PLACES) } }], notes, brief, ai, match)
  return (written.get(one.id)?.places ?? []).map((place) => `${place.name}: ${place.words}`)
}
