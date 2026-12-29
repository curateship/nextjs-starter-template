import type * as React from "react"
import { createFileRoute, Link } from "@tanstack/react-router"
import {
  BathIcon,
  BedDoubleIcon,
  Building2Icon,
  CalendarIcon,
  HouseIcon,
  KeyRoundIcon,
  ListChecksIcon,
  ListPlusIcon,
  MapPinIcon,
  PawPrintIcon,
  RulerIcon,
  ShapesIcon,
  SofaIcon,
  type LucideIcon,
} from "lucide-react"

import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { MissingRecord } from "@/components/directory/public/missing-record"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { LinkVideo } from "@/components/directory/public/link-video"
import { ListingCustomSections } from "@/components/directory/public/listing-custom-sections"
import { NearbyListings } from "@/components/directory/public/nearby-listings"
import { ReportProblemButton } from "@/components/directory/public/report-problem-button"
import { ApplyToRent } from "@/components/real-estate/public/apply-to-rent"
import { AskAboutProperty } from "@/components/real-estate/public/ask-about-property"
import { BookViewing } from "@/components/real-estate/public/book-viewing"
import { FormSpot, JumpToForms } from "@/components/real-estate/public/jump-to-forms"
import { OpenHouseLines } from "@/components/real-estate/public/open-house-lines"
import { PaymentEstimate } from "@/components/real-estate/public/payment-estimate"
import { RealEstateCards } from "@/components/real-estate/public/real-estate-cards"
import { CompareBar, CompareTick } from "@/components/real-estate/public/real-estate-compare"
import { SaveProperty } from "@/components/real-estate/public/save-property"
import { RealEstatePictures } from "@/components/real-estate/public/real-estate-media"
import { RecentlyViewedRealEstate } from "@/components/real-estate/public/recently-viewed-real-estate"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { requirePageVisible } from "@/lib/api/content/pages"
import { forwardOldAddress } from "@/lib/api/directory/old-addresses"
import { loadPublicRealEstate, type PublicRealEstate, type PublicRealEstatePage } from "@/lib/api/real-estate/public"
import type { CustomFieldView } from "@/lib/directory/custom-fields"
import { missingHead } from "@/lib/directory/missing-record"
import {
  directoryDescription,
  directoryHead,
  directoryTitle,
  realEstatePageShareImage,
} from "@/lib/directory/public-seo"
import { focusRing, focusRingInset } from "@/lib/layout/focus-ring"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"

/**
 * One property's page at /real-estate/<address> (task real-estate/01, Parts 1
 * to 8). It follows the Real estate page's on/off switch.
 *
 * An ended property's page still opens. With "Show it as Sold on the site"
 * ticked it says Sold or Rented and keeps its photos, with no price. Without
 * the tick it says "No longer available", and the server has already taken
 * off its photos, floor plans, video, units and street number.
 *
 * Beside one that is up (Parts 32 to 37): Ask about this property, Book a
 * viewing when it has viewing times, and Apply to rent when its poster takes
 * applications. Its open houses are lines in the property's own card.
 *
 * Under the property itself (Parts 25 to 31): the site's own places nearby,
 * a payment estimate on one for sale, up to three properties like it, the
 * ones this browser opened before, a Compare tick and Report a problem.
 *
 * No such address, a draft, a property waiting for an answer and another
 * site's property all answer the same not-found page.
 */
export const Route = createFileRoute("/real-estate_/$slug")({
  loader: async ({ params }) => {
    const [, page] = await Promise.all([requirePageVisible("/real-estate"), loadPublicRealEstate(params.slug)])
    // An address the property used to have forwards to the one it has now.
    if (!page) return forwardOldAddress("property", params.slug)
    return page
  },
  head: ({ loaderData, match }) => {
    if (!loaderData) return missingHead(match)
    const { property, site, shareLine, shareImageVersion } = loaderData
    // The preview's words lead with what the share picture would say: the
    // price, the rooms and the neighbourhood, or that it is sold.
    return directoryHead(
      directoryTitle(property.title, site.name),
      directoryDescription(
        [shareLine, property.description].filter(Boolean).join(". "),
        [property.title, shareLine, property.address].filter(Boolean).join(". ")
      ),
      realEstatePageShareImage({
        featuredImage: property.featuredImage,
        siteUrl: site.url,
        slug: property.slug,
        version: shareImageVersion,
      })
    )
  },
  component: RealEstateRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
  notFoundComponent: MissingRecord,
})

