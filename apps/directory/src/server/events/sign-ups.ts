import {
  and,
  asc,
  count,
  eq,
  exists,
  gt,
  inArray,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm"

import {
  eventHasStarted,
  signUpsCloseAt,
  signUpsHaveClosed,
  toClock,
  wallClockAt,
  type EventWhen,
} from "@/lib/events/event-time"
import {
  cleanSignUpAnswer,
  cleanSignUpName,
  SIGN_UP_EMAIL_MAX,
  SIGN_UPS_PER_HOUR,
  signUpProblem,
} from "@/lib/events/sign-up-fields"
import { readScheduleStatus, type ScheduleStatus } from "@/lib/events/schedule-status"
import { SEAT_ALREADY_GONE } from "@/lib/my-dashboard/sentences"
import { enforceRateLimit, RateLimitError } from "@/server/auth/rate-limit"
import { uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { directoryListings } from "@/server/directory/schema"
import { siteTimeZone } from "@/server/directory/settings"
import { notOverAt, publishedEventsOnSite } from "@/server/events/listed-events"
import { listingOfEvent, livePlaceAddress, livePlaceName } from "@/server/events/place"
import {
  eventSignUps,
  eventSubmissions,
  siteEvents,
} from "@/server/events/schema"

/**
 * Free sign-ups for an event: a name and an email, no account, and an
 * optional number of seats.
 *
 * - **Seats are counted under a lock.** A sign-up locks the event's row
 *   before it counts, so two people racing for the last seat are taken one
 *   after the other and the second is told the event is full.
 * - **One live sign-up per email per event**, which the database also
 *   enforces. Signing up again with the same email writes nothing and says
 *   the same "You're on the list" as the first time, so the box cannot be
 *   used to find out whether somebody is going. Tyler chose that on
 *   24 Sep 2026.
 * - **Sign-ups close when the event starts**, by the site's clock, or the
 *   number of hours before it the admin chose on the event.
 * - **Removing someone** marks their row cancelled. That frees the seat, and
 *   the same email can sign up again while a seat is free. Tyler chose that
 *   on 24 Sep 2026.
 * - **A full event offers the waiting list instead.** The same box joins a
 *   queue, and `server/events/waiting-list.ts` holds everything that happens
 *   after that. A waiting row takes no seat; an offered one does.
 *
 * Each date of a repeating event is its own event, so it has its own seats and
 * its own list. Every read and write takes the site first.
 */

/** What the event page's sign-up box shows. Counts only, never names. */
export type SignUpBox = {
  /** How many seats there are, or null for no limit. */
  seats: number | null
  /** Seats still free, or null for no limit. */
  left: number | null
  full: boolean
  /** Sign-ups have closed, so nobody new can sign up. */
  closed: boolean
  /** Full, but the box takes names for the waiting list. */
  waitingList: boolean
  /**
   * When sign-ups close, as the site's wall clock ("2026-11-20T14:00"), when
   * that is earlier than the start and still to come. Null otherwise.
   */
  closesAt: string | null
  /** The event's own question under Email. Empty asks none. */
  question: string
  questionRequired: boolean
  /**
   * The listing's owner sent this event, so they see who signed up, names and
   * emails (task events/37, Part 7). The box says so.
   */
  hostSees: boolean
}

/**
 * Holds a seat: somebody who is coming, or somebody a seat is being held for
 * while they claim it. A seat under offer has to count, or the next visitor
 * would take it out from under the person who was just emailed.
 */
const holdsSeat = inArray(eventSignUps.status, ["confirmed", "offered"])

/** Coming, as opposed to waiting or holding an unclaimed offer. */
const isComing = eq(eventSignUps.status, "confirmed")

/** In the queue, holding no seat yet. */
const isWaiting = eq(eventSignUps.status, "waiting")

/**
 * On the list in any live sense. The database's unique index uses the same
 * three, so this is what "already signed up" means.
 */
const onTheList = inArray(eventSignUps.status, [
  "confirmed",
  "waiting",
  "offered",
])

/**
 * Whether a listing's owner sent this event from the business dashboard, or the main
 * event of this date: an approved owner's submission names it. That owner
 * sees who is coming, so the sign-up box tells visitors.
 *
 * Its own query rather than a subquery in the box's select, because Drizzle
 * leaves the table off a column inside raw SQL in a one-table select, and the
 * subquery would then compare its own columns with each other.
 */
async function sentByOwner(
  eventIds: string[],
  database: CustomShellDb
): Promise<boolean> {
  const [row] = await database
    .select({ id: eventSubmissions.id })
    .from(eventSubmissions)
    .where(
      and(
        inArray(eventSubmissions.eventId, eventIds),
        eq(eventSubmissions.fromOwner, true),
        eq(eventSubmissions.status, "approved"),
        isNull(eventSubmissions.changesEventId)
      )
    )
    .limit(1)
  return Boolean(row)
}

async function seatsTaken(
  eventId: string,
  database: CustomShellDb
): Promise<number> {
  const [row] = await database
    .select({ taken: count() })
    .from(eventSignUps)
    .where(and(eq(eventSignUps.eventId, eventId), holdsSeat))
  return row?.taken ?? 0
}

/**
 * A published event's sign-up box, or null when it takes no sign-ups. Read on
 * every visit, after the page cache, so the seats left are never stale.
 */
export async function signUpBoxFor(
  siteId: string,
  eventId: string,
  timeZone: string,
  at: Date,
  database: CustomShellDb = db
): Promise<SignUpBox | null> {
  const [event] = await database
    .select({
      takesSignUps: siteEvents.takesSignUps,
      seats: siteEvents.seats,
      startDate: siteEvents.startDate,
      startTime: siteEvents.startTime,
      signUpsCloseHours: siteEvents.signUpsCloseHours,
      signUpQuestion: siteEvents.signUpQuestion,
      signUpQuestionRequired: siteEvents.signUpQuestionRequired,
      seriesId: siteEvents.seriesId,
      scheduleStatus: siteEvents.scheduleStatus,
    })
    .from(siteEvents)
    .where(
      and(
        eq(siteEvents.id, eventId),
        eq(siteEvents.workspaceId, siteId),
        eq(siteEvents.status, "published")
      )
    )
    .limit(1)
  if (!event?.takesSignUps) return null

  const taken = await seatsTaken(eventId, database)
  const left = event.seats === null ? null : Math.max(0, event.seats - taken)
  // A cancelled or postponed event takes nobody new (task events/27). The
  // page's banner says why, so the box only says sign-ups have closed.
  const closed =
    readScheduleStatus(event.scheduleStatus) !== "scheduled" ||
    signUpsHaveClosed(event, event.signUpsCloseHours, timeZone, at)
  return {
    closesAt:
      event.signUpsCloseHours && !closed
        ? signUpsCloseAt(event, event.signUpsCloseHours)
        : null,
    question: event.signUpQuestion,
    questionRequired:
      Boolean(event.signUpQuestion) && event.signUpQuestionRequired,
    hostSees: await sentByOwner(
      event.seriesId ? [eventId, event.seriesId] : [eventId],
      database
    ),
    seats: event.seats,
    left,
    full: left === 0,
    closed,
    // Only a full event that has not started: with seats free there is
    // nothing to wait for, and once it has started nothing can free up in
    // time to matter.
    waitingList: left === 0 && !closed,
  }
}

/**
 * Somebody's place in the queue, counting from 1. Worked out from the times
 * rather than stored, so removing the person in front moves everybody behind
 * them up without a second write.
 */
async function queuePlace(
  eventId: string,
  person: { id: string; createdAt: Date },
  database: CustomShellDb
): Promise<number> {
  const [row] = await database
    .select({ ahead: count() })
    .from(eventSignUps)
    .where(
      and(
        eq(eventSignUps.eventId, eventId),
        isWaiting,
        // The same order the offers go out in, ties and all, so the number a
        // person is told is the number of offers that have to happen first.
        or(
          lt(eventSignUps.createdAt, person.createdAt),
          and(
            eq(eventSignUps.createdAt, person.createdAt),
            lt(eventSignUps.id, person.id)
          )
        )
      )
    )
  return (row?.ahead ?? 0) + 1
}

type SignUpOutcome =
  | { outcome: "signed-up" }
  /** On the waiting list, at `place`, counting from 1. */
  | { outcome: "waiting"; place: number }
  /** A seat is already being held for this email, and the link is in an inbox. */
  | { outcome: "offered" }
  | { outcome: "refused"; problem: string }

export const SIGN_UPS_CLOSED = "Sign-ups have closed. The event has started."
export const SIGN_UPS_CLOSED_EARLY = "Sign-ups for this event have closed."
const EVENT_IS_OFF: Record<"cancelled" | "postponed", string> = {
  cancelled: "This event is cancelled, so it is not taking sign-ups.",
  postponed: "This event is postponed, so it is not taking sign-ups until it has a new date.",
}
const NOT_TAKING = "This event is not taking sign-ups."

/**
 * One visitor signing up, in this order: the name and email are checked, then
 * the hourly limit is counted, then the seat is taken. A typo costs nothing,
 * and the limit is counted before the event is looked up, so the box is not an
 * unmetered way to ask whether an id is an event here.
 */
export async function signUpForEvent(
  siteId: string,
  eventId: string,
  input: { name: string; email: string; answer?: string },
  context: { ip: string; at?: Date },
  database: CustomShellDb = db
): Promise<SignUpOutcome> {
  const problem = signUpProblem(input)
  if (problem) return { outcome: "refused", problem }

  try {
    await enforceRateLimit(
      `event-sign-up:${siteId}:${context.ip}`,
      { maxAttempts: SIGN_UPS_PER_HOUR, windowSeconds: 60 * 60 },
      database
    )
  } catch (error) {
    if (error instanceof RateLimitError) {
      return {
        outcome: "refused",
        problem: `You have signed up ${SIGN_UPS_PER_HOUR} times in the last hour, which is as many as this site takes. Please try again in an hour.`,
      }
    }
    throw error
  }

  const name = cleanSignUpName(input.name)
  const email = input.email.trim().toLowerCase().slice(0, SIGN_UP_EMAIL_MAX)
  const at = context.at ?? new Date()
  const timeZone = await siteTimeZone(siteId, database)

  return database.transaction(async (tx) => {
    // The lock: a second sign-up for this event waits here until the first
    // has counted and written, so its count includes the first one's seat.
    const [event] = await tx
      .select({
        takesSignUps: siteEvents.takesSignUps,
        seats: siteEvents.seats,
        startDate: siteEvents.startDate,
        startTime: siteEvents.startTime,
        signUpsCloseHours: siteEvents.signUpsCloseHours,
        signUpQuestion: siteEvents.signUpQuestion,
        signUpQuestionRequired: siteEvents.signUpQuestionRequired,
        seriesId: siteEvents.seriesId,
        scheduleStatus: siteEvents.scheduleStatus,
        noticeNumber: siteEvents.noticeNumber,
      })
      .from(siteEvents)
      .where(
        and(
          eq(siteEvents.id, eventId),
          eq(siteEvents.workspaceId, siteId),
          eq(siteEvents.status, "published")
        )
      )
      .for("update")
    if (!event?.takesSignUps) {
      return { outcome: "refused" as const, problem: NOT_TAKING }
    }
    const going = readScheduleStatus(event.scheduleStatus)
    if (going !== "scheduled") {
      return { outcome: "refused" as const, problem: EVENT_IS_OFF[going] }
    }
    if (eventHasStarted(event, timeZone, at)) {
      return { outcome: "refused" as const, problem: SIGN_UPS_CLOSED }
    }
    if (signUpsHaveClosed(event, event.signUpsCloseHours, timeZone, at)) {
      return { outcome: "refused" as const, problem: SIGN_UPS_CLOSED_EARLY }
    }
    const answer = event.signUpQuestion
      ? cleanSignUpAnswer(input.answer ?? "")
      : ""
    if (event.signUpQuestion && event.signUpQuestionRequired && !answer) {
      return {
        outcome: "refused" as const,
        problem: `Answer "${event.signUpQuestion}" to sign up.`,
      }
    }

    const [already] = await tx
      .select({
        id: eventSignUps.id,
        status: eventSignUps.status,
        createdAt: eventSignUps.createdAt,
      })
      .from(eventSignUps)
      .where(
        and(
          eq(eventSignUps.eventId, eventId),
          eq(eventSignUps.email, email),
          onTheList
        )
      )
      .limit(1)
    if (already) {
      // The same answer as a new sign-up would get, so nobody learns who is
      // going by typing somebody else's address. Nothing is written either
      // way.
      //
      // The waiting list bends that a little, on purpose: it answers with
      // the real place, so typing somebody else's address on a full event
      // does say they are on the queue. Telling a real person a made-up
      // place would send them to an event they have no seat at, and that is
      // the worse of the two.
      if (already.status === "confirmed")
        return { outcome: "signed-up" as const }
      if (already.status === "offered") return { outcome: "offered" as const }
      return {
        outcome: "waiting" as const,
        place: await queuePlace(eventId, already, tx),
      }
    }

    const full =
      event.seats !== null && (await seatsTaken(eventId, tx)) >= event.seats

    const id = uuid()
    await tx.insert(eventSignUps).values({
      id,
      workspaceId: siteId,
      eventId,
      name,
      email,
      answer,
      // The box said "The host sees your name and email" on this event, so
      // the listing's owner may see this sign-up.
      hostTold: await sentByOwner(
        event.seriesId ? [eventId, event.seriesId] : [eventId],
        tx
      ),
      status: full ? "waiting" : "confirmed",
      // They signed up on the page as it is now, so they have nothing to be
      // told about a change made before this.
      toldNotice: event.noticeNumber,
      createdAt: at,
    })
    // Written first, then counted, so the answer includes this row and the
    // first person to join a queue is told they are 1st, not 0th.
    return full
      ? {
          outcome: "waiting" as const,
          place: await queuePlace(eventId, { id, createdAt: at }, tx),
        }
      : { outcome: "signed-up" as const }
  })
}

/** A person on an event's list, for Admin → Events. */
export type EventSignUp = {
  id: string
  name: string
  email: string
  /** Their answer to the event's question, or empty. */
  answer: string
  createdAt: Date
}

/** Who is coming to one event, first to sign up first. */
export async function listSignUps(
  workspaceId: string,
  eventId: string,
  database: CustomShellDb = db
): Promise<EventSignUp[]> {
  return database
    .select({
      id: eventSignUps.id,
      name: eventSignUps.name,
      email: eventSignUps.email,
      answer: eventSignUps.answer,
      createdAt: eventSignUps.createdAt,
    })
    .from(eventSignUps)
    .where(
      and(
        eq(eventSignUps.workspaceId, workspaceId),
        eq(eventSignUps.eventId, eventId),
        isComing
      )
    )
    .orderBy(asc(eventSignUps.createdAt), asc(eventSignUps.id))
}

/** Somebody in the queue, for the Sign-ups card in Admin → Events. */
export type EventWaitingPerson = EventSignUp & {
  /** When the seat being held for them passes on, or null while they wait. */
  offerExpiresAt: Date | null
}

/**
 * The queue for one event, front first. The person holding an offer is first,
 * because the offer went to whoever was at the front.
 */
export async function listWaitingList(
  workspaceId: string,
  eventId: string,
  database: CustomShellDb = db
): Promise<EventWaitingPerson[]> {
  return database
    .select({
      id: eventSignUps.id,
      name: eventSignUps.name,
      email: eventSignUps.email,
      answer: eventSignUps.answer,
      createdAt: eventSignUps.createdAt,
      offerExpiresAt: eventSignUps.offerExpiresAt,
    })
    .from(eventSignUps)
    .where(
      and(
        eq(eventSignUps.workspaceId, workspaceId),
        eq(eventSignUps.eventId, eventId),
        inArray(eventSignUps.status, ["waiting", "offered"])
      )
    )
    .orderBy(asc(eventSignUps.createdAt), asc(eventSignUps.id))
}

/** What adding somebody by hand did. */
export type AddByHandOutcome =
  | { outcome: "added" }
  /** Put on the waiting list, at `place`, counting from 1. */
  | { outcome: "waiting"; place: number }
  /** Every seat is taken and the admin has not said what to do. */
  | { outcome: "full" }
  | { outcome: "refused"; problem: string }

/**
 * An admin adding somebody to an event's list by hand, for a booking taken by
 * phone (task events/37, Part 6). The name and email are both asked for and
 * checked the same way the public box checks them, and one email is still
 * one place on the list.
 *
 * It goes through the same lock as a visitor's sign-up, so it counts the same
 * seats. A full event answers "full" first; the admin then picks `whenFull`:
 * "over" adds them anyway, over the limit, and "waiting" puts them at the back
 * of the queue. No hourly limit, no hidden box, and no closing time, because
 * only the site's own admins can reach it.
 */
export async function addSignUpByHand(
  siteId: string,
  eventId: string,
  input: {
    name: string
    email: string
    answer?: string
    whenFull?: "over" | "waiting"
  },
  at: Date = new Date(),
  database: CustomShellDb = db
): Promise<AddByHandOutcome> {
  const problem = signUpProblem(input, "their")
  if (problem) return { outcome: "refused", problem }
  const name = cleanSignUpName(input.name)
  const email = input.email.trim().toLowerCase().slice(0, SIGN_UP_EMAIL_MAX)

  return database.transaction(async (tx) => {
    const [event] = await tx
      .select({
        seats: siteEvents.seats,
        signUpQuestion: siteEvents.signUpQuestion,
        noticeNumber: siteEvents.noticeNumber,
      })
      .from(siteEvents)
      .where(and(eq(siteEvents.id, eventId), eq(siteEvents.workspaceId, siteId)))
      .for("update")
    if (!event) {
      return { outcome: "refused" as const, problem: "That event is not on this site." }
    }

    const [already] = await tx
      .select({ id: eventSignUps.id })
      .from(eventSignUps)
      .where(
        and(
          eq(eventSignUps.eventId, eventId),
          eq(eventSignUps.email, email),
          onTheList
        )
      )
      .limit(1)
    if (already) {
      return {
        outcome: "refused" as const,
        problem: `${email} is already on this event's list.`,
      }
    }

    const full =
      event.seats !== null && (await seatsTaken(eventId, tx)) >= event.seats
    if (full && !input.whenFull) return { outcome: "full" as const }
    const waiting = full && input.whenFull === "waiting"

    const id = uuid()
    await tx.insert(eventSignUps).values({
      id,
      workspaceId: siteId,
      eventId,
      name,
      email,
      answer: event.signUpQuestion ? cleanSignUpAnswer(input.answer ?? "") : "",
      status: waiting ? "waiting" : "confirmed",
      // The admin adding them knows the event as it is now.
      toldNotice: event.noticeNumber,
      createdAt: at,
    })
    return waiting
      ? {
          outcome: "waiting" as const,
          place: await queuePlace(eventId, { id, createdAt: at }, tx),
        }
      : { outcome: "added" as const }
  })
}

/**
 * Takes somebody off, wherever they were: coming, waiting, or holding an
 * offer. Removing one of the first two frees a seat that the background pass
 * then offers to the front of the queue.
 */
export async function removeSignUp(
  workspaceId: string,
  signUpId: string,
  database: CustomShellDb = db
): Promise<void> {
  const removed = await database
    .update(eventSignUps)
    // Their claim link stops working at once: only an 'offered' row can be
    // claimed. The token is kept so the link says what happened rather than
    // pretending it was never sent.
    .set({ status: "cancelled", cancelledAt: new Date() })
    .where(
      and(
        eq(eventSignUps.id, signUpId),
        eq(eventSignUps.workspaceId, workspaceId),
        onTheList
      )
    )
    .returning({ id: eventSignUps.id })
  if (!removed.length) {
    throw new Error("That person is no longer on the list.")
  }
}

/** One event a member signed up for or waits for, for their dashboard. */
export type MySignUp = EventWhen & {
  id: string
  title: string
  slug: string
  summary: string
  placeName: string
  placeAddress: string
  status: "confirmed" | "waiting" | "offered"
  /** Where they are in the line, from 1. Null unless they are waiting. */
  place: number | null
  /** When an offered seat passes to the next person. Null unless one is offered. */
  offerEndsAt: Date | null
  scheduleStatus: ScheduleStatus
  /** It has started, so there is no seat left to give up. */
  started: boolean
}

/**
 * The events this email is signed up for or waiting for on this site, soonest
 * first, until each one is over (task directory/52, Part 5). An offer that ran
 * out a moment ago reads as waiting no more: the pass marks it within seconds.
 * The caller proves the email is the reader's own (`confirmedEmail`).
 */
export async function mySignUps(
  siteId: string,
  email: string,
  timeZone: string,
  at: Date = new Date(),
  database: CustomShellDb = db
): Promise<MySignUp[]> {
  const [nowDay = "", nowTime = ""] = wallClockAt(timeZone, at).split("T")
  const rows = await database
    .select({
      id: eventSignUps.id,
      eventId: eventSignUps.eventId,
      status: eventSignUps.status,
      offerEndsAt: eventSignUps.offerExpiresAt,
      title: siteEvents.title,
      slug: siteEvents.slug,
      summary: siteEvents.summary,
      placeName: livePlaceName,
      placeAddress: livePlaceAddress,
      startDate: siteEvents.startDate,
      startTime: siteEvents.startTime,
      endDate: siteEvents.endDate,
      endTime: siteEvents.endTime,
      scheduleStatus: siteEvents.scheduleStatus,
    })
    .from(eventSignUps)
    .innerJoin(siteEvents, eq(siteEvents.id, eventSignUps.eventId))
    .leftJoin(directoryListings, listingOfEvent)
    .where(
      and(
        eq(eventSignUps.workspaceId, siteId),
        eq(eventSignUps.email, email),
        onTheList,
        publishedEventsOnSite(siteId),
        notOverAt(nowDay, nowTime)
      )
    )
    .orderBy(asc(siteEvents.startDate), asc(siteEvents.startTime), asc(eventSignUps.id))
    .limit(100)
  const waitingFor = rows.filter((row) => row.status === "waiting").map((row) => row.eventId)
  const queue = waitingFor.length
    ? await database
        .select({ id: eventSignUps.id, eventId: eventSignUps.eventId })
        .from(eventSignUps)
        .where(and(inArray(eventSignUps.eventId, waitingFor), isWaiting))
        .orderBy(asc(eventSignUps.createdAt), asc(eventSignUps.id))
    : []
  return rows
    .filter((row) => row.status !== "offered" || (row.offerEndsAt !== null && row.offerEndsAt > at))
    .map(({ eventId, offerEndsAt, ...row }) => {
      const when = {
        startDate: row.startDate,
        startTime: toClock(row.startTime),
        endDate: row.endDate,
        endTime: row.endTime ? toClock(row.endTime) : null,
      }
      const line = queue.filter((each) => each.eventId === eventId)
      return {
        ...row,
        ...when,
        status: row.status as MySignUp["status"],
        place: row.status === "waiting" ? line.findIndex((each) => each.id === row.id) + 1 : null,
        offerEndsAt: row.status === "offered" ? offerEndsAt : null,
        scheduleStatus: readScheduleStatus(row.scheduleStatus),
        started: eventHasStarted(when, timeZone, at),
      }
    })
}

/**
 * Gives up a seat, a place in line or an offer. The background pass offers a
 * seat that frees to the next person waiting, as it does for any other.
 */
export async function giveUpMySeat(siteId: string, email: string, signUpId: string, database: CustomShellDb = db): Promise<void> {
  const [gone] = await database
    .update(eventSignUps)
    .set({ status: "cancelled", cancelledAt: new Date() })
    .where(
      and(eq(eventSignUps.id, signUpId), eq(eventSignUps.workspaceId, siteId), eq(eventSignUps.email, email), onTheList)
    )
    .returning({ id: eventSignUps.id })
  if (!gone) throw new Error(SEAT_ALREADY_GONE)
}

/**
 * An event somebody is signed up for or waiting for. Changing a repeat keeps
 * such a date rather than deleting it, so nobody's place is thrown away.
 */
export function holdsSignUps(database: CustomShellDb) {
  return exists(
    database
      .select({ one: sql`1` })
      .from(eventSignUps)
      .where(and(eq(eventSignUps.eventId, siteEvents.id), onTheList))
  )
}

const DAY_MS = 24 * 60 * 60 * 1000

/** People who signed up to the events at each of these listings in the last 30 days, and in the 30 before. Counts only, never who. */
export async function signUpsAtListings(
  siteId: string,
  listingIds: string[],
  at: Date = new Date(),
  database: CustomShellDb = db
): Promise<Map<string, { now: number; before: number }>> {
  if (!listingIds.length) return new Map()
  const month = new Date(at.getTime() - 30 * DAY_MS).toISOString()
  const rows = await database
    .select({
      listingId: siteEvents.listingId,
      now: sql<number>`count(*) filter (where ${eventSignUps.createdAt} > ${month}::timestamptz)::int`,
      before: sql<number>`count(*) filter (where ${eventSignUps.createdAt} <= ${month}::timestamptz)::int`,
    })
    .from(eventSignUps)
    .innerJoin(siteEvents, eq(siteEvents.id, eventSignUps.eventId))
    .where(
      and(
        eq(eventSignUps.workspaceId, siteId),
        inArray(siteEvents.listingId, listingIds),
        eq(eventSignUps.status, "confirmed"),
        gt(eventSignUps.createdAt, new Date(at.getTime() - 60 * DAY_MS))
      )
    )
    .groupBy(siteEvents.listingId)
  return new Map(rows.flatMap(({ listingId, ...counts }) => (listingId ? [[listingId, counts]] : [])))
}
