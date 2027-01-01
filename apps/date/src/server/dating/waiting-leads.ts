import { and, eq, inArray } from "drizzle-orm"

import { needsATime } from "@/lib/dating/date-slots"
import { buildLeads, countWaiting, type LeadChat } from "@/lib/dating/leads"
import { DEFAULT_DATING_RULES } from "@/lib/dating/settings"
import type { CustomShellDb } from "@/server/db"
import { dateMatches, dateProfiles } from "@/server/tinder/schema"

import { listAccounts, listChatAccounts } from "./accounts"
import { eveningsAnswered } from "./dates"
import { leadChatFacts, newestPerChat, strangerViews, type LeadChatFacts } from "./lead-chats"
import { memberIsOwner, type DatingMember } from "./members"
import { samePairs } from "./same-people"
import { rulesByAccount } from "./settings"

/**
 * How many leads wait on the member in a chat, on every app and chat app
 * together, for Pause swiping at (part 6 of "features/14"). It asks what the
 * dashboard's list asks (`leadChatFacts`, `buildLeads`), so the two name the
 * same number. Not counted: one put off with Later, a draft that sends
 * itself, a sample, and a card with no chat, since swiping makes those.
 */

/** The pass asks every 15 seconds and the count reads every chat, so one is kept this long. */
const KEEP_MS = 60_000
const kept = new Map<string, { at: number; leads: number }>()

export async function waitingLeads(member: DatingMember, db: CustomShellDb, now: Date): Promise<number> {
  const key = `${member.userId}|${member.workspaceId}`
  const last = kept.get(key)
  if (last && Math.abs(now.getTime() - last.at) < KEEP_MS) return last.leads
  const leads = await countNow(member, db, now)
  kept.set(key, { at: now.getTime(), leads })
  return leads
}

async function countNow(member: DatingMember, db: CustomShellDb, now: Date): Promise<number> {
  const [apps, chatApps, rules, pairs, chats] = await Promise.all([
    listAccounts(member, db),
    listChatAccounts(member, db),
    rulesByAccount(member, db),
    samePairs(member, db),
    db.select().from(dateMatches).where(and(memberIsOwner(dateMatches, member), eq(dateMatches.sample, false))),
  ])
  const accounts = [...apps, ...chatApps]
  const cardIds = chats.flatMap((chat) => (chat.profileId ? [chat.profileId] : []))
  const [newest, answered, strangers, cards] = await Promise.all([
    newestPerChat(chats.map((chat) => chat.id), db),
    timesAnswered(chats, db),
    strangerViews(member, chatApps, db, now),
    cardIds.length ? db.select({ id: dateProfiles.id, score: dateProfiles.aiScore }).from(dateProfiles).where(inArray(dateProfiles.id, cardIds)) : [],
  ])
  const scores = new Map(cards.map((card) => [card.id, card.score]))
  const appOf = (chat: ChatRow) => chat.fromApp ?? accounts.find((account) => account.id === chat.accountId)?.app ?? "tinder"
  const facts = await leadChatFacts(
    member,
    chats,
    { accounts, rulesOf: (accountId) => rules.get(accountId) ?? DEFAULT_DATING_RULES, newest, strangers, appOf, scoreOf: (chat) => scores.get(chat.profileId ?? "") ?? null },
    db,
    now
  )
  const rows = chats.map((chat) => ({ ...leadChatOf(chat, facts.get(chat.id) as LeadChatFacts, answered), app: appOf(chat), lastLine: "", trend: "too_early" as const }))
  return countWaiting(buildLeads([], rows, pairs, now))
}

type ChatRow = typeof dateMatches.$inferSelect

/** Of these leads, the ones who answered the times they were offered and still have none that suits. */
export function timesAnswered(chats: ChatRow[], db: CustomShellDb): Promise<Set<string>> {
  return eveningsAnswered(chats.filter((chat) => chat.eveningsOfferedAt && needsATime(chat) && !chat.dateOutcome).map((chat) => chat.id), db)
}

/** A chat's row as the list of leads reads it, but for its app and what only the screen shows: its last line and trend. */
export function leadChatOf(row: ChatRow, facts: LeadChatFacts, answered: ReadonlySet<string>): Omit<LeadChat, "app" | "lastLine" | "trend"> {
  return {
    id: row.id,
    profileId: row.profileId,
    theirName: row.theirName,
    ownName: row.ownName,
    ownScore: row.ownScore,
    photoId: row.photoId,
    lastMessageAt: row.lastMessageAt,
    matchedAt: row.matchedAt,
    ...facts,
    draft: row.draft,
    draftChatId: row.draftChatId,
    flagged: row.flaggedReason,
    messagesFromThem: row.messagesFromThem,
    messagesFromUs: row.messagesFromUs,
    unmatchedBy: row.unmatchedAt ? (row.unmatchedBy ?? "member") : null,
    ended: row.endedAt !== null,
    endedByMember: row.endedBy === "member",
    movedToText: row.movedToTextAt !== null,
    aiOff: row.aiOff,
    dateAccepted: row.dateAcceptedAt !== null,
    dateAt: row.dateAt,
    datePlace: row.datePlace,
    dateOutcome: row.dateOutcome,
    eveningsAnswered: answered.has(row.id),
    laterUntil: row.laterUntil,
    starred: row.starredAt !== null,
    sample: row.sample,
  }
}
