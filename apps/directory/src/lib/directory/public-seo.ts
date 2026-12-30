import { trackerShareImagePath } from "@/lib/city-tracker/tracker-share-image"
import type { RescheduledFrom, ScheduleStatus } from "@/lib/events/schedule-status"
import {
  LISTING_SHARE_IMAGE_HEIGHT,
  LISTING_SHARE_IMAGE_TYPE,
  LISTING_SHARE_IMAGE_WIDTH,
  listingShareImageUrl,
} from "@/lib/directory/listing-share-image"
import {
  cleanListingCoordinates,
  cleanListingGallery,
  cleanListingHours,
  listingDayShifts,
  LISTING_WEEKDAYS,
  LISTING_WEEKDAY_LABELS,
} from "@/lib/directory/listing-details"
import { eventShareImageUrl } from "@/lib/events/event-share-image"
import { personShareImagePath } from "@/lib/directory-people/person-share-image"
import { realEstateShareImageUrl } from "@/lib/real-estate/real-estate-share-image"
import { eventMomentText, type EventWhen } from "@/lib/events/event-time"
import { festivalShareImageUrl } from "@/lib/events/festivals"
import { currencyOfCountry } from "@/lib/jobs/job-country"
import { postShareImagePath } from "@/lib/posts/post-paths"
import type { ApplyBy, JobHours, PayPer } from "@/lib/jobs/job-fields"

/**
 * What a public directory page tells a browser and a search engine about
 * itself: the tab title, the description under it in a result, and the JSON-LD
 * block a search engine reads instead of guessing.
 *
 * Plain functions over plain values, so they can be checked without a browser
 * — `public-seo.test.ts` is most of the proof that a page says the right thing
 * about the right site.
 *
 * **Everything here is per site.** The site's own name is the only thing the
 * shell holds per site today, so it is what the titles are built from; there
 * is no per-site tagline or default description field yet, and adding one is a
 * change to the shell rather than to this app.
 */

/** The separator the shell's own titles use, so every tab reads the same. */
const TITLE_SEPARATOR = " · "

/** How long a description may be before a search engine cuts it anyway. */
const MAX_DESCRIPTION = 160

/**
 * A page's title: what the page is, then the site it belongs to. Blank parts
 * drop out, so a site with no name still gets a title rather than a stray
 * separator.
 */
export function directoryTitle(...parts: (string | null | undefined)[]) {
  return parts
    .map((part) => part?.trim() ?? "")
    .filter(Boolean)
    .join(TITLE_SEPARATOR)
}

/**
 * The description meta tag, cut at a length a result can show. The first
 * non-empty of what it is handed wins, so a listing's own line beats the
 * fallback the page would otherwise use.
 */
export function directoryDescription(
  ...candidates: (string | null | undefined)[]
) {
  const chosen =
    candidates.map((value) => value?.trim() ?? "").find(Boolean) ?? ""
  return chosen.length > MAX_DESCRIPTION
    ? `${chosen.slice(0, MAX_DESCRIPTION - 1).trimEnd()}…`
    : chosen
}

type DirectoryHeadImage =
  | string
  | {
      url: string
      type?: string
      width?: number
      height?: number
    }

/** A listing photo first, otherwise its versioned drawn card. */
export function listingPageShareImage(input: {
  featuredImage: string
  siteUrl: string
  slug: string
  version: string
}): DirectoryHeadImage {
  if (input.featuredImage) return input.featuredImage
  return {
    url: listingShareImageUrl(input.siteUrl, input.slug, input.version),
    type: LISTING_SHARE_IMAGE_TYPE,
    width: LISTING_SHARE_IMAGE_WIDTH,
    height: LISTING_SHARE_IMAGE_HEIGHT,
  }
}

