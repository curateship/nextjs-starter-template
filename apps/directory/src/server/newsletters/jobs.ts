import { and, desc, eq, inArray, isNull, lt, or } from "drizzle-orm"

import { parseStoredBlocks } from "@/lib/broadcasts/blocks"
import { NEWSLETTER_AREA } from "@/lib/newsletters/block-types"
import type { IssueDates } from "@/lib/newsletters/windows"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { getWorkspaceTemplate, listWorkspaceTemplates } from "@/server/email/broadcasts"
import { REAL_WRITER, writeDraft, type WriterDependencies } from "@/server/newsletters/drafts"
import { newsletterJobs } from "@/server/newsletters/schema"
import type { customShellBroadcastTemplates } from "@/server/schema"

/**
 * A draft being written, in the background (task newsletters/01, Part 27).
 *
 * The server that got the click starts writing at once. When it is stopped half
 * way, the background pass picks the job up again after its lease runs out. A
 * draft is only ever saved whole, so a job that is picked up twice leaves one.
 */

export type NewsletterJob = typeof newsletterJobs.$inferSelect

const LEASE_MS = 3 * 60_000
const RENEW_MS = 60_000
const MAX_ATTEMPTS = 3

export const BEING_WRITTEN = "NEWSLETTER_BEING_WRITTEN"
export const NO_TEMPLATE = "NEWSLETTER_TEMPLATE_NOT_FOUND"

type Template = typeof customShellBroadcastTemplates.$inferSelect

/** The template asked for, or the main one. Another site's or the CRM's is none. */
export async function draftTemplate(workspaceId: string, templateId: string | null, database: CustomShellDb): Promise<Template> {
  const template = templateId
    ? await getWorkspaceTemplate(workspaceId, templateId, database)
    : (await listWorkspaceTemplates(workspaceId, database, NEWSLETTER_AREA)).find((each) => each.isDefault)
  if (!template || template.appArea !== NEWSLETTER_AREA) throw new Error(NO_TEMPLATE)
  return template
}

type JobInput = {
  workspaceId: string
  /** Null for the main template. */
  templateId: string | null
  userId: string | null
  writtenBy: "admin" | "automation"
  /** Null for since the last sent newsletter. */
  chosen: IssueDates["chosen"]
  testRun?: boolean
  /** The same key asked twice gives the same job. */
  runKey?: string
}

/** Puts a draft down to be written. One at a time for each site: a second one is refused. */
export async function addDraftJob(input: JobInput, database: CustomShellDb = db): Promise<NewsletterJob> {
  if (input.runKey) {
    const [again] = await database.select().from(newsletterJobs).where(eq(newsletterJobs.runKey, input.runKey)).limit(1)
    if (again) return again
  }
  const template = await draftTemplate(input.workspaceId, input.templateId, database)
  const at = now()
  const [job] = await database
    .insert(newsletterJobs)
    .values({
      id: uuid(),
      workspaceId: input.workspaceId,
      templateId: template.id,
      userId: input.userId,
      writtenBy: input.writtenBy,
      coversFrom: input.chosen?.from ?? null,
      coversTo: input.chosen?.to ?? null,
      testRun: input.testRun ?? false,
      runKey: input.runKey ?? null,
      createdAt: at,
      updatedAt: at,
    })
    // The unique index on "one being written for a site" is what refuses, so two clicks at once can't both win.
    .onConflictDoNothing()
    .returning()
  if (!job) throw new Error(BEING_WRITTEN)
  return job
}

/** Takes the job for this server, or null when another one has it. */
async function claim(id: string, database: CustomShellDb): Promise<{ job: NewsletterJob; token: string } | null> {
  const token = uuid()
  const at = now()
  const [found] = await database.select({ attempts: newsletterJobs.attempts }).from(newsletterJobs).where(eq(newsletterJobs.id, id)).limit(1)
  if (!found) return null
  const [job] = await database
    .update(newsletterJobs)
    .set({ leaseToken: token, leaseUntil: new Date(at.getTime() + LEASE_MS), attempts: found.attempts + 1, updatedAt: at })
    .where(
      and(
        eq(newsletterJobs.id, id),
        eq(newsletterJobs.status, "writing"),
        eq(newsletterJobs.attempts, found.attempts),
        or(isNull(newsletterJobs.leaseUntil), lt(newsletterJobs.leaseUntil, at))
      )
    )
    .returning()
  return job ? { job, token } : null
}

const mine = (id: string, token: string) => and(eq(newsletterJobs.id, id), eq(newsletterJobs.leaseToken, token), eq(newsletterJobs.status, "writing"))

