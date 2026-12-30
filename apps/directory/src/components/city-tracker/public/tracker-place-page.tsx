import * as React from "react"
import { Link } from "@tanstack/react-router"
import { ExternalLinkIcon, GlobeIcon, MapPinIcon, ShapesIcon } from "lucide-react"

import { PlaceTag, StatusChip, useSiteToday } from "@/components/city-tracker/public/place-words"
import { RecentlyViewedPlaces } from "@/components/city-tracker/public/recently-viewed-places"
import { SavePlace } from "@/components/city-tracker/public/save-place"
import { TrackerKindIcon } from "@/components/city-tracker/tracker-icon"
import { TrackerPhoto } from "@/components/city-tracker/tracker-photo"
import { PersonRow } from "@/components/directory-people/public/person-cards"
import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { JsonLd } from "@/components/directory/public/json-ld"
import { LISTING_ROW_CLASS } from "@/components/directory/public/listing-contact-links"
import { ListingCustomSections } from "@/components/directory/public/listing-custom-sections"
import { ReportProblemButton } from "@/components/directory/public/report-problem-button"
import { WrittenPageBody } from "@/components/pages/written-page-body"
import { PictureWords } from "@/components/posts/public/picture-credit"
import { PictureViewer } from "@/components/posts/public/picture-viewer"
import { ShareButtons } from "@/components/posts/public/post-share"
import { PublicHeroBand } from "@/components/shared/public-hero-band"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import type { NamedLink, PublicTrackerPlace, PublicTrackerPlacePage } from "@/lib/api/city-tracker/public"
import { trackerDateText } from "@/lib/city-tracker/tracker-date"
import { cardLabel, standingDateText } from "@/lib/city-tracker/tracker-timeline"
import { trackerPlaceJsonLd } from "@/lib/directory/public-seo"
import { focusRing } from "@/lib/layout/focus-ring"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { writtenPageBodyIsEmpty } from "@/lib/pages/written-page-body"
import { cn } from "@/lib/utils"

/**
 * One place's page (task city-tracker/01, Parts 7, 19 to 25, 31, 32, 45 and
 * 46): the band with the name, the status and its date, then the photo and the
 * facts beside its story. Whatever is empty is left out.
 */
