import { useNavigate } from "@tanstack/react-router"
import { BriefcaseBusinessIcon, CalendarIcon, FileTextIcon, MailIcon, StickyNoteIcon, UsersIcon } from "lucide-react"

import { VisitorsSection } from "@/components/directory/visitors-section"
import type { JobsLoaded, JobsSectionProps } from "@/components/jobs/jobs-dashboard/load-section"
import { PropertyButton, PropertyDate, PropertyFact, PropertyLong } from "@/components/shared/property-rows"
import { LinkCell } from "@/components/shared/table-cells"
import { AnswerRow, EmailRow, KeptUntilRow } from "@/components/shared/three-panel/visitor-record"
import { getJobErrorMessage, type JobApplication, removeApplications, saveApplicationsStage, saveNotAFit } from "@/lib/api/jobs/jobs"
import { formatDate } from "@/lib/format/format-time"
import { APPLICATION_KEEP_DAYS, applicationDeletedOn, notAFitWords, STAGE_LABELS, STAGES } from "@/lib/jobs/application-fields"
import type { JobsSearch } from "@/lib/jobs/jobs-dashboard-search"
import { resumeHref } from "@/lib/jobs/resume-files"

type Data = Extract<JobsLoaded, { section: "applications" }>

/** A closed job is under Closed, not in Open's list. */
const jobSearch = (row: JobApplication): JobsSearch => ({ ...(row.jobStatus === "closed" ? { tab: "closed" } : {}), open: row.jobId })
const jobText = (row: JobApplication) => `${row.jobTitle}, ${row.placeName}`
const subject = (row: JobApplication) => `${row.jobTitle} at ${row.placeName}`

/**
 * The Applications row (task jobs/01, Parts 12 and 13): everybody who applied
 * on the site, newest first, with the job they are for. Filter narrows it to
 * one stage, and an open job's Applications line narrows it to that job.
 */
export function ApplicationsSection({ data: { page }, search, frame, onChanged }: JobsSectionProps<Data>) {
  const navigate = useNavigate()
  return (
    <VisitorsSection
      name="job-applications"
      kind="job-application"
      noun={{ one: "application", many: "applications" }}
      title="Application"
      icon={UsersIcon}
      heading={{ icon: UsersIcon, label: "Applications" }}
      search={search}
      searchLabel="Search applications by name, email or job"
      rows={page.applications}
      page={page}
      about={jobText}
      subject={subject}
      columns={[
        {
          key: "about",
          label: "Job",
          className: "hidden md:hidden @lg:table-cell",
          cell: (row) => (
            <LinkCell to="/admin/jobs" search={jobSearch(row)}>
              {jobText(row)}
            </LinkCell>
          ),
        },
        { key: "when", label: "Applied", className: "hidden md:hidden @2xl:table-cell", cell: (row) => formatDate(row.createdAt) },
      ]}
      stages={{
        all: STAGES,
        labels: STAGE_LABELS,
        of: (row) => row.stage,
        good: "hired",
        filter: search.stage,
        change: saveApplicationsStage,
        refusal: {
          stage: "not_a_fit",
          words: (row) => notAFitWords({ title: row.jobTitle, placeName: row.placeName }),
          emailedAt: (row) => row.refusalSentAt,
          send: saveNotAFit,
        },
      }}
      narrowed={
        search.job ? { words: `Only people who applied to ${page.job?.title ?? "a job that is gone"}.`, clear: { job: undefined } } : null
      }
      remove={{
        run: removeApplications,
        withIt: (many) => (many ? "Their résumés are deleted too." : "The résumé is deleted too."),
      }}
      details={(row, stage) => (
        <>
          {stage}
          {row.stage === "not_a_fit" ? (
            <PropertyFact
              icon={<MailIcon />}
              label="Told"
              value={row.refusalSentAt ? `Emailed ${formatDate(row.refusalSentAt)}` : "Not emailed"}
            />
          ) : null}
          <PropertyButton
            icon={<BriefcaseBusinessIcon />}
            label="Job"
            value={jobText(row)}
            onClick={() => void navigate({ to: "/admin/jobs", search: jobSearch(row) })}
          />
          <PropertyFact icon={<CalendarIcon />} label="Applied" value={<PropertyDate value={row.createdAt} time />} />
          <EmailRow email={row.email} subject={subject(row)} />
          <AnswerRow question={row.question} answer={row.answer} />
          <KeptUntilRow
            day={row.jobClosedAt ? applicationDeletedOn(row.jobClosedAt) : null}
            otherwise={`${APPLICATION_KEEP_DAYS} days after it closes`}
            tip={`An application is deleted ${APPLICATION_KEEP_DAYS} days after its job closes, with the résumé.`}
          />
          {row.resume ? (
            <PropertyLong icon={<FileTextIcon />} label="Résumé">
              <a href={resumeHref(row.id)} className="w-fit max-w-full truncate underline underline-offset-2">
                {row.resume.name}
              </a>
              <span className="mt-1 text-xs text-muted-foreground">Nothing checks résumé files for viruses, so open them with care.</span>
            </PropertyLong>
          ) : (
            <PropertyFact icon={<FileTextIcon />} label="Résumé" value="None" tone="empty" />
          )}
          {row.note ? (
            <PropertyLong icon={<StickyNoteIcon />} label="Note">
              {row.note}
            </PropertyLong>
          ) : null}
        </>
      )}
      empty="Nobody has applied yet. People apply on an open job's page."
      describeError={getJobErrorMessage}
      frame={frame}
      onChanged={onChanged}
    />
  )
}