async function fail(id: string, token: string, error: string, database: CustomShellDb): Promise<void> {
  await database.update(newsletterJobs).set({ status: "failed", error, leaseUntil: null, updatedAt: now() }).where(mine(id, token))
}

/** What a failed row says. Anything not written for a reader is logged instead. */
function failureText(error: unknown): string {
  const message = error instanceof Error ? error.message : ""
  if (message === NO_TEMPLATE) return "Its template was deleted."
  console.error("A newsletter could not be written", error)
  return "Something went wrong while it was being written. Try again."
}

/** Writes one job's draft, unless another server is at it already. */
export async function runDraftJob(id: string, database: CustomShellDb = db, writer: WriterDependencies = REAL_WRITER): Promise<void> {
  const claimed = await claim(id, database)
  if (!claimed) return
  const { job, token } = claimed
  if (job.attempts > MAX_ATTEMPTS) return fail(id, token, "It stopped three times while it was being written. Try again.", database)
  const renew = setInterval(() => {
    void database
      .update(newsletterJobs)
      .set({ leaseUntil: new Date(now().getTime() + LEASE_MS) })
      .where(mine(id, token))
      .catch((error: unknown) => console.error("A newsletter's lease could not be renewed", error))
  }, RENEW_MS)
  renew.unref?.()
  try {
    const template = await draftTemplate(job.workspaceId, job.templateId, database)
    await writeDraft(
      {
        workspaceId: job.workspaceId,
        template: { id: template.id, name: template.name, blocks: parseStoredBlocks(template.blocks) },
        chosen: job.coversFrom && job.coversTo ? { from: job.coversFrom, to: job.coversTo } : null,
        userId: job.userId,
        writtenBy: job.writtenBy === "automation" ? "automation" : "admin",
        testRun: job.testRun,
        costId: job.id,
      },
      database,
      now(),
      writer,
      async (broadcastId, tx) => {
        const [done] = await tx
          .update(newsletterJobs)
          .set({ status: "done", broadcastId, error: null, leaseUntil: null, updatedAt: now() })
          .where(mine(id, token))
          .returning({ id: newsletterJobs.id })
        // Another server took the job over, so its draft is the one that stays.
        if (!done) throw new Error("NEWSLETTER_LEASE_LOST")
      }
    )
  } catch (error) {
    await fail(id, token, failureText(error), database)
  } finally {
    clearInterval(renew)
  }
}

/** Starts writing and doesn't wait for it: the AI takes longer than a click should. */
export function startDraftJob(id: string): void {
  void runDraftJob(id).catch((error: unknown) => console.error("A newsletter job could not be run", error))
}

/** The background pass's half: jobs whose server stopped, or that no server started. Never waits for the AI. */
export async function startStoppedDraftJobs(database: CustomShellDb = db): Promise<number> {
  const at = now()
  const rows = await database
    .select({ id: newsletterJobs.id })
    .from(newsletterJobs)
    .where(
      and(
        eq(newsletterJobs.status, "writing"),
        or(lt(newsletterJobs.leaseUntil, at), and(isNull(newsletterJobs.leaseUntil), lt(newsletterJobs.createdAt, new Date(at.getTime() - RENEW_MS / 4))))
      )
    )
    .limit(5)
  rows.forEach((row) => startDraftJob(row.id))
  return rows.length
}

/** The jobs the Newsletters list shows as rows: one being written, and ones that failed. */
export async function openDraftJobs(workspaceId: string, database: CustomShellDb = db): Promise<NewsletterJob[]> {
  return database
    .select()
    .from(newsletterJobs)
    .where(and(eq(newsletterJobs.workspaceId, workspaceId), inArray(newsletterJobs.status, ["writing", "failed"])))
    .orderBy(desc(newsletterJobs.createdAt))
    .limit(10)
}

export async function findDraftJob(workspaceId: string, id: string, database: CustomShellDb = db): Promise<NewsletterJob | null> {
  const [job] = await database
    .select()
    .from(newsletterJobs)
    .where(and(eq(newsletterJobs.workspaceId, workspaceId), eq(newsletterJobs.id, id)))
    .limit(1)
  return job ?? null
}

/** Clears a failed row once it has been read. */
export async function dismissDraftJob(workspaceId: string, id: string, database: CustomShellDb = db): Promise<void> {
  await database
    .delete(newsletterJobs)
    .where(and(eq(newsletterJobs.workspaceId, workspaceId), eq(newsletterJobs.id, id), eq(newsletterJobs.status, "failed")))
}
