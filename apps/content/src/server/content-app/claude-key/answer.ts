import { eq } from "drizzle-orm"
import { z } from "zod"

import { VIDEO_NAME_MAX } from "@/lib/video/project-videos"
import { timelineSchema } from "@/lib/video/timeline-schema"
import { VIDEO_DESCRIPTION_STORE_MAX } from "@/lib/video/video-description"
import { enforceRateLimit, RateLimitError } from "@/server/auth/rate-limit"
import {
  ClaudeRefusal,
  listClaudeDrafts,
  readClaudeDraft,
  saveClaudeDescription,
  saveClaudeName,
  saveClaudeTimeline,
} from "@/server/content-app/claude-key/drafts"
import { findClaudeCaller, markClaudeKeyUsed } from "@/server/content-app/claude-key/key"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { customShellRateLimits } from "@/server/schema"
import { readCappedText } from "@/server/social/capped-body"

/**
 * How every `/api/connect/claude/*` address answers
 * (`workspace/docs/claude-key.md`): the key first, then the limit, then the
 * body's shape, then the work. A wrong key gets 401 with nothing about why.
 */

/** Room for any real timeline, and a stop for a body that never ends. */
const MAX_TIMELINE_BYTES = 20_000_000
const MAX_WORDS_BYTES = 200_000

const CALLS_A_MINUTE = 120

const answer = (status: number, value: unknown, headers: Record<string, string> = {}) =>
  Response.json(value, { status, headers: { "cache-control": "no-store", ...headers } })

async function answerClaude(
  request: Request,
  work: (userId: string) => Promise<unknown>,
  db: CustomShellDb
): Promise<Response> {
  let userId: string | null
  try {
    userId = await findClaudeCaller(request, db)
  } catch (error) {
    console.error("A call with Claude's key could not be checked", error)
    return answer(503, { error: "Content could not check this key. Try again shortly." })
  }
  if (!userId) return answer(401, { error: "Content does not know this key." })

  try {
    const limitKey = `content-claude:${userId}`
    try {
      await enforceRateLimit(limitKey, { maxAttempts: CALLS_A_MINUTE, windowSeconds: 60 }, db)
    } catch (error) {
      if (!(error instanceof RateLimitError)) throw error
      const wait = await secondsBlocked(limitKey, db)
      return answer(
        429,
        { error: `That is more than ${CALLS_A_MINUTE} calls in a minute. Wait ${wait} ${wait === 1 ? "second" : "seconds"}, then try again.` },
        { "retry-after": String(wait) }
      )
    }
    await markClaudeKeyUsed(userId, db)
    return answer(200, await work(userId))
  } catch (error) {
    if (error instanceof ClaudeRefusal) return answer(error.status, { error: error.message })
    console.error("A call with Claude's key failed", error)
    return answer(500, { error: "Content could not do that, and nothing was saved. It is in the server's log." })
  }
}

async function secondsBlocked(limitKey: string, db: CustomShellDb): Promise<number> {
  const [row] = await db
    .select({ until: customShellRateLimits.blockedUntil })
    .from(customShellRateLimits)
    .where(eq(customShellRateLimits.key, limitKey))
    .limit(1)
  return Math.max(1, Math.ceil(((row?.until?.getTime() ?? 0) - Date.now()) / 1000))
}

/** The body in the shape asked for, or a refusal naming the first thing wrong with it. */
async function readBody<Shape extends z.ZodType>(request: Request, shape: Shape, maxBytes: number): Promise<z.infer<Shape>> {
  const text = await readCappedText(request, maxBytes)
  if (text === null) throw new ClaudeRefusal(413, "This save is too large.")
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new ClaudeRefusal(400, "This save is not JSON.")
  }
  const read = shape.safeParse(value)
  if (read.success) return read.data
  const [issue] = read.error.issues
  throw new ClaudeRefusal(400, `Nothing was saved: ${issue.path.join(".") || "the save"}: ${issue.message}`)
}

const timelineSave = z.object({ version: z.number().int().min(1), timeline: timelineSchema }).strict()
const descriptionSave = z.object({ was: z.string(), description: z.string().max(VIDEO_DESCRIPTION_STORE_MAX) }).strict()
const nameSave = z.object({ was: z.string(), name: z.string().trim().min(1).max(VIDEO_NAME_MAX) }).strict()

export function claudeDraftsResponse(request: Request, db: CustomShellDb = defaultDb): Promise<Response> {
  return answerClaude(request, async (userId) => ({ drafts: await listClaudeDrafts(userId, db) }), db)
}

export function claudeDraftResponse(request: Request, videoId: string, db: CustomShellDb = defaultDb): Promise<Response> {
  return answerClaude(request, (userId) => readClaudeDraft(userId, videoId, db), db)
}

export function claudeTimelineResponse(request: Request, videoId: string, db: CustomShellDb = defaultDb): Promise<Response> {
  return answerClaude(
    request,
    async (userId) => saveClaudeTimeline(userId, videoId, await readBody(request, timelineSave, MAX_TIMELINE_BYTES), db),
    db
  )
}

export function claudeDescriptionResponse(request: Request, videoId: string, db: CustomShellDb = defaultDb): Promise<Response> {
  return answerClaude(
    request,
    async (userId) => saveClaudeDescription(userId, videoId, await readBody(request, descriptionSave, MAX_WORDS_BYTES), db),
    db
  )
}

export function claudeNameResponse(request: Request, videoId: string, db: CustomShellDb = defaultDb): Promise<Response> {
  return answerClaude(
    request,
    async (userId) => saveClaudeName(userId, videoId, await readBody(request, nameSave, MAX_WORDS_BYTES), db),
    db
  )
}
