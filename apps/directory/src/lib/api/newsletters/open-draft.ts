import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { broadcastBlocksSchema, parseStoredBlocks, type AppEmailBlockContent, type BroadcastBlock } from "@/lib/broadcasts/blocks"
import { PLACE_BLOCKS, PLACE_ID_MAX, type NewsletterPlace, type PlaceBlock } from "@/lib/newsletters/block-types"
import { NEWSLETTER_LIMITS, PROMPT_KEYS, type PromptKey } from "@/lib/newsletters/settings"
import { db } from "@/server/db"
import { sanitizeBlocks } from "@/server/email/broadcasts"
import { adminGet, adminPost } from "@/server/guards"
import { NewsletterAiError } from "@/server/newsletters/ai-ask"
import { draftTemplate } from "@/server/newsletters/jobs"
import { fillAgain, keptAiWords, placeToAdd, searchPages, searchPlaces, tryPrompt, writeAgain, writeDraftWithAi, type PlaceChoice, type WrittenWithAi } from "@/server/newsletters/open-draft"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/**
 * The buttons on an open draft (Parts 34, 44 and 48 to 50). Each hands its answer
 * to the editor and saves nothing. When the AI can't answer, `problem` is the
 * sentence saying why, and it is never thrown: a thrown one would lose it.
 */

export type { PlaceChoice, WrittenWithAi }
/** An answer from the AI, or the reason there is none. */
export type AiAnswer<Value> = { value: Value; problem: null } | { value: null; problem: string }

async function answered<Value>(ask: () => Promise<Value>): Promise<AiAnswer<Value>> {
  try {
    return { value: await ask(), problem: null }
  } catch (error) {
    if (error instanceof NewsletterAiError) return { value: null, problem: error.message }
    throw error
  }
}

const ID = z.string().trim().min(1).max(64)
const draftSchema = z.object({ broadcastId: ID, blocks: broadcastBlocksSchema })
type DraftInput = { broadcastId: string; blocks: BroadcastBlock[] }

const draftOf = async <Data extends DraftInput>(data: Data, userId: string) => ({
  ...data,
  blocks: sanitizeBlocks(data.blocks),
  userId,
  workspaceId: await workspaceIdForRequest(userId),
})

const fillFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(draftSchema.extend({ blockId: ID }))
  .handler(async ({ data, context }) => fillAgain(await draftOf(data, context.user.id), db))

const writeFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(draftSchema.extend({ blockId: ID, note: z.string().max(500) }))
  .handler(async ({ data, context }): Promise<AiAnswer<AppEmailBlockContent>> => {
    const draft = await draftOf(data, context.user.id)
    return answered(() => writeAgain(draft, db))
  })

const addFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(draftSchema.extend({ blockId: ID, recordId: z.string().trim().min(1).max(PLACE_ID_MAX) }))
  .handler(async ({ data, context }) => placeToAdd(await draftOf(data, context.user.id), db))

const searchFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ block: z.enum(PLACE_BLOCKS), words: z.string().max(200), inDraft: z.array(z.string().max(120)).max(400) }))
  .handler(async ({ data, context }): Promise<PlaceChoice[]> => searchPlaces({ workspaceId: await workspaceIdForRequest(context.user.id), ...data }, db))

const pagesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ words: z.string().max(200) }))
  .handler(async ({ data, context }): Promise<PlaceChoice[]> => searchPages({ workspaceId: await workspaceIdForRequest(context.user.id), ...data }, db))

const withAiFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(draftSchema.extend({ subject: z.string().max(255), preheader: z.string().max(255) }))
  .handler(async ({ data, context }): Promise<AiAnswer<WrittenWithAi>> => {
    const draft = await draftOf(data, context.user.id)
    return answered(() => writeDraftWithAi(draft, db))
  })

const keptFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ broadcastId: ID }))
  .handler(async ({ data, context }) => keptAiWords(await workspaceIdForRequest(context.user.id), data.broadcastId, db))

const tryFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.union([
      z.object({ prompt: z.enum(PROMPT_KEYS), text: z.string().max(NEWSLETTER_LIMITS.prompt) }),
      z.object({ blocks: broadcastBlocksSchema, blockId: ID }),
    ])
  )
  .handler(async ({ data, context }): Promise<AiAnswer<string[]>> => {
    const workspaceId = await workspaceIdForRequest(context.user.id)
    const payer = { workspaceId, userId: context.user.id }
    if ("blockId" in data) return answered(() => tryPrompt({ ...payer, blocks: sanitizeBlocks(data.blocks), blockId: data.blockId }, db))
    // A prompt in Settings belongs to no email, so it is tried on the main template.
    const blocks = parseStoredBlocks((await draftTemplate(workspaceId, null, db)).blocks)
    return answered(() => tryPrompt({ ...payer, blocks, ...data }, db))
  })

/** Today's places for one block, with its settings. */
export function fillBlockAgain(input: DraftInput & { blockId: string }) {
  return fillFn({ data: input })
}
export function writeBlockAgain(input: DraftInput & { blockId: string; note: string }) {
  return writeFn({ data: input })
}
/** A place ready to go into a block, with its line. */
export function loadPlaceToAdd(input: DraftInput & { blockId: string; recordId: string }): Promise<{ place: NewsletterPlace; problem: string | null }> {
  return addFn({ data: input })
}
export function searchNewsletterPlaces(block: PlaceBlock, words: string, inDraft: string[]) {
  return searchFn({ data: { block, words, inDraft } })
}
/** Anything on the site a marked name can lead to. */
export function searchNewsletterPages(words: string) {
  return pagesFn({ data: { words } })
}
export function writeNewsletterWithAi(input: DraftInput & { subject: string; preheader: string }) {
  return withAiFn({ data: input })
}
/** Once what `writeNewsletterWithAi` answered is saved in the draft. */
export function markAiWordsKept(broadcastId: string) {
  return keptFn({ data: { broadcastId } })
}
/** What the AI writes with a prompt as it is typed now. Paid, and it makes no draft. */
export function tryNewsletterPrompt(input: { prompt: PromptKey; text: string } | { blocks: BroadcastBlock[]; blockId: string }) {
  return tryFn({ data: input })
}
