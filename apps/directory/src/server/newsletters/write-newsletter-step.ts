import { eq } from "drizzle-orm"

import { readWriteNewsletterTemplate } from "@/lib/newsletters/write-newsletter-step"
import type { AutomationExecutorContext, AutomationExecutorResult } from "@/server/automations/executors"
import { workspaceForRun } from "@/server/automations/runs"
import { addDraftJob, BEING_WRITTEN, NO_TEMPLATE, startDraftJob, type NewsletterJob } from "@/server/newsletters/jobs"
import { customShellBroadcasts } from "@/server/schema"

/** The AI takes about a minute, so the step looks again rather than holding the whole pass up. */
const LOOK_AGAIN_MS = 20_000

/**
 * The Write newsletter draft step (task newsletters/01, Part 29). It puts a job
 * down under this run and step, goes to sleep, and reads the job when it wakes,
 * so a step that is asked twice writes one draft. It never sends: nothing it
 * reaches can.
 */
export async function executeWriteNewsletterStep(
  { database, run, nodeId, settings, now, testRun }: AutomationExecutorContext,
  start: (jobId: string) => void = startDraftJob
): Promise<AutomationExecutorResult> {
  const workspaceId = await workspaceForRun(run, database)
  const lookAgain = (summary: string): AutomationExecutorResult => ({ type: "sleep", summary, until: new Date(now().getTime() + LOOK_AGAIN_MS) })
  let job: NewsletterJob
  try {
    job = await addDraftJob(
      {
        workspaceId,
        templateId: readWriteNewsletterTemplate(settings) || null,
        userId: run.userId,
        writtenBy: "automation",
        chosen: null,
        testRun: Boolean(testRun),
        runKey: `${run.id}:${nodeId}`,
      },
      database
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : ""
    if (message === BEING_WRITTEN) return lookAgain("Another newsletter is being written. This one waits for it.")
    if (message === NO_TEMPLATE) throw new Error("The template was deleted. Pick another one in this step.")
    throw error
  }
  if (job.status === "writing") {
    start(job.id)
    return lookAgain("Writing the newsletter.")
  }
  if (job.status === "failed") throw new Error(job.error || "The newsletter could not be written.")
  const [draft] = job.broadcastId
    ? await database.select({ subject: customShellBroadcasts.subject }).from(customShellBroadcasts).where(eq(customShellBroadcasts.id, job.broadcastId)).limit(1)
    : []
  return { type: "next", summary: draft ? `Wrote the draft "${draft.subject}". It waits in Newsletters for you to review.` : "Wrote a draft, which was deleted since." }
}
