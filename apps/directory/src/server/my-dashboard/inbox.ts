import { and, desc, eq, exists, gte, inArray, isNull, or, sql, type SQL } from "drizzle-orm"

import { toClock } from "@/lib/events/event-time"
import type { InboxItem } from "@/lib/my-dashboard/desk"
import { personName } from "@/lib/directory-people/person-fields"
import { viewingTimeText } from "@/lib/real-estate/real-estate-times"
import { MESSAGE_GONE } from "@/lib/my-dashboard/sentences"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { directoryPeople, directoryPersonClaims } from "@/server/directory-people/schema"
import { directoryClaims, directoryListings, directoryOwnerMessages } from "@/server/directory/schema"
import { jobApplications, siteJobs } from "@/server/jobs/schema"
import { realEstateApplications, realEstateEnquiries, realEstateViewingBookings, realEstateViewingTimes, siteRealEstate } from "@/server/real-estate/schema"

/**
 * Everybody who wrote to, applied to or booked with an owner, as one list
 * (task directory/52, Parts 3, 12 and 48). Event sign-ups join it in the
 * browser, because the dashboard has read those already
 * (`lib/my-dashboard/inbox.ts`).
 *
 * - **Only what reached this account.** A listing that changed hands shows its
 *   new owner no message from before it was theirs, and a job or a property is
 *   its poster's alone.
 * - **Only while it is kept.** A message's words go after 30 days, and the
 *   applications and enquiries go with their own clean-up.
 */

/** The most of each kind that is read. */
const MOST_OF_A_KIND = 200

/** The messages one account may read: to a listing it looks after, about a job it posted, or to its own page. */
function messagesFor(userId: string, database: CustomShellDb): SQL {
  const mine = and(eq(directoryClaims.userId, userId), eq(directoryClaims.status, "approved"))
  return or(
    exists(
      database
        .select({ id: directoryClaims.id })
        .from(directoryClaims)
        .where(
          and(
            mine,
            eq(directoryClaims.listingId, directoryOwnerMessages.listingId),
            gte(directoryOwnerMessages.createdAt, sql`coalesce(${directoryClaims.reviewedAt}, ${directoryClaims.createdAt})`)
          )
        )
    ),
    exists(
      database
        .select({ id: siteJobs.id })
        .from(siteJobs)
        .innerJoin(directoryClaims, and(mine, eq(directoryClaims.listingId, siteJobs.listingId)))
        .where(and(eq(siteJobs.id, directoryOwnerMessages.jobId), eq(siteJobs.ownerUserId, userId)))
    ),
    exists(
      database
        .select({ id: directoryPersonClaims.id })
        .from(directoryPersonClaims)
        .where(
          and(
            eq(directoryPersonClaims.personId, directoryOwnerMessages.personId),
            eq(directoryPersonClaims.userId, userId),
            eq(directoryPersonClaims.status, "approved"),
            gte(directoryOwnerMessages.createdAt, sql`coalesce(${directoryPersonClaims.reviewedAt}, ${directoryPersonClaims.createdAt})`)
          )
        )
    )
  )!
}

