import { sql } from "drizzle-orm"

import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { forgetOldApplications } from "@/server/jobs/applications"
import { closeOpenJobs } from "@/server/jobs/jobs"
import { deleteQueuedResumes, resumeStorageSet } from "@/server/jobs/resumes"
import { siteJobs } from "@/server/jobs/schema"

/**
 * What the background does for jobs by itself: closes a job when its 30 days
 * end, deletes applications 90 days after that, and deletes their files from
 * storage.
 */

/** Closes every job whose 30 days have ended, on every site. Public pages check the time themselves. */
export function closeDueJobs(database: CustomShellDb = db, at: Date = now()) {
  return closeOpenJobs(sql`${siteJobs.closesAt} <= ${at.toISOString()}::timestamptz`, "expired", database, at)
}

let lastRunAt = 0
const EVERY_MS = 60 * 1000

/** The background ticker's turn, at most once a minute on this server. Two servers together find nothing twice. */
export async function jobsTick() {
  const at = Date.now()
  if (at - lastRunAt < EVERY_MS) return
  lastRunAt = at
  await closeDueJobs()
  await forgetOldApplications()
  // Deleting needs no lock, so files still go while the lock's secret is unset.
  if (await resumeStorageSet()) await deleteQueuedResumes()
}
