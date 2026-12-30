import * as React from "react"
import { ContactRoundIcon, GlobeIcon, LinkIcon, PhoneIcon, type LucideIcon } from "lucide-react"

import { ConfirmedBadge } from "@/components/directory-people/public/confirmed-badge"
import { TrackerCards } from "@/components/city-tracker/public/tracker-cards"
import { PersonCards, PersonRow } from "@/components/directory-people/public/person-cards"
import { PersonEventsCard } from "@/components/directory-people/public/person-events"
import { PersonPlaces } from "@/components/directory-people/public/person-places"
import { RecentlyViewedPeople } from "@/components/directory-people/public/recently-viewed-people"
import { SavePerson } from "@/components/directory-people/public/save-person"
import { PersonPhoto } from "@/components/directory-people/person-photo"
import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { FeaturedBadge } from "@/components/directory/public/featured-badge"
import { JsonLd } from "@/components/directory/public/json-ld"
import { LISTING_ROW_CLASS } from "@/components/directory/public/listing-contact-links"
import { ListingCustomSections } from "@/components/directory/public/listing-custom-sections"
import { ReportProblemButton } from "@/components/directory/public/report-problem-button"
import { WrittenPageBody } from "@/components/pages/written-page-body"
import { PictureViewer } from "@/components/posts/public/picture-viewer"
import { PostGrid } from "@/components/posts/public/post-grid"
import { ShareButtons } from "@/components/posts/public/post-share"
import { PublicHeroBand } from "@/components/shared/public-hero-band"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import type { PublicPerson, PublicPersonPage } from "@/lib/api/directory-people/public"
import type { PublicPostCard } from "@/lib/api/posts/public"
import type { TrackerCardList } from "@/lib/city-tracker/tracker-card"
import type { PersonEvents } from "@/lib/directory-people/person-elsewhere"
import { personJsonLd } from "@/lib/directory/public-seo"
import { contactCardPath } from "@/lib/directory-people/contact-card"
import { MAIN_BUTTON_LABELS } from "@/lib/directory-people/person-fields"
import { focusRing } from "@/lib/layout/focus-ring"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { writtenPageBodyIsEmpty } from "@/lib/pages/written-page-body"
import { cn } from "@/lib/utils"

/**
 * One person's page (task people/01, Parts 8 and 29 to 36): the band with the
 * name, the roles, the main button and Save, then the photo and the ways to
 * reach them beside everything written about them.
 *
 * Somebody off the lists keeps the page. It says why, and the server has
 * already left out the phone, the main button and the hours (Part 16). `aside`
 * and `message` are the doors a visitor can use: claiming, and a message.
 */