export async function ownerInbox(userId: string, siteId: string, listingIds: string[], database: CustomShellDb = db): Promise<InboxItem[]> {
  const myProperty = and(eq(siteRealEstate.ownerUserId, userId), inArray(siteRealEstate.listingId, listingIds))
  const [messages, applicants, enquiries, viewings, applications] = await Promise.all([
    database
      .select({
        row: directoryOwnerMessages,
        listing: directoryListings.title,
        job: { title: siteJobs.title, listingId: siteJobs.listingId },
        person: { firstName: directoryPeople.firstName, lastName: directoryPeople.lastName },
      })
      .from(directoryOwnerMessages)
      .leftJoin(directoryListings, eq(directoryListings.id, directoryOwnerMessages.listingId))
      .leftJoin(siteJobs, eq(siteJobs.id, directoryOwnerMessages.jobId))
      .leftJoin(directoryPeople, eq(directoryPeople.id, directoryOwnerMessages.personId))
      .where(and(eq(directoryOwnerMessages.workspaceId, siteId), isNull(directoryOwnerMessages.textClearedAt), messagesFor(userId, database)))
      .orderBy(desc(directoryOwnerMessages.createdAt))
      .limit(MOST_OF_A_KIND),
    listingIds.length
      ? database
          .select({ row: jobApplications, job: siteJobs.title, listingId: siteJobs.listingId })
          .from(jobApplications)
          .innerJoin(siteJobs, eq(siteJobs.id, jobApplications.jobId))
          .where(and(eq(siteJobs.ownerUserId, userId), inArray(siteJobs.listingId, listingIds)))
          .orderBy(desc(jobApplications.createdAt))
          .limit(MOST_OF_A_KIND)
      : [],
    listingIds.length
      ? database
          .select({ row: realEstateEnquiries, property: siteRealEstate.title, listingId: siteRealEstate.listingId })
          .from(realEstateEnquiries)
          .innerJoin(siteRealEstate, eq(siteRealEstate.id, realEstateEnquiries.propertyId))
          .where(myProperty)
          .orderBy(desc(realEstateEnquiries.createdAt))
          .limit(MOST_OF_A_KIND)
      : [],
    listingIds.length
      ? database
          .select({
            row: realEstateViewingBookings,
            property: siteRealEstate.title,
            listingId: siteRealEstate.listingId,
            day: realEstateViewingTimes.day,
            starts: realEstateViewingTimes.starts,
          })
          .from(realEstateViewingBookings)
          .innerJoin(siteRealEstate, eq(siteRealEstate.id, realEstateViewingBookings.propertyId))
          .innerJoin(realEstateViewingTimes, eq(realEstateViewingTimes.id, realEstateViewingBookings.timeId))
          .where(myProperty)
          .orderBy(desc(realEstateViewingBookings.createdAt))
          .limit(MOST_OF_A_KIND)
      : [],
    listingIds.length
      ? database
          .select({ row: realEstateApplications, property: siteRealEstate.title, listingId: siteRealEstate.listingId })
          .from(realEstateApplications)
          .innerJoin(siteRealEstate, eq(siteRealEstate.id, realEstateApplications.propertyId))
          .where(myProperty)
          .orderBy(desc(realEstateApplications.createdAt))
          .limit(MOST_OF_A_KIND)
      : [],
  ])
  const items: InboxItem[] = [
    ...messages.map(
      ({ row, listing, job, person }): InboxItem => ({
        id: `message:${row.id}`,
        kind: "message",
        listingId: row.listingId ?? job?.listingId ?? null,
        about: job?.title ?? listing ?? (person ? `${personName(person)}'s page` : ""),
        opens: null,
        name: row.senderName,
        email: row.senderEmail,
        text: row.message,
        at: row.createdAt,
        open: row.answeredAt === null,
        message: { id: row.id, emailFailed: row.status === "failed" },
      })
    ),
    ...applicants.map(
      ({ row, job, listingId }): InboxItem => ({
        ...personOf(row),
        id: `applicant:${row.id}`,
        kind: "applicant",
        listingId,
        about: job,
        opens: { search: "applicants", id: row.jobId },
        text: row.note,
        open: row.stage === "new",
      })
    ),
    ...enquiries.map(
      ({ row, property, listingId }): InboxItem => ({
        ...personOf(row),
        id: `enquiry:${row.id}`,
        kind: "enquiry",
        listingId,
        about: property,
        opens: { search: "enquiries", id: row.propertyId },
        text: row.message,
        open: row.stage === "new",
      })
    ),
    ...viewings.map(
      ({ row, property, listingId, day, starts }): InboxItem => ({
        ...personOf(row),
        id: `viewing:${row.id}`,
        kind: "viewing",
        listingId,
        about: property,
        opens: { search: "viewings", id: row.propertyId },
        text: `Booked ${viewingTimeText({ day, starts: toClock(starts) })}.`,
        open: false,
      })
    ),
    ...applications.map(
      ({ row, property, listingId }): InboxItem => ({
        ...personOf(row),
        id: `application:${row.id}`,
        kind: "application",
        listingId,
        about: property,
        opens: { search: "applications", id: row.propertyId },
        text: "",
        open: row.stage === "new",
      })
    ),
  ]
  return items.sort((a, b) => b.at.getTime() - a.at.getTime())
}

const personOf = (row: { name: string; email: string; createdAt: Date }) => ({ name: row.name, email: row.email, at: row.createdAt, message: null })

/** Marks one of this account's messages answered, or puts it back. */
export async function markMessageAnswered(userId: string, messageId: string, answered: boolean, database: CustomShellDb = db): Promise<void> {
  const [marked] = await database
    .update(directoryOwnerMessages)
    .set({ answeredAt: answered ? now() : null })
    .where(
      and(eq(directoryOwnerMessages.id, messageId), isNull(directoryOwnerMessages.textClearedAt), messagesFor(userId, database))
    )
    .returning({ id: directoryOwnerMessages.id })
  if (!marked) throw new Error(MESSAGE_GONE)
}
