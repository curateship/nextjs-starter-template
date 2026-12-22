import { Link } from "@tanstack/react-router"
import { StoreIcon } from "lucide-react"

import type { PublicJobRow } from "@/lib/api/jobs/public"
import { focusRing } from "@/lib/layout/focus-ring"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { cn } from "@/lib/utils"

/** "Harbour Table · Harbourfront · Full time · Evenings", whatever of it is known. */
function whereAndWhen(job: PublicJobRow) {
  return [job.placeName, job.area, job.hours, job.shifts].filter(Boolean).join(" · ")
}

/**
 * Open jobs, one line each with a rule between them, as the mock Tyler said go
 * to on 21 Dec 2026 shows them: the place's photo, the job, where and when,
 * and the pay at the end. The whole line is the link.
 */
export function JobList({ jobs }: { jobs: PublicJobRow[] }) {
  return (
    <ul className="grid w-full divide-y border-t">
      {jobs.map((job) => (
        <li
          key={job.slug}
          className="group relative grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-1 py-4 sm:grid-cols-[3.5rem_minmax(0,1fr)_auto]"
        >
          <span className="row-span-2 flex size-14 items-center justify-center overflow-hidden rounded-lg bg-muted sm:row-span-1">
            {job.image ? (
              <img
                src={job.image}
                srcSet={mediaImageSrcSet(job.image)}
                sizes="56px"
                // The place's name is written beside it.
                alt=""
                loading="lazy"
                className="size-full object-cover"
              />
            ) : (
              <StoreIcon aria-hidden="true" className="size-5 text-muted-foreground/60" />
            )}
          </span>
          <div className="min-w-0">
            <h2 className="font-heading text-xl leading-snug wrap-anywhere">
              <Link
                to="/jobs/$slug"
                params={{ slug: job.slug }}
                className={cn("rounded-sm after:absolute after:inset-0 group-hover:underline", focusRing)}
              >
                {job.title}
              </Link>
            </h2>
            <p className="text-sm text-muted-foreground wrap-anywhere">{whereAndWhen(job)}</p>
          </div>
          <div className="col-start-2 text-sm sm:col-start-3 sm:text-right">
            {job.pay ? <p className="font-medium">{job.pay}</p> : null}
            <p className="text-muted-foreground">{job.posted}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}

/** The few open jobs a closed job's page offers instead, in the narrow column. */
export function SimilarJobs({ jobs }: { jobs: PublicJobRow[] }) {
  return (
    <ul className="grid divide-y">
      {jobs.map((job) => (
        <li key={job.slug} className="group relative grid gap-0.5 py-3 first:pt-0 last:pb-0">
          <Link
            to="/jobs/$slug"
            params={{ slug: job.slug }}
            className={cn(
              "w-fit rounded-sm font-heading text-lg leading-snug wrap-anywhere after:absolute after:inset-0 group-hover:underline",
              focusRing
            )}
          >
            {job.title}
          </Link>
          <p className="text-sm text-muted-foreground wrap-anywhere">
            {[job.placeName, job.pay].filter(Boolean).join(" · ")}
          </p>
        </li>
      ))}
    </ul>
  )
}