/** A post's cover or its video's still first, otherwise its versioned drawn card. */
export function postPageShareImage(input: {
  picture: string
  siteUrl: string
  slug: string
  version: string
}): DirectoryHeadImage {
  if (input.picture) return input.picture
  return {
    url: new URL(postShareImagePath(input.slug, input.version), input.siteUrl).toString(),
    type: LISTING_SHARE_IMAGE_TYPE,
    width: LISTING_SHARE_IMAGE_WIDTH,
    height: LISTING_SHARE_IMAGE_HEIGHT,
  }
}

/** A festival's cover first, otherwise its versioned drawn card. */
export function festivalPageShareImage(input: {
  coverImage: string
  siteUrl: string
  slug: string
  version: string
}): DirectoryHeadImage {
  if (input.coverImage) return input.coverImage
  return {
    url: festivalShareImageUrl(input.siteUrl, input.slug, input.version),
    type: LISTING_SHARE_IMAGE_TYPE,
    width: LISTING_SHARE_IMAGE_WIDTH,
    height: LISTING_SHARE_IMAGE_HEIGHT,
  }
}

/** An event's cover photo first, otherwise its versioned drawn card. */
export function eventPageShareImage(input: {
  coverImage: string
  siteUrl: string
  slug: string
  version: string
}): DirectoryHeadImage {
  if (input.coverImage) return input.coverImage
  return {
    url: eventShareImageUrl(input.siteUrl, input.slug, input.version),
    type: LISTING_SHARE_IMAGE_TYPE,
    width: LISTING_SHARE_IMAGE_WIDTH,
    height: LISTING_SHARE_IMAGE_HEIGHT,
  }
}

/** A property's own photo first, otherwise its versioned drawn card. */
export function realEstatePageShareImage(input: {
  featuredImage: string
  siteUrl: string
  slug: string
  version: string
}): DirectoryHeadImage {
  if (input.featuredImage) return input.featuredImage
  return {
    url: realEstateShareImageUrl(input.siteUrl, input.slug, input.version),
    type: LISTING_SHARE_IMAGE_TYPE,
    width: LISTING_SHARE_IMAGE_WIDTH,
    height: LISTING_SHARE_IMAGE_HEIGHT,
  }
}

/** The drawn card with a person's photo or initials on it (task people/01, Part 33). */
export function personPageShareImage(input: { siteUrl: string; slug: string; version: string }): DirectoryHeadImage {
  return {
    url: new URL(personShareImagePath(input.slug, input.version), input.siteUrl).toString(),
    type: LISTING_SHARE_IMAGE_TYPE,
    width: LISTING_SHARE_IMAGE_WIDTH,
    height: LISTING_SHARE_IMAGE_HEIGHT,
  }
}

/** The drawn card with a City tracker place's photo or icon on it (task city-tracker/01, Part 44). */
export function trackerPageShareImage(input: { siteUrl: string; slug: string; version: string }): DirectoryHeadImage {
  return {
    url: new URL(trackerShareImagePath(input.slug, input.version), input.siteUrl).toString(),
    type: LISTING_SHARE_IMAGE_TYPE,
    width: LISTING_SHARE_IMAGE_WIDTH,
    height: LISTING_SHARE_IMAGE_HEIGHT,
  }
}

/** The meta tags a public page adds, in the shape a route's `head` wants. */
export function directoryHead(
  title: string,
  description: string,
  image: DirectoryHeadImage = ""
) {
  const imageUrl = typeof image === "string" ? image : image.url
  return {
    links: [
      {
        rel: "alternate",
        type: "application/rss+xml",
        title: "New listings, posts, events, festivals, jobs, properties, people and City tracker places",
        href: "/feed.xml",
      },
    ],
    meta: [
      { title },
      ...(description
        ? [
            { name: "description", content: description },
            { property: "og:title", content: title },
            { property: "og:description", content: description },
            {
              name: "twitter:card",
              content: imageUrl ? "summary_large_image" : "summary",
            },
          ]
        : []),
      ...(imageUrl
        ? [
            { property: "og:image", content: imageUrl },
            ...(typeof image === "string" || !image.type
              ? []
              : [{ property: "og:image:type", content: image.type }]),
            ...(typeof image === "string" || image.width === undefined
              ? []
              : [{ property: "og:image:width", content: String(image.width) }]),
            ...(typeof image === "string" || image.height === undefined
              ? []
              : [
                  {
                    property: "og:image:height",
                    content: String(image.height),
                  },
                ]),
            { name: "twitter:image", content: imageUrl },
          ]
        : []),
    ],
  }
}

