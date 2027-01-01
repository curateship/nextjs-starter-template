/**
 * The kinds of front page row CMS adds to the shell's builder.
 *
 * The shell owns the row itself — its heading, its line, its alignment, whether
 * it is hidden and which screens it draws on. Everything below is what one of
 * these rows holds *beyond* that: which listings, how many, how they draw.
 *
 * The shell keeps these fields as a bag it never reads, so this file is the one
 * place that decides what is in the bag. The editor panel, the public component
 * and the server's reader all clean what they are given through the same
 * functions here, because a row can also be hand-edited in the settings row.
 *
 * `lib/directory/front-page.ts` beside this one is the app's older, per-site
 * builder, and it is on its way out. The labels, the orders, the layouts and
 * the counts are read from it rather than copied, so the two cannot disagree
 * while both exist.
 */

import { isUpcoming, readTrackerStatus, type TrackerStatus } from "@/lib/city-tracker/tracker-fields"
import { readPostLook, type PostLook } from "@/lib/posts/post-settings"
import {
  cleanPickedCategoryIds,
  isDirectoryCategorySource,
  type DirectoryCategorySource,
} from "@/lib/directory/category-cards"
import {
  DIRECTORY_FRONT_PAGE_COUNT_DEFAULT,
  DIRECTORY_FRONT_PAGE_COUNT_MAX,
  DIRECTORY_FRONT_PAGE_COUNT_MIN,
  isDirectoryFrontPageLayout,
  isDirectoryFrontPageSort,
  type DirectoryFrontPageLayout,
  type DirectoryFrontPageSort,
} from "@/lib/directory/front-page"
import { cleanPublicGridColumns } from "@/lib/layout/grid-columns"
import type { Deal } from "@/lib/real-estate/real-estate-fields"

/** The keys, as they are stored on a row and read back by the app. */
export const CMS_FRONT_PAGE_ROW_KEYS = [
  "listings",
  "categories",
  "events",
  "deals",
  "posts",
  "properties",
  "festivals",
  "people",
  "spotlight",
  "roles",
  "tracker",
  "tracker-kinds",
  "tracker-numbers",
  "newsletter",
] as const

export type CmsFrontPageRowKey = (typeof CMS_FRONT_PAGE_ROW_KEYS)[number]

export const CMS_FRONT_PAGE_ROW_LABELS: Record<CmsFrontPageRowKey, string> = {
  listings: "Listings",
  categories: "Category cards",
  events: "Upcoming events",
  deals: "Current deals",
  posts: "Latest posts",
  properties: "Properties",
  festivals: "Festivals",
  people: "People",
  spotlight: "Spotlight",
  roles: "Role cards",
  tracker: "City tracker",
  "tracker-kinds": "Type cards",
  "tracker-numbers": "City tracker numbers",
  newsletter: "Newsletter sign-up",
}

export const CMS_FRONT_PAGE_ROW_HINTS: Record<CmsFrontPageRowKey, string> = {
  listings: "Cards for individual listings, chosen and ordered below.",
  categories:
    "A card per category, with its photo and how many listings are under it.",
  events:
    "The soonest events that are not over yet, as cards with their date, times and place. Left off the page while nothing is coming up.",
  deals:
    "The newest deals that are not over yet, as cards with their headlines. Left off the page while there are none.",
  posts:
    "Published posts: the newest, the most read this week, ones you pick, or one series. Left off the page while there are none.",
  properties:
    "The newest properties for sale or for rent, as cards with their photo, price and rooms. Left off the page while there are none.",
  festivals:
    "The festivals on now, then the ones coming up, as cards with their cover, dates and how many events each holds. Left off the page while there are none.",
  people:
    "Cards for the people on the site, one role or every role, in the order picked below. Left off the page while there are none.",
  spotlight:
    "One person, large, with the start of their description. Somebody you pick, or somebody new every Monday.",
  roles:
    "A card per role, with a photo and how many people hold it. Left off the page while there are none.",
  tracker:
    "Cards for what is opening, open, going up and closing, one status or every one, one type or every one. Left off the page while there are none.",
  "tracker-kinds":
    "A card per City tracker type, such as Condos, with a photo and how many places it has. Left off the page while there are none.",
  "tracker-numbers":
    "One line: how many places opened and closed this month, and how many are being built. Left off the page while this month and last month are both empty.",
  newsletter:
    "A box where visitors join the newsletter. Left off the page while the site can't send email.",
}

export function isCmsFrontPageRowKey(
  value: unknown
): value is CmsFrontPageRowKey {
  return (CMS_FRONT_PAGE_ROW_KEYS as readonly unknown[]).includes(value)
}

/** A row of listings: which ones, in what order, how many, and how they draw. */
export type ListingsRowSettings = {
  /** Null is every category. */
  categoryId: string | null
  sort: DirectoryFrontPageSort
  count: number
  layout: DirectoryFrontPageLayout
  /** Cards on one line at full width, 1 to 4. 0 is the grid's own. */
  columns: number
}