const STATE_WORDS: Record<Exclude<PublicRealEstatePage["state"], "active">, string> = {
  sold: "Sold",
  rented: "Rented",
  gone: "No longer available",
}

const FACT_ICONS: Record<string, LucideIcon> = {
  Bedrooms: BedDoubleIcon,
  Bathrooms: BathIcon,
  Size: RulerIcon,
  "Free from": CalendarIcon,
  Lease: KeyRoundIcon,
  Furnished: SofaIcon,
  Pets: PawPrintIcon,
  "Rent includes": ListChecksIcon,
}

/** A short answer to one of the site's own fields as one line, or null for one that needs room. */
function shortAnswer(field: CustomFieldView): string | null {
  const { type, value } = field
  if (type === "toggle") return "Yes"
  if (type === "tags" && Array.isArray(value)) return value.join(", ")
  if (type === "number" && typeof value === "number") return value.toLocaleString("en-CA")
  return (type === "text" || type === "select") && typeof value === "string" ? value : null
}

function RealEstateRoute() {
  const {
    site,
    property,
    state,
    dateLine,
    nearby,
    similar,
    estimate,
    openHouses,
    viewingTimes,
    timeZone,
    calendarAddress,
    takesApplications,
    takesApplicationFiles,
    humanCheckSiteKey,
  } = Route.useLoaderData()
  const active = state === "active"
  // Two sections may each have a field of the same name, so each is known by both.
  const fields = property.customSections.flatMap((section) =>
    section.fields.map((field) => ({ id: `${section.slug}.${field.key}`, field }))
  )
  const longSections = property.customSections
    .map((section) => ({ ...section, fields: section.fields.filter((field) => shortAnswer(field) === null) }))
    .filter((section) => section.fields.length)
  const lead = property.featuredImage || property.gallery[0] || ""
  const morePhotos = property.gallery.filter((image) => image !== lead)
  // One entry for each form's card further down, by the same three rules.
  const forms = [
    ...(active ? [{ id: "ask", label: "Ask about this property" }] : []),
    ...(viewingTimes.length ? [{ id: "book-viewing", label: "Book a viewing" }] : []),
    ...(takesApplications ? [{ id: "apply-to-rent", label: "Apply to rent" }] : []),
  ]

  return (
    <DirectoryFrame>
      <DirectoryBreadcrumbs
        crumbs={[{ label: site.name, home: true }, { label: "Real estate", realEstate: true }, { label: property.title }]}
      />
      {/* The shell's card titles are lighter than "What's nearby" and "Similar properties" under them, so this page's are as bold. */}
      <div
        className="grid items-start lg:grid-cols-[minmax(0,1.36fr)_minmax(16rem,0.64fr)] [&_[data-slot=card-title]]:font-semibold"
        style={{ gap: pageGutter }}
      >
        <div className="grid min-w-0" style={{ gap: pageGutter }}>
          <Card className={lead ? "pt-0" : undefined}>
            {lead ? (
              // Opens full size in a new tab, as every photo in the grid does.
              <a
                href={lead}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open the main photo of ${property.title} full size`}
                className={`block rounded-t-xl ${focusRingInset}`}
              >
                <img
                  src={lead}
                  srcSet={mediaImageSrcSet(lead)}
                  // Two thirds of the page's 1152px. Not lazy: it opens the page.
                  sizes="(min-width: 1184px) 783px, 100vw"
                  alt={property.title}
                  className="aspect-[3/2] w-full object-cover"
                />
              </a>
            ) : null}
            <CardContent className="grid gap-4">
              {active ? null : (
                <p role="status" className="rounded-lg border bg-muted/50 p-3 text-sm font-medium">
                  {/* "Sold Jan 4, 2027." says both, so the word is not said twice. */}
                  {dateLine || STATE_WORDS[state]}.
                </p>
              )}
              <header className="grid gap-1">
                {/* An ended property shows no price, whatever it sold or rented for. */}
                {active && property.price ? (
                  <p className="flex flex-wrap items-center gap-2 text-3xl leading-tight font-bold wrap-anywhere">
                    {property.price}
                    {property.priceWas ? (
                      <>
                        {/* Read out as what it was, because a crossed-out number is only crossed out to the eye. */}
                        <s className="text-xl font-medium text-muted-foreground">
                          <span className="sr-only">was </span>
                          {property.priceWas}
                        </s>
                        <Badge variant="secondary">Price reduced</Badge>
                      </>
                    ) : null}
                    {property.isNew ? <Badge>New</Badge> : null}
                  </p>
                ) : null}
                <h1 className="text-2xl font-semibold wrap-anywhere">{property.title}</h1>
                {property.address || property.neighbourhood ? (
                  <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                    <MapPinIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                    <span className="min-w-0 wrap-anywhere">
                      {property.address}
                      {property.address && property.neighbourhood ? " · " : null}
                      {property.neighbourhood ? (
                        <Link
                          to="/real-estate/neighbourhood/$slug"
                          params={{ slug: property.neighbourhood.slug }}
                          search={property.deal === "rent" ? { tab: "rent" } : {}}
                          className={`rounded-sm underline underline-offset-4 hover:text-foreground ${focusRing}`}
                        >
                          {property.neighbourhood.name}
                        </Link>
                      ) : null}
                    </span>
                  </p>
                ) : null}
              </header>
              <JumpToForms forms={forms} />
              <OpenHouseLines
                openHouses={openHouses}
                property={{ title: property.title, slug: property.slug, address: calendarAddress }}
                siteUrl={site.url}
                timeZone={timeZone}
              />
              <Facts property={property} dateLine={active ? dateLine : ""} fields={fields} />
              {property.description ? <p className="text-sm whitespace-pre-line">{property.description}</p> : null}
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {/* Only one that is up can be saved. One saved earlier stays in its list, saying it ended. */}
                  {active ? <SaveProperty words propertyId={property.id} title={property.title} /> : null}
                  <CompareTick property={property} />
                </div>
                {/* Only one that is up can be reported: the server takes no other. */}
                {active ? <ReportProblemButton kind="property" subjectId={property.id} title={property.title} /> : null}
              </div>
            </CardContent>
          </Card>
          {morePhotos.length ? (
            <Section title="Photos">
              <RealEstatePictures title={property.title} images={morePhotos} one="photo" />
            </Section>
          ) : null}
          {property.units.length ? (
            <Section title="Units">
              <Units property={property} />
            </Section>
          ) : null}
          {property.floorPlans.length ? (
            <Section title="Floor plans">
              <RealEstatePictures title={property.title} images={property.floorPlans} one="floor plan" contain />
            </Section>
          ) : null}
          {property.video ? (
            <Section title="Video tour">
              <LinkVideo video={property.video} name="video tour" play="Play the tour" />
            </Section>
          ) : null}
          <ListingCustomSections sections={longSections} />
          <NearbyListings listings={nearby} heading="What's nearby" />
        </div>
        <div className="grid min-w-0" style={{ gap: pageGutter }}>
          {property.listerName ? (
            <Card>
              <CardHeader>
                <CardTitle>Listed by</CardTitle>
              </CardHeader>
              <CardContent className="flex items-center gap-3">
                <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                  {property.listerImage ? (
                    <img src={property.listerImage} alt="" loading="lazy" className="size-full object-cover" />
                  ) : (
                    <HouseIcon aria-hidden="true" className="size-5 text-muted-foreground/60" />
                  )}
                </span>
                <div className="grid min-w-0 gap-0.5">
                  {property.listerSlug ? (
                    <Link
                      to="/directory/$slug"
                      params={{ slug: property.listerSlug }}
                      className={`min-w-0 rounded-sm font-medium wrap-anywhere hover:underline ${focusRing}`}
                    >
                      {property.listerName}
                    </Link>
                  ) : (
                    <span className="min-w-0 font-medium wrap-anywhere">{property.listerName}</span>
                  )}
                  {property.brokerage ? (
                    <span className="text-sm text-muted-foreground wrap-anywhere">{property.brokerage}</span>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ) : null}
          {/* `key` on each form so another property's page starts from empty boxes. */}
          {active ? (
            <FormSpot id="ask">
              <AskAboutProperty
                key={`ask-${property.id}`}
                property={property}
                offerViewing={viewingTimes.length === 0}
                humanCheckSiteKey={humanCheckSiteKey}
              />
            </FormSpot>
          ) : null}
          {viewingTimes.length ? (
            <FormSpot id="book-viewing">
              <BookViewing
                key={`viewing-${property.id}`}
                propertyTitle={property.title}
                times={viewingTimes}
                humanCheckSiteKey={humanCheckSiteKey}
              />
            </FormSpot>
          ) : null}
          {takesApplications ? (
            <FormSpot id="apply-to-rent">
              <ApplyToRent
                key={`apply-${property.id}`}
                propertyId={property.id}
                propertyTitle={property.title}
                takesFiles={takesApplicationFiles}
                humanCheckSiteKey={humanCheckSiteKey}
              />
            </FormSpot>
          ) : null}
          {/* `key` so another property's page starts from its own price and the site's rate again. */}
          {estimate ? (
            <PaymentEstimate key={property.id} priceCents={estimate.priceCents} rateBps={estimate.rateBps} />
          ) : null}
        </div>
      </div>

      {similar.length ? (
        <section className="grid gap-2 md:gap-3" aria-labelledby="similar-real-estate">
          <h2 id="similar-real-estate" className="text-lg font-semibold tracking-tight">
            Similar properties
          </h2>
          <RealEstateCards properties={similar} compare />
        </section>
      ) : null}

      {/* Records this property and shows the ones opened before it, under both columns. */}
      <RecentlyViewedRealEstate currentId={property.id} remember={active} />
      <CompareBar />
    </DirectoryFrame>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

/** Its rooms, a rental's answers and the site's own short fields, one line each. What nobody filled in is left out. */
function Facts({
  property,
  dateLine,
  fields,
}: {
  property: PublicRealEstate
  dateLine: string
  fields: { id: string; field: CustomFieldView }[]
}) {
  const facts = [...property.facts, ...property.rentalFacts]
  if (!facts.length && !property.kind && !property.unitsLine && !dateLine && !fields.length) return null
  return (
    <div className="grid gap-2 text-sm sm:grid-cols-2">
      {property.unitsLine ? (
        <Fact icon={Building2Icon} under={`${property.units.length} ${property.units.length === 1 ? "unit" : "units"} in the building`}>
          {property.unitsLine}
        </Fact>
      ) : null}
      {facts.map((fact) => (
        <Fact key={fact.label} icon={FACT_ICONS[fact.label] ?? ListPlusIcon} under={fact.label}>
          {fact.text}
        </Fact>
      ))}
      {property.kind ? (
        <Fact icon={ShapesIcon} under="Kind of property">
          {property.kind.name}
        </Fact>
      ) : null}
      {fields.map(({ id, field }) => {
        const answer = shortAnswer(field)
        return answer === null ? null : (
          <Fact key={id} icon={ListPlusIcon} under={field.label}>
            {answer}
          </Fact>
        )
      })}
      {dateLine ? (
        <Fact icon={CalendarIcon} under="On this site">
          {dateLine}
        </Fact>
      ) : null}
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

/** A building's units, one line each: its name, its rent, its rooms, and whether it is free. */
function Units({ property }: { property: PublicRealEstate }) {
  return (
    <ul className="grid divide-y">
      {property.units.map((unit) => (
        <li key={unit.name} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm first:pt-0 last:pb-0">
          <span className="grid min-w-0 flex-1">
            <span className="font-medium wrap-anywhere">Unit {unit.name}</span>
            <span className="text-muted-foreground">{[unit.rent, unit.specs].filter(Boolean).join(" · ")}</span>
          </span>
          {unit.rented ? (
            <Badge variant="outline">Rented</Badge>
          ) : (
            <Badge variant="secondary">{unit.free && unit.free !== "Now" ? `Free ${unit.free}` : "Free now"}</Badge>
          )}
        </li>
      ))}
    </ul>
  )
}
