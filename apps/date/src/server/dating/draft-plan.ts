import { and, eq, gt, gte, isNotNull, isNull, lte, ne, or, sql } from "drizzle-orm"

import { endsWithQuestion, placeParts } from "@/lib/dating/chat-words"
import { nextDayNamed, nextFreeSlots, partOfDay, pickedTime, slotsInWords, type DatePick, type DateSlot, type Taken } from "@/lib/dating/date-slots"
import { namesADay } from "@/lib/dating/date-talk"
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
 * move it offers after a yes, the times and places still free to offer, what
 * they picked of them, whether the week has room for another date, and how the other person writes.
 */

type MatchRow = typeof dateMatches.$inferSelect

const DAY_MS = 86_400_000

/** A joke is not brought back again for this long. */
const JOKE_REST_MS = 7 * DAY_MS

/**
 * The move a draft on the dating app offers (part 11; Tyler, 24 Dec 2026:
 * "Only after they say yes"): the first app in the member's order with a
 * number to give, or the question which one they use. Only once they said
 * yes, at or above Move at score, and once for a lead: ignored or turned
 * down, it never comes back by itself. Never on a yes the member set by hand.
 */
export async function moveToOffer(match: MatchRow, conversation: Pick<Conversation, "place" | "chats" | "card">, settings: DatingSettings, db: CustomShellDb): Promise<MoveForAi | null> {
  const { place, chats, card } = conversation
  if (place.chat || chats.length || !match.dateAcceptedAt || match.yesByHand || match.dateOutcome || match.moveSuggestedAt || match.stayHereAt) return null
  if (card?.aiScore === null || card?.aiScore === undefined || card.aiScore < settings.moveAtScore) return null
  const ready = await readyChatApps(match, db)
  if (!ready.length) return null
  for (const account of ready) {
    const { giveAddress } = await readDatingSettings(account.id, db)
    if (giveAddress) return { app: appName(account.app), address: giveAddress }
  }
  return { ask: ready.map((account) => appName(account.app)) }
}

/** The times a message offered. One from before 0174 kept none, so its days are read off its words. */
function slotsOf(message: { slots: DateSlot[] | null; text: string; english: string; sentAt: Date | null }, timeZone: string): DateSlot[] {
  return message.slots ?? (message.sentAt ? slotsInWords(`${message.text}\n${message.english}`, phoneDay(timeZone, message.sentAt), [], false) : [])
}

/**
 * The times still free to offer this lead: the member's own, without a day
 * off, one that has a date on it or that somebody picked, or one offered to
 * somebody who has not answered yet (part 48). A date or an offer takes its evening or its
 * afternoon, and the other is still free. Somebody who can't make the day is
 * never given it again, or any other that was offered to them for this yes.
 */
