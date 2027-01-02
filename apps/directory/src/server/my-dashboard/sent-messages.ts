import { and, desc, eq } from "drizzle-orm"

import { personName } from "@/lib/directory-people/person-fields"
import { db, type CustomShellDb } from "@/server/db"
import { directoryPeople } from "@/server/directory-people/schema"
import { directoryListings, directoryOwnerMessages } from "@/server/directory/schema"
import { siteJobs } from "@/server/jobs/schema"

export type MySentMessage = {
  id: string
  /** The listing, the job or the person it was about. */
  about: string
  href: string | null
  message: string
  sentAt: Date
}

/**
 * The messages this email sent to owners, employers and people, newest first
 * (task directory/52, Part 18). Their words are emptied after 30 days along
 * with the email, so an older one is not here. One whose email failed is left
 * out: its sender was told it did not go. The caller proves the email is the
 * reader's own (`confirmedEmail`).
 */
export async function mySentMessages(siteId: string, email: string, database: CustomShellDb = db): Promise<MySentMessage[]> {
  const rows = await database
    .select({
      id: directoryOwnerMessages.id,
      message: directoryOwnerMessages.message,
      sentAt: directoryOwnerMessages.createdAt,
      listing: { title: directoryListings.title, slug: directoryListings.slug, status: directoryListings.status },
      job: { title: siteJobs.title, slug: siteJobs.slug, status: siteJobs.status },
      person: {
        firstName: directoryPeople.firstName,
        lastName: directoryPeople.lastName,
        slug: directoryPeople.slug,
        status: directoryPeople.status,
      },
    })
    .from(directoryOwnerMessages)
    .leftJoin(directoryListings, eq(directoryListings.id, directoryOwnerMessages.listingId))
    .leftJoin(siteJobs, eq(siteJobs.id, directoryOwnerMessages.jobId))
    .leftJoin(directoryPeople, eq(directoryPeople.id, directoryOwnerMessages.personId))
    .where(
      and(
        eq(directoryOwnerMessages.workspaceId, siteId),
        eq(directoryOwnerMessages.senderEmail, email),
        eq(directoryOwnerMessages.status, "sent")
      )
    )
    .orderBy(desc(directoryOwnerMessages.createdAt), desc(directoryOwnerMessages.id))
    .limit(100)
  return rows.map(({ id, message, sentAt, listing, job, person }) => {
    const about = job
      ? { about: job.title, href: job.status === "open" ? `/jobs/${job.slug}` : null }
      : listing
        ? { about: listing.title, href: listing.status === "published" ? `/directory/${listing.slug}` : null }
        : person
          ? { about: personName(person), href: person.status === "draft" ? null : `/people/${person.slug}` }
          : { about: "Something no longer on this site", href: null }
    return { id, message, sentAt, ...about }
  })
}
