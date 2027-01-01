import type { CustomValues } from "@/lib/directory/custom-fields"
import { isSafeMediaUrl } from "@/lib/directory/listing-details"
import type { ListingTypeColor } from "@/lib/directory/listing-types"
import type { PhotoFocus } from "@/lib/directory-people/person-fields"
import type { WrittenPageNode } from "@/lib/pages/written-page-body"
import { cleanCredit } from "@/lib/posts/post-blocks"
import { type TrackerDate } from "@/lib/city-tracker/tracker-date"

/**
 * What a place on City tracker holds (task city-tracker/01), and the words for
 * it. Browser-safe: the dashboard, the public pages and the server all read it.
 */

export const TRACKER_NAME_MAX = 200
export const TRACKER_ADDRESS_MAX = 300
export const TRACKER_SUMMARY_MAX = 300
export const TRACKER_LINK_MAX = 2000
export const TRACKER_GALLERY_MAX = 12
export const TRACKER_NEWS_MAX = 10
export const TRACKER_NEWS_TITLE_MAX = 200
export const TRACKER_NEWS_SOURCE_MAX = 80
export const TRACKER_CATEGORIES_MAX = 30
export const TRACKER_PEOPLE_MAX = 20
export const TRACKER_KIND_NAME_MAX = 60
export const TRACKER_KIND_INTRO_MAX = 600

/** Addresses under /city-tracker the site keeps for itself. */
export const RESERVED_TRACKER_SLUGS: readonly string[] = [
  "kind",
  "status",
  "month",
  "year",
  "neighbourhoods",
  "share-image",
]

/** Whether visitors see the place at all. */
export const TRACKER_STATES = ["draft", "published"] as const
export type TrackerState = (typeof TRACKER_STATES)[number]

/** In the order the page's groups come in (Tyler, 30 Dec 2026: "Opening soon" first). */
export const TRACKER_STATUSES = ["soon", "open", "building", "closed"] as const
export type TrackerStatus = (typeof TRACKER_STATUSES)[number]

export const TRACKER_STATUS_LABELS: Record<TrackerStatus, string> = {
  soon: "Opening soon",
  open: "Open",
  building: "Under construction",
  closed: "Closed",
}

/** One colour a status, the same everywhere (Part 26). The status is always written in words beside it. */
export const TRACKER_STATUS_COLORS: Record<TrackerStatus, ListingTypeColor> = {
  soon: "blue",
  open: "green",
  building: "amber",
  closed: "slate",
}

export function readTrackerStatus(value: unknown): TrackerStatus | null {
  return TRACKER_STATUSES.find((status) => status === value) ?? null
}

/** Only a place under construction has one (Part 18). */
export const TRACKER_STAGES = ["planned", "approved", "building", "finishing"] as const
export type TrackerStage = (typeof TRACKER_STAGES)[number]

export const TRACKER_STAGE_LABELS: Record<TrackerStage, string> = {
  planned: "Planned",
  approved: "Approved",
  building: "Building",
  finishing: "Finishing",
}

export const TRACKER_STAGE_START: TrackerStage = "building"

/** The stages "being built" means in any number. */
export const STAGES_BEING_BUILT: readonly TrackerStage[] = ["building", "finishing"]

export function readTrackerStage(value: unknown): TrackerStage | null {
  return TRACKER_STAGES.find((stage) => stage === value) ?? null
}

/** How a place stands: everything a change of status, stage or date can move. */
export type TrackerStanding = {
  status: TrackerStatus | null
  stage: TrackerStage | null
  cancelled: boolean
  /** The opening expected, the day it opened or the day it closed. */
  date: TrackerDate | null
  /** An open place's announced last day. */
  lastDay: string | null
}

/** What a card, a page and a picture need to draw a place's photo, or its kind's icon on the status's colour. */
export type TrackerFace = Pick<TrackerStanding, "status"> & {
  photo: string
  photoFocus: PhotoFocus
  kind: Pick<TrackerPlaceKind, "icon"> | null
}

/** It has not opened: its date is one that is expected. */
export function isUpcoming(place: Pick<TrackerStanding, "status">): boolean {
  return place.status === "soon" || place.status === "building"
}

/** The status as the card and the page write it. A planned place never says it is under construction. */
export function standingLabel(place: Pick<TrackerStanding, "status" | "stage" | "cancelled">): string {
  if (!place.status) return "No status"
  if (place.cancelled) return "Cancelled"
  if (place.status === "building" && place.stage) return TRACKER_STAGE_LABELS[place.stage]
  return TRACKER_STATUS_LABELS[place.status]
}