/** A row of category cards: where the categories come from, and how many. */
export type CategoriesRowSettings = {
  source: DirectoryCategorySource
  /** Hand-picked rows only, in the admin's order. */
  pickedCategoryIds: string[]
  count: number
}

/** Events, deals and posts all have a category, a count and a column count. */
export type PickedRowSettings = {
  /** Null is every one of them. */
  categoryId: string | null
  count: number
  /** Cards on one line at full width, 1 to 4. 0 is the grid's own. */
  columns: number
}

/** A row of deals: the picked fields, and whether only members-only deals show. */
export type DealsRowSettings = PickedRowSettings & {
  /** Only deals kept for the site's paying members (directory task 50). */
  membersOnly: boolean
}

/** What a row of posts shows (task posts/01, Parts 56 to 58). */
export const POSTS_ROW_SHOWS = ["newest", "most-read", "picked", "series"] as const
export type PostsRowShow = (typeof POSTS_ROW_SHOWS)[number]
export const POSTS_ROW_SHOW_LABELS: Record<PostsRowShow, string> = {
  newest: "Newest",
  "most-read": "Most read this week",
  picked: "Posts I pick",
  series: "One series",
}

/** A row of posts. A row saved before these choices existed is Newest, photo cards, with no large one: as it always looked. */
export type PostsRowSettings = PickedRowSettings & {
  show: PostsRowShow
  /** Posts I pick, in the order dragged. */
  postIds: string[]
  /** One series. Null until one is picked. */
  seriesId: string | null
  look: PostLook
  /** Draw the first post large. */
  lead: boolean
}

/** A row of festivals: how many, and how many on a line. */
export type FestivalsRowSettings = {
  count: number
  /** Cards on one line at full width, 1 to 4. 0 is the grid's own. */
  columns: number
}

/** The order of a row of people (task people/01, Part 46). */
export const PEOPLE_ROW_ORDERS = ["newest", "most-viewed", "name"] as const
export type PeopleRowOrder = (typeof PEOPLE_ROW_ORDERS)[number]
export const PEOPLE_ROW_ORDER_LABELS: Record<PeopleRowOrder, string> = {
  newest: "Newest",
  "most-viewed": "Most viewed this week",
  name: "By name",
}

export type PeopleRowSettings = {
  /** Null is every role. */
  roleId: string | null
  order: PeopleRowOrder
  count: number
  /** Cards on one line at full width, 1 to 4. 0 is the grid's own. */
  columns: number
}

/** The Spotlight row (Part 47). Null changes by itself every Monday. */
export type SpotlightRowSettings = { personId: string | null }

/** A row of role cards (Part 48). It shows every role with somebody in it, so only the columns are picked. */
export type RolesRowSettings = { columns: number }

/** A row of properties (task real-estate/01, Part 21): one tab's newest, narrowed by a kind or a neighbourhood. */
export type PropertiesRowSettings = {
  deal: Deal
  /** Null is every kind. */
  kindId: string | null
  /** Null is every neighbourhood. */
  neighbourhoodId: string | null
  count: number
  /** Cards on one line at full width, 1 to 4. 0 is the grid's own. */
  columns: number
}

/** The order of a row of City tracker places (task city-tracker/01, Part 51). */
export const TRACKER_ROW_ORDERS = ["latest", "soonest"] as const
export type TrackerRowOrder = (typeof TRACKER_ROW_ORDERS)[number]

export type TrackerRowSettings = {
  /** Null is every status. */
  status: TrackerStatus | null
  /** Null is every kind. */
  kindId: string | null
  order: TrackerRowOrder
  count: number
  /** Cards on one line at full width, 1 to 4. 0 is the grid's own. */
  columns: number
}

/** A row of kind cards (Part 52). It shows every kind with something on the page, so only the columns are picked. */
export type TrackerKindsRowSettings = { columns: number }

/** The numbers row (Part 53) and the sign-up row (task newsletters/01, Part 55) have nothing to pick. */
export type NothingToPickRowSettings = Record<string, never>

export type CmsFrontPageRowSettings =
  | ListingsRowSettings
  | CategoriesRowSettings
  | PickedRowSettings
  | PostsRowSettings
  | DealsRowSettings
  | FestivalsRowSettings
  | PropertiesRowSettings
  | PeopleRowSettings
  | SpotlightRowSettings
  | RolesRowSettings
  | TrackerRowSettings
  | TrackerKindsRowSettings
  | NothingToPickRowSettings

function cleanCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return DIRECTORY_FRONT_PAGE_COUNT_DEFAULT
  }
  return Math.min(
    DIRECTORY_FRONT_PAGE_COUNT_MAX,
    Math.max(DIRECTORY_FRONT_PAGE_COUNT_MIN, value)
  )
}

/** An id as it is stored: a string, or null for "every one of them". */
function cleanId(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null
}

export function cleanListingsRowSettings(
  value: Record<string, unknown> | null | undefined
): ListingsRowSettings {
  return {
    categoryId: cleanId(value?.categoryId),
    sort: isDirectoryFrontPageSort(value?.sort) ? value.sort : "newest",
    count: cleanCount(value?.count),
    layout: isDirectoryFrontPageLayout(value?.layout) ? value.layout : "grid",
    columns: cleanPublicGridColumns(value?.columns),
  }
}

