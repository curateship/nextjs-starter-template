import { Link } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"
import {
  type ProblemReportSummary,
} from "@/lib/api/directory/reports"

/**
 * The editor where the correction happens, and the public page the visitor
 * saw. Each kind has its own two addresses.
 */
export function ReportLinks({ report }: { report: ProblemReportSummary }) {
  if (report.kind === "promotion") {
    return (
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link to="/admin/listings" search={{ section: "promotions", open: report.subjectId }}>
            Edit the deal
          </Link>
        </Button>
        <Button asChild variant="ghost">
          <Link
            to="/deals/$slug"
            params={{ slug: report.subjectSlug }}
            target="_blank"
            rel="noreferrer"
          >
            See the page
          </Link>
        </Button>
      </div>
    )
  }
  if (report.kind === "tracker") {
    return (
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link to="/admin/city-tracker" search={{ open: report.subjectId }}>
            Edit the place
          </Link>
        </Button>
        <Button asChild variant="ghost">
          <Link to="/city-tracker/$slug" params={{ slug: report.subjectSlug }} target="_blank" rel="noreferrer">
            See the page
          </Link>
        </Button>
      </div>
    )
  }
  if (report.kind === "person") {
    return (
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link to="/admin/people" search={{ open: report.subjectId }}>
            Edit the person
          </Link>
        </Button>
        <Button asChild variant="ghost">
          <Link to="/people/$slug" params={{ slug: report.subjectSlug }} target="_blank" rel="noreferrer">
            See the page
          </Link>
        </Button>
      </div>
    )
  }
  if (report.kind === "property") {
    return (
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link to="/admin/real-estate" search={{ open: report.subjectId }}>
            Edit the property
          </Link>
        </Button>
        <Button asChild variant="ghost">
          <Link to="/real-estate/$slug" params={{ slug: report.subjectSlug }} target="_blank" rel="noreferrer">
            See the page
          </Link>
        </Button>
      </div>
    )
  }
  if (report.kind === "job") {
    return (
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link to="/admin/jobs" search={{ open: report.subjectId }}>
            Edit the job
          </Link>
        </Button>
        <Button asChild variant="ghost">
          <Link to="/jobs/$slug" params={{ slug: report.subjectSlug }} target="_blank" rel="noreferrer">
            See the page
          </Link>
        </Button>
      </div>
    )
  }
  if (report.kind === "event") {
    return (
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link to="/admin/events" search={{ open: report.subjectId }}>
            Edit the event
          </Link>
        </Button>
        <Button asChild variant="ghost">
          <Link
            to="/events/$slug"
            params={{ slug: report.subjectSlug }}
            target="_blank"
            rel="noreferrer"
          >
            See the page
          </Link>
        </Button>
      </div>
    )
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button asChild variant="outline">
        <Link to="/admin/listings" search={{ open: report.subjectId }}>
          Edit the listing
        </Link>
      </Button>
      <Button asChild variant="ghost">
        <Link
          to="/directory/$slug"
          params={{ slug: report.subjectSlug }}
          target="_blank"
          rel="noreferrer"
        >
          See the page
        </Link>
      </Button>
    </div>
  )
}
