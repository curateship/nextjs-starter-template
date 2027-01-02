import { and, desc, eq } from "drizzle-orm"

import { personName } from "@/lib/directory-people/person-fields"
import { cityTrackerPlaces, cityTrackerTips } from "@/server/city-tracker/schema"
import { db, type CustomShellDb } from "@/server/db"
import { directoryPeople, directoryPersonClaims, directoryPersonSuggestions } from "@/server/directory-people/schema"
import { directoryAwardVotes, directoryClaims, directoryListings, directorySubmissions } from "@/server/directory/schema"
import { eventSubmissions } from "@/server/events/schema"
import { eventPathsById } from "@/server/events/public"

/**
 * Everything a member sent the site and where each one stands (task
 * directory/52, Parts 7 and 11). Four tables feed the one list, and the two
 * kinds of claim feed the other.
 *
 * What was sent from a public form is matched by the email it was sent with,
 * so the caller passes the reader's own confirmed one (`confirmedEmail`).
 */

export type SentState = "confirm" | "waiting" | "approved" | "refused"

export type SentIn = {
  id: string
  kind: "listing" | "event" | "person" | "tip"
  name: string
  state: SentState
  sentAt: Date
  /** The page it became, while it is open to visitors. */
  href: string | null
  /** The admin's words on one that was not used. */
  note: string
}

const stateOf = (status: string): SentState =>
  status === "pending_verification" ? "confirm" : status === "approved" ? "approved" : status === "rejected" ? "refused" : "waiting"

const MOST = 100

/** What this email sent in, newest first. */
export async function mySentIn(siteId: string, email: string, database: CustomShellDb = db): Promise<SentIn[]> {
  const [listings, events, people, tips] = await Promise.all([
    database
      .select({
        id: directorySubmissions.id,
        name: directorySubmissions.businessName,
        status: directorySubmissions.status,
        sentAt: directorySubmissions.createdAt,
        note: directorySubmissions.reviewNote,
        slug: directoryListings.slug,
        page: directoryListings.status,
      })
      .from(directorySubmissions)
      .leftJoin(directoryListings, eq(directoryListings.id, directorySubmissions.listingId))
      .where(and(eq(directorySubmissions.workspaceId, siteId), eq(directorySubmissions.contactEmail, email)))
      .orderBy(desc(directorySubmissions.createdAt))
      .limit(MOST),
    database
      .select({
        id: eventSubmissions.id,
        name: eventSubmissions.title,
        status: eventSubmissions.status,
        sentAt: eventSubmissions.createdAt,
        note: eventSubmissions.reviewNote,
        eventId: eventSubmissions.eventId,
      })
      .from(eventSubmissions)
      // An owner's own are on the business dashboard.
      .where(
        and(
          eq(eventSubmissions.workspaceId, siteId),
          eq(eventSubmissions.submitterEmail, email),
          eq(eventSubmissions.fromOwner, false)
        )
      )
      .orderBy(desc(eventSubmissions.createdAt))
      .limit(MOST),
    database
      .select({
        id: directoryPersonSuggestions.id,
        firstName: directoryPersonSuggestions.firstName,
        lastName: directoryPersonSuggestions.lastName,
        status: directoryPersonSuggestions.status,
        sentAt: directoryPersonSuggestions.createdAt,
        note: directoryPersonSuggestions.reviewNote,
        slug: directoryPeople.slug,
        page: directoryPeople.status,
      })
      .from(directoryPersonSuggestions)
      .leftJoin(directoryPeople, eq(directoryPeople.id, directoryPersonSuggestions.personId))
      .where(and(eq(directoryPersonSuggestions.workspaceId, siteId), eq(directoryPersonSuggestions.contactEmail, email)))
      .orderBy(desc(directoryPersonSuggestions.createdAt))
      .limit(MOST),
    database
      .select({
        id: cityTrackerTips.id,
        name: cityTrackerTips.name,
        status: cityTrackerTips.status,
        sentAt: cityTrackerTips.createdAt,
        note: cityTrackerTips.reviewNote,
        slug: cityTrackerPlaces.slug,
        page: cityTrackerPlaces.state,
      })
      .from(cityTrackerTips)
      .leftJoin(cityTrackerPlaces, eq(cityTrackerPlaces.id, cityTrackerTips.placeId))
      .where(and(eq(cityTrackerTips.workspaceId, siteId), eq(cityTrackerTips.contactEmail, email)))
      .orderBy(desc(cityTrackerTips.createdAt))
      .limit(MOST),
  ])
  const pages = await eventPathsById(
    siteId,
    events.flatMap((row) => (row.eventId ? [row.eventId] : [])),
    database
  )
  const linked = (slug: string | null, page: string | null, base: string) => (slug && page === "published" ? `${base}/${slug}` : null)
  const sent = (kind: SentIn["kind"], row: { id: string; name: string; status: string; sentAt: Date; note: string }, href: string | null): SentIn => {
    const state = stateOf(row.status)
    return {
      id: row.id,
      kind,
      name: row.name,
      state,
      sentAt: row.sentAt,
      href: state === "approved" ? href : null,
      note: state === "refused" ? row.note : "",
    }
  }
  return [
    ...listings.map((row) => sent("listing", row, linked(row.slug, row.page, "/directory"))),
    ...events.map((row) => sent("event", row, row.eventId ? (pages.get(row.eventId) ?? null) : null)),
    ...people.map((row) => sent("person", { ...row, name: personName(row) }, linked(row.slug, row.page, "/people"))),
    ...tips.map((row) => sent("tip", row, linked(row.slug, row.page, "/city-tracker"))),
  ]
    .sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime())
    .slice(0, MOST)
}

