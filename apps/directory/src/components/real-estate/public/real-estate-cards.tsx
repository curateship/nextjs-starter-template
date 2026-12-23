import type * as React from "react"
import { Link } from "@tanstack/react-router"
import { Building2Icon, HouseIcon, Loader2Icon, MapPinIcon, SearchIcon } from "lucide-react"

import { HeroPlaceBox } from "@/components/directory/public/hero-place-box"
import { LineTabCount, LineTabTrack, lineTabProps } from "@/components/directory/public/line-tabs"
import { useNearPlace } from "@/components/directory/public/use-near-place"
import { CompareTick } from "@/components/real-estate/public/real-estate-compare"
import { SaveProperty } from "@/components/real-estate/public/save-property"
import { CategoryPill } from "@/components/shared/card-chips"
import { PublicHeroBand, PublicHeroBar, PublicHeroBarDivider } from "@/components/shared/public-hero-band"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { DisabledReason } from "@/components/ui/disabled-reason"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { PublicRealEstateCard, SoldRealEstateCard } from "@/lib/api/real-estate/public"
import { publicGridColumnsClassName } from "@/lib/layout/grid-columns"
import { DEFAULT_DIRECTORY_NEAR_RADIUS_KM, DIRECTORY_NEAR_RADII_KM } from "@/lib/directory/public-search"
import { publicCardHover } from "@/lib/layout/card-hover"
import { focusRing } from "@/lib/layout/focus-ring"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { useSearchBoxText } from "@/lib/nav/list-search"
import { DEAL_LABELS, DEALS, type Deal } from "@/lib/real-estate/real-estate-fields"
import { searchForTab, type RealEstatePageSearch } from "@/lib/real-estate/real-estate-page"
import { cn } from "@/lib/utils"

/** A link that stays on the page the list is on, with a new address. Each route gives its own. */
export type RealEstateListLink = React.ComponentType<
  { search: RealEstatePageSearch } & Omit<React.ComponentProps<"a">, "href">
>

/**
 * The band at the top of the Real estate page: where the page sits, its name,
 * the line under it, and one bar holding what a visitor searches by. The band
 * and the bar are the ones the directory, Events, Deals and Jobs pages use, and
 * the bar asks the Deals page's three questions in the same order: what, where
 * and how far.
 *
 * What is typed writes to the address, so a narrowed page survives a reload
 * and can be sent to somebody.
 */
