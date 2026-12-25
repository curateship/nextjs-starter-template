import { and, eq } from "drizzle-orm"

import { appName } from "@/lib/dating/options"
import { DEFAULT_DATING_RULES } from "@/lib/dating/settings"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { dateMatches, dateMessages } from "@/server/tinder/schema"

import { listAccounts } from "./accounts"
import { askForDraft, learningFor } from "./ai"
import { metered, type AiDeps } from "./ai-call"
import { conversationFor, linesOf, shortened } from "./conversation"
import type { DatingMember } from "./members"
import { ownMatch } from "./owned"
import { CATCH_UP_SYSTEM, catchUpAnswer, catchUpJsonSchema, catchUpText, MEANING_SYSTEM, meaningAnswer, meaningJsonSchema, meaningText } from "./prompts/chat-help"
import { readDatingSettings, readMemberSettings } from "./settings"
import { aiSpendStopped, memberSpendStopped } from "./spend"

/**
 * What the member asks the AI about a chat, each on a click (task
 * "features/12"): What did they mean? (part 41), Catch me up (part 54), and
 * Try your voice under You (part 44). None of them writes to anybody.
 */

const SAMPLE_WORDS = "This is a sample conversation, so the AI does not read it."

/** The most messages of a chat sent with a question about one of them: enough to read it by. */
const AROUND = 20

/** Refuses in words while the lead's app is paused or the cap is reached. */
async function mayAsk(member: DatingMember, lead: DatingMember & { accountId: string }, db: CustomShellDb, now: Date): Promise<void> {
  const { spendCapDollars } = await readMemberSettings(member, db)
  const stopped = await aiSpendStopped(lead, spendCapDollars, db, now)
  if (stopped) throw new Error(stopped)
}

/** What did they mean? One or two plain lines on a message of theirs, kept with it so the same one is never asked twice. */
export async function whatDidTheyMean(member: DatingMember, matchId: string, messageId: string, db: CustomShellDb = defaultDb, now: Date = new Date(), deps: AiDeps = {}): Promise<string> {
  const match = await ownMatch(member, matchId, db)
  if (match.sample) throw new Error(SAMPLE_WORDS)
  const { messages, lead } = await conversationFor(match, db)
  const at = messages.findIndex((message) => message.id === messageId && message.direction === "in")
  if (at < 0) throw new Error("That message is gone.")
  const message = messages[at]
  if (message.meaning) return message.meaning
  await mayAsk(member, lead, db, now)
  const asked = await metered(
    lead,
    "message-meaning",
    { matchId: match.id },
    {
      system: MEANING_SYSTEM,
      text: meaningText(match.theirName, linesOf(messages.slice(Math.max(0, at - AROUND), at + 1)), message.text),
      jsonSchema: meaningJsonSchema,
      schema: meaningAnswer,
      effort: "low",
      label: `Reading a message of ${match.theirName}'s`,
    },
    deps,
    db
  )
  if (asked.refused || !asked.value.meaning.trim()) throw new Error("The AI would not say what this message meant.")
  const meaning = asked.value.meaning.trim()
  await db
    .update(dateMessages)
    .set({ meaning })
    .where(and(eq(dateMessages.id, message.id), eq(dateMessages.matchId, match.id)))
  return meaning
}

/** Catch me up: where the chat stands, what they last wanted, and what is open. Kept until something new is said. */
export async function catchMeUp(member: DatingMember, matchId: string, db: CustomShellDb = defaultDb, now: Date = new Date(), deps: AiDeps = {}): Promise<string[]> {
  const match = await ownMatch(member, matchId, db)
  if (match.sample) throw new Error(SAMPLE_WORDS)
  const conversation = await conversationFor(match, db)
  const newest = conversation.messages.at(-1)
  if (!newest) throw new Error("Nobody has written yet, so there is nothing to catch up on.")
  if (match.catchUpFor === newest.id && match.catchUp.length) return match.catchUp
  await mayAsk(member, conversation.lead, db, now)
  const recent = await shortened(match, conversation, deps, db)
  const asked = await metered(
    conversation.lead,
    "catch-up",
    { matchId: match.id },
    {
      system: CATCH_UP_SYSTEM,
      text: catchUpText(match.theirName, linesOf(recent.messages), recent.summary),
      jsonSchema: catchUpJsonSchema,
      schema: catchUpAnswer,
      effort: "low",
      label: `Catching you up on ${match.theirName}`,
    },
    deps,
    db
  )
  if (asked.refused) throw new Error("The AI would not read this conversation.")
  const catchUp = [asked.value.stands, asked.value.wanted, asked.value.open].map((line) => line.trim())
  await db.update(dateMatches).set({ catchUp, catchUpFor: newest.id }).where(eq(dateMatches.id, match.id))
  return catchUp
}

export type VoiceLine = { from: "them" | "me"; text: string }

/** What the AI does with a message while its voice is tried: the message it writes, or in words why it would write none. */
export type VoiceAnswer = { text: string; instead: string }

/**
 * Try your voice (part 44): the member writes as somebody they matched with,
 * and the AI answers with what is under You and the first dating app's Rules.
 * Nothing of it is kept, it is about no lead, and it counts toward the cap.
 */
export async function tryYourVoice(member: DatingMember, lines: VoiceLine[], db: CustomShellDb = defaultDb, now: Date = new Date(), deps: AiDeps = {}): Promise<VoiceAnswer> {
  if (lines.at(-1)?.from !== "them") throw new Error("Write something as them first.")
  const own = await readMemberSettings(member, db)
  const stopped = await memberSpendStopped(member, own.spendCapDollars, db, now)
  if (stopped) throw new Error(stopped)
  const [account] = await listAccounts(member, db)
  const settings = account ? await readDatingSettings(account.id, db) : { ...DEFAULT_DATING_RULES, ...own }
  const learned = await learningFor(member, null, settings, "reply", db)
  const asked = await askForDraft(
    { ...member, id: "try-your-voice", theirName: "them", accountId: account?.id ?? "" },
    {
      appName: appName(account?.app ?? "tinder"),
      theirName: "Them",
      theirRead: [],
      theirCard: [],
      facts: [],
      memberNote: "",
      theirLikeComment: "",
      memberLikeComment: "",
      messages: lines,
      fromThem: lines.filter((line) => line.from === "them").length,
      fromMe: lines.filter((line) => line.from === "me").length,
      dateProposed: false,
      date: null,
      notThis: "",
      mode: "reply",
      roughText: "",
      tone: null,
      three: false,
    },
    settings,
    learned,
    deps,
    db
  )
  if (asked.refused) return { text: "", instead: "The AI would not write a reply to this." }
  const { answer } = asked
  if (answer.kind === "draft") return { text: answer.text, instead: "" }
  if (answer.kind === "ask") return { text: "", instead: `In a real chat it would ask you first: ${answer.question.trim()}` }
  if (answer.kind === "ended") return { text: "", instead: "In a real chat it would mark this one as over and write nothing." }
  return { text: "", instead: "In a real chat it would stop here and leave this one to you." }
}
