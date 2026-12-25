import { and, eq, gt, gte, inArray, isNull, lte, max, ne, or } from "drizzle-orm"

import { automaticGate, ON_A_DATE_MS, type Gate } from "@/lib/dating/send-gate"
import { theirZone, type TheirZone } from "@/lib/dating/their-zone"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { dateChats, dateMatches, dateMessages, dateProfiles } from "@/server/tinder/schema"

import { memberIsOwner, type DatingMember } from "./members"
import { memberZone } from "./zone"

/**
 * The facts `automaticGate` decides on, read for many leads at once. The pass
 * asks before it sends, the phone's list asks again as the phone takes the
 * walk, and the dashboard shows the same answer in words, so none of them can
 * disagree (section C of "features/12").
 */

type MatchRow = typeof dateMatches.$inferSelect

/** One message that may go out by itself: the lead, and the chat it goes in. */
export type GateQuestion = { match: MatchRow; chatId: string | null }

/** Each lead's clock, by the match's id. */
export async function theirZones(member: DatingMember, matches: MatchRow[], db: CustomShellDb = defaultDb): Promise<Map<string, TheirZone>> {
  const cardIds = matches.flatMap((match) => (match.profileId ? [match.profileId] : []))
  const [zone, cards, chats] = await Promise.all([
    memberZone(member, db),
    cardIds.length ? db.select({ id: dateProfiles.id, livesIn: dateProfiles.livesIn }).from(dateProfiles).where(inArray(dateProfiles.id, cardIds)) : [],
    matches.length
      ? db
          .select({ matchId: dateChats.matchId, address: dateChats.address })
          .from(dateChats)
          .where(inArray(dateChats.matchId, matches.map((match) => match.id)))
      : [],
  ])
  const livesIn = new Map(cards.map((card) => [card.id, card.livesIn]))
  return new Map(
    matches.map((match) => [
      match.id,
      theirZone(
        {
          zonePicked: match.zonePicked,
          zoneSaid: match.zoneSaid,
          livesIn: livesIn.get(match.profileId ?? "") ?? "",
          number: match.theirNumber.startsWith("+") ? match.theirNumber : (chats.find((chat) => chat.matchId === match.id && chat.address.startsWith("+"))?.address ?? ""),
        },
        zone || "UTC"
      ),
    ])
  )
}

/** Whether each message may go now, by the match's id. All of one member's. */
export async function automaticGates(member: DatingMember, questions: GateQuestion[], db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<Map<string, Gate>> {
  if (!questions.length) return new Map()
  const ids = questions.map(({ match }) => match.id)
  const chatIds = questions.flatMap(({ chatId }) => (chatId ? [chatId] : []))
  const [zones, read, quiet, dates] = await Promise.all([
    theirZones(member, questions.map(({ match }) => match), db),
    db
      .select({ matchId: dateMessages.matchId, at: max(dateMessages.createdAt) })
      .from(dateMessages)
      .where(and(inArray(dateMessages.matchId, ids), eq(dateMessages.direction, "in")))
      .groupBy(dateMessages.matchId),
    chatIds.length
      ? db
          .select({ id: dateChats.id, until: dateChats.aiQuietUntil, lookedUpAt: dateChats.lookedUpAt, heardAt: max(dateMessages.createdAt) })
          .from(dateChats)
          // Only what came since the chat was opened: a corrected number has the old one's messages above it.
          .leftJoin(dateMessages, and(eq(dateMessages.chatId, dateChats.id), eq(dateMessages.direction, "in"), gte(dateMessages.createdAt, dateChats.startedAt)))
          .where(inArray(dateChats.id, chatIds))
          .groupBy(dateChats.id)
      : [],
    db
      .select({ id: dateMatches.id, dateAt: dateMatches.dateAt })
      .from(dateMatches)
      .where(
        and(
          memberIsOwner(dateMatches, member),
          eq(dateMatches.sample, false),
          lte(dateMatches.dateAt, now),
          gt(dateMatches.dateAt, new Date(now.getTime() - ON_A_DATE_MS)),
          // They couldn't make it, so the member is on no date.
          isNull(dateMatches.otherDayAt),
          or(isNull(dateMatches.dateOutcome), ne(dateMatches.dateOutcome, "missed"))
        )
      ),
  ])
  return new Map(
    questions.map(({ match, chatId }) => {
      const ends = dates.flatMap((date) => (date.id !== match.id && date.dateAt ? [date.dateAt.getTime() + ON_A_DATE_MS] : []))
      const chat = quiet.find((each) => each.id === chatId)
      const gate = automaticGate(
        {
          lead: match,
          readAt: read.find((row) => row.matchId === match.id)?.at ?? null,
          newNumber: chat !== undefined && !chat.lookedUpAt && !chat.heardAt,
          quietUntil: chatId ? (chat?.until ?? null) : match.aiQuietUntil,
          zone: zones.get(match.id)?.zone ?? "UTC",
          onADateUntil: ends.length ? new Date(Math.max(...ends)) : null,
        },
        now
      )
      return [match.id, gate]
    })
  )
}