/** The same head, with search engines asked not to list the page while it holds too little. Its links still count. */
export function orNotListed<Head extends ReturnType<typeof directoryHead>>(listed: boolean, head: Head) {
  return listed ? head : { ...head, meta: [...head.meta, { name: "robots", content: "noindex, follow" }] }
}

/** An absolute address on this site, for anything a search engine reads. */
export function siteUrlFor(siteUrl: string, path: string) {
  return `${siteUrl.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`
}

type JsonLdNode = Record<string, unknown>

/**
 * The JSON-LD for one listing: who runs the site, and what this page is.
 *
 * Two things rather than one: the Organization ties every page on a site
 * together, and the second node describes this listing. A map pin supplies the
 * concrete location needed for LocalBusiness; without one the exact old
 * WebPage shape remains, so a listing never claims facts it cannot support.
 */
export function listingJsonLd(input: {
  siteName: string
  siteUrl: string
  title: string
  slug: string
  description: string
  image: string
  gallery?: unknown
  hours?: unknown
  address?: string
  latitude?: number | null
  longitude?: number | null
  createdAt: Date | string
  updatedAt: Date | string
  /** Shut for good. Said as a business that is closed on every day. */
  closed?: boolean
}): JsonLdNode {
  const coordinates = cleanListingCoordinates(input.latitude, input.longitude)
  const page: JsonLdNode = {
    // A closed place is still a business, so it says so even without a pin:
    // a plain web page has no opening hours to say "closed" with.
    "@type": coordinates || input.closed ? "LocalBusiness" : "WebPage",
    name: input.title,
    url: siteUrlFor(input.siteUrl, `/directory/${input.slug}`),
  }
  if (input.description) page.description = input.description
  const images = cleanListingGallery([
    input.image,
    ...cleanListingGallery(input.gallery),
  ])
  if (images.length) page.image = coordinates ? images : images[0]
  if (coordinates) {
    page.geo = {
      "@type": "GeoCoordinates",
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,
    }
    if (input.address?.trim()) page.address = input.address.trim()
  }
  if (input.closed) {
    page.openingHoursSpecification = [closedEveryDay()]
  } else if (coordinates) {
    const specifications = openingHoursSpecifications(input.hours)
    if (specifications.length) page.openingHoursSpecification = specifications
  }
  page.datePublished = asDate(input.createdAt)
  page.dateModified = asDate(input.updatedAt)

  return graph([organisationJsonLd(input.siteName, input.siteUrl), page])
}

/**
 * Schema.org has no field for "permanently closed". Its nearest honest answer
 * is hours that open and close at midnight on every day, which is how Google's
 * own guide says "closed all day".
 */
function closedEveryDay() {
  return {
    "@type": "OpeningHoursSpecification",
    dayOfWeek: LISTING_WEEKDAYS.map(
      (day) => `https://schema.org/${LISTING_WEEKDAY_LABELS[day]}`
    ),
    opens: "00:00",
    closes: "00:00",
  }
}

