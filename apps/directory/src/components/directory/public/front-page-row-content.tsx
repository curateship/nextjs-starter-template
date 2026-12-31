import { KindCards } from "@/components/city-tracker/public/kind-cards"
import { TrackerCards } from "@/components/city-tracker/public/tracker-cards"
import { TrackerNumbers } from "@/components/city-tracker/public/tracker-numbers"
import { CategoryGrid } from "@/components/directory/public/category-grid"
import { ListingGrid } from "@/components/directory/public/listing-grid"
import { ListingMap } from "@/components/directory/public/listing-map"
import { PersonCards } from "@/components/directory-people/public/person-cards"
import { RoleCards } from "@/components/directory-people/public/role-cards"
import { PersonSpotlight } from "@/components/directory-people/public/person-spotlight"
import { EventCardGrid } from "@/components/events/public/event-card"
import { FestivalGrid } from "@/components/events/public/festival-grid"
import { NewsletterBox } from "@/components/newsletter/newsletter-box"
import { PostGrid } from "@/components/posts/public/post-grid"
import { DealGrid } from "@/components/promotions/public/deal-grid"
import { RealEstateCards } from "@/components/real-estate/public/real-estate-cards"
import type { AppFrontPageRowProps } from "@/lib/app-options"
import {
  cleanFestivalsRowSettings,
  cleanListingsRowSettings,
  cleanPeopleRowSettings,
  cleanPickedRowSettings,
  cleanPostsRowSettings,
  cleanPropertiesRowSettings,
  cleanRolesRowSettings,
  cleanTrackerKindsRowSettings,
  cleanTrackerRowSettings,
} from "@/lib/directory/front-page-kinds"
import type {
  CategoriesRowData,
  DealsRowData,
  EventsRowData,
  FestivalsRowData,
  ListingsRowData,
  NewsletterRowData,
  PeopleRowData,
  PostsRowData,
  PropertiesRowData,
  RolesRowData,
  SpotlightRowData,
  TrackerKindsRowData,
  TrackerNumbersRowData,
  TrackerRowData,
} from "@/lib/directory/front-page-row-data"

/**
 * What CMS's own front page rows draw, inside the shell's row.
 *
 * The heading, the line under it, the alignment and the Visibility switches all
 * belong to the shell's row around this, so each of these is only the content:
 * the cards, and the button that leads to the whole list.
 *
 * Everything drawn here was read on the server by the matching reader in
 * `src/server/directory/front-page-row-readers.ts`. A row whose reader found
 * nothing never reaches this file — the shell leaves it off the page.
 */

/** A row whose reader answered nothing draws nothing, rather than an empty grid. */
function noData(data: unknown): data is null | undefined {
  return data === null || data === undefined
}

export function ListingsRowContent({ data, settings }: AppFrontPageRowProps) {
  if (noData(data)) return null
  const row = data as ListingsRowData
  const { columns } = cleanListingsRowSettings(settings)

  // A map row's listings always carry both numbers — the reader refuses one
  // that does not — but the pins are counted rather than assumed, because the
  // map's "showing 12 of 40" line compares the two and a home page row has
  // nothing to narrow down.
  const pins =
    row.layout === "map"
      ? row.listings.flatMap((listing) =>
          listing.latitude === undefined || listing.longitude === undefined
            ? []
            : [
                {
                  ...listing,
                  latitude: listing.latitude,
                  longitude: listing.longitude,
                },
              ]
        )
      : []

  // The way to the whole list is the button beside the heading, drawn by the
  // shell from what the reader filled this row with.
  return row.layout === "map" && row.mapApiKey ? (
    <ListingMap apiKey={row.mapApiKey} pins={pins} total={pins.length} />
  ) : (
    <ListingGrid
      listings={row.listings}
      layout={row.layout === "list" ? "list" : "grid"}
      columns={columns}
      // Never seen: a row with no listings is left off the page.
      emptyMessage="There are no listings to show yet."
    />
  )
}

