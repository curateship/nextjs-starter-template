import { createFileRoute, Link, notFound } from "@tanstack/react-router"
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react"

import { TrackerCards } from "@/components/city-tracker/public/tracker-cards"
import { TrackerTimePage } from "@/components/city-tracker/public/tracker-time-parts"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { Button } from "@/components/ui/button"
import { loadTrackerMonth } from "@/lib/api/city-tracker/public"
import { requirePageVisible } from "@/lib/api/content/pages"
import { TRACKER_PAGE_LISTED_FROM } from "@/lib/city-tracker/tracker-fields"
import { monthText, TRACKER_NEWS_LABELS } from "@/lib/city-tracker/tracker-numbers"
import { directoryDescription, directoryHead, directoryTitle, orNotListed } from "@/lib/directory/public-seo"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * One month, at `/city-tracker/month/2026-12` (task city-tracker/01, Part 41):
 * what opened, closed and started building in it. A month with nothing in it
 * and one still to come have no page.
 */
export const Route = createFileRoute("/city-tracker_/month/$month")({
  loader: async ({ params }) => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(params.month)) throw notFound()
    const [, data] = await Promise.all([requirePageVisible("/city-tracker"), loadTrackerMonth(params.month)])
    if (!data) throw notFound()
    return data
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { month, site, placeTotal } = loaderData
    return orNotListed(
      placeTotal >= TRACKER_PAGE_LISTED_FROM,
      directoryHead(
        directoryTitle(monthText(month), "City tracker", site.name),
        directoryDescription(`What opened, closed and started building in ${monthText(month)}, on ${site.name}.`)
      )
    )
  },
  component: MonthRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
})

function MonthRoute() {
  const { site, clock, month, counts, groups, cancelled, before, after } = Route.useLoaderData()
  const year = month.slice(0, 4)
  return (
    <TrackerTimePage siteName={site.name} title={monthText(month)} counts={counts}>
      <nav aria-label="Other months" className="flex flex-wrap gap-2">
        {before ? (
          <Button asChild variant="outline">
            <Link to="/city-tracker/month/$month" params={{ month: before }}>
              <ArrowLeftIcon /> {monthText(before)}
            </Link>
          </Button>
        ) : null}
        {after ? (
          <Button asChild variant="outline">
            <Link to="/city-tracker/month/$month" params={{ month: after }}>
              {monthText(after)} <ArrowRightIcon />
            </Link>
          </Button>
        ) : null}
        <Button asChild variant="outline">
          <Link to="/city-tracker/year/$year" params={{ year }}>
            All of {year}
          </Link>
        </Button>
      </nav>
      {groups.map((group) => (
        <section key={group.what} aria-label={TRACKER_NEWS_LABELS[group.what]} className="grid gap-3">
          <h2 className="text-2xl font-semibold tracking-tight">{TRACKER_NEWS_LABELS[group.what]}</h2>
          <TrackerCards places={group.places} style="photo" clock={clock} />
        </section>
      ))}
      {cancelled.length ? (
        <p className="text-sm">
          <span className="font-medium">Cancelled:</span>{" "}
          {cancelled.map((place, index) => (
            <span key={place.slug}>
              {index ? ", " : null}
              <Link
                to="/city-tracker/$slug"
                params={{ slug: place.slug }}
                className={cn("rounded-sm underline underline-offset-4 wrap-anywhere", focusRing)}
              >
                {place.name}
              </Link>
            </span>
          ))}
        </p>
      ) : null}
    </TrackerTimePage>
  )
}
