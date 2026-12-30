import * as React from "react"
import { createFileRoute, Link } from "@tanstack/react-router"
import {
  CalendarIcon,
  MapPinIcon,
  NavigationIcon,
  TicketIcon,
} from "lucide-react"

import { PersonRow } from "@/components/directory-people/public/person-cards"
import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { MissingRecord } from "@/components/directory/public/missing-record"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { ListingCustomSections } from "@/components/directory/public/listing-custom-sections"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { JsonLd } from "@/components/directory/public/json-ld"
import { ReportProblemButton } from "@/components/directory/public/report-problem-button"
import { AddToCalendarMenu } from "@/components/events/public/calendar-menus"
import { EventNeighbours } from "@/components/events/public/event-neighbours"
import { PartOfFestivalLink } from "@/components/events/public/part-of-festival"
import { EventPlaceMap } from "@/components/events/public/event-place-map"
import { SignUpBox } from "@/components/events/public/sign-up-box"
import { PostBody } from "@/components/posts/public/post-body"
import { postBodyIsEmpty } from "@/lib/posts/post-body"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { requirePageVisible } from "@/lib/api/content/pages"
import { loadEvent } from "@/lib/api/events/public"
import { forwardOldAddress } from "@/lib/api/directory/old-addresses"
import { eventDirectionsUrl } from "@/lib/events/directions"
import { scheduleBannerText } from "@/lib/events/schedule-status"
import { missingHead } from "@/lib/directory/missing-record"
import {
  directoryDescription,
  directoryHead,
  directoryTitle,
  eventJsonLd,
  eventPageShareImage,
} from "@/lib/directory/public-seo"
import { focusRing } from "@/lib/layout/focus-ring"

/**
 * One event's page at /events/<address>. It follows the Events page's on/off
 * switch. A private event's page opens the same way, for anyone with the link.
 *
 * No such address, a draft, and another site's event all answer the same
 * not-found page, so a draft cannot be told apart from an event never written.
 */
export const Route = createFileRoute("/events_/$slug")({
  loader: async ({ params }) => {
    const [, page] = await Promise.all([
      requirePageVisible("/events"),
      loadEvent(params.slug),
    ])
    // An address the record used to have forwards to the one it has now.
    if (!page) return forwardOldAddress("event", params.slug)
    return page
  },
  head: ({ loaderData, match }) => {
    if (!loaderData) return missingHead(match)
    const { event, site, shareImageVersion } = loaderData
    const head = directoryHead(
      directoryTitle(event.title, site.name),
      directoryDescription(event.summary, `${event.title} on ${site.name}.`),
      eventPageShareImage({
        coverImage: event.coverImage,
        siteUrl: site.url,
        slug: event.slug,
        version: shareImageVersion,
      })
    )
    // A private event is for people sent the link, so search engines are
    // asked not to list it. Its preview card still works for that link.
    return event.isPrivate
      ? {
          ...head,
          meta: [...head.meta, { name: "robots", content: "noindex" }],
        }
      : head
  },
  component: EventRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
  notFoundComponent: MissingRecord,
})