export function RealEstateHero({
  crumbs,
  title,
  intro,
  actions,
  current,
  onSearchChange,
  onNearChange,
  onRadiusChange,
  onNearClear,
}: {
  crumbs: React.ReactNode
  /** "Real estate", or "Homes for sale in Leslieville" on a neighbourhood's page. */
  title: string
  intro: string
  /** The page's own buttons, such as Post a property, beside its name as the Events page's are. */
  actions?: React.ReactNode
  /** The address as it stands, so a box keeps what it is not changing. */
  current: RealEstatePageSearch
  onSearchChange: (value: string) => void
  onNearChange: (near: string, place: string, radius: number) => void
  onRadiusChange: (radius: number) => void
  onNearClear: () => void
}) {
  const radius = current.radius ?? DEFAULT_DIRECTORY_NEAR_RADIUS_KM
  const [text, setText] = useSearchBoxText(current.q ?? "", onSearchChange)
  const picker = useNearPlace({ radius, onNearChange })
  const nearActive = Boolean(current.near)

  return (
    <PublicHeroBand>
      {crumbs}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-4xl font-bold tracking-tight md:text-5xl">{title}</h1>
          <p className="text-base text-muted-foreground">{intro}</p>
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>

      {/* The typed words are handed over straight away, because somebody who pressed Enter has finished typing. */}
      <PublicHeroBar onSubmit={() => onSearchChange(text)}>
        <div className="relative min-w-0 flex-1">
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Search by street, area or title"
            aria-label="Search properties"
            className="border-0 pl-9 text-base shadow-none focus-visible:ring-0"
          />
        </div>

        <PublicHeroBarDivider />

        <HeroPlaceBox id="real-estate-place" picker={picker} />

        <PublicHeroBarDivider />

        <div className="flex items-center gap-2">
          <label htmlFor="real-estate-radius" className="pl-1 text-sm font-medium whitespace-nowrap">
            Within
          </label>
          {/* Within stays shut until there is somewhere to measure from, and says why. */}
          <DisabledReason disabled={!nearActive} reason="Pick a location first.">
            <Select
              disabled={!nearActive}
              value={String(radius)}
              onValueChange={(value) => onRadiusChange(Number(value))}
            >
              <SelectTrigger id="real-estate-radius" className="border-0 shadow-none">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DIRECTORY_NEAR_RADII_KM.map((option) => (
                  <SelectItem key={option} value={String(option)}>
                    {option} km
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </DisabledReason>
        </div>

        <Button
          type="submit"
          disabled={picker.searching}
          onClick={() => {
            // Submitting hands over the words, so only a typed place is left to look up.
            if (picker.place.trim()) void picker.searchPlace()
          }}
        >
          {picker.searching ? <Loader2Icon className="animate-spin" /> : null}
          Search
        </Button>
      </PublicHeroBar>

      {picker.message ? (
        <p role="alert" className="text-sm text-muted-foreground">
          {picker.message}
        </p>
      ) : null}

      {nearActive ? (
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>
            Within {radius} km of {current.place ?? "your location"}. Properties with no place on the map are left out.
          </span>
          <Button type="button" variant="ghost" size="sm" onClick={onNearClear}>
            Clear location
          </Button>
        </p>
      ) : null}
    </PublicHeroBand>
  )
}

/** The band of a Real estate page with nothing to search: Recently sold and Typical prices. */
export function RealEstatePlainHero({ crumbs, title, intro }: { crumbs: React.ReactNode; title: string; intro: string }) {
  return (
    <PublicHeroBand>
      {crumbs}
      <div className="flex flex-col gap-2">
        <h1 className="text-4xl font-bold tracking-tight md:text-5xl">{title}</h1>
        <p className="text-base text-muted-foreground">{intro}</p>
      </div>
    </PublicHeroBand>
  )
}

/**
 * The Recently sold page's cards (Part 23): the photo, the title, the
 * neighbourhood and the day. No price, whatever each sold or rented for.
 */
export function SoldRealEstateCards({ properties }: { properties: SoldRealEstateCard[] }) {
  return (
    <ul className="grid w-full sm:grid-cols-2 lg:grid-cols-3" style={{ gap: pageGutter }}>
      {properties.map((property) => {
        const Empty = property.building ? Building2Icon : HouseIcon
        return (
          <li key={property.slug}>
            <Card className={`group relative w-full pt-0 ${publicCardHover}`}>
              <div className="relative overflow-hidden">
                {property.image ? (
                  <img
                    src={property.image}
                    srcSet={mediaImageSrcSet(property.image)}
                    sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                    alt=""
                    loading="lazy"
                    className="aspect-[3/2] w-full object-cover"
                  />
                ) : (
                  <div className="flex aspect-[3/2] w-full items-center justify-center bg-muted">
                    <Empty aria-hidden="true" className="size-8 text-muted-foreground/50" />
                  </div>
                )}
              </div>
              <CardContent className="grid gap-1">
                <p className="text-sm font-semibold">{property.line}</p>
                <h2 className="font-medium wrap-anywhere">
                  <Link
                    to="/real-estate/$slug"
                    params={{ slug: property.slug }}
                    className={cn("rounded-sm after:absolute after:inset-0 group-hover:underline", focusRing)}
                  >
                    {property.title}
                  </Link>
                </h2>
                {property.neighbourhood ? <p className="text-sm text-muted-foreground">{property.neighbourhood}</p> : null}
              </CardContent>
            </Card>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * For sale and For rent, each with how many it holds (Tyler, 22 Dec 2026:
 * "Two tabs, For sale first"). The tabs are links, so each is an address that
 * can be sent to somebody. The other tab keeps every filter both tabs share
 * and drops the price, which never crosses the two (Part 15).
 */
export function RealEstateDealTabs({
  current,
  counts,
  search,
  ListLink,
}: {
  current: Deal
  counts: Record<Deal, number>
  search: RealEstatePageSearch
  ListLink: RealEstateListLink
}) {
  return (
    <LineTabTrack label="For sale or for rent">
      {DEALS.map((deal) => (
        <ListLink key={deal} search={searchForTab(search, deal)} {...lineTabProps(current === deal)}>
          {DEAL_LABELS[deal]}
          {/* The number is read out with the words. */}
          <span className="sr-only">, {counts[deal] === 1 ? "1 property" : `${counts[deal]} properties`}</span>
          <LineTabCount>{counts[deal]}</LineTabCount>
        </ListLink>
      ))}
    </LineTabTrack>
  )
}

/**
 * The Real estate page's cards: the photo, the price, the title, its rooms and
 * where it is. The whole card is the link. `columns` is the home page row's
 * own choice. Left out, the grid is the Real estate page's. `compare` adds the
 * Compare tick, on the pages that also draw the bar it fills.
 */
export function RealEstateCards({
  properties,
  columns,
  compare = false,
}: {
  properties: PublicRealEstateCard[]
  columns?: number
  compare?: boolean
}) {
  return (
    <ul
      className={cn("grid w-full", publicGridColumnsClassName(columns, "sm:grid-cols-2 lg:grid-cols-3"))}
      style={{ gap: pageGutter }}
    >
      {properties.map((property) => (
        <li key={property.slug}>
          <RealEstateCard property={property} compare={compare} />
        </li>
      ))}
    </ul>
  )
}

/** `closeRoom` leaves room on the right for the close button of a map marker's card. */
export function RealEstateCard({
  property,
  closeRoom = false,
  compare = false,
}: {
  property: PublicRealEstateCard
  closeRoom?: boolean
  compare?: boolean
}) {
  const Empty = property.building ? Building2Icon : HouseIcon
  // Where it is, as one line: "Shaw St, Toronto · Trinity Bellwoods".
  const where = [property.address, property.neighbourhood].filter(Boolean).join(" · ")
  return (
    <Card className={`group relative w-full pt-0 ${publicCardHover}`}>
      <div className="relative overflow-hidden">
        {property.image ? (
          <img
            src={property.image}
            srcSet={mediaImageSrcSet(property.image)}
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            // The title is written under it.
            alt=""
            loading="lazy"
            className="aspect-[3/2] w-full object-cover"
          />
        ) : (
          <div className="flex aspect-[3/2] w-full items-center justify-center bg-muted">
            <Empty aria-hidden="true" className="size-8 text-muted-foreground/50" />
          </div>
        )}
        {property.kind || property.featured || property.isNew || property.priceReduced || property.openHouse ? (
          <div className={cn("absolute top-4 left-4 flex flex-wrap gap-1.5", closeRoom ? "right-12" : "right-4")}>
            {property.featured ? <CategoryPill name="Featured" /> : null}
            {property.openHouse ? <CategoryPill name={property.openHouse} /> : null}
            {property.isNew ? <CategoryPill name="New" /> : null}
            {property.priceReduced ? <CategoryPill name="Price reduced" /> : null}
            {property.kind ? <CategoryPill name={property.kind.name} /> : null}
          </div>
        ) : null}
        {/* Bottom right, clear of the tags and of a map card's close button. White only over a photo. */}
        <SaveProperty
          propertyId={property.id}
          title={property.title}
          overlay={Boolean(property.image)}
          className="absolute right-2 bottom-2"
        />
      </div>
      <CardContent className="grid gap-1">
        {property.price ? <p className="text-xl leading-tight font-bold wrap-anywhere">{property.price}</p> : null}
        <h2 className="font-medium wrap-anywhere">
          <Link
            to="/real-estate/$slug"
            params={{ slug: property.slug }}
            className={cn("rounded-sm after:absolute after:inset-0 group-hover:underline", focusRing)}
          >
            {property.title}
          </Link>
        </h2>
        {property.specs ? <p className="text-sm text-muted-foreground">{property.specs}</p> : null}
        {where ? (
          <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
            <MapPinIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0 wrap-anywhere">{where}</span>
          </p>
        ) : null}
        {property.distance ? <p className="text-sm text-muted-foreground">{property.distance}</p> : null}
        {compare ? <CompareTick property={property} className="mt-1" /> : null}
      </CardContent>
    </Card>
  )
}