function openingHoursSpecifications(hours: unknown) {
  const cleaned = cleanListingHours(hours)
  // One entry per open day. A closed day contributes nothing rather than an
  // entry saying it opens and closes at the same minute.
  return LISTING_WEEKDAYS.flatMap((day) =>
    listingDayShifts(cleaned[day]).map((shift) => ({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: `https://schema.org/${LISTING_WEEKDAY_LABELS[day]}`,
      // A day that opens and closes at the same minute is open all day. A
      // search engine reads equal times as closed all day, which is what a
      // closed listing says, so open all day is written 00:00 to 23:59.
      ...(shift.open === shift.close
        ? { opens: "00:00", closes: "23:59" }
        : { opens: shift.open, closes: shift.close }),
    }))
  )
}

/** The same for a category page: the site, and the list this page is. */
export function categoryJsonLd(input: {
  siteName: string
  siteUrl: string
  name: string
  slug: string
  description: string
}): JsonLdNode {
  const page: JsonLdNode = {
    "@type": "CollectionPage",
    name: input.name,
    url: siteUrlFor(input.siteUrl, `/directory/category/${input.slug}`),
  }
  if (input.description) page.description = input.description

  return graph([organisationJsonLd(input.siteName, input.siteUrl), page])
}

/** The same for a festival, whose list is its events, soonest first. */
export function festivalJsonLd(input: {
  siteName: string
  siteUrl: string
  title: string
  slug: string
  summary: string
  image: string
  events: { title: string; slug: string }[]
}): JsonLdNode {
  return collectionJsonLd({
    ...input,
    path: `/festivals/${input.slug}`,
    description: input.summary,
    items: input.events.map((event) => ({ name: event.title, path: `/events/${event.slug}` })),
  })
}

/** A page that is a list of other pages, in the order it shows them. */
function collectionJsonLd(input: {
  siteName: string
  siteUrl: string
  title: string
  path: string
  description: string
  image: string
  items: { name: string; path: string }[]
}): JsonLdNode {
  const page: JsonLdNode = {
    "@type": "CollectionPage",
    name: input.title,
    url: siteUrlFor(input.siteUrl, input.path),
  }
  if (input.description) page.description = input.description
  if (input.image) page.image = input.image
  if (input.items.length) {
    page.mainEntity = {
      "@type": "ItemList",
      itemListElement: input.items.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        url: siteUrlFor(input.siteUrl, item.path),
      })),
    }
  }

  return graph([organisationJsonLd(input.siteName, input.siteUrl), page])
}

/** The same for a post: the site, and the article this page is. */
export function postJsonLd(input: {
  siteName: string
  siteUrl: string
  title: string
  slug: string
  summary: string
  image: string
  publishedAt: Date | string
  updatedAt: Date | string
}): JsonLdNode {
  const organisation = organisationJsonLd(input.siteName, input.siteUrl)
  const page: JsonLdNode = {
    "@type": "BlogPosting",
    headline: input.title,
    url: siteUrlFor(input.siteUrl, `/posts/${input.slug}`),
    datePublished: asDate(input.publishedAt),
    dateModified: asDate(input.updatedAt),
    publisher: organisation,
  }
  if (input.summary) page.description = input.summary
  if (input.image) page.image = input.image

  return graph([organisation, page])
}

/**
 * The same for an event: the site as its organiser, and the event itself,
 * which is what Google reads to show it in its event listings.
 *
 * Times go out as one moment with the site's offset on that day, like
 * 2026-09-26T18:00:00-04:00. An end day with no end time goes out as the day
 * alone, and an event with no end at all has no `endDate`.
 *
 * Google refuses an event without a place, so an event with neither a place
 * name nor a street address gets no block at all rather than one Google
 * reports as broken. A place name with no street address is sent as the
 * address too, because it is the only address the admin gave.
 *
 * A tickets link goes out as the offer's address, so Google can send people
 * to where tickets are sold. There is no price, because the site does not
 * know one.
 *
 * The status says whether it is going ahead (task events/27): cancelled,
 * postponed (keeping the date it had, as Google asks while no new one is
 * known), or rescheduled with the date it moved from as `previousStartDate`.
 */
