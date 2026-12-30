import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { LISTING_REPORT_NOTE_MAX } from "@/lib/directory/field-lengths"
import {
  PERSON_REPORT_REASON_LABELS,
  PERSON_REPORT_REASONS,
  type PersonReportReason,
} from "@/lib/directory/report-reasons"
import { requestIp, requireAppOrigin } from "@/server/auth/origin"
import { findCurrentUser } from "@/server/auth/security"
import { peopleAccessFor } from "@/server/directory-people/access"
import { tellAdminsAboutReport } from "@/server/directory/notify"
import { visitorSite } from "@/server/directory/public"
import { cleanReportInput, countReportAttempt, createReport } from "@/server/directory/reports"

/**
 * A person's page's "Report a problem" door (task people/01, Part 9).
 * It is the job door in `lib/api/jobs/reports.ts` with a person in place of
 * a job: the same origin check, the same three limits, the same admin email.
 * It is written down in `src/app/open-endpoints.ts` with its reason.
 */
const reportPersonProblemFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      personId: z.string().min(1).max(36),
      reason: z.enum(PERSON_REPORT_REASONS),
      note: z.string().max(LISTING_REPORT_NOTE_MAX).optional(),
      reporterEmail: z.string().max(255).optional(),
    })
  )
  .handler(async ({ data }): Promise<{ sent: boolean }> => {
    requireAppOrigin()
    const site = await visitorSite()
    if (!site) throw new Error("There is no directory at this address.")
    const access = await peopleAccessFor(site.id, async () => Boolean(await findCurrentUser().catch(() => null)))
    if (!access) throw new Error("That person is no longer on this site.")

    const input = {
      kind: "person" as const,
      subjectId: data.personId,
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
    await tellAdminsAboutReport(site.id, subjectTitle, PERSON_REPORT_REASON_LABELS[data.reason])
    return { sent: true }
  })

/** Files a report about a person. No account, and nothing on the page changes. */
export function reportPersonProblem(input: {
  personId: string
  reason: PersonReportReason
  note?: string
  reporterEmail?: string
}) {
  return reportPersonProblemFn({ data: input })
}
