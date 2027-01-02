import { and, eq, sql } from "drizzle-orm"

import { JOB_QUESTIONS_CLOSED } from "@/lib/directory/owner-message-sentences"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import type { sendDirectoryEmail } from "@/server/directory/mail"
import { cleanOwnerMessageInput, passMessageOn, type OwnerMessageInput } from "@/server/directory/owner-messages"
import { directoryListings } from "@/server/directory/schema"
import { isAJob, jobPlaceName, listingOfJob } from "@/server/jobs/place"
import { siteJobs } from "@/server/jobs/schema"
import { customShellUsers } from "@/server/schema"

/**
 * "Ask about this job" (task jobs/01, Part 15): a visitor's question goes to
 * the employer by email and Reply goes straight back. It is "Message the
 * owner" for a job, with the same limits, the same copy that never repeats
 * the words, and the same emptying after 30 days
 * (`server/directory/owner-messages.ts`).
 *
 * It goes where applications go. A job people apply for on the employer's own
 * page has no such address, so it goes to whoever posted it.
 */

async function whoAnswers(workspaceId: string, jobId: string, at: Date, database: CustomShellDb) {
  const [job] = await database
    .select({
      title: siteJobs.title,
      slug: siteJobs.slug,
      placeName: jobPlaceName,
      applyBy: siteJobs.applyBy,
      applyEmail: siteJobs.applyEmail,
      posterEmail: customShellUsers.email,
      ownerUserId: siteJobs.ownerUserId,
      listingId: siteJobs.listingId,
    })
    .from(siteJobs)
    .leftJoin(directoryListings, listingOfJob)
    .leftJoin(customShellUsers, eq(customShellUsers.id, sql`coalesce(${siteJobs.ownerUserId}, ${siteJobs.createdByUserId})`))
    .where(
      and(
        eq(siteJobs.workspaceId, workspaceId),
        eq(siteJobs.id, jobId),
        isAJob,
        eq(siteJobs.status, "open"),
        sql`${siteJobs.closesAt} > ${at.toISOString()}::timestamptz`
      )
    )
    .limit(1)
  const to = (job?.applyBy === "form" && job.applyEmail) || job?.posterEmail
  return job && to ? { ...job, to } : null
}

export async function askAboutJob(
  site: { id: string; name: string; url: string },
  jobId: string,
  input: OwnerMessageInput,
  options: { database?: CustomShellDb; send?: typeof sendDirectoryEmail; timestamp?: Date } = {}
): Promise<void> {
  const from = cleanOwnerMessageInput(input)
  const job = await whoAnswers(site.id, jobId, options.timestamp ?? now(), options.database ?? db)
  if (!job) throw new Error(JOB_QUESTIONS_CLOSED)
  await passMessageOn(
    {
      siteId: site.id,
      about: { jobId },
      from,
      to: {
        to: job.to,
        subject: `${from.name} asked about ${job.title}`,
        lines: [
          `${from.name} asked about ${job.title} at ${job.placeName} on ${site.name}:`,
          ...from.message.split(/\r?\n/).filter((line) => line.trim()),
          `Reply to this email to answer ${from.name} at ${from.email}. Your reply goes straight to them, and ${site.name} does not see it.`,
        ],
        action: { label: "Open the job", url: `${site.url}/jobs/${job.slug}` },
      },
      copy: {
        subject: `Your question about ${job.title} was sent`,
        lines: [
          `We passed your question about ${job.title} on to ${job.placeName}.`,
          "If they answer, the reply comes to this address from them.",
          "If you did not write to them, somebody typed your address into the form. You can ignore this email.",
        ],
      },
      bell: { to: { userId: job.ownerUserId }, text: `New question about ${job.title}`, listingId: job.listingId },
    },
    options
  )
}
