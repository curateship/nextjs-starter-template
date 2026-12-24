import { recentMessagesLeft } from "@/server/tinder/limits"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { checkWalkAllowed, queueWalk } from "@/server/tinder/jobs"
import type { dateMatches } from "@/server/tinder/schema"
import { createOutgoingMessage, settleMessage } from "@/server/tinder/store"

import type { DatingMember } from "./members"
import { ownMatch } from "./owned"
import { readDatingSettings } from "./settings"

/**
 * Send from phone: one message in the open chat, or the waiting drafts of
 * every ticked chat (part 12 of "features/10"). A message is written down
 * before the phone types it, so it is never sent twice, and one the phone may
 * not take now is refused before anything is written, so the draft stays and
 * nothing "not sent" is left in the chat.
 */

type MatchRow = typeof dateMatches.$inferSelect

/** Writes one message of the member's down and puts its send on the phone's list. */
export async function sendFromMember(match: MatchRow, words: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  if (!match.phoneId) throw new Error("No phone read this match, so nothing can be sent to it.")
  const text = words.trim()
  const walk = { userId: match.userId, accountId: match.accountId, phoneId: match.phoneId, kind: "send-message" as const }
  await checkWalkAllowed(walk, db, now)
  const messageId = await createOutgoingMessage(
    match.id,
    text,
    "member",
    {
      // The AI's own words, sent as they are, carry its "suggests a date" mark.
      proposesDate: match.draftProposesDate && text === match.draft.trim(),
      // The draft it started from, so "sent unchanged" can be counted: the
      // draft, or the one of the three choices it matches.
      draftText: match.draftChoices.find((choice) => choice.trim() === text) ?? (match.draft || null),
      openerStyle: match.draftKind === "opener" && match.draft && match.messagesFromThem + match.messagesFromUs === 0 ? match.draftOpenerStyle : null,
    },
    db,
    now
  )
  try {
    await queueWalk({ ...walk, input: { matchId: match.id, messageId }, askedBy: "member" }, db, now)
  } catch (error) {
    await settleMessage(messageId, "failed", error instanceof Error ? error.message : "It could not be put on the phone's list.", db, now)
    throw error
  }
}

/** Why a ticked chat's draft is not sent, in the words the answer counts it under. */
function skipWhy(match: MatchRow, words: string): string | null {
  if (match.sample) return "a sample"
  if (match.unmatchedAt || match.endedAt || match.movedToTextAt || match.dateOutcome === "no_spark") return "over"
  if (match.flaggedReason) return "flagged"
  if (!match.draft) return "with no draft waiting"
  if (match.draft.trim() !== words.trim()) return "with a draft that changed since"
  return null
}

export type SentDrafts = { sent: string[]; skipped: number; left: number; words: string }

/**
 * Send drafts on the ticked chats: each one's draft goes exactly as the
 * confirm showed it, once. A chat that is flagged, over, a sample or without
 * that draft now is skipped and counted. An app's hour of messages running
 * out leaves the rest of its drafts waiting, and says how many.
 */
export async function sendTickedDrafts(member: DatingMember, items: Array<{ matchId: string; text: string }>, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<SentDrafts> {
  const sent: string[] = []
  const skipped = new Map<string, number>()
  const held = new Map<string, number>()
  const full = new Map<string, string>()
  for (const item of items) {
    // Another member's chat, or one deleted since, is skipped like any other that can't be sent.
    const match = await ownMatch(member, item.matchId, db).catch(() => null)
    const why = match ? skipWhy(match, item.text) : "gone"
    if (!match || why) {
      skipped.set(why ?? "gone", (skipped.get(why ?? "gone") ?? 0) + 1)
      continue
    }
    if (!full.has(match.accountId)) {
      const { messagesPerHour } = await readDatingSettings(match.accountId, db)
      if ((await recentMessagesLeft(match.accountId, messagesPerHour, db, now)) <= 0) full.set(match.accountId, `${messagesPerHour} messages an hour`)
    }
    const limit = full.get(match.accountId)
    if (limit) {
      held.set(limit, (held.get(limit) ?? 0) + 1)
      continue
    }
    try {
      await sendFromMember(match, item.text, db, now)
      sent.push(match.id)
    } catch (error) {
      // Quiet hours, a paused app or a phone switched off stops the app's rest too, for the same reason.
      const words = error instanceof Error ? error.message.replace(/\.$/, "") : "it could not be put on the phone's list"
      full.set(match.accountId, words)
      held.set(words, (held.get(words) ?? 0) + 1)
    }
  }
  const left = [...held.values()].reduce((sum, count) => sum + count, 0)
  const words = [
    `${sent.length} sent to the phone`,
    ...[...held].map(([why, count]) => `${count} left: ${why}`),
    ...[...skipped].map(([why, count]) => `${count} skipped, ${why}`),
  ].join(", ")
  return { sent, skipped: [...skipped.values()].reduce((sum, count) => sum + count, 0), left, words: `${words}.` }
}
