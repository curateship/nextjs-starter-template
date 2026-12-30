import { createFileRoute, Link } from "@tanstack/react-router"

import { PersonCards } from "@/components/directory-people/public/person-cards"
import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { JsonLd } from "@/components/directory/public/json-ld"
import { ListingGrid } from "@/components/directory/public/listing-grid"
import { FestivalCalendarMenu } from "@/components/events/public/calendar-menus"
import { FestivalSchedule } from "@/components/events/public/festival-schedule"
import { PublicTitleBand } from "@/components/shared/public-title-band"
import { Card, CardContent } from "@/components/ui/card"
import { requirePageVisible } from "@/lib/api/content/pages"
import { forwardOldAddress } from "@/lib/api/directory/old-addresses"
import { loadPublicFestival } from "@/lib/api/events/public-festivals"
import {
  directoryDescription,
  directoryHead,
  directoryTitle,
  festivalJsonLd,
  festivalPageShareImage,
} from "@/lib/directory/public-seo"
import { readFestivalScheduleSearch } from "@/lib/events/festival-schedule"
import { festivalParagraphs } from "@/lib/events/festivals"
import { focusRing } from "@/lib/layout/focus-ring"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"

/**
 * One festival's page at /festivals/<address>: its name, dates and summary in
 * the band, then the cover, the write-up, the schedule by day and the places
 * taking part. It follows the Festivals page's on/off switch and the Events
 * page's, and it stays up once it is over.
 *
 * No such address, a draft, and another site's festival all answer the same
 * not-found page, so a draft cannot be told apart from one never made.
 */
export const Route = createFileRoute("/festivals_/$slug")({
  validateSearch: readFestivalScheduleSearch,
  loader: async ({ params }) => {
    const [, , page] = await Promise.all([
      requirePageVisible("/festivals"),
      requirePageVisible("/events"),
      loadPublicFestival(params.slug),
    ])
    // An address the festival used to have forwards to the one it has now.
    if (!page) return forwardOldAddress("festival", params.slug)
    return page
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { festival, site, shareImageVersion } = loaderData
    return directoryHead(
      directoryTitle(festival.title, site.name),
      directoryDescription(festival.summary, `${festival.title} on ${site.name}.`),
      festivalPageShareImage({
        coverImage: festival.coverImage,
        siteUrl: site.url,
        slug: festival.slug,
        version: shareImageVersion,
      })
    )
  },
  component: FestivalRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
})

function FestivalRoute() {
  const { site, festival, events, zone, today, ended, moreComingUp, places, people, peopleStyle, calendar } = Route.useLoaderData()
  // Read again, because the router keeps address words the reader dropped.
  const search = readFestivalScheduleSearch(Route.useSearch())
  const paragraphs = festivalParagraphs(festival.body)

  return (
    <DirectoryFrame
      hero={
        <PublicTitleBand
          crumbs={
            <DirectoryBreadcrumbs
              crumbs={[
                { label: site.name, home: true },
                { label: "Festivals", festivals: true },
                { label: festival.title },
              ]}
              inBand
            />
          }
          title={festival.title}
          intro={
            <div className="flex max-w-prose flex-col gap-2">
              {festival.dates ? <p className="text-base font-medium">{festival.dates}</p> : null}
              {festival.summary ? <p className="text-base text-muted-foreground">{festival.summary}</p> : null}
              {events.length ? (
                <>
                  <p className="text-sm text-muted-foreground">All times are {zone}.</p>
                  {/* Nothing to put in a calendar once every event is over, as on an event's page. */}
                  {ended ? null : (
                    <div className="pt-2">
                      <FestivalCalendarMenu {...calendar} events={events.length} />
                    </div>
                  )}
                </>
              ) : null}
            </div>
          }
        />
      }
    >
      <JsonLd
        data={festivalJsonLd({
          siteName: site.name,
          siteUrl: site.url,
          title: festival.title,
          slug: festival.slug,
          summary: festival.summary,
          image: festival.coverImage,
          events,
        })}
      />
      {ended ? (
        <Card>
          <CardContent>
            <p role="status" className="text-sm font-medium">
              This festival has ended
            </p>
            {moreComingUp ? (
              <Link
                to="/festivals"
                className={`mt-1 inline-block rounded-sm text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground ${focusRing}`}
              >
                See festivals coming up
              </Link>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
      {festival.coverImage ? (
        <img
          src={festival.coverImage}
          srcSet={mediaImageSrcSet(festival.coverImage)}
          // The page's column, 1152px at most. Not lazy: it opens the page.
          sizes="(min-width: 1184px) 1152px, 100vw"
          alt=""
          className="aspect-[2/1] w-full rounded-xl object-cover sm:aspect-[3/1]"
        />
      ) : null}
      {paragraphs.length ? (
        // Plain text, drawn as text: whatever was typed can only ever be the
        // words of a paragraph.
        <div className="flex max-w-prose flex-col gap-4 py-3">
          {paragraphs.map((paragraph, index) => (
            <p key={index} className="text-base whitespace-pre-line wrap-anywhere">
              {paragraph}
            </p>
          ))}
        </div>
      ) : null}
      {events.length ? (
        <FestivalSchedule slug={festival.slug} events={events} today={today} search={search} />
      ) : (
        <Card>
          <CardContent>
            <p className="py-6 text-center text-sm text-muted-foreground">
              There is nothing on this festival's schedule yet.
            </p>
          </CardContent>
        </Card>
      )}
      {places.length ? (
        <section className="flex flex-col gap-4 pt-6">
          <h2 className="text-xl font-semibold">Places taking part</h2>
          <ListingGrid listings={places} emptyMessage="" />
        </section>
      ) : null}
      {people.length ? (
        <section className="flex flex-col gap-4 pt-6">
          <h2 className="text-xl font-semibold">Who's appearing</h2>
          <PersonCards people={people} style={peopleStyle} showRole />
        </section>
      ) : null}
    </DirectoryFrame>
  )
}
