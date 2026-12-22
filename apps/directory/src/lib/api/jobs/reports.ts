import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { LISTING_REPORT_NOTE_MAX } from "@/lib/directory/field-lengths"
import { JOB_REPORT_REASON_LABELS, JOB_REPORT_REASONS, type JobReportReason } from "@/lib/directory/report-reasons"
import { requestIp, requireAppOrigin } from "@/server/auth/origin"
import { findCurrentUser } from "@/server/auth/security"
import { tellAdminsAboutReport } from "@/server/directory/notify"
import { visitorSite } from "@/server/directory/public"
import { cleanReportInput, countReportAttempt, createReport } from "@/server/directory/reports"
import { jobsAccessFor } from "@/server/jobs/public"

/**
 * The job page's "Report a problem" door (task jobs/01, Part 17). It is the
 * deal door in `lib/api/promotions/reports.ts` with a job in place of a deal:
 * the same origin check, the same three limits, the same admin email. It is
 * written down in `src/app/open-endpoints.ts` with its reason.
 */
const reportJobProblemFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      jobId: z.string().min(1).max(36),
      reason: z.enum(JOB_REPORT_REASONS),
      note: z.string().max(LISTING_REPORT_NOTE_MAX).optional(),
      reporterEmail: z.string().max(255).optional(),
    })
  )
  .handler(async ({ data }): Promise<{ sent: boolean }> => {
    requireAppOrigin()
    const site = await visitorSite()
    if (!site) throw new Error("There is no directory at this address.")
    const access = await jobsAccessFor(site.id, async () => Boolean(await findCurrentUser().catch(() => null)))
    if (!access) throw new Error("That job is no longer on this site.")

    const input = {
      kind: "job" as const,
      subjectId: data.jobId,
      reason: data.reason,
      note: data.note,
      reporterEmail: data.reporterEmail,
    }
    // Words first, counting second, writing third: a forgotten note must not
    // spend the visitor's one report.
    cleanReportInput(input)
    await countReportAttempt(site.id, requestIp(), input)
    const { subjectTitle } = await createReport(site.id, input)
    // After the row is written, and it never throws.
    await tellAdminsAboutReport(site.id, subjectTitle, JOB_REPORT_REASON_LABELS[data.reason])
    return { sent: true }
  })

/** Files a report about a job. No account, and nothing on the page changes. */
export function reportJobProblem(input: {
  jobId: string
  reason: JobReportReason
  note?: string
  reporterEmail?: string
}) {
  return reportJobProblemFn({ data: input })
}
