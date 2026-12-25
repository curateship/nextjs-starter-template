import { and, eq, gt, gte, isNull, lte, ne, sql } from "drizzle-orm"

import { endsWithQuestion, placeParts } from "@/lib/dating/chat-words"
import { daysOffered, nextFreeEvenings } from "@/lib/dating/date-talk"
import { appName, isChatApp } from "@/lib/dating/options"
import { phoneDay } from "@/lib/dating/phone-clock"
import type { DatingSettings } from "@/lib/dating/settings"
import type { CustomShellDb } from "@/server/db"
import { phoneHour } from "@/server/tinder/limits"
import { customShellUsers } from "@/server/schema"
import { dateMatches, dateMessages } from "@/server/tinder/schema"

import { readyChatApps } from "./accounts"
import { appOf } from "./ai-call"
import type { Conversation } from "./conversation"
import { memberIsOwner, type DatingMember } from "./members"
import type { MoveForAi } from "./prompts/draft-reply"
import { readDatingSettings } from "./settings"

/**
 * What one draft is told beside the conversation (task "features/12"): the
 * move it offers after a yes, the evenings and places still free to offer,
 * whether the week has room for another date, and how the other person writes.
 */

type MatchRow = typeof dateMatches.$inferSelect

const DAY_MS = 86_400_000

/** A date that starts from this hour on takes the evening. */
const EVENING_FROM = 16

/** A joke is not brought back again for this long. */
const JOKE_REST_MS = 7 * DAY_MS

/**
 * The move a draft on the dating app offers (part 11; Tyler, 24 Dec 2026:
 * "Only after they say yes"): the first app in the member's order with a
 * number to give, or the question which one they use. Only once they said
 * yes, at or above Move at score, and once for a lead: ignored or turned
 * down, it never comes back by itself.
 */
export async function moveToOffer(match: MatchRow, conversation: Pick<Conversation, "place" | "chats" | "card">, settings: DatingSettings, db: CustomShellDb): Promise<MoveForAi | null> {
  const { place, chats, card } = conversation
  if (place.chat || chats.length || !match.dateAcceptedAt || match.dateOutcome || match.moveSuggestedAt || match.stayHereAt) return null
  if (card?.aiScore === null || card?.aiScore === undefined || card.aiScore < settings.moveAtScore) return null
  const ready = await readyChatApps(match, db)
  if (!ready.length) return null
  for (const account of ready) {
    const { giveAddress } = await readDatingSettings(account.id, db)
    if (giveAddress) return { app: appName(account.app), address: giveAddress }
  }
  return { ask: ready.map((account) => appName(account.app)) }
}

/**
 * The evenings still free to offer this lead: the member's own, without one
 * that has a date on it or was offered to somebody who has not answered yet
 * (part 48).
 */
export async function eveningsToOffer(match: MatchRow, settings: Pick<DatingSettings, "freeEvenings">, timeZone: string, db: CustomShellDb, now: Date): Promise<string[]> {
  const others = and(memberIsOwner(dateMatches, match), ne(dateMatches.id, match.id), eq(dateMatches.sample, false))
  const [dates, offers] = await Promise.all([
    db
      .select({ at: dateMatches.dateAt })
      .from(dateMatches)
      .where(and(others, isNull(dateMatches.dateOutcome), gt(dateMatches.dateAt, now), lte(dateMatches.dateAt, new Date(now.getTime() + 8 * DAY_MS)))),
    db
      .select({ text: sql<string>`concat(${dateMessages.text}, ' ', ${dateMessages.english})`, at: dateMessages.sentAt })
      .from(dateMessages)
      .innerJoin(dateMatches, eq(dateMatches.id, dateMessages.matchId))
      .where(
        and(
          others,
          isNull(dateMatches.unmatchedAt),
          isNull(dateMatches.endedAt),
          eq(dateMessages.namesDay, true),
          eq(dateMessages.status, "sent"),
          gte(dateMessages.sentAt, new Date(now.getTime() - 7 * DAY_MS)),
          sql`not exists (select 1 from "date_messages" "answer" where "answer"."match_id" = ${dateMessages.matchId} and "answer"."direction" = 'in' and "answer"."created_at" > ${dateMessages.sentAt})`
        )
      ),
  ])
  const taken = new Set([
    ...dates.flatMap(({ at }) => (at && phoneHour(timeZone, at) >= EVENING_FROM ? [phoneDay(timeZone, at)] : [])),
    ...offers.flatMap(({ text, at }) => (at ? daysOffered(text, phoneDay(timeZone, at)) : [])),
  ])
  return nextFreeEvenings(settings.freeEvenings, phoneDay(timeZone, now), taken)
}

/** The usual places as the AI is given them: "Bar Lucca (wine, quiet)". It picks one and never makes one up. */
export function placesToOffer(settings: Pick<DatingSettings, "usualPlaces">): string[] {
  return settings.usualPlaces.map((line) => {
    const { name, about } = placeParts(line)
    return about ? `${name} (${about})` : name
  })
}

/** Whether the next 7 days have as many dates as the member allows (part 50). A yes this lead already gave goes on. */
export async function weekIsFull(match: MatchRow, settings: Pick<DatingSettings, "datesPerWeek">, db: CustomShellDb, now: Date): Promise<number | null> {
  if (settings.datesPerWeek === null || (match.dateAcceptedAt && !match.dateOutcome)) return null
  const count = await datesAhead(match, db, now)
  return count >= settings.datesPerWeek ? count : null
}

async function datesAhead(member: DatingMember, db: CustomShellDb, now: Date): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(dateMatches)
    .where(and(memberIsOwner(dateMatches, member), eq(dateMatches.sample, false), isNull(dateMatches.dateOutcome), gt(dateMatches.dateAt, now), lte(dateMatches.dateAt, new Date(now.getTime() + 7 * DAY_MS))))
  return row?.count ?? 0
}

/** How they write, and what the two share: their last five lengths, whether we only ask, and the jokes that had a week's rest. */
export function waysToWrite(match: Pick<MatchRow, "jokes">, messages: Conversation["messages"], now: Date): { theirLengths: number[]; manyQuestions: boolean; jokes: string[] } {
  const written = messages.filter((message) => message.kind === "text")
  return {
    theirLengths: written.filter((message) => message.direction === "in").slice(-5).map((message) => message.text.length),
    manyQuestions:
      written
        .filter((message) => message.direction === "out")
        .slice(-3)
        .filter((message) => endsWithQuestion(message.text)).length >= 2,
    jokes: match.jokes.filter((joke) => !joke.deleted && (!joke.usedAt || now.getTime() - new Date(joke.usedAt).getTime() >= JOKE_REST_MS)).map((joke) => joke.text),
  }
}

/** The photos they sent since our last message, the newest three (part 37). */
export function photosSinceOurs(messages: Conversation["messages"]): string[] {
  const lastOurs = messages.map((message) => message.direction).lastIndexOf("out")
  return messages
    .slice(lastOurs + 1)
    .flatMap((message) => (message.photoId ? [message.photoId] : []))
    .slice(-3)
}

/** Who the member is and where they met, for the first message to a new number. `metOn` is empty for a lead added by hand. */
export async function helloFor(match: MatchRow, db: CustomShellDb): Promise<{ memberName: string; metOn: string }> {
  const [member] = await db.select({ name: customShellUsers.name }).from(customShellUsers).where(eq(customShellUsers.id, match.userId)).limit(1)
  const app = match.fromApp ?? (await appOf(match.accountId, db))
  return { memberName: member?.name.trim().split(/\s+/)[0] ?? "", metOn: isChatApp(app) ? "" : appName(app) }
}
