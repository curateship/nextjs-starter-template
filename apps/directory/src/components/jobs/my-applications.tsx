import { Link } from "@tanstack/react-router"
import { BriefcaseBusinessIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { MyApplication } from "@/lib/api/jobs/public"
import { formatDate } from "@/lib/format/format-time"
import { APPLICATION_KEEP_DAYS } from "@/lib/jobs/application-fields"
import { focusRing } from "@/lib/layout/focus-ring"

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
  return (
    <Card>
      <CardHeader>
        <CardTitle>{applications.length ? "My applications" : "No applications yet"}</CardTitle>
        <CardDescription>
          {applications.length
            ? `The jobs you applied to while signed in. Each one goes ${APPLICATION_KEEP_DAYS} days after its job closes, when the application is deleted.`
            : "Apply to a job while you are signed in, and it is listed here."}
        </CardDescription>
      </CardHeader>
      {!applications.length && jobsOn ? (
        <CardContent>
          <Button asChild variant="outline" size="sm">
            <Link to="/jobs">
              <BriefcaseBusinessIcon />
              See open jobs
            </Link>
          </Button>
        </CardContent>
      ) : null}
      {applications.length ? (
        <CardContent>
          <ul className="-mx-4 divide-y border-t">
            {applications.map((application) => (
              <li key={application.id} className="grid gap-1 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to="/jobs/$slug"
                    params={{ slug: application.jobSlug }}
                    className={`min-w-0 truncate rounded-sm text-sm font-medium underline-offset-4 hover:underline ${focusRing}`}
                  >
                    {application.jobTitle}
                  </Link>
                  <Badge variant={application.open ? "secondary" : "outline"}>
                    {application.open ? "Open" : "Closed"}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {application.placeName}. Applied {formatDate(application.appliedAt)}.
                  {application.closedAt ? ` Closed ${formatDate(application.closedAt)}.` : ""}
                </p>
              </li>
            ))}
          </ul>
        </CardContent>
      ) : null}
    </Card>
  )
}
