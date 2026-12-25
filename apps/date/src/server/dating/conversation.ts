import { eq, inArray } from "drizzle-orm"

import { appName } from "@/lib/dating/options"
import type { CustomShellDb } from "@/server/db"
import { dateMatches, dateProfiles } from "@/server/tinder/schema"
import { leadMessages } from "@/server/tinder/store"

import { appNameOf, metered, type AiDeps } from "./ai-call"
import { chatsOf, replyPlace } from "./places"
import { summaryAnswer, summaryJsonSchema, SUMMARY_SYSTEM, summaryText } from "./prompts/chat-help"
import { samePersonCards } from "./same-people"

/** One lead's conversation as the AI is given it: from every chat, and shortened once it is long. */

type MatchRow = typeof dateMatches.$inferSelect

/**
 * What this person told the member, one line each: in this chat, and in the
 * chat with the same person on another app once the member said they are the
 * same (part 15 of "features/09").
 */
async function factsAbout(match: MatchRow, db: CustomShellDb): Promise<string[]> {
  const others = match.profileId ? await samePersonCards(match.profileId, db) : []
  const chats = others.length ? await db.select({ facts: dateMatches.facts }).from(dateMatches).where(inArray(dateMatches.profileId, others)) : []
  const lines = [match, ...chats].flatMap((chat) => chat.facts.filter((fact) => !fact.deleted).map((fact) => fact.text))
  return [...new Set(lines)]
}

/**
 * The lead's chats as the AI is given them, on every app, put together by
 * time (part 8 of "features/12"). Messages still on their way, or not sent,
 * are left out. `lead` is the lead as its place's app has it: whose Rules,
 * pause and spend the answer is on.
 */
export async function conversationFor(match: MatchRow, db: CustomShellDb) {
  const [all, place, chats] = await Promise.all([leadMessages(match.id, db), replyPlace(match, db), chatsOf([match.id], db)])
  const messages = all.filter((message) => message.direction === "in" || message.status === "sent")
  const apps = new Map((chats.get(match.id) ?? []).map((chat) => [chat.id, appName(chat.app)]))
  const datingName = apps.size && messages.some((message) => message.chatId === null) ? await datingAppNameOf(match, db) : ""
  const [card] = match.profileId ? await db.select().from(dateProfiles).where(eq(dateProfiles.id, match.profileId)).limit(1) : []
  return {
    messages,
    all,
    chats: chats.get(match.id) ?? [],
    place,
    lead: { ...match, accountId: place.accountId },
    /** What each message was said on, once the lead has more than one chat. */
    appOfMessage: (message: { chatId: string | null }) => (apps.size ? (message.chatId ? (apps.get(message.chatId) ?? "") : datingName) : ""),
    card: card ?? null,
    appName: await appNameOf(place.accountId, db),
    facts: await factsAbout(match, db),
  }
}

/** The dating app a lead came from, also once it was deleted here. */
async function datingAppNameOf(match: MatchRow, db: CustomShellDb): Promise<string> {
  return match.fromApp ? appName(match.fromApp) : appNameOf(match.accountId, db)
}

export type Conversation = Awaited<ReturnType<typeof conversationFor>>

/** Past this many messages the AI gets the last ones and a summary of the rest (part 43 of "features/12"). */
export const LONG_CHAT = 60
/** The newest messages that are always sent whole, and how many more may come before the summary is written again. */
const KEEP_LAST = 40

/** A conversation's lines for a question that needs only who said what. */
export function linesOf(messages: Conversation["messages"]): Array<{ from: "them" | "me"; text: string }> {
  return messages.map((message) => ({ from: message.direction === "in" ? "them" : "me", text: message.text }))
}

/**
 * The messages to send, and what came before them in words. A chat of 60 or
 * fewer goes whole. A longer one goes from where the summary ends, so nothing
 * is left out between the two. A summary that could not be written costs one
 * long question and loses nothing.
 */
export async function shortened(match: MatchRow, conversation: Conversation, deps: AiDeps, db: CustomShellDb): Promise<{ messages: Conversation["messages"]; summary: string }> {
  const { messages, lead } = conversation
  if (messages.length <= LONG_CHAT) return { messages, summary: "" }
  const through = messages.length - KEEP_LAST
  const known = match.chatSummary !== "" && match.summaryCovers <= through
  if (known && through - match.summaryCovers < KEEP_LAST) return { messages: messages.slice(match.summaryCovers), summary: match.chatSummary }
  const from = known ? match.summaryCovers : 0
  try {
    const asked = await metered(
      lead,
      "chat-summary",
      { matchId: match.id },
      {
        system: SUMMARY_SYSTEM,
        text: summaryText(match.theirName, linesOf(messages.slice(from, through)), known ? match.chatSummary : ""),
        jsonSchema: summaryJsonSchema,
        schema: summaryAnswer,
        effort: "low",
        label: `Shortening the chat with ${match.theirName}`,
      },
      deps,
      db
    )
    const summary = asked.refused ? "" : asked.value.summary.trim()
    if (!summary) return { messages, summary: "" }
    await db.update(dateMatches).set({ chatSummary: summary, summaryCovers: through }).where(eq(dateMatches.id, match.id))
    return { messages: messages.slice(through), summary }
  } catch (error) {
    console.error(`The chat ${match.id} could not be shortened`, error)
    return { messages, summary: "" }
  }
}
