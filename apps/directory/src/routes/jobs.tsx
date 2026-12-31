import { createFileRoute, notFound } from "@tanstack/react-router"

import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { DirectoryPagination } from "@/components/directory/public/directory-pagination"
import { JobList } from "@/components/jobs/public/job-list"
import { JobsHero } from "@/components/jobs/public/jobs-hero"
import { PageSignUpBox } from "@/components/newsletter/page-sign-up-box"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { requirePageVisible } from "@/lib/api/content/pages"
import { loadOpenJobs } from "@/lib/api/jobs/public"
import { directoryDescription, directoryHead, directoryTitle } from "@/lib/directory/public-seo"
import { jobsListHref, readJobsSearch } from "@/lib/jobs/jobs-page"
import { plural } from "@/lib/format/plural"

/**
 * The Jobs page (task jobs/01, Part 1): the site's open jobs, newest first, one
 * line each. A job leaves by itself the moment its 30 days end. The page
 * follows its own on/off switch on the Pages screen.
 */
export const Route = createFileRoute("/jobs")({
  validateSearch: readJobsSearch,
  loaderDeps: ({ search }) => readJobsSearch(search),
  loader: async ({ deps }) => {
    const [, data] = await Promise.all([requirePageVisible("/jobs"), loadOpenJobs(deps)])
    if (!data) throw notFound()
    return data
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { name } = loaderData.site
    return directoryHead(directoryTitle("Jobs", name), directoryDescription(`Open jobs at places on ${name}.`))
  },
  component: JobsRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
})

function JobsRoute() {
  const { site, jobs, total, page, pageSize } = Route.useLoaderData()
  const { q } = Route.useLoaderDeps()
  const navigate = Route.useNavigate()
  // A new search starts the list again, because page 3 of the old list is
  // nowhere in the new one.
  const search = (value: string) => void navigate({ search: value ? { q: value } : {} })

  return (
    <DirectoryFrame
      hero={
        <JobsHero
          crumbs={<DirectoryBreadcrumbs inBand crumbs={[{ label: site.name, home: true }, { label: "Jobs" }]} />}
          siteName={site.name}
          search={q ?? ""}
          onSearchChange={search}
        />
      }
    >
      {jobs.length ? (
        <div className="grid gap-3">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <p role="status" className="font-medium">
              {total.toLocaleString()} {plural(total, "open job", "open jobs")}
              {q ? <> matching “{q}”</> : null}
            </p>
            <p className="text-muted-foreground">Newest first</p>
          </div>
          <JobList jobs={jobs} />
        </div>
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-6">
            <p role="status" className="text-center text-sm text-muted-foreground">
              {/* Past the last page is not the same as no jobs at all. */}
              {total ? "There are no jobs on this page." : q ? `No jobs match "${q}".` : "No open jobs right now."}
            </p>
            {total ? (
              // An old link past the end: back to the start of the same search.
              <Button type="button" variant="outline" size="sm" onClick={() => void navigate({ search: q ? { q } : {} })}>
                Go to the first page
              </Button>
            ) : q ? (
              <Button type="button" variant="outline" size="sm" onClick={() => search("")}>
                Clear search
              </Button>
            ) : null}
          </CardContent>
        </Card>
      )}
      <DirectoryPagination
        page={page}
        pageSize={pageSize}
        total={total}
        hrefForPage={(next) => jobsListHref({ q, page: next })}
        label="Job pages"
      />
      <PageSignUpBox place="jobs" />
    </DirectoryFrame>
  )
}