export function eventJsonLd(
  input: EventWhen & {
    siteName: string
    siteUrl: string
    timeZone: string
    title: string
    slug: string
    summary: string
    image: string
    placeName: string
    placeAddress: string
    /** Where tickets are sold, or empty. */
    ticketsUrl?: string
    scheduleStatus?: ScheduleStatus
    rescheduledFrom?: RescheduledFrom | null
  }
): JsonLdNode | null {
  const placeName = input.placeName.trim()
  const address = input.placeAddress.trim() || placeName
  if (!address) return null

  const organisation = organisationJsonLd(input.siteName, input.siteUrl)
  const page: JsonLdNode = {
    "@type": "Event",
    name: input.title,
    url: siteUrlFor(input.siteUrl, `/events/${input.slug}`),
    startDate: eventMomentText(
      input.startDate,
      input.startTime,
      input.timeZone
    ),
    eventStatus: `https://schema.org/${
      input.scheduleStatus === "cancelled"
        ? "EventCancelled"
        : input.scheduleStatus === "postponed"
          ? "EventPostponed"
          : input.rescheduledFrom
            ? "EventRescheduled"
            : "EventScheduled"
    }`,
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      ...(placeName ? { name: placeName } : {}),
      address,
    },
    organizer: organisation,
  }
  if (input.endDate) {
    page.endDate = input.endTime
      ? eventMomentText(input.endDate, input.endTime, input.timeZone)
      : input.endDate
  }
  if (input.summary) page.description = input.summary
  if (input.image) page.image = input.image

  if (input.ticketsUrl) {
    page.offers = { "@type": "Offer", url: input.ticketsUrl }
  }
  if (input.scheduleStatus === "scheduled" && input.rescheduledFrom) {
    page.previousStartDate = eventMomentText(
      input.rescheduledFrom.date,
      input.rescheduledFrom.time,
      input.timeZone
    )
  }

  return graph([organisation, page])
}

/** Google's words for ours (task jobs/01, Part 16). */
const GOOGLE_JOB_HOURS: Record<JobHours, string> = {
  full: "FULL_TIME",
  part: "PART_TIME",
  seasonal: "TEMPORARY",
  casual: "OTHER",
}

/**
 * The same for an open job, which is what Google reads to list it in its job
 * search. Null when Google would refuse it: a job that has closed, one with no
 * description, or one whose country nobody knows.
 *
 * Tips are never in the pay figure, because Google wants the base pay alone,
 * and a pay figure needs a currency, which only a country gives.
 */