export function cleanCategoriesRowSettings(
  value: Record<string, unknown> | null | undefined
): CategoriesRowSettings {
  return {
    source: isDirectoryCategorySource(value?.source)
      ? value.source
      : "top-level",
    pickedCategoryIds: cleanPickedCategoryIds(value?.pickedCategoryIds),
    count: cleanCount(value?.count),
  }
}

export function cleanPickedRowSettings(
  value: Record<string, unknown> | null | undefined
): PickedRowSettings {
  return {
    categoryId: cleanId(value?.categoryId),
    count: cleanCount(value?.count),
    columns: cleanPublicGridColumns(value?.columns),
  }
}

export function cleanDealsRowSettings(
  value: Record<string, unknown> | null | undefined
): DealsRowSettings {
  return {
    ...cleanPickedRowSettings(value),
    membersOnly: value?.membersOnly === true,
  }
}

export function cleanPostsRowSettings(value: Record<string, unknown> | null | undefined): PostsRowSettings {
  const picked = Array.isArray(value?.postIds) ? value.postIds.flatMap((id) => cleanId(id) ?? []) : []
  return {
    ...cleanPickedRowSettings(value),
    show: POSTS_ROW_SHOWS.find((show) => show === value?.show) ?? "newest",
    postIds: [...new Set(picked)].slice(0, DIRECTORY_FRONT_PAGE_COUNT_MAX),
    seriesId: cleanId(value?.seriesId),
    look: readPostLook(value?.look),
    lead: value?.lead === true,
  }
}

export function cleanFestivalsRowSettings(
  value: Record<string, unknown> | null | undefined
): FestivalsRowSettings {
  return {
    count: cleanCount(value?.count),
    columns: cleanPublicGridColumns(value?.columns),
  }
}

export function cleanPropertiesRowSettings(
  value: Record<string, unknown> | null | undefined
): PropertiesRowSettings {
  return {
    deal: value?.deal === "rent" ? "rent" : "sale",
    kindId: cleanId(value?.kindId),
    neighbourhoodId: cleanId(value?.neighbourhoodId),
    count: cleanCount(value?.count),
    columns: cleanPublicGridColumns(value?.columns),
  }
}

export function cleanPeopleRowSettings(value: Record<string, unknown> | null | undefined): PeopleRowSettings {
  return {
    roleId: cleanId(value?.roleId),
    order: PEOPLE_ROW_ORDERS.find((order) => order === value?.order) ?? "newest",
    count: cleanCount(value?.count),
    columns: cleanPublicGridColumns(value?.columns),
  }
}

export function cleanSpotlightRowSettings(value: Record<string, unknown> | null | undefined): SpotlightRowSettings {
  return { personId: cleanId(value?.personId) }
}

export function cleanRolesRowSettings(value: Record<string, unknown> | null | undefined): RolesRowSettings {
  return { columns: cleanPublicGridColumns(value?.columns) }
}

/** Whether "Opening soonest" has anything to show: nothing that has opened is still to open. */
export const canOrderBySoonest = (status: TrackerStatus | null) => status === null || isUpcoming({ status })

export function cleanTrackerRowSettings(value: Record<string, unknown> | null | undefined): TrackerRowSettings {
  const status = readTrackerStatus(value?.status)
  return {
    status,
    kindId: cleanId(value?.kindId),
    order: value?.order === "soonest" && canOrderBySoonest(status) ? "soonest" : "latest",
    count: cleanCount(value?.count),
    columns: cleanPublicGridColumns(value?.columns),
  }
}

export function cleanTrackerKindsRowSettings(value: Record<string, unknown> | null | undefined): TrackerKindsRowSettings {
  return { columns: cleanPublicGridColumns(value?.columns) }
}

/** One row's settings, cleaned by the rules of whichever kind it is. */
export function cleanCmsFrontPageRowSettings(
  key: CmsFrontPageRowKey,
  value: Record<string, unknown> | null | undefined
): CmsFrontPageRowSettings {
  if (key === "listings") return cleanListingsRowSettings(value)
  if (key === "categories") return cleanCategoriesRowSettings(value)
  if (key === "festivals") return cleanFestivalsRowSettings(value)
  if (key === "deals") return cleanDealsRowSettings(value)
  if (key === "properties") return cleanPropertiesRowSettings(value)
  if (key === "posts") return cleanPostsRowSettings(value)
  if (key === "people") return cleanPeopleRowSettings(value)
  if (key === "spotlight") return cleanSpotlightRowSettings(value)
  if (key === "roles") return cleanRolesRowSettings(value)
  if (key === "tracker") return cleanTrackerRowSettings(value)
  if (key === "tracker-kinds") return cleanTrackerKindsRowSettings(value)
  if (key === "tracker-numbers" || key === "newsletter") return {}
  return cleanPickedRowSettings(value)
}
