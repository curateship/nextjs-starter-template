import { createFileRoute, Link, notFound } from "@tanstack/react-router"
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react"

import { TrackerTimePage } from "@/components/city-tracker/public/tracker-time-parts"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { Button } from "@/components/ui/button"
import { loadTrackerYear, type TrackerYearRow } from "@/lib/api/city-tracker/public"
import { requirePageVisible } from "@/lib/api/content/pages"
import { MONTH_NAMES } from "@/lib/city-tracker/tracker-date"
import { TRACKER_PAGE_LISTED_FROM, TRACKER_STATUS_COLORS } from "@/lib/city-tracker/tracker-fields"
import { TRACKER_NEWS_LABELS, type TrackerNewsKind } from "@/lib/city-tracker/tracker-numbers"
import { DARKER_CHIP_LETTERS, LISTING_TYPE_COLOR_CHIPS, type ListingTypeColor } from "@/lib/directory/listing-types"
import { directoryDescription, directoryHead, directoryTitle, orNotListed } from "@/lib/directory/public-seo"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * One year, at `/city-tracker/year/2026` (task city-tracker/01, Part 42): the
 * totals, then each month, newest first. What names only a season or the year
 * comes last.
 */
export const Route = createFileRoute("/city-tracker_/year/$year")({
  loader: async ({ params }) => {
    if (!/^\d{4}$/.test(params.year)) throw notFound()
    const [, data] = await Promise.all([requirePageVisible("/city-tracker"), loadTrackerYear(params.year)])
    if (!data) throw notFound()
    return data
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { cityName, year, site, placeTotal } = loaderData
    return orNotListed(
      placeTotal >= TRACKER_PAGE_LISTED_FROM,
      directoryHead(
        directoryTitle(`${cityName} in ${year}`, "City tracker", site.name),
        directoryDescription(`What opened, closed and started building in ${cityName} in ${year}, month by month.`)
      )
    )
  },
  component: YearRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
})

function YearRoute() {
  const { site, cityName, year, soFar, counts, months, sometime, before, after } = Route.useLoaderData()
  return (
    <TrackerTimePage siteName={site.name} title={`${cityName} in ${year}${soFar ? " so far" : ""}`} counts={counts}>
      {before || after ? (
        <nav aria-label="Other years" className="flex flex-wrap gap-2">
          {before ? (
            <Button asChild variant="outline">
              <Link to="/city-tracker/year/$year" params={{ year: before }}>
                <ArrowLeftIcon /> {before}
              </Link>
            </Button>
          ) : null}
          {after ? (
            <Button asChild variant="outline">
              <Link to="/city-tracker/year/$year" params={{ year: after }}>
                {after} <ArrowRightIcon />
              </Link>
            </Button>
          ) : null}
        </nav>
      ) : null}
      {months.map(({ month, rows }) => (
        <Rows key={month} title={MONTH_NAMES[Number(month.slice(5)) - 1]!} month={month} rows={rows} />
      ))}
      {sometime.length ? <Rows title={`Sometime in ${year}`} rows={sometime} /> : null}
    </TrackerTimePage>
  )
}

const COLORS: Record<TrackerNewsKind, ListingTypeColor> = {
  opened: TRACKER_STATUS_COLORS.open,
  closed: TRACKER_STATUS_COLORS.closed,
  started: TRACKER_STATUS_COLORS.building,
  cancelled: TRACKER_STATUS_COLORS.closed,
}

function Rows({ title, month, rows }: { title: string; month?: string; rows: TrackerYearRow[] }) {
  return (
    <section aria-label={title} className="grid gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
        {month ? (
          <Link
            to="/city-tracker/month/$month"
            params={{ month }}
            className={cn("rounded-sm text-sm font-medium underline underline-offset-4", focusRing)}
          >
            See {title} {month.slice(0, 4)}
          </Link>
        ) : null}
      </div>
      <ul className="divide-y rounded-xl border bg-card text-card-foreground">
        {rows.map((row) => (
          <li key={`${row.what}-${row.slug}`} className="grid gap-1 px-4 py-2.5 text-sm sm:grid-cols-[9rem_minmax(0,1fr)_auto] sm:items-center sm:gap-4">
            <span
              className={cn(
                "inline-flex min-h-6 w-fit items-center rounded-full px-2.5 text-xs font-medium",
                LISTING_TYPE_COLOR_CHIPS[COLORS[row.what]],
                DARKER_CHIP_LETTERS[COLORS[row.what]]
              )}
            >
              {TRACKER_NEWS_LABELS[row.what]}
            </span>
            <span className="min-w-0 wrap-anywhere">
              <Link
                to="/city-tracker/$slug"
                params={{ slug: row.slug }}
                className={cn("rounded-sm font-medium hover:underline", focusRing)}
              >
                {row.name}
              </Link>
              {row.about ? <span className="text-muted-foreground"> · {row.about}</span> : null}
            </span>
            <span className="text-muted-foreground">{row.when}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
