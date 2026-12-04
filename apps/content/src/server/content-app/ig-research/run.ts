import { and, eq } from "drizzle-orm"

import type { CommandTarget } from "@/server/browser/command"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import type { QueuedJob } from "@/server/social/jobs"
import { promoJobs } from "@/server/social/schema"
import { failKeyword, runIgSearch, type IgReader } from "@/server/viral/project-search"
import { runIgSameIdea } from "@/server/viral/same-idea"

import { igQuickState } from "./calls"
import { runIgComments } from "./comments"
import { igHandlePosts, igPoolFor, saveIgReaderHandle, stopIgReader, type PickedIgReader } from "./readers"
import { runIgAccountRead, settleFailedIgAccountJob } from "@/server/content-app/ig-tracker/read"

/**
 * One IG Research or IG Account Tracker read in a reading account's browser
 * (`workspace/docs/ig-research.md`), handed here by the runner once the
 * account was looked at and found fit (`runIgRead` in
 * `src/server/social/runner.ts`).
 */
export async function runIgReaderJob(job: QueuedJob, reading: IgReader, db: CustomShellDb = defaultDb): Promise<void> {
  const payload = job.payload
  if (job.kind === "ig_search") {
    await runIgSearch(job.userId, String(payload.keywordId ?? ""), reading, db)
    return
  }
  if (job.kind === "ig_comments") {
    // A post's comments asked for from IG Account Tracker count against the tracker's share of the day.
    await runIgComments(job.userId, String(payload.projectId ?? ""), String(payload.code ?? ""), reading, db, igPoolFor(job.kind, payload))
    return
  }
  if (job.kind === "ig_account") {
    await runIgAccountRead(job, reading, db)
    return
  }
  if (job.kind === "ig_same_idea") {
    await runIgSameIdea(job.userId, String(payload.projectId ?? ""), String(payload.code ?? ""), reading, db)
    return
  }
  throw new Error(`An IG Keyword Tracker job of kind ${job.kind} is not known.`)
}

/**
 * Stops a reading account Instagram would not let read for the rest of the
 * day, rings the bell once, and returns why, or "" when it may read. A look
 * that cannot be taken is let go: the page may not be on Instagram yet.
 */
export async function lookAtIgReader(userId: string, reader: PickedIgReader, target: CommandTarget, db: CustomShellDb = defaultDb): Promise<string> {
  let state: Awaited<ReturnType<typeof igQuickState>> | null = null
  try {
    state = await igQuickState(target)
  } catch (error) {
    console.error(`Could not read who the Instagram reading account in ${reader.profileName} is`, error)
  }
  if (!state?.checked) return ""
  if (state.handle) await saveIgReaderHandle(reader.id, state.handle, db)
  const reason = state.blocked
    ? `Instagram is in the way: ${state.reason}. Sort it out in its browser window in the Anti Detect dashboard's Profiles.`
    : !state.handle
      ? "It is signed out of Instagram. Sign it in again in its browser window in the Anti Detect dashboard's Profiles."
      : (await igHandlePosts(userId, state.handle, db))
        ? `It is signed in as @${state.handle}, one of your accounts that posts. A reading account only ever reads, so sign it in to a throwaway.`
        : ""
  if (reason) await stopIgReader(reader.id, reason, db)
  return reason
}

/**
 * A read refused or given up on before its own code wrote anything: its
 * keyword says why, so its row never stays "waiting" for ever.
 */
export async function settleFailedIgJob(job: { id: string; kind: string }, message: string, db: CustomShellDb = defaultDb): Promise<void> {
  if (job.kind === "ig_account") return settleFailedIgAccountJob(job, message, db)
  if (job.kind !== "ig_search") return
  const [row] = await db.select({ payload: promoJobs.payload }).from(promoJobs).where(and(eq(promoJobs.id, job.id), eq(promoJobs.kind, "ig_search"))).limit(1)
  const keywordId = typeof row?.payload?.keywordId === "string" ? row.payload.keywordId : ""
  if (keywordId) await failKeyword(keywordId, message, db)
}
