import { and, eq } from "drizzle-orm"

import { BrowserImageNotReady } from "@/server/browser/image"
import { promoProfiles } from "@/server/browser/schema"
import { Refusal } from "@/server/browser/refusal"
import { ensureSession, touchSession } from "@/server/browser/session"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import type { QueuedJob } from "@/server/social/jobs"

import { refusePage } from "./answers"
import { failLink, failMailRead, mailJobWords, runMailAnswer, runMailLink, runMailRead } from "./mail"
import { runEmailLook, runEmailPage, runTypeHere } from "./make"
import { promoEmailTasks } from "./schema"

/**
 * Every job of `PROFILE_MAIL_JOB_KINDS`, in the profile it names. Each one
 * has somebody looking at what it was for: the strip over the browser, the
 * inbox, or the email's own record. So a failure is said there, and the job
 * itself ends without ringing the bell a second time.
 */
export async function runProfileMailJob(job: QueuedJob, db: CustomShellDb = defaultDb): Promise<void> {
  const profileId = typeof job.payload.profileId === "string" ? job.payload.profileId : ""
  try {
    const [owned] = await db.select({ id: promoProfiles.id }).from(promoProfiles).where(and(eq(promoProfiles.id, profileId), eq(promoProfiles.userId, job.userId))).limit(1)
    if (!owned) throw new Refusal("That browser profile is not there any more.")
    const session = await ensureSession(job.userId, profileId, db)
    await touchSession(session.id, db)
    try {
      await runIn(job, session, db)
    } finally {
      await touchSession(session.id, db)
    }
  } catch (error) {
    // Nothing ran: the runner puts the job back until the image is built, as it does for every other job.
    if (error instanceof BrowserImageNotReady) throw error
    if (!(error instanceof Refusal)) console.error(`The ${job.kind} job ${job.id} did not work`, error)
    await sayWhy(job, mailJobWords(error), db)
  }
}

type Session = Awaited<ReturnType<typeof ensureSession>>

async function runIn(job: QueuedJob, session: Session, db: CustomShellDb): Promise<void> {
  switch (job.kind) {
    case "email_page":
      return runEmailPage(job, session, db)
    case "email_look":
      return runEmailLook(job, session, db)
    case "type_here":
      return runTypeHere(job, session, db)
    case "mail_read":
      return runMailRead(job, session, db)
    case "mail_link":
      return runMailLink(job, session, db)
    case "mail_message":
    case "mail_search":
      return runMailAnswer(job, session, db)
    default:
      throw new Error(`There is no mailbox job called "${job.kind}".`)
  }
}

async function sayWhy(job: QueuedJob, words: string, db: CustomShellDb): Promise<void> {
  const { answerId, taskId, findingId, emailId } = job.payload
  if (typeof answerId === "string") await refusePage(answerId, words, db)
  else if (typeof taskId === "string") await db.update(promoEmailTasks).set({ error: words.slice(0, 500), updatedAt: new Date() }).where(eq(promoEmailTasks.id, taskId))
  else if (typeof findingId === "string") await failLink(findingId, words, db)
  else if (typeof emailId === "string") await failMailRead(emailId, words, db)
  // A page opened for nobody in particular: the job itself is where it is said.
  else throw new Refusal(words)
}
