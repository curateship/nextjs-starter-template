import { and, eq } from "drizzle-orm"

import {
  parseListingBadgeSize,
  parseListingBadgeTheme,
  renderBadgeHtml,
  renderListingBadgeHtml,
  type ListingBadgeData,
} from "@/lib/directory/listing-badge"
import { personFullName, personInitials } from "@/lib/directory-people/person-fields"
import { photoFocusStyle } from "@/lib/directory-people/person-photo"
import { INITIALS_COLORS } from "@/lib/directory-people/person-share-image"
import { enforceRateLimit } from "@/server/auth/rate-limit"
import { db, type CustomShellDb } from "@/server/db"
import { listedPeopleOnSite, peopleArePublic } from "@/server/directory-people/access"
import { readPeople } from "@/server/directory-people/people"
import { directoryPeople } from "@/server/directory-people/schema"
import { readPeopleSettings } from "@/server/directory-people/settings"
import { awardBadgeLabel } from "@/server/directory/awards"
import { directoryListings } from "@/server/directory/schema"
import { directorySettingsFor } from "@/server/directory/settings"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const DOCUMENT_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  // This permission is the point of this one response: other sites must be
  // allowed to frame it. The rest of the policy keeps the document inert.
  "Content-Security-Policy":
    "default-src 'none'; img-src 'self' https: http: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors *",
}

export const LISTING_BADGE_CACHE =
  "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400"
export const LISTING_BADGE_NOT_FOUND_CACHE =
  "public, max-age=60, s-maxage=300"

function response(body: string, status: number, cacheControl: string) {
  return new Response(body, {
    status,
    headers: { ...DOCUMENT_HEADERS, "Cache-Control": cacheControl },
  })
}

function notFound() {
  return response("Not found", 404, LISTING_BADGE_NOT_FOUND_CACHE)
}

async function publishedBadgeListing(
  workspaceId: string,
  listingId: string,
  database: CustomShellDb
): Promise<ListingBadgeData | null> {
  if (!UUID.test(listingId)) return null

  const [listing] = await database
    .select({
      title: directoryListings.title,
      slug: directoryListings.slug,
      featuredImage: directoryListings.featuredImage,
    })
    .from(directoryListings)
    .where(
      and(
        eq(directoryListings.workspaceId, workspaceId),
        eq(directoryListings.id, listingId),
        eq(directoryListings.status, "published")
      )
    )
    .limit(1)

  return listing ?? null
}

type BadgeSite = { id: string; name: string }

/** The route's work, kept here so its headers and refusal paths can be tested. */
export async function listingBadgeResponse(input: {
  request: Request
  site: BadgeSite | null
  listingId: string
  requestAddress: string
  database?: CustomShellDb
  limit?: typeof enforceRateLimit
}) {
  const { site } = input
  const database = input.database ?? db
  if (!site || !(await directorySettingsFor(site.id, database)).badgesEnabled) return notFound()
  return limitedBadge({ ...input, siteId: site.id }, async () => {
    const listing = await publishedBadgeListing(site.id, input.listingId, database)
    if (!listing) return null

    const url = new URL(input.request.url)
    // A Winner or Finalist line, only for a badge this listing really won on
    // this site; any other value draws the plain badge.
    const awardId = url.searchParams.get("award")
    const award =
      awardId && UUID.test(awardId) ? await awardBadgeLabel(site.id, input.listingId, awardId, database) : null
    return renderListingBadgeHtml({
      siteName: site.name,
      listing,
      size: parseListingBadgeSize(url.searchParams.get("size")),
      theme: parseListingBadgeTheme(url.searchParams.get("theme")),
      award,
    })
  })
}

/** One badge's answer: counted, then drawn, or not found. A person's badge shares the count. */
async function limitedBadge(
  input: { siteId: string; requestAddress: string; database?: CustomShellDb; limit?: typeof enforceRateLimit },
  draw: () => Promise<string | null>
) {
  const limit = input.limit ?? enforceRateLimit
  try {
    await limit(
      `directory-listing-badge:${input.siteId}:${input.requestAddress}`,
      { maxAttempts: 120, windowSeconds: 60 },
      input.database ?? db
    )
  } catch (error) {
    if (error instanceof Error && error.message === "RATE_LIMITED") {
      const limited = response("Too many requests", 429, "no-store")
      limited.headers.set("Retry-After", "60")
      return limited
    }
    throw error
  }

  const html = await draw()
  return html === null ? notFound() : response(html, 200, LISTING_BADGE_CACHE)
}

/**
 * A person's badge for their own website (task people/01, Part 56): published
 * only, while the site offers them and the People page is open to everyone.
 */
export async function personBadgeResponse(input: {
  request: Request
  site: BadgeSite | null
  personId: string
  requestAddress: string
  database?: CustomShellDb
  limit?: typeof enforceRateLimit
}) {
  const { site, personId } = input
  const database = input.database ?? db
  if (!site || !UUID.test(personId)) return notFound()
  const [settings, open] = await Promise.all([readPeopleSettings(site.id, database), peopleArePublic(site.id, database)])
  if (!settings.badges || !open) return notFound()
  return limitedBadge({ ...input, siteId: site.id }, async () => {
    const [person] = await readPeople(and(listedPeopleOnSite(site.id), eq(directoryPeople.id, personId)), database, { limit: 1 })
    if (!person) return null
    const { back, letters } = INITIALS_COLORS[person.roles[0]?.color ?? "slate"]
    return renderBadgeHtml({
      siteName: site.name,
      title: personFullName(person),
      image: person.photo,
      imagePosition: photoFocusStyle(person.photoFocus).objectPosition,
      placeholder: { text: personInitials(person), back, letters },
      href: `/people/${encodeURIComponent(person.slug)}`,
      size: "badge",
      theme: parseListingBadgeTheme(new URL(input.request.url).searchParams.get("theme")),
    })
  })
}

export function listingBadgeUnavailableResponse() {
  return response("Badge unavailable", 500, "no-store")
}
