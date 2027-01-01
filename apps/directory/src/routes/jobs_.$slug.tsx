import type * as React from "react"
import { createFileRoute, Link } from "@tanstack/react-router"
import {
  BadgeCheckIcon,
  CalendarIcon,
  ClockIcon,
  ListPlusIcon,
  MapPinIcon,
  ShapesIcon,
  type LucideIcon,
} from "lucide-react"

import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { MissingRecord } from "@/components/directory/public/missing-record"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { JsonLd } from "@/components/directory/public/json-ld"
import { ListingCustomSections } from "@/components/directory/public/listing-custom-sections"
import { ReportProblemButton } from "@/components/directory/public/report-problem-button"
import { JobApply } from "@/components/jobs/public/job-apply"
import { SimilarJobs } from "@/components/jobs/public/job-list"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { requirePageVisible } from "@/lib/api/content/pages"
import { forwardOldAddress } from "@/lib/api/directory/old-addresses"
import { loadPublicJob, type PublicJob } from "@/lib/api/jobs/public"
import { usePublicHeader } from "@/lib/branding"
import type { CustomFieldView } from "@/lib/directory/custom-fields"
import { numberText } from "@/lib/directory/custom-fields"
import { missingHead } from "@/lib/directory/missing-record"
import { directoryDescription, directoryHead, directoryTitle, jobJsonLd } from "@/lib/directory/public-seo"
import { JOB_HOURS_LABELS } from "@/lib/jobs/job-fields"
import { focusRing } from "@/lib/layout/focus-ring"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"

/**
 * One job's page at /jobs/<address> (task jobs/01, Part 1). It follows the
 * Jobs page's on/off switch. A closed job's page still opens, says so, takes
 * no applications and offers open ones instead.
 *
 * No such address, a draft, a job waiting for an answer and another site's
 * job all answer the same not-found page.
 */
export const Route = createFileRoute("/jobs_/$slug")({
  loader: async ({ params }) => {
    const [, page] = await Promise.all([requirePageVisible("/jobs"), loadPublicJob(params.slug)])
    // An address the job used to have forwards to the one it has now.
    if (!page) return forwardOldAddress("job", params.slug)
    return page
  },
  head: ({ loaderData, match }) => {
    if (!loaderData) return missingHead(match)
    const { job, site } = loaderData
    return directoryHead(
      directoryTitle(`${job.title} at ${job.placeName}`, site.name),
      directoryDescription(job.description, [`${job.title} at ${job.placeName}.`, job.pay].filter(Boolean).join(" ")),
      job.image
    )
  },
  component: JobRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
  notFoundComponent: MissingRecord,
})

/** A short answer to one of the site's own fields as one line, or null for one that needs room. */
function shortAnswer(field: CustomFieldView): string | null {
  const { type, value } = field
  if (type === "toggle") return "Yes"
  if (type === "tags" && Array.isArray(value)) return value.join(", ")
  if (type === "number" && typeof value === "number") return numberText(value)
  return (type === "text" || type === "select") && typeof value === "string" ? value : null
}