export function CategoriesRowContent({ data }: AppFrontPageRowProps) {
  if (noData(data)) return null
  const row = data as CategoriesRowData

  // No "see them all" under a row of categories: every card is already a way
  // in, and the button below a row of listings exists because a row shows a
  // handful of many.
  return <CategoryGrid categories={row.cards} />
}

export function EventsRowContent({ data, settings }: AppFrontPageRowProps) {
  if (noData(data)) return null
  const row = data as EventsRowData
  const { columns } = cleanPickedRowSettings(settings)

  return (
    <div className="grid w-full gap-2 md:gap-3">
      <p className="text-sm text-muted-foreground">All times are {row.zone}.</p>
      <EventCardGrid
        events={row.events}
        emptyMessage="Nothing is coming up yet."
        columns={columns}
      />
    </div>
  )
}

export function DealsRowContent({ data, settings }: AppFrontPageRowProps) {
  if (noData(data)) return null
  const row = data as DealsRowData
  const { columns } = cleanPickedRowSettings(settings)

  return <DealGrid deals={row.deals} columns={columns} />
}

export function PostsRowContent({ data, settings }: AppFrontPageRowProps) {
  if (noData(data)) return null
  const row = data as PostsRowData
  const { columns, look, lead, show } = cleanPostsRowSettings(settings)

  return (
    <PostGrid
      posts={row.posts}
      siteName={row.siteName}
      emptyMessage="Nothing has been posted yet."
      columns={columns}
      look={look}
      lead={lead}
      parts={show === "series"}
    />
  )
}

export function PropertiesRowContent({ data, settings }: AppFrontPageRowProps) {
  if (noData(data)) return null
  const row = data as PropertiesRowData
  const { columns } = cleanPropertiesRowSettings(settings)

  return <RealEstateCards properties={row.properties} columns={columns} />
}

export function FestivalsRowContent({ data, settings }: AppFrontPageRowProps) {
  if (noData(data)) return null
  const row = data as FestivalsRowData
  const { columns } = cleanFestivalsRowSettings(settings)

  return <FestivalGrid festivals={row.festivals} columns={columns} />
}

export function PeopleRowContent({ data, settings }: AppFrontPageRowProps) {
  if (noData(data)) return null
  const row = data as PeopleRowData
  const { columns } = cleanPeopleRowSettings(settings)

  return <PersonCards people={row.people} style={row.style} showRole={row.showRole} columns={columns} />
}

export function SpotlightRowContent({ data }: AppFrontPageRowProps) {
  return noData(data) ? null : <PersonSpotlight {...(data as SpotlightRowData)} />
}

export function RolesRowContent({ data, settings }: AppFrontPageRowProps) {
  if (noData(data)) return null
  const row = data as RolesRowData

  return <RoleCards roles={row.roles} columns={cleanRolesRowSettings(settings).columns} />
}

export function TrackerRowContent({ data, settings }: AppFrontPageRowProps) {
  if (noData(data)) return null
  const { places, style, clock } = data as TrackerRowData
  return <TrackerCards places={places} style={style} clock={clock} columns={cleanTrackerRowSettings(settings).columns} />
}

export function TrackerKindsRowContent({ data, settings }: AppFrontPageRowProps) {
  if (noData(data)) return null
  return <KindCards kinds={(data as TrackerKindsRowData).kinds} columns={cleanTrackerKindsRowSettings(settings).columns} />
}

export function TrackerNumbersRowContent({ data }: AppFrontPageRowProps) {
  if (noData(data)) return null
  const { line, today } = data as TrackerNumbersRowData
  return <TrackerNumbers line={line} today={today} />
}

export function NewsletterRowContent({ data, intro }: AppFrontPageRowProps) {
  if (noData(data)) return null
  const { line, ...box } = data as NewsletterRowData
  return <NewsletterBox {...box} heading={null} line={intro ? "" : line} source="Home page" />
}
