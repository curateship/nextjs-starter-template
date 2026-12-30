import { and, asc, eq, inArray, sql } from "drizzle-orm"

import { EVENT_PEOPLE_MAX } from "@/lib/directory-people/person-fields"
import type { PublicPersonCard } from "@/lib/directory-people/person-card"
import type { PersonEvents } from "@/lib/directory-people/person-elsewhere"
import { eventDaysText, formatEventClock } from "@/lib/events/event-time"
import { db, type CustomShellDb } from "@/server/db"
import { peopleViewFor } from "@/server/directory-people/access"
import { peopleCardsByIds } from "@/server/directory-people/cards"
import { pickedPeople, type PickedPerson } from "@/server/directory-people/listing-people"
import { directoryEventPeople, directoryPeople } from "@/server/directory-people/schema"
import { listedEventsOnSite, notOverAt } from "@/server/events/listed-events"
import { siteEvents } from "@/server/events/schema"

/**
 * The people on events (task people/01, Parts 43 and 44). Only an admin sets
 * them. A repeating event's people follow its other details: copied to every
 * later date that was not saved by itself (`repeats.ts`).
 */

/** Everybody on these events, soonest event first as the ids are given, each person once. */
export async function peopleOnEvents(
  workspaceId: string,
  eventIds: string[],
  database: CustomShellDb = db
): Promise<string[]> {
  if (!eventIds.length) return []
  const rows = await database
    .select({ eventId: directoryEventPeople.eventId, personId: directoryEventPeople.personId })
    .from(directoryEventPeople)
    .where(and(eq(directoryEventPeople.workspaceId, workspaceId), inArray(directoryEventPeople.eventId, eventIds)))
    .orderBy(asc(directoryEventPeople.position), asc(directoryEventPeople.personId))
  const place = new Map(eventIds.map((id, index) => [id, index]))
  return [...new Set(rows.sort((a, b) => place.get(a.eventId)! - place.get(b.eventId)!).map((row) => row.personId))]
}

/** The People card of an open event in Admin, drafts included. */
export async function eventPeopleForEdit(
  workspaceId: string,
  eventId: string,
  database: CustomShellDb = db
): Promise<PickedPerson[]> {
  return pickedPeople(workspaceId, await peopleOnEvents(workspaceId, [eventId], database), database)
}

/** Makes these the event's people, in this order. An id of another site's person, or of somebody deleted since, is left out. */
export async function setEventPeople(
  tx: CustomShellDb,
  workspaceId: string,
  eventId: string,
  personIds: string[]
): Promise<void> {
  const wanted = [...new Set(personIds)]
  if (wanted.length > EVENT_PEOPLE_MAX) throw new Error(`An event can have up to ${EVENT_PEOPLE_MAX} people.`)
  const here = wanted.length
    ? await tx
        .select({ id: directoryPeople.id })
        .from(directoryPeople)
        .where(and(eq(directoryPeople.workspaceId, workspaceId), inArray(directoryPeople.id, wanted)))
    : []
  const found = new Set(here.map((row) => row.id))
  await tx
    .delete(directoryEventPeople)
    .where(and(eq(directoryEventPeople.workspaceId, workspaceId), eq(directoryEventPeople.eventId, eventId)))
  const rows = wanted
    .filter((id) => found.has(id))
    .map((personId, position) => ({ eventId, personId, workspaceId, position }))
  if (rows.length) await tx.insert(directoryEventPeople).values(rows)
}

/** Gives other events the same people as this one: a repeat's dates, or a copy. */
export async function copyEventPeople(
  tx: CustomShellDb,
  workspaceId: string,
  fromEventId: string,
  toEventIds: string[]
): Promise<void> {
  if (!toEventIds.length) return
  const ids = await peopleOnEvents(workspaceId, [fromEventId], tx)
  await tx
    .delete(directoryEventPeople)
    .where(and(eq(directoryEventPeople.workspaceId, workspaceId), inArray(directoryEventPeople.eventId, toEventIds)))
  if (!ids.length) return
  await tx
    .insert(directoryEventPeople)
    .values(toEventIds.flatMap((eventId) => ids.map((personId, position) => ({ eventId, personId, workspaceId, position }))))
}

/** Their cards for a visitor, or nobody while the People page is closed to them. */
export async function peopleCardsOnEvents(
  siteId: string,
  eventIds: string[],
  isSignedIn: () => Promise<boolean>,
  database: CustomShellDb = db
): Promise<PublicPersonCard[]> {
  const ids = await peopleOnEvents(siteId, eventIds, database)
  const view = ids.length ? await peopleViewFor(siteId, isSignedIn, database) : null
  return view ? peopleCardsByIds(siteId, ids, view, database) : []
}

const EVENTS_ON_A_PAGE = 6

/**
 * "Upcoming events" on a person's page: the next six, and how many are over.
 * Public events only, and a cancelled one is not coming. `now` is the site's
 * own clock, "2026-12-29T18:00". The caller asks first whether this visitor
 * may open the Events page.
 */
export async function eventsOfPerson(
  siteId: string,
  personId: string,
  now: string,
  database: CustomShellDb = db
): Promise<PersonEvents> {
  const [day = "", time = ""] = now.split("T")
  const theirs = and(
    listedEventsOnSite(siteId),
    sql`exists (select 1 from directory_event_people held where held.event_id = ${siteEvents.id} and held.person_id = ${personId})`
  )
  const toCome = and(theirs, notOverAt(day, time), sql`${siteEvents.scheduleStatus} <> 'cancelled'`)
  const [rows, [counts]] = await Promise.all([
    database
      .select()
      .from(siteEvents)
      .where(toCome)
      .orderBy(asc(siteEvents.startDate), asc(siteEvents.startTime), asc(siteEvents.id))
      .limit(EVENTS_ON_A_PAGE),
    database
      .select({
        upcoming: sql<number>`count(*) filter (where ${toCome})::int`,
        past: sql<number>`count(*) filter (where not coalesce(${notOverAt(day, time)}, false))::int`,
      })
      .from(siteEvents)
      .where(theirs),
  ])
  return {
    upcoming: rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      day: eventDaysText(row),
      time: formatEventClock(row.startTime),
    })),
    more: Math.max(0, (counts?.upcoming ?? 0) - rows.length),
    past: counts?.past ?? 0,
  }
}
