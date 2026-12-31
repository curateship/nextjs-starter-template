/**
 * What each of CMS's own front page rows is filled with.
 *
 * The server's reader for a kind returns one of these, the shell carries it to
 * the browser with the rest of the page, and the matching component draws it.
 * They live here rather than beside the readers because a browser-side file may
 * not import `@/server/*`, not even for a type.
 *
 * Every shape is what its cards already take, so nothing is converted on the
 * way: `DirectoryFrontPageListing` is what the grid and the map draw,
 * `DirectoryCategoryCard` is what the category cards draw, and so on.
 */

import type { TrackerCardList } from "@/lib/city-tracker/tracker-card"
import type { TrackerIcon } from "@/lib/city-tracker/tracker-fields"
import type { TrackerMonthLine } from "@/lib/city-tracker/tracker-numbers"
import type { PostCard } from "@/lib/posts/post-card"
import type { DirectoryCategoryCard } from "@/lib/directory/category-cards"
import type {
  DirectoryFrontPageEvent,
  DirectoryFrontPageListing,
} from "@/lib/directory/front-page"
import type { DirectoryFrontPageLayout } from "@/lib/directory/front-page"
import type { DealCardView } from "@/lib/promotions/deal-content"
import type { PublicFestivalCard } from "@/lib/events/festivals"
import type { ListingTypeColor } from "@/lib/directory/listing-types"
import type { PublicPersonCard } from "@/lib/directory-people/person-card"
import type { PersonCardStyle, PhotoFocus } from "@/lib/directory-people/person-fields"
import type { PublicRealEstateCard } from "@/lib/real-estate/real-estate-card"

/**
 * The way to the whole list, drawn by the shell beside the row's heading.
 *
 * A row shows a handful of many, so it carries the button that leads to all of
 * them. It travels with the row's contents rather than being built in the
 * browser, because the address depends on what the row was filtered to.
 */
export type FrontPageRowAction = { label: string; href: string }

export type ListingsRowData = {
  action: FrontPageRowAction
  listings: DirectoryFrontPageListing[]
  layout: DirectoryFrontPageLayout
  /**
   * The site's browser map key, and only on a row that actually draws a map, so
   * a page with no map never carries the key at all.
   */
  mapApiKey: string | null
}

export type CategoriesRowData = {
  cards: DirectoryCategoryCard[]
}

export type EventsRowData = {
  action: FrontPageRowAction
  events: DirectoryFrontPageEvent[]
  /** "Eastern Time", the zone the times are in. */
  zone: string
}

export type DealsRowData = {
  action: FrontPageRowAction
  deals: DealCardView[]
}

export type PostsRowData = {
  action: FrontPageRowAction
  posts: PostCard[]
  /** The site's own name, printed under each card where a byline would be. */
  siteName: string
}

export type PropertiesRowData = {
  action: FrontPageRowAction
  properties: PublicRealEstateCard[]
}

export type FestivalsRowData = {
  action: FrontPageRowAction
  festivals: PublicFestivalCard[]
}

export type PeopleRowData = {
  action: FrontPageRowAction
  people: PublicPersonCard[]
  /** The picked role's own style, or the site's for a row of every role. */
  style: PersonCardStyle
  showRole: boolean
}

/** Its heading has no button: the card is the way to the person's page. */
export type SpotlightRowData = {
  person: PublicPersonCard
  tagline: string
  /** The start of their write-up. */
  words: string
}

export type RolesRowData = {
  action: FrontPageRowAction
  roles: {
    id: string
    name: string
    pluralName: string
    slug: string
    color: ListingTypeColor
    people: number
    /** Its most viewed person's. Empty draws the role's colour. */
    photo: string
    photoFocus: PhotoFocus
  }[]
}

export type TrackerRowData = TrackerCardList & { action: FrontPageRowAction }

export type TrackerKindsRowData = {
  action: FrontPageRowAction
  kinds: {
    id: string
    pluralName: string
    slug: string
    icon: TrackerIcon
    color: ListingTypeColor
    places: number
    /** Its most viewed place's. Empty draws the kind's icon on its colour. */
    photo: string
    photoFocus: PhotoFocus
  }[]
}

export type TrackerNumbersRowData = {
  action: FrontPageRowAction
  line: TrackerMonthLine
  /** The site's own day, which decides whether the month needs its year. */
  today: string
}

/** The sign-up box (task newsletters/01, Part 55). The line is the built one, for a row with no line of its own. */
export type NewsletterRowData = { siteName: string; line: string; humanCheckSiteKey: string | null }