function EventRoute() {
  const {
    site,
    event,
    listingCards,
    ended,
    moreComingUp,
    when,
    timeZone,
    shareImageVersion,
    mapKey,
    signUps,
    otherDates,
    atPlace,
    partOf,
    people,
  } = Route.useLoaderData()
  // A cancelled or postponed event offers no way to go: no tickets, no
  // calendar entry and no directions (task events/27).
  const off = event.scheduleStatus !== "scheduled"
  // Not coming back, unlike a postponed one, which is still to come.
  const over = ended || event.scheduleStatus === "cancelled"
  const banner = scheduleBannerText(event.scheduleStatus, event.rescheduledFrom)
  const directions = ended || off ? null : eventDirectionsUrl(event)
  const shareImage = eventPageShareImage({
    coverImage: event.coverImage,
    siteUrl: site.url,
    slug: event.slug,
    version: shareImageVersion,
  })
  const jsonLd = eventJsonLd({
    ...event,
    siteName: site.name,
    siteUrl: site.url,
    timeZone,
    image: typeof shareImage === "string" ? shareImage : shareImage.url,
  })

  // The way on from an event nobody can go to, while there is one to go to.
  const onward =
    over && moreComingUp ? (
      <Link
        to="/events"
        className={`mt-1 inline-block rounded-sm text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground ${focusRing}`}
      >
        See what's coming up
      </Link>
    ) : null

  return (
    <DirectoryFrame>
      {jsonLd ? <JsonLd data={jsonLd} /> : null}
      <DirectoryBreadcrumbs
        crumbs={[
          { label: site.name, home: true },
          { label: "Events", events: true },
          { label: event.title },
        ]}
      />

      {/* Cancelled or postponed says so first, over "has ended": a visitor
          on a cancelled event's page needs that more than whether its day
          has passed. A rescheduled event says where it moved from until it
          is over. */}
      {banner && (off || !ended) ? (
        <Card>
          <CardContent>
            <p role="status" className="text-sm font-medium">
              {banner}
            </p>
            {onward}
          </CardContent>
        </Card>
      ) : ended ? (
        <Card>
          <CardContent>
            <p role="status" className="text-sm font-medium">
              This event has ended
            </p>
            {onward}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        {event.coverImage ? (
          <img
            src={event.coverImage}
            srcSet={mediaImageSrcSet(event.coverImage)}
            // The page's column, 1152px at most. Not lazy: it opens the page.
            sizes="(min-width: 1184px) 1152px, 100vw"
            alt={event.title}
            className="aspect-[3/1] w-full object-cover"
          />
        ) : null}
        <CardContent className="grid gap-4">
          <header className="grid gap-1">
            <h1 className="text-2xl font-semibold wrap-anywhere">{event.title}</h1>
            <PartOfFestivalLink festival={partOf} />
            {event.categories.length ? (
              <p className="text-xs text-muted-foreground">
                {event.categories.map((category, index) => (
                  <React.Fragment key={category.slug}>
                    {index > 0 ? " · " : null}
                    <Link
                      to="/directory/category/$slug"
                      params={{ slug: category.slug }}
                      search={{}}
                      className={`rounded-sm hover:text-foreground hover:underline ${focusRing}`}
                    >
                      {category.name}
                    </Link>
                  </React.Fragment>
                ))}
              </p>
            ) : null}
            {event.summary ? (
              <p className="text-sm text-muted-foreground">{event.summary}</p>
            ) : null}
          </header>

          <div className="grid gap-2 text-sm">
            <p className="flex items-start gap-2">
              <CalendarIcon
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <span className="grid min-w-0">
                <span className="font-medium">{when.day}</span>
                <span className="text-muted-foreground">{when.times}</span>
              </span>
            </p>
            {event.placeName || event.placeAddress ? (
              <p className="flex items-start gap-2">
                <MapPinIcon
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="grid min-w-0">
                  {event.placeName && event.placeListingSlug ? (
                    <Link
                      to="/directory/$slug"
                      params={{ slug: event.placeListingSlug }}
                      className={`w-fit rounded-sm font-medium hover:underline ${focusRing}`}
                    >
                      {event.placeName}
                    </Link>
                  ) : event.placeName ? (
                    <span className="font-medium">{event.placeName}</span>
                  ) : null}
                  {event.placeAddress ? (
                    <span className="text-muted-foreground">
                      {event.placeAddress}
                    </span>
                  ) : null}
                </span>
              </p>
            ) : null}
          </div>

          {mapKey && event.position ? (
            <EventPlaceMap
              apiKey={mapKey}
              position={event.position}
              placeName={event.placeName}
            />
          ) : null}

          {ended || off ? null : (
            <div className="flex flex-wrap gap-2">
              {event.ticketsUrl ? (
                <Button asChild className="w-fit">
                  <a
                    href={event.ticketsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <TicketIcon aria-hidden="true" />
                    Get tickets
                  </a>
                </Button>
              ) : null}
              <AddToCalendarMenu
                event={{ ...event, url: `${site.url}/events/${event.slug}` }}
                timeZone={timeZone}
              />
              {directions ? (
                <Button asChild variant="outline" className="w-fit">
                  <a href={directions} target="_blank" rel="noopener noreferrer">
                    <NavigationIcon aria-hidden="true" />
                    Directions
                  </a>
                </Button>
              ) : null}
            </div>
          )}

          {/* The message at the top already says the event is over or off. A
              postponed one keeps the box, which says sign-ups have closed. */}
          {signUps && !over ? <SignUpBox eventId={event.id} box={signUps} /> : null}

          {postBodyIsEmpty(event.body) ? null : (
            <PostBody body={event.body} listingCards={listingCards} />
          )}

          {people.length ? (
            <section aria-labelledby="event-people" className="grid gap-3">
              <h2 id="event-people" className="text-base font-semibold">
                People
              </h2>
              <ul className="grid gap-4 sm:grid-cols-2">
                {people.map((person) => (
                  <li key={person.id} className="min-w-0">
                    <PersonRow person={person} showRole />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <EventNeighbours
            otherDates={otherDates}
            atPlace={atPlace}
            placeName={event.placeName}
            placeListingSlug={event.placeListingSlug}
          />

          {/* Last, and shown after the event is over too: an event that says
              it ended yesterday when it is really next week is exactly what
              a visitor needs to be able to report. A div, so the link stays
              its own width in the card's grid. */}
          <div>
            <ReportProblemButton
              kind="event"
              subjectId={event.id}
              title={event.title}
            />
          </div>
        </CardContent>
      </Card>

      {/* The site's own event fields, one box per section, the way a listing
          page shows its own under the write-up. A section with nothing filled
          in never reaches here (task events/07). */}
      <ListingCustomSections sections={event.customSections} />
    </DirectoryFrame>
  )
}
