import { Link, useRouter } from "@tanstack/react-router"
import { BriefcaseBusinessIcon } from "lucide-react"

import { AskFirstButton, MemberListCard, MemberRow, MemberRowLine } from "@/components/my-dashboard/member-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { MyApplication } from "@/lib/api/jobs/public"
import { getMemberErrorMessage, withdrawApplication } from "@/lib/api/my-dashboard/member"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { APPLICATION_KEEP_DAYS } from "@/lib/jobs/application-fields"

/**
 * My applications (task jobs/01, Part 14). It never shows the stage: an
 * employer who marks somebody Not a fit chooses whether to tell them.
 */
export function MyApplications({
  applications,
  jobsOn,
}: {
  applications: MyApplication[]
  /** The Jobs page is there for this visitor, so an empty list can link to it. */
  jobsOn: boolean
}) {
  const router = useRouter()
  const [run, busy] = useAsyncAction(getMemberErrorMessage)
  return (
    <MemberListCard
      title={applications.length ? "My applications" : "No applications yet"}
      line={
        applications.length
          ? `The jobs you applied to while signed in. We delete each application ${APPLICATION_KEEP_DAYS} days after its job closes.`
          : "Apply to a job while you are signed in, and it is listed here."
      }
      action={
        !applications.length && jobsOn ? (
          <Button asChild variant="outline">
            <Link to="/jobs">
              <BriefcaseBusinessIcon />
              See open jobs
            </Link>
          </Button>
        ) : null
      }
    >
      {applications.length
        ? applications.map((application) => (
            <MemberRow
              key={application.id}
              name={application.jobTitle}
              href={`/jobs/${application.jobSlug}`}
              badge={<Badge variant={application.open ? "secondary" : "outline"}>{application.open ? "Open" : "Closed"}</Badge>}
              actions={
                <AskFirstButton
                  label="Withdraw"
                  of={application.jobTitle}
                  title="Withdraw this application?"
                  description="The employer no longer sees it, and the résumé you sent is deleted with it."
                  confirmLabel="Withdraw"
                  busy={busy}
                  onConfirm={() =>
                    run(async () => {
                      await withdrawApplication(application.id)
                      await router.invalidate()
                    })
                  }
                />
              }
            >
              <MemberRowLine>
                {application.placeName}. Applied {formatDate(application.appliedAt)}.
                {application.closedAt ? ` Closed ${formatDate(application.closedAt)}.` : ""}
              </MemberRowLine>
            </MemberRow>
          ))
        : null}
    </MemberListCard>
  )
}