export function jobJsonLd(input: {
  siteUrl: string
  open: boolean
  job: {
    id: string
    title: string
    slug: string
    description: string
    hours: JobHours | null
    payFromCents: number | null
    payToCents: number | null
    payPer: PayPer
    applyBy: ApplyBy
    placeName: string
    placeAddress: string
    placeCountry: string | null
    openedAt: Date | string | null
    closesAt: Date | string | null
  }
}): JsonLdNode | null {
  const { job } = input
  const words = job.description.trim()
  if (!input.open || !words || !job.placeCountry || !job.openedAt || !job.closesAt) return null

  const page: JsonLdNode = {
    "@type": "JobPosting",
    title: job.title,
    url: siteUrlFor(input.siteUrl, `/jobs/${job.slug}`),
    identifier: { "@type": "PropertyValue", name: job.placeName, value: job.id },
    // Google asks for the description as HTML, paragraphs and all.
    description: words
      .split(/\n{2,}/)
      .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, "<br>")}</p>`)
      .join(""),
    datePosted: asDate(job.openedAt),
    validThrough: asDate(job.closesAt),
    hiringOrganization: { "@type": "Organization", name: job.placeName },
    jobLocation: {
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        ...(job.placeAddress ? { streetAddress: job.placeAddress } : {}),
        addressCountry: job.placeCountry,
      },
    },
    // Whether somebody can apply on this very page.
    directApply: job.applyBy === "form",
  }
  if (job.hours) page.employmentType = GOOGLE_JOB_HOURS[job.hours]
  const currency = currencyOfCountry(job.placeCountry)
  if (job.payFromCents !== null && currency) {
    page.baseSalary = {
      "@type": "MonetaryAmount",
      currency,
      value: {
        "@type": "QuantitativeValue",
        ...(job.payToCents === null
          ? { value: job.payFromCents / 100 }
          : { minValue: job.payFromCents / 100, maxValue: job.payToCents / 100 }),
        unitText: job.payPer.toUpperCase(),
      },
    }
  }
  return { "@context": "https://schema.org", ...page }
}

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

function organisationJsonLd(siteName: string, siteUrl: string): JsonLdNode {
  return { "@type": "Organization", name: siteName, url: siteUrl }
}

function graph(nodes: JsonLdNode[]): JsonLdNode {
  return { "@context": "https://schema.org", "@graph": nodes }
}

function asDate(value: Date | string) {
  return value instanceof Date ? value.toISOString() : value
}

/**
 * What a search engine is told about a person (task people/01, Part 9).
 *
 * It is a plain `Person` and not Google's `ProfilePage`. Google keeps that one
 * for people who belong to the site itself, such as its authors or staff, and
 * gives a review site's page about somebody else as a wrong use of it (its
 * profile page guide, read 29 Dec 2026).
 */
export function personJsonLd(input: {
  siteUrl: string
  slug: string
  name: string
  otherNames: string[]
  role: string
  photo: string
  tagline: string
  website: string
  profiles: string[]
  places: { name: string; slug: string | null }[]
}): JsonLdNode {
  const worksFor = input.places.map((place) => ({
    "@type": "Organization",
    name: place.name,
    ...(place.slug ? { url: siteUrlFor(input.siteUrl, `/directory/${place.slug}`) } : {}),
  }))
  const sameAs = [input.website, ...input.profiles].filter(Boolean)
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: input.name,
    url: siteUrlFor(input.siteUrl, `/people/${input.slug}`),
    ...(input.otherNames.length ? { alternateName: input.otherNames } : {}),
    ...(input.role ? { jobTitle: input.role } : {}),
    ...(input.tagline ? { description: input.tagline } : {}),
    ...(input.photo ? { image: input.photo } : {}),
    ...(sameAs.length ? { sameAs } : {}),
    ...(worksFor.length ? { worksFor } : {}),
  }
}

/**
 * What a search engine is told about a City tracker place (task
 * city-tracker/01, Part 8).
 *
 * It is a plain `Place` and not Google's `LocalBusiness`. That one is for a
 * business somebody can visit, with its hours and its reviews, and Google
 * calls a page marked up as something it isn't misleading (its local business
 * and general guides, read 30 Dec 2026). A condo going up, a park and a shop
 * that has closed are none of those.
 */
export function trackerPlaceJsonLd(input: {
  siteUrl: string
  slug: string
  name: string
  description: string
  address: string
  photo: string
  website: string
}): JsonLdNode {
  return {
    "@context": "https://schema.org",
    "@type": "Place",
    name: input.name,
    url: siteUrlFor(input.siteUrl, `/city-tracker/${input.slug}`),
    description: input.description,
    ...(input.address ? { address: input.address } : {}),
    ...(input.photo ? { image: input.photo } : {}),
    ...(input.website ? { sameAs: [input.website] } : {}),
  }
}

/**
 * The JSON-LD as the text of a `<script>` tag.
 *
 * `<` is escaped because that is the one character that could end the script
 * tag early and turn data into markup — a listing whose title contained
 * `</script><img onerror=…>` would otherwise be running code rather than
 * describing a page. JSON escaping alone does not do it, because `<` is a
 * perfectly legal character in a JSON string.
 */
export function jsonLdText(data: JsonLdNode) {
  return JSON.stringify(data).replace(/</g, "\\u003c")
}
