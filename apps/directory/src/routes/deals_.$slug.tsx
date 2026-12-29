import * as React from "react"
import { createFileRoute, Link } from "@tanstack/react-router"
import { CalendarIcon, ClockIcon, MapPinIcon, NavigationIcon } from "lucide-react"

import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { MissingRecord } from "@/components/directory/public/missing-record"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { ClaimBox } from "@/components/promotions/public/claim-box"
import {
  JoinToUnlock,
  MembersOnlyTag,
} from "@/components/promotions/public/members-only"
import { ShowCode } from "@/components/promotions/public/show-code"
import { ReportProblemButton } from "@/components/directory/public/report-problem-button"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { requirePageVisible } from "@/lib/api/content/pages"
import { countDealView, loadDeal } from "@/lib/api/promotions/public"
import { forwardOldAddress } from "@/lib/api/directory/old-addresses"
import { missingHead } from "@/lib/directory/missing-record"
import {
  directoryDescription,
  directoryHead,
  directoryTitle,
} from "@/lib/directory/public-seo"
import { eventDirectionsUrl } from "@/lib/events/directions"
import { focusRing } from "@/lib/layout/focus-ring"
import { shownHeadline } from "@/lib/promotions/deal-headline"

/**
 * One deal's page at /deals/<address>. It follows the Deals page's on/off
 * switch. An ended deal's page still opens, says so, and has no code. A live
 * deal's code waits behind Show code, and the page counts one view.
 *
 * No such address, a draft, a deal at a draft listing and another site's deal
 * all answer the same not-found page, so none can be told apart from a deal
 * never written.
 */
export const Route = createFileRoute("/deals_/$slug")({
  loader: async ({ params }) => {
    const [, page] = await Promise.all([
      requirePageVisible("/deals"),
      loadDeal(params.slug),
    ])
    // An address the record used to have forwards to the one it has now.
    if (!page) return forwardOldAddress("promotion", params.slug)
    return page
  },
  head: ({ loaderData, match }) => {
    if (!loaderData) return missingHead(match)
    const { deal, site } = loaderData
    return directoryHead(
      directoryTitle(deal.title, site.name),
      directoryDescription(
        deal.description,
        `${deal.title} at ${deal.listingTitle}.`
      ),
      deal.coverImage || deal.listingImage
    )
  },
  component: DealRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
  notFoundComponent: MissingRecord,
})

function DealRoute() {
  const {
    site,
    deal,
    hasCode,
    ended,
    upcoming,
    days,
    times,
    nowText,
    claimBox,
    member,
  } = Route.useLoaderData()
  // A members-only deal keeps its code, and its claims, for paying members.
  const locked = deal.membersOnly && !member && !ended
  const photo = deal.coverImage || deal.listingImage
  const directions = ended
    ? null
    : eventDirectionsUrl({ position: null, placeName: deal.listingTitle, placeAddress: deal.listingAddress })

  // One view a page opened. The server keeps it to one per person per day, so
  // a reload or a second render does not add another.
  React.useEffect(() => {
    void countDealView(deal.slug).catch(() => {})
  }, [deal.slug])

  return (
    <DirectoryFrame>
      <DirectoryBreadcrumbs
        crumbs={[
          { label: site.name, home: true },
          { label: "Deals", deals: true },
          { label: deal.title },
        ]}
      />

      {ended ? (
        <Card>
          <CardContent>
            <p role="status" className="text-sm font-medium">
              This deal has ended
            </p>
            <Link
              to="/deals"
              search={{}}
              className={`mt-1 inline-block rounded-sm text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground ${focusRing}`}
            >
              See deals on now
            </Link>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        {photo ? (
          <img
            src={photo}
            srcSet={mediaImageSrcSet(photo)}
            // The page's column, 1152px at most. Not lazy: it opens the page.
            sizes="(min-width: 1184px) 1152px, 100vw"
            alt={deal.coverImage ? deal.title : deal.listingTitle}
            className="aspect-[3/1] w-full object-cover"
          />
        ) : null}
        <CardContent className="grid gap-4">
          <header className="grid gap-1">
            {deal.membersOnly ? (
              <MembersOnlyTag className="mb-1 border" />
            ) : null}
            <p className="text-3xl leading-tight font-bold wrap-anywhere">
              {shownHeadline(deal.headline)}
            </p>
            <h1 className="text-2xl font-semibold wrap-anywhere">{deal.title}</h1>
          </header>

          <div className="grid gap-2 text-sm">
            <p className="flex items-start gap-2">
              <CalendarIcon
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <span className="grid min-w-0">
                <span className="font-medium">{days}</span>
                {upcoming ? (
                  <span className="text-muted-foreground">
                    Not on yet
                  </span>
                ) : null}
              </span>
            </p>
            {times.length || nowText ? (
              <p className="flex items-start gap-2">
                <ClockIcon
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="grid min-w-0">
                  {times.map((line) => (
                    <span key={line} className="font-medium">
                      {line}
                    </span>
                  ))}
                  {nowText ? (
                    <span className="text-muted-foreground">{nowText}</span>
                  ) : null}
                </span>
              </p>
            ) : null}
            <p className="flex items-start gap-2">
              <MapPinIcon
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <span className="grid min-w-0">
                {deal.listingSlug ? (
                  <Link
                    to="/directory/$slug"
                    params={{ slug: deal.listingSlug }}
                    className={`w-fit rounded-sm font-medium hover:underline ${focusRing}`}
                  >
                    {deal.listingTitle}
                  </Link>
                ) : (
                  <span className="font-medium">{deal.listingTitle}</span>
                )}
                {deal.listingAddress ? (
                  <span className="text-muted-foreground">
                    {deal.listingAddress}
                  </span>
                ) : null}
              </span>
            </p>
          </div>

          {directions ? (
            <Button asChild variant="outline" className="w-fit">
              <a href={directions} target="_blank" rel="noopener noreferrer">
                <NavigationIcon aria-hidden="true" />
                Directions
              </a>
            </Button>
          ) : null}

          {deal.description ? (
            <p className="text-sm whitespace-pre-line">{deal.description}</p>
          ) : null}

          {/* The page never carries the code. No button once the deal has
              ended, or while each visitor claims their own. A members-only
              deal shows anyone else Join to unlock in its place; one that
              takes claims says so inside its claim box. */}
          {locked && !claimBox ? (
            <JoinToUnlock />
          ) : hasCode ? (
            <ShowCode slug={deal.slug} />
          ) : null}

          {claimBox ? (
            <ClaimBox promotionId={deal.id} box={claimBox} member={member} />
          ) : null}

          {deal.smallPrint ? (
            <section aria-labelledby="deal-small-print" className="grid gap-1">
              <h2
                id="deal-small-print"
                className="text-xs font-medium text-muted-foreground"
              >
                Small print
              </h2>
              <p className="text-xs whitespace-pre-line text-muted-foreground">
                {deal.smallPrint}
              </p>
            </section>
          ) : null}

          {/* Last, and shown after the deal is over too: "it has ended" when
              it hasn't is exactly what a visitor needs to be able to say. A
              div, so the link stays its own width in the card's grid. */}
          <div>
            <ReportProblemButton
              kind="promotion"
              subjectId={deal.id}
              title={deal.title}
            />
          </div>
        </CardContent>
      </Card>
    </DirectoryFrame>
  )
}