/** How a kind's places are drawn in a list (Part 27). */
export const TRACKER_CARD_STYLES = ["photo", "square", "list"] as const
export type TrackerCardStyle = (typeof TRACKER_CARD_STYLES)[number]

export const TRACKER_CARD_STYLE_LABELS: Record<TrackerCardStyle, string> = {
  photo: "Photo cards",
  square: "Squares",
  list: "Compact list",
}

export function readTrackerCardStyle(value: unknown): TrackerCardStyle {
  return TRACKER_CARD_STYLES.find((style) => style === value) ?? "photo"
}

/** The pictures a kind can have. Each is drawn in `components/city-tracker/tracker-icon.tsx`. */
export const TRACKER_ICONS = [
  "building",
  "house",
  "fork",
  "coffee",
  "drink",
  "shop",
  "bag",
  "train",
  "tree",
  "landmark",
  "school",
  "hospital",
  "gym",
  "stage",
  "hotel",
  "office",
] as const
export type TrackerIcon = (typeof TRACKER_ICONS)[number]

export const TRACKER_ICON_LABELS: Record<TrackerIcon, string> = {
  building: "Building",
  house: "House",
  fork: "Fork and knife",
  coffee: "Coffee",
  drink: "Glass",
  shop: "Shop",
  bag: "Shopping bag",
  train: "Train",
  tree: "Tree",
  landmark: "Public building",
  school: "School",
  hospital: "Hospital",
  gym: "Gym",
  stage: "Stage",
  hotel: "Hotel",
  office: "Office",
}

export function readTrackerIcon(value: unknown): TrackerIcon {
  return TRACKER_ICONS.find((icon) => icon === value) ?? "building"
}

/** One of a site's kinds, with how many places are of it, whatever their status. */
export type TrackerKind = {
  id: string
  name: string
  pluralName: string
  slug: string
  icon: TrackerIcon
  color: ListingTypeColor
  intro: string
  cardStyle: TrackerCardStyle
  placeCount: number
}

/** A kind as a place carries it. */
export type TrackerPlaceKind = Omit<TrackerKind, "intro" | "placeCount">

/** A kind's page is offered to search engines from this many places, and so are the status and month pages (Part 40). */
export const TRACKER_PAGE_LISTED_FROM = 3

/** One of the photos under the main one, with who took it (Parts 31 and 32). */
export type TrackerPhoto = { url: string; credit: string; creditUrl: string }

/** Where a piece of news came from (Part 23). `date` is a day, or "" when nobody gave one. */
export type TrackerNewsLink = { url: string; title: string; source: string; date: string }

/** What an admin writes. The status, its dates, the kind and the links to other records are kept beside it. */
export type TrackerDetails = {
  name: string
  address: string
  summary: string
  body: WrittenPageNode
  photo: string
  photoFocus: PhotoFocus
  photoCredit: string
  photoCreditUrl: string
  gallery: TrackerPhoto[]
  website: string
  news: TrackerNewsLink[]
  customValues: CustomValues
}

export function cleanTrackerPhotos(value: unknown): TrackerPhoto[] {
  if (!Array.isArray(value)) return []
  const photos: TrackerPhoto[] = []
  const seen = new Set<string>()
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue
    const { url, credit, creditUrl } = raw as Record<string, unknown>
    const address = typeof url === "string" ? url.trim().slice(0, 600) : ""
    if (!isSafeMediaUrl(address) || seen.has(address)) continue
    seen.add(address)
    photos.push({ url: address, ...cleanCredit(credit, creditUrl) })
    if (photos.length === TRACKER_GALLERY_MAX) break
  }
  return photos
}

/** "thestar.com" from a news page's address, for the name to start on. */
export function newsSourceOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "").slice(0, TRACKER_NEWS_SOURCE_MAX)
  } catch {
    return ""
  }
}

/** Why this place can't be published yet, or null. A photo is never needed (Part 26 draws the kind's icon). */
export function trackerPublishProblem(place: { name: string; status: TrackerStatus | null; address: string }): string | null {
  if (!place.name.trim()) return "Add a name first."
  if (!place.status) return "Add a status first."
  if (!place.address.trim()) return "Add an address first. It can be rough, such as a street corner."
  return null
}

/** What a published place still lacks (Part 15). */
export const TRACKER_GAPS = ["photo", "writeUp", "neighbourhood", "news"] as const
export type TrackerGap = (typeof TRACKER_GAPS)[number]

export const TRACKER_GAP_LABELS: Record<TrackerGap, string> = {
  photo: "No photo",
  writeUp: "No description",
  neighbourhood: "No neighbourhood",
  news: "No news link",
}