export function PersonPage({
  data,
  aside,
  message,
  events = null,
  posts = [],
  openingNext = null,
  preview = false,
  takeDown = false,
}: {
  data: PublicPersonPage
  events?: PersonEvents | null
  posts?: PublicPostCard[]
  /** Their City tracker places still to open, soonest first. */
  openingNext?: TrackerCardList | null
  /** An admin's look at a draft: nothing on it that needs a published page works. */
  preview?: boolean
  /** "Is this you?" as a line of the narrow card, or nothing. */
  aside?: React.ReactNode
  /** The message window's button, or nothing. */
  message?: React.ReactNode
  /** Opens Report a problem on "take it down", for the link in an invitation. */
  takeDown?: boolean
}) {
  const { site, person, alsoAt, similar, similarStyle, timeZone, mapKey } = data
  const [picture, setPicture] = React.useState<number | null>(null)
  const { left } = person
  const main = person.roles[0]
  const pageUrl = new URL(`/people/${person.slug}`, site.url).toString()
  const written = !writtenPageBodyIsEmpty(person.body)
  const pictures = person.gallery.map((src, index) => ({
    src,
    alt: `${person.shortName}, photo ${index + 1}`,
    caption: "",
    credit: "",
    creditUrl: "",
  }))

  return (
    <DirectoryFrame
      hero={
        <PublicHeroBand>
          <DirectoryBreadcrumbs
            inBand
            crumbs={[
              { label: site.name, home: true },
              { label: "People", people: true },
              ...(main ? [{ label: main.pluralName, personRoleSlug: main.slug }] : []),
              { label: person.shortName },
            ]}
          />
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between md:gap-6">
            <div className="flex min-w-0 flex-col gap-2">
              {left?.reason === "passed" ? <p className="text-base text-muted-foreground">{left.words}</p> : null}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <h1 className="min-w-0 text-4xl font-bold tracking-tight wrap-break-word md:text-5xl">{person.name}</h1>
                {person.confirmed ? <ConfirmedBadge words /> : null}
              </div>
              {person.roles.length ? (
                <p className="text-base text-muted-foreground">{person.roles.map((role) => role.name).join(", ")}</p>
              ) : null}
              {(left && left.reason !== "passed") || person.featured || person.isNew ? (
                <div className="flex flex-wrap items-center gap-2">
                  {left && left.reason !== "passed" ? <Badge>{left.words}</Badge> : null}
                  {person.featured ? <FeaturedBadge /> : null}
                  {person.isNew ? <Badge variant="secondary">New</Badge> : null}
                </div>
              ) : null}
            </div>
            {/* Across the width on a phone, beside the name on a computer (Part 30). */}
            <div className="flex flex-col gap-2 md:shrink-0 md:flex-row [&>*]:w-full md:[&>*]:w-auto">
              {person.mainButton ? <MainButton button={person.mainButton} /> : null}
              {preview ? null : <SavePerson words personId={person.id} name={person.name} />}
            </div>
          </div>
        </PublicHeroBand>
      }
    >
      <JsonLd
        data={personJsonLd({
          siteUrl: site.url,
          slug: person.slug,
          name: person.name,
          otherNames: person.otherNames,
          role: main?.name ?? "",
          photo: person.photo,
          tagline: person.tagline,
          website: person.website,
          profiles: person.socialLinks.map((link) => link.href),
          places: left ? [] : person.places.filter((place) => !place.closed),
        })}
      />

      {/* The narrow card is first, so a phone opens on the photo and the ways to reach them. */}
      <div className="grid items-start lg:grid-cols-[20rem_minmax(0,1fr)]" style={{ gap: pageGutter }}>
        <Card className="gap-0 overflow-hidden py-0 lg:sticky lg:top-4">
          <PersonPhoto
            person={person}
            color={main?.color}
            sizes="(min-width: 1024px) 320px, 100vw"
            eager
            className="aspect-[4/5] w-full text-7xl"
          />
          <div className="grid grid-cols-[minmax(0,1fr)] py-2">
            {person.phoneHref ? (
              <Row icon={PhoneIcon} href={person.phoneHref}>
                {person.phone}
              </Row>
            ) : null}
            {person.website ? (
              <Row icon={GlobeIcon} href={person.website}>
                {shortAddress(person.website)}
              </Row>
            ) : null}
            {person.socialLinks.map((link) => (
              <Row key={link.href} icon={LinkIcon} href={link.href}>
                {link.label}
              </Row>
            ))}
            {left || preview ? null : (
              // A file, so the browser fetches it and the router stays out of it.
              <Row icon={ContactRoundIcon} href={contactCardPath(person.slug)}>
                Save to phone contacts
              </Row>
            )}
            {message}
            {aside}
            {preview ? null : (
              <ReportProblemButton
                asRow
                kind="person"
                subjectId={person.id}
                title={person.name}
                startOn={takeDown ? "take_down" : undefined}
              />
            )}
          </div>
        </Card>

        <div className="grid min-w-0" style={{ gap: pageGutter }}>
          {person.tagline || written || person.otherNames.length || person.areas.length ? (
            <Card>
              <CardContent className="grid gap-3">
                {person.tagline ? <p className="font-semibold wrap-break-word">{person.tagline}</p> : null}
                {written ? <WrittenPageBody body={person.body} /> : null}
                {person.otherNames.length ? (
                  <p className="text-sm text-muted-foreground wrap-break-word">
                    Also known as {person.otherNames.join(", ")}
                  </p>
                ) : null}
                {person.areas.length ? (
                  <p className="text-sm text-muted-foreground wrap-break-word">
                    {left ? "Served" : "Serves"} {AND.format(person.areas.map((area) => area.name))}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          <ListingCustomSections sections={person.sections} />
          <PersonPlaces places={person.places} timeZone={timeZone} left={Boolean(left)} mapKey={mapKey} />
          <PersonEventsCard events={events} />

          {pictures.length ? (
            <Card>
              <CardContent className="grid gap-3">
                <h2 className="text-lg font-semibold">Photos</h2>
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {pictures.map((each, index) => (
                    <li key={each.src}>
                      <button
                        type="button"
                        onClick={() => setPicture(index)}
                        aria-label={`Open photo ${index + 1} of ${pictures.length}`}
                        className={cn("block w-full overflow-hidden rounded-lg", focusRing)}
                      >
                        <img
                          src={each.src}
                          srcSet={mediaImageSrcSet(each.src)}
                          sizes="(min-width: 1024px) 260px, (min-width: 640px) 33vw, 50vw"
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="aspect-square w-full object-cover"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          {alsoAt.map((place) => (
            <Card key={place.place}>
              <CardContent className="grid gap-4">
                <h2 className="text-lg font-semibold wrap-break-word">Also at {place.place}</h2>
                <ul className="grid gap-4 sm:grid-cols-2">
                  {place.people.map((other) => (
                    <li key={other.id} className="min-w-0">
                      <PersonRow person={other} showRole showPlace={false} />
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}

          {preview ? null : (
            <div role="group" aria-label="Share" className="flex flex-wrap gap-2">
              <ShareButtons title={person.name} url={pageUrl} />
            </div>
          )}
        </div>
      </div>

      {openingNext?.places.length ? (
        <section aria-labelledby="opening-next" className="grid gap-2 md:gap-3">
          <h2 id="opening-next" className="text-lg font-semibold tracking-tight">
            Opening next
          </h2>
          <TrackerCards {...openingNext} />
        </section>
      ) : null}

      {posts.length ? (
        <section aria-labelledby="posts-about-them" className="grid gap-2 md:gap-3">
          <h2 id="posts-about-them" className="text-lg font-semibold tracking-tight wrap-break-word">
            Posts about {person.shortName}
          </h2>
          <PostGrid posts={posts} siteName={site.name} emptyMessage="" />
        </section>
      ) : null}

      {similar.length ? (
        <section aria-labelledby="similar-people" className="grid gap-2 md:gap-3">
          <h2 id="similar-people" className="text-lg font-semibold tracking-tight">
            More people like this
          </h2>
          <PersonCards people={similar} style={similarStyle} />
        </section>
      ) : null}
      {preview ? null : <RecentlyViewedPeople currentId={person.id} remember={!left} />}
      <PictureViewer pictures={pictures} at={picture} onChange={setPicture} />
    </DirectoryFrame>
  )
}

function MainButton({ button }: { button: NonNullable<PublicPerson["mainButton"]> }) {
  const outside = /^https?:/i.test(button.href)
  return (
    <Button asChild>
      <a href={button.href} target={outside ? "_blank" : undefined} rel={outside ? "noopener noreferrer nofollow" : "nofollow"}>
        {MAIN_BUTTON_LABELS[button.kind]}
      </a>
    </Button>
  )
}

/** A line of the narrow card, the shape a listing's own card has. */
function Row({ icon: Icon, href, children }: { icon: LucideIcon; href: string; children: React.ReactNode }) {
  const outside = /^https?:/i.test(href)
  return (
    <a
      href={href}
      target={outside ? "_blank" : undefined}
      rel={outside ? "noopener noreferrer nofollow" : "nofollow"}
      className={`${LISTING_ROW_CLASS} hover:bg-accent/40 ${focusRing}`}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <span className="min-w-0 truncate">{children}</span>
    </a>
  )
}

/** "Leslieville, Riverdale and Fernhill". */
const AND = new Intl.ListFormat("en-GB", { type: "conjunction" })

/** "annalee.example" from "https://www.annalee.example/". */
const shortAddress = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")