function JobRoute() {
  const { site, job, open, dateLine, similar, humanCheckSiteKey, takesResumes } = Route.useLoaderData()
  const jsonLd = jobJsonLd({ siteUrl: site.url, open, job })
  const fields = job.customSections.flatMap((section) => section.fields)
  const stickyTop = usePublicHeader().sticky ? "lg:top-24" : "lg:top-4"
  const longSections = job.customSections
    .map((section) => ({ ...section, fields: section.fields.filter((field) => shortAnswer(field) === null) }))
    .filter((section) => section.fields.length)

  return (
    <DirectoryFrame>
      {jsonLd ? <JsonLd data={jsonLd} /> : null}
      <DirectoryBreadcrumbs
        crumbs={[{ label: site.name, home: true }, { label: "Jobs", jobs: true }, { label: job.title }]}
      />
      <div
        className="grid items-start lg:grid-cols-[minmax(0,1.36fr)_minmax(16rem,0.64fr)]"
        style={{ gap: pageGutter }}
      >
        <div className="grid min-w-0" style={{ gap: pageGutter }}>
          <Card>
            {job.image ? (
              <img
                src={job.image}
                srcSet={mediaImageSrcSet(job.image)}
                // Two thirds of the page's 1152px. Not lazy: it opens the page.
                sizes="(min-width: 1184px) 783px, 100vw"
                alt={job.placeName}
                className="aspect-[3/1] w-full object-cover"
              />
            ) : null}
            <CardContent className="grid gap-4">
              {open ? null : (
                <p role="status" className="rounded-lg border bg-muted/50 p-3 text-sm font-medium">
                  This job is closed.{similar.length ? " Similar open jobs are listed on this page." : ""}
                </p>
              )}
              <header className="grid gap-1">
                {job.pay ? <p className="text-3xl leading-tight font-bold wrap-anywhere">{job.pay}</p> : null}
                <h1 className="text-2xl font-semibold wrap-anywhere">{job.title}</h1>
              </header>
              <Facts job={job} dateLine={dateLine} fields={fields} />
              {job.description ? <p className="text-sm whitespace-pre-line">{job.description}</p> : null}
              {/* Two lines Ontario asks job ads to carry, and neither is true of a closed job. */}
              {open ? (
                <div className="grid gap-1 text-sm text-muted-foreground">
                  <p>{job.openNow ? "This job is open now." : "This job is not open yet. It is for later."}</p>
                  <p>
                    {job.usesAi
                      ? "The employer uses AI to screen applicants."
                      : "The employer does not use AI to screen applicants."}
                  </p>
                </div>
              ) : null}
              {/* A div, so the link stays its own width in the card's grid. */}
              <div>
                <ReportProblemButton kind="job" subjectId={job.id} title={job.title} />
              </div>
            </CardContent>
          </Card>
          <ListingCustomSections sections={longSections} />
        </div>
        {/* Sticks while a long job scrolls past it, as a listing's side
            column does, and stops clear of a header that stays on screen.
            On a phone it sits under the job. */}
        {open || similar.length ? (
          <div className={`grid min-w-0 content-start lg:sticky ${stickyTop}`}>
            {open ? (
              <JobApply key={job.id} job={job} takesResumes={takesResumes} humanCheckSiteKey={humanCheckSiteKey} />
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle>Similar jobs</CardTitle>
                </CardHeader>
                <CardContent>
                  <SimilarJobs jobs={similar} />
                </CardContent>
              </Card>
            )}
          </div>
        ) : null}
      </div>
    </DirectoryFrame>
  )
}

const EXPERIENCE_WORDS: Record<string, string> = { None: "No experience needed", Some: "Some experience" }

/** Where, when and what it asks for, one line each. What nobody filled in is left out. */
function Facts({ job, dateLine, fields }: { job: PublicJob; dateLine: string; fields: CustomFieldView[] }) {
  const starts = job.startsAsap ? "Starts as soon as possible" : job.startDay ? `Starts ${job.startDay}` : ""
  const hours = job.hours ? JOB_HOURS_LABELS[job.hours] : ""
  return (
    <div className="grid gap-2 text-sm sm:grid-cols-2">
      <Fact icon={MapPinIcon} under={job.placeAddress}>
        {job.placeSlug ? (
          <Link
            to="/directory/$slug"
            params={{ slug: job.placeSlug }}
            className={`w-fit rounded-sm hover:underline ${focusRing}`}
          >
            {job.placeName}
          </Link>
        ) : (
          job.placeName
        )}
      </Fact>
      {hours || job.shifts ? (
        <Fact icon={ClockIcon} under={hours ? job.shifts : ""}>
          {hours || job.shifts}
        </Fact>
      ) : null}
      {job.experience ? (
        <Fact icon={BadgeCheckIcon} under="What the employer asks for">
          {EXPERIENCE_WORDS[job.experience] ?? `${job.experience} of experience`}
        </Fact>
      ) : null}
      {starts || dateLine ? (
        <Fact icon={CalendarIcon} under={starts ? dateLine : ""}>
          {starts || dateLine}
        </Fact>
      ) : null}
      {job.kind ? (
        <Fact icon={ShapesIcon} under="Type of job">
          {job.kind.name}
        </Fact>
      ) : null}
      {fields.map((field) => {
        const answer = shortAnswer(field)
        return answer === null ? null : (
          <Fact key={field.key} icon={ListPlusIcon} under={answer}>
            {field.label}
          </Fact>
        )
      })}
    </div>
  )
}

function Fact({ icon: Icon, under, children }: { icon: LucideIcon; under: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="grid min-w-0 wrap-anywhere">
        <span className="font-medium">{children}</span>
        {under ? <span className="text-muted-foreground">{under}</span> : null}
      </span>
    </div>
  )
}