export function TrackerPlacePage({
  data,
  preview = false,
}: {
  data: PublicTrackerPlacePage
  /** An admin's look at a draft: nothing on it that needs a published page is drawn. */
  preview?: boolean
}) {
  const { site, clock, place, people } = data
  const today = useSiteToday(clock)
  const [picture, setPicture] = React.useState<number | null>(null)
  const { kind, neighbourhood } = place
  const tag = cardLabel(place, today)
  const when = standingDateText(place, today)
  const written = !writtenPageBodyIsEmpty(place.body)
  const main = place.photo ? [{ url: place.photo, credit: place.photoCredit, creditUrl: place.photoCreditUrl }] : []
  const pictures = [...main, ...place.gallery].map(({ url, credit, creditUrl }, index) => ({
    src: url,
    alt: `${place.name}, photo ${index + 1}`,
    caption: "",
    credit,
    creditUrl,
  }))
  const pageUrl = new URL(`/city-tracker/${place.slug}`, site.url).toString()

  return (
    <DirectoryFrame
      hero={
        <PublicHeroBand>
          <DirectoryBreadcrumbs
            inBand
            crumbs={[
              { label: site.name, home: true },
              { label: "City tracker", cityTracker: true },
              ...(kind ? [{ label: kind.pluralName, trackerKindSlug: kind.slug }] : []),
              { label: place.name },
            ]}
          />
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between md:gap-6">
            <div className="flex min-w-0 flex-col gap-2.5">
              <h1 className="min-w-0 text-4xl font-bold tracking-tight wrap-anywhere md:text-5xl">{place.name}</h1>
              <div className="flex flex-wrap items-center gap-2">
                <StatusChip place={place} />
                {tag ? <PlaceTag>{tag}</PlaceTag> : null}
                {when && when !== tag ? <span className="text-base">{when}</span> : null}
              </div>
              {place.pushedBack ? <p className="text-sm text-muted-foreground">{place.pushedBack}</p> : null}
            </div>
            {/* Across the width on a phone, beside the name on a computer. */}
            <div className="flex flex-col gap-2 md:shrink-0 md:flex-row [&>*]:w-full md:[&>*]:w-auto">
              {place.listingPath ? (
                <Button asChild>
                  <Link to={place.listingPath}>See its page in the Directory</Link>
                </Button>
              ) : null}
              {preview ? null : <SavePlace words placeId={place.id} name={place.name} />}
            </div>
          </div>
        </PublicHeroBand>
      }
    >
      <JsonLd
        data={trackerPlaceJsonLd({
          siteUrl: site.url,
          slug: place.slug,
          name: place.name,
          description: place.line,
          address: place.address,
          photo: place.photo,
          website: place.website,
        })}
      />

      <div className="grid items-start lg:grid-cols-[20rem_minmax(0,1fr)]" style={{ gap: pageGutter }}>
        <Card className="gap-0 overflow-hidden py-0 lg:sticky lg:top-4">
          <MainPhoto place={place} onOpen={() => setPicture(0)} />
          <div className="grid grid-cols-[minmax(0,1fr)] py-2">
            {place.photo ? (
              <PictureWords credit={place.photoCredit} creditUrl={place.photoCreditUrl} className="px-4 py-1.5 text-muted-foreground" />
            ) : null}
            {kind ? (
              <Link to="/city-tracker/kind/$slug" params={{ slug: kind.slug }} search={{}} className={ROW_LINK}>
                <TrackerKindIcon icon={kind.icon} className="size-4 shrink-0" />
                <span className="min-w-0 truncate">{kind.name}</span>
              </Link>
            ) : null}
            {place.address ? (
              <p className={LISTING_ROW_CLASS}>
                <MapPinIcon aria-hidden="true" className="size-4 shrink-0" />
                <span className="min-w-0 wrap-anywhere">{place.address}</span>
              </p>
            ) : null}
            {neighbourhood ? (
              <Link to="/city-tracker" search={{ area: neighbourhood.slug }} className={ROW_LINK}>
                <ShapesIcon aria-hidden="true" className="size-4 shrink-0" />
                <span className="min-w-0 truncate">{neighbourhood.name}</span>
              </Link>
            ) : null}
            {place.website ? (
              <a href={place.website} target="_blank" rel="noopener noreferrer nofollow" className={ROW_LINK}>
                <GlobeIcon aria-hidden="true" className="size-4 shrink-0" />
                <span className="min-w-0 truncate">{place.website.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}</span>
              </a>
            ) : null}
            {preview ? null : <ReportProblemButton asRow kind="tracker" subjectId={place.id} title={place.name} />}
          </div>
        </Card>

        <div className="grid min-w-0" style={{ gap: pageGutter }}>
          <Card>
            <CardContent className="grid gap-3">
              <p className="font-semibold wrap-anywhere">{place.line}</p>
              {written ? <WrittenPageBody body={place.body} /> : null}
            </CardContent>
          </Card>

          {place.before || place.after ? (
            <Card>
              <CardContent className="grid gap-2">
                {place.before ? <OtherPlace word="Before this:" place={place.before} /> : null}
                {place.after ? <OtherPlace word={place.after.word} place={place.after} when={place.after.when} /> : null}
              </CardContent>
            </Card>
          ) : null}

          <ListingCustomSections sections={place.sections} />
          <Timeline steps={place.steps} />

          {people.length ? (
            <Card>
              <CardContent className="grid gap-4">
                <h2 className="text-lg font-semibold">People behind it</h2>
                <ul className="grid gap-4 sm:grid-cols-2">
                  {people.map((person) => (
                    <li key={person.id} className="min-w-0">
                      <PersonRow person={person} showRole />
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          {place.gallery.length ? (
            <Card>
              <CardContent className="grid gap-3">
                <h2 className="text-lg font-semibold">Photos</h2>
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {place.gallery.map((each, index) => (
                    <li key={each.url}>
                      <button
                        type="button"
                        onClick={() => setPicture(main.length + index)}
                        aria-label={`Open photo ${main.length + index + 1} of ${pictures.length}`}
                        className={cn("block w-full overflow-hidden rounded-lg", focusRing)}
                      >
                        <img
                          src={each.url}
                          srcSet={mediaImageSrcSet(each.url)}
                          sizes="(min-width: 1024px) 260px, (min-width: 640px) 33vw, 50vw"
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="aspect-square w-full object-cover"
                        />
                      </button>
                      <PictureWords credit={each.credit} creditUrl={each.creditUrl} className="pt-1 text-muted-foreground" />
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          <News news={place.news} />

          {preview ? null : (
            <div role="group" aria-label="Share" className="flex flex-wrap gap-2">
              <ShareButtons title={place.name} url={pageUrl} />
            </div>
          )}
        </div>
      </div>

      {preview ? null : <RecentlyViewedPlaces currentId={place.id} />}
      <PictureViewer pictures={pictures} at={picture} onChange={setPicture} />
    </DirectoryFrame>
  )
}

const ROW_LINK = cn(LISTING_ROW_CLASS, "hover:bg-accent/40", focusRing)

/** The main photo, which opens large, or the kind's icon on the status's colour. */
function MainPhoto({ place, onOpen }: { place: PublicTrackerPlace; onOpen: () => void }) {
  const photo = (
    <TrackerPhoto
      place={place}
      sizes="(min-width: 1024px) 320px, 100vw"
      eager
      iconClassName="size-20"
      className="aspect-[4/3] w-full"
    />
  )
  if (!place.photo) return photo
  return (
    <button type="button" onClick={onOpen} aria-label={`Open the photo of ${place.name}`} className={cn("block w-full", focusRing)}>
      {photo}
    </button>
  )
}

/** "Before this: Ascari Enoteca", or "Becoming Bar Nori, opening March 2027" (Part 22). */
function OtherPlace({ word, place, when = "" }: { word: string; place: NamedLink; when?: string }) {
  return (
    <p className="text-sm wrap-anywhere">
      <span className="text-muted-foreground">{word}</span>{" "}
      {place.path ? (
        <Link to={place.path} className={cn("rounded-sm font-medium underline underline-offset-4", focusRing)}>
          {place.name}
        </Link>
      ) : (
        <span className="font-medium">{place.name}</span>
      )}
      {when ? <span className="text-muted-foreground">, {when}</span> : null}
    </p>
  )
}

/** What happened and when, newest first (Part 4). */
function Timeline({ steps }: { steps: PublicTrackerPlace["steps"] }) {
  if (!steps.length) return null
  return (
    <Card>
      <CardContent className="grid gap-3">
        <h2 className="text-lg font-semibold">Timeline</h2>
        <ol className="grid">
          {steps.map((step, index) => (
            <li key={step.id} className="relative grid gap-0.5 pb-4 pl-6 text-sm last:pb-0">
              {index < steps.length - 1 ? <span aria-hidden className="absolute top-3 bottom-0 left-[5px] border-l" /> : null}
              <span
                aria-hidden
                className={cn("absolute top-1 left-0 size-[11px] rounded-full", index ? "border bg-card" : "bg-foreground")}
              />
              <span className="font-medium wrap-anywhere">{step.text}</span>
              <span className="text-muted-foreground">{step.date}</span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  )
}

/** Where the news came from, newest first (Part 23). */
function News({ news }: { news: PublicTrackerPlace["news"] }) {
  if (!news.length) return null
  return (
    <Card>
      <CardContent className="grid gap-3">
        <h2 className="text-lg font-semibold">In the news</h2>
        <ul className="grid gap-1">
          {news.map((link) => (
            <li key={link.url}>
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className={cn("group/news flex items-start justify-between gap-3 rounded-md py-1.5 text-sm", focusRing)}
              >
                <span className="grid min-w-0 gap-0.5">
                  <span className="font-medium wrap-anywhere group-hover/news:underline">{link.title || link.source}</span>
                  <span className="text-muted-foreground wrap-anywhere">
                    {[link.title ? link.source : "", link.date ? trackerDateText({ start: link.date, exact: "day" }) : ""]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                </span>
                <ExternalLinkIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              </a>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