/** Whether this email sent anything in or voted in an award, so Sent in has something on it. */
export async function hasSentIn(siteId: string, email: string, database: CustomShellDb = db): Promise<boolean> {
  const [sent, [vote]] = await Promise.all([
    mySentIn(siteId, email, database),
    database
      .select({ id: directoryAwardVotes.id })
      .from(directoryAwardVotes)
      .where(and(eq(directoryAwardVotes.workspaceId, siteId), eq(directoryAwardVotes.email, email)))
      .limit(1),
  ])
  return sent.length > 0 || vote !== undefined
}

export type MyClaim = {
  id: string
  /** The listing or the person it is for. */
  recordId: string
  kind: "listing" | "person"
  name: string
  href: string | null
  state: Exclude<SentState, "approved">
  askedAt: Date
  note: string
}

/** How long a refused claim stays on Overview. */
const REFUSED_SHOWN_DAYS = 30

/**
 * This account's claims that were not approved, the newest for each record,
 * newest first. An approved one is the business dashboard itself. A refused
 * one leaves after 30 days.
 */
export async function myClaims(
  siteId: string,
  userId: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<MyClaim[]> {
  const [listings, people] = await Promise.all([
    database
      .select({
        id: directoryClaims.id,
        recordId: directoryListings.id,
        name: directoryListings.title,
        slug: directoryListings.slug,
        page: directoryListings.status,
        status: directoryClaims.status,
        askedAt: directoryClaims.createdAt,
        reviewedAt: directoryClaims.reviewedAt,
        note: directoryClaims.reviewNote,
      })
      .from(directoryClaims)
      .innerJoin(directoryListings, eq(directoryListings.id, directoryClaims.listingId))
      .where(and(eq(directoryClaims.workspaceId, siteId), eq(directoryClaims.userId, userId)))
      .orderBy(desc(directoryClaims.createdAt)),
    database
      .select({
        id: directoryPersonClaims.id,
        recordId: directoryPeople.id,
        firstName: directoryPeople.firstName,
        lastName: directoryPeople.lastName,
        slug: directoryPeople.slug,
        page: directoryPeople.status,
        status: directoryPersonClaims.status,
        askedAt: directoryPersonClaims.createdAt,
        reviewedAt: directoryPersonClaims.reviewedAt,
        note: directoryPersonClaims.reviewNote,
      })
      .from(directoryPersonClaims)
      .innerJoin(directoryPeople, eq(directoryPeople.id, directoryPersonClaims.personId))
      .where(and(eq(directoryPersonClaims.workspaceId, siteId), eq(directoryPersonClaims.userId, userId)))
      .orderBy(desc(directoryPersonClaims.createdAt)),
  ])
  const oldest = at.getTime() - REFUSED_SHOWN_DAYS * 24 * 60 * 60 * 1000
  const seen = new Set<string>()
  return [
    ...listings.map((row) => ({ ...row, kind: "listing" as const, base: "/directory" })),
    ...people.map((row) => ({ ...row, kind: "person" as const, name: personName(row), base: "/people" })),
  ]
    .flatMap(({ id, recordId, kind, name, slug, page, base, status, askedAt, reviewedAt, note }): MyClaim[] => {
      if (seen.has(recordId)) return []
      seen.add(recordId)
      const state = stateOf(status)
      if (state === "approved" || (state === "refused" && (reviewedAt ?? askedAt).getTime() < oldest)) return []
      return [
        {
          id,
          recordId,
          kind,
          name,
          href: page === "published" ? `${base}/${slug}` : null,
          state,
          askedAt,
          note: state === "refused" ? note : "",
        },
      ]
    })
    .sort((a, b) => b.askedAt.getTime() - a.askedAt.getTime())
}