export async function slotsToOffer(
  match: MatchRow,
  settings: Pick<DatingSettings, "freeEvenings" | "freeAfternoons" | "usualEveningTime" | "usualAfternoonTime" | "daysOff">,
  timeZone: string,
  db: CustomShellDb,
  now: Date
): Promise<DateSlot[]> {
  const others = and(memberIsOwner(dateMatches, match), ne(dateMatches.id, match.id), eq(dateMatches.sample, false))
  const offer = { slots: dateMessages.slots, text: dateMessages.text, english: dateMessages.english, sentAt: dateMessages.sentAt }
  const wentOut = and(eq(dateMessages.namesDay, true), eq(dateMessages.status, "sent"))
  const soon = and(gt(dateMatches.dateAt, now), lte(dateMatches.dateAt, new Date(now.getTime() + 8 * DAY_MS)))
  const [dates, offers, offeredThem] = await Promise.all([
    db
      .select({ at: dateMatches.dateAt, pick: dateMatches.datePick })
      .from(dateMatches)
      .where(and(others, isNull(dateMatches.dateOutcome), or(soon, isNotNull(dateMatches.datePick)))),
    db
      .select(offer)
      .from(dateMessages)
      .innerJoin(dateMatches, eq(dateMatches.id, dateMessages.matchId))
      .where(
        and(
          others,
          isNull(dateMatches.unmatchedAt),
          isNull(dateMatches.endedAt),
          wentOut,
          gte(dateMessages.sentAt, new Date(now.getTime() - 7 * DAY_MS)),
          sql`not exists (select 1 from "date_messages" "answer" where "answer"."match_id" = ${dateMessages.matchId} and "answer"."direction" = 'in' and "answer"."created_at" > ${dateMessages.sentAt})`
        )
      ),
    match.otherDayAt && match.dateAcceptedAt
      ? db
          .select(offer)
          .from(dateMessages)
          .where(and(eq(dateMessages.matchId, match.id), wentOut, gte(dateMessages.sentAt, match.dateAcceptedAt)))
      : [],
  ])
  const wholeDay = (day: string): Taken => ({ day, part: "day" })
  const taken: Taken[] = [
    ...settings.daysOff.map(wholeDay),
    ...dates.flatMap(({ at }) => (at ? [{ day: phoneDay(timeZone, at), part: partOfDay(phoneHour(timeZone, at)) }] : [])),
    ...dates.flatMap(({ pick }) => (pick ? [{ day: pick.day, part: partOfDay(Number(pick.time.slice(0, 2))) }] : [])),
    ...offers.flatMap((message) => slotsOf(message, timeZone)),
    ...offeredThem.flatMap((message) => slotsOf(message, timeZone)).map((slot) => wholeDay(slot.day)),
    ...(match.otherDayAt && match.dateAt ? [wholeDay(phoneDay(timeZone, match.dateAt))] : []),
  ]
  return nextFreeSlots(settings, phoneDay(timeZone, now), taken)
}

/** The last message that offered them a time for this yes, and all its words when it went as a few short ones. Null when none did. */
export function lastOffer(match: Pick<MatchRow, "dateAcceptedAt">, messages: Conversation["messages"], timeZone: string): { slots: DateSlot[]; words: string } | null {
  const { dateAcceptedAt } = match
  if (!dateAcceptedAt) return null
  const offer = messages.filter((message) => message.direction === "out" && message.namesDay && (message.sentAt ?? message.createdAt) >= dateAcceptedAt).at(-1)
  if (!offer) return null
  const parts = offer.batchId ? messages.filter((message) => message.batchId === offer.batchId) : [offer]
  return { slots: slotsOf(offer, timeZone), words: parts.map((part) => `${part.text}\n${part.english}`).join("\n") }
}

/**
 * The time they picked, for the window where the member sets it (Tyler, 25
 * Dec 2026: "Answer fills the date"). The AI only says which of the offered
 * times, or a weekday nobody offered; the day is worked out here. The place is
 * the usual one the offer named, and none when it named two and they no one of
 * them. Null when their line picks nothing.
 */
export function pickFrom(
  said: { pickedNumber: number; pickedDay: string; pickedTime: string },
  line: Conversation["messages"][number],
  offer: ReturnType<typeof lastOffer>,
  usualPlaces: readonly string[],
  timeZone: string
): DatePick | null {
  const named = namesADay(line.text) ? nextDayNamed(said.pickedDay, phoneDay(timeZone, line.sentAt ?? line.createdAt)) : null
  const slot = offer?.slots[said.pickedNumber - 1] ?? (named ? (offer?.slots.find((each) => each.day === named) ?? { day: named, part: "day" as const, time: "" }) : null)
  if (!slot) return null
  const placesIn = (words: string) => usualPlaces.map((place) => placeParts(place).name).filter((name) => words.toLowerCase().includes(name.toLowerCase()))
  const offered = placesIn(offer?.words ?? "")
  const theirs = placesIn(line.text)
  const place = theirs.length === 1 ? theirs[0] : offered.length === 1 ? offered[0] : ""
  return { day: slot.day, time: pickedTime(slot, line.text, said.pickedTime), place, line: line.text.slice(0, 1_000) }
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
