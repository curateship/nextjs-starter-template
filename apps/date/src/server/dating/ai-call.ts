import { eq } from "drizzle-orm"
import sharp from "sharp"

import { appGoneWords, appName, type AnyApp } from "@/lib/dating/options"
import { getAiKey } from "@/server/ai/keys"
import { runAiCall } from "@/server/ai/usage"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { pictureBytes } from "@/server/phone/pictures"

import { askClaude, type ClaudeAnswer, type ClaudeQuestion } from "./claude"
import type { DatingMember } from "./members"
import { DATING_MODEL, PHOTO_LONG_EDGE, type DatingModel } from "./model"
import { dateAccounts } from "./schema"
import { DATING_FEATURE_PREFIX } from "./spend"

/**
 * One question to Claude for Date: through the shell's usage meter, with the
 * member's app on it. Every AI job of Date's asks here (`ai.ts`,
 * `conversation.ts`, `chat-help.ts`).
 */

/** Asks Claude one question. The real one uses the stored Anthropic key; tests pass their own. */
export type AiAsk = <T>(question: Omit<ClaudeQuestion<T>, "apiKey">) => Promise<ClaudeAnswer<T>>

export type AiDeps = { ask?: AiAsk }

/** A question for one of Date's models. Opus unless it says otherwise. */
type DatingQuestion<T> = Omit<ClaudeQuestion<T>, "apiKey" | "model"> & { model?: DatingModel }

async function askWithStoredKey<T>(question: Omit<ClaudeQuestion<T>, "apiKey">): Promise<ClaudeAnswer<T>> {
  const apiKey = await getAiKey("anthropic")
  if (!apiKey) throw new Error("No Anthropic key is set. Add one in Settings → AI.")
  return askClaude({ ...question, apiKey })
}

/**
 * One call through the shell's meter, so it shows on the AI usage screen and
 * counts toward the member's one cap. It says which site and which app it was
 * for; a call about every app at once names no app.
 */
export async function metered<T>(
  owner: DatingMember & { accountId?: string },
  job: string,
  metadata: Record<string, unknown>,
  question: DatingQuestion<T>,
  deps: AiDeps,
  db: CustomShellDb = defaultDb
): Promise<ClaudeAnswer<T>> {
  const ask = deps.ask ?? askWithStoredKey
  const model = question.model ?? DATING_MODEL
  const forApp = owner.accountId ? { app: await appOf(owner.accountId, db) } : {}
  return runAiCall({ userId: owner.userId, provider: "anthropic", model, feature: `${DATING_FEATURE_PREFIX}${job}`, metadata: { ...metadata, workspaceId: owner.workspaceId, ...forApp } }, async () => {
    const answer = await ask({ ...question, model })
    return { result: answer, usage: { inputTokens: answer.inputTokens, outputTokens: answer.outputTokens } }
  })
}

/** A photo, shrunk for the AI. A photo no longer kept is left out. */
export async function photosForAi(userId: string, ids: string[], db: CustomShellDb): Promise<Buffer[]> {
  const photos: Buffer[] = []
  for (const id of ids) {
    const bytes = await pictureBytes(userId, id, db)
    if (!bytes) continue
    photos.push(
      await sharp(bytes)
        .resize(PHOTO_LONG_EDGE, PHOTO_LONG_EDGE, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 80 })
        .toBuffer()
    )
  }
  return photos
}

export type AiOutcome = { status: "done" | "busy" | "cap" | "failed" | "skipped"; words: string }

export async function appOf(accountId: string, db: CustomShellDb): Promise<AnyApp> {
  const [account] = await db.select({ app: dateAccounts.app }).from(dateAccounts).where(eq(dateAccounts.id, accountId)).limit(1)
  if (!account) throw new Error(appGoneWords())
  return account.app
}

/** The app's name, such as "Facebook Dating", for the prompts. */
export async function appNameOf(accountId: string, db: CustomShellDb): Promise<string> {
  return appName(await appOf(accountId, db))
}

export function wordsOf(error: unknown): string {
  return error instanceof Error ? error.message : "The AI could not be reached."
}
