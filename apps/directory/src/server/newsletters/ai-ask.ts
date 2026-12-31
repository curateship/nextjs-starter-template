import { AI_PROVIDER_NAMES } from "@/lib/ai/ai-models"
import { readModel, type NewsletterSettings } from "@/lib/newsletters/settings"
import { getAiKey } from "@/server/ai/keys"
import { now } from "@/server/auth/security"
import type { CustomShellDb } from "@/server/db"
import { askAiForJson, type AiJsonWords } from "@/server/events/ai-json"
import { AI_FEATURE, monthSpend } from "@/server/newsletters/ai-spend"

/**
 * Every AI call Newsletters makes goes through here (Parts 35, 37 and 46), so
 * none skips the month's cap, the admin's allowance or the usage page.
 */

/** Why a draft was written without the AI (Part 34). Stored on the draft. */
export type AiProblem = "no-key" | "cap" | "allowance" | "failed"

/** The AI can't answer. The message is a sentence an admin can act on. */
export class NewsletterAiError extends Error {
  readonly problem: AiProblem
  constructor(problem: AiProblem, message: string) {
    super(message)
    this.name = "NewsletterAiError"
    this.problem = problem
  }
}

const CAP_REACHED = "The month's AI cap is reached."

const WORDS: AiJsonWords = {
  noKey: "the newsletter was not written by the AI",
  allowance: "This month's AI allowance is used up.",
  declined: "write this newsletter",
  cutOff: "the newsletter holds too much. Show fewer places in its blocks.",
  expected: "a newsletter",
}

/** Whose newsletter it is, who pays, and which draft the cost belongs to. */
export type AiPayer = { workspaceId: string; userId: string | null; draft: string | null }

export type AiQuestion = {
  /** "words", "intro", "subject", "picks" or "try", for the usage page. */
  what: string
  /** A block's own model, or "" for the one in Settings. */
  model: string
  system: string
  prompt: string
}

export type NewsletterAi = (question: AiQuestion) => Promise<unknown>

type Dependencies = { ask: typeof askAiForJson; key: typeof getAiKey; at: () => Date }
const REAL: Dependencies = { ask: askAiForJson, key: getAiKey, at: now }

/** The AI for one site, with its cap checked before every question. */
export function newsletterAi(
  payer: AiPayer,
  settings: NewsletterSettings,
  database: CustomShellDb,
  { ask, key, at }: Dependencies = REAL
): NewsletterAi {
  return async ({ what, model, system, prompt }) => {
    const chosen = readModel(model) ?? readModel(settings.model)!
    if (!(await key(chosen.provider))) {
      throw new NewsletterAiError("no-key", `No ${AI_PROVIDER_NAMES[chosen.provider]} key is saved. Add one in Settings → AI.`)
    }
    if (settings.cap !== null && (await monthSpend(payer.workspaceId, database, at())) >= settings.cap * 100) {
      throw new NewsletterAiError("cap", CAP_REACHED)
    }
    try {
      return await ask({
        ...chosen,
        system,
        prompt,
        userId: payer.userId,
        feature: `${AI_FEATURE}${what}`,
        metadata: { workspaceId: payer.workspaceId, draft: payer.draft },
        words: WORDS,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : "The AI did not answer."
      throw new NewsletterAiError(message === WORDS.allowance ? "allowance" : "failed", message)
    }
  }
}
