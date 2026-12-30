import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { LISTING_REPORT_NOTE_MAX } from "@/lib/directory/field-lengths"
import {
  TRACKER_REPORT_REASON_LABELS,
  TRACKER_REPORT_REASONS,
  type TrackerReportReason,
} from "@/lib/directory/report-reasons"
import { requestIp, requireAppOrigin } from "@/server/auth/origin"
import { findCurrentUser } from "@/server/auth/security"
import { trackerAccessFor } from "@/server/city-tracker/access"
import { tellAdminsAboutReport } from "@/server/directory/notify"
import { visitorSite } from "@/server/directory/public"
import { cleanReportInput, countReportAttempt, createReport } from "@/server/directory/reports"

/**
 * A City tracker page's "Report a problem" door (task city-tracker/01, Part 8).
 * It is the job door in `lib/api/jobs/reports.ts` with a place instead of
 * a job: the same origin check, the same three limits, the same admin email.
 * It is written down in `src/app/open-endpoints.ts` with its reason.
 */
const reportTrackerPlaceProblemFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      placeId: z.string().min(1).max(36),
      reason: z.enum(TRACKER_REPORT_REASONS),
      note: z.string().max(LISTING_REPORT_NOTE_MAX).optional(),
      reporterEmail: z.string().max(255).optional(),
    })
  )
  .handler(async ({ data }): Promise<{ sent: boolean }> => {
    requireAppOrigin()
    const site = await visitorSite()
    if (!site) throw new Error("There is no directory at this address.")
    const access = await trackerAccessFor(site.id, async () => Boolean(await findCurrentUser().catch(() => null)))
    if (!access) throw new Error("That place is no longer on this site.")

    const input = {
      kind: "tracker" as const,
      subjectId: data.placeId,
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
    await tellAdminsAboutReport(site.id, subjectTitle, TRACKER_REPORT_REASON_LABELS[data.reason])
    return { sent: true }
  })

/** Files a report about a place. No account, and nothing on the page changes. */
export function reportTrackerPlaceProblem(input: {
  placeId: string
  reason: TrackerReportReason
  note?: string
  reporterEmail?: string
}) {
  return reportTrackerPlaceProblemFn({ data: input })
}
