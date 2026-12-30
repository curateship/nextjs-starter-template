/**
 * Links in a post to pages on the same site (task posts/01, Parts 10 and 30).
 * Browser-safe: the kinds are the ones `old_addresses` forwards, so a link that
 * was renamed since still counts as opening.
 */

export type OwnPageKind =
  | "listing"
  | "category"
  | "event"
  | "festival"
  | "post"
  | "series"
  | "post-kind"
  | "promotion"
  | "job"
  | "property"
  | "person"
  | "person-role"
  | "tracker-place"
  | "tracker-kind"

/** Longest first, so /directory/category/pizza is a category and not a listing. */
const PLACES: [prefix: string, kind: OwnPageKind][] = [
  ["/directory/category/", "category"],
  ["/posts/series/", "series"],
  ["/posts/kind/", "post-kind"],
  ["/people/role/", "person-role"],
  ["/city-tracker/kind/", "tracker-kind"],
  ["/directory/", "listing"],
  ["/people/", "person"],
  ["/city-tracker/", "tracker-place"],
  ["/festivals/", "festival"],
  ["/events/", "event"],
  ["/posts/", "post"],
  ["/deals/", "promotion"],
  ["/jobs/", "job"],
  ["/real-estate/", "property"],
]

/** Pages beside a kind's records, at an address a record could have. None of them is one. */
const NOT_RECORDS: Partial<Record<OwnPageKind, string[]>> = {
  property: ["compare", "keep", "manage", "paid", "prices", "sold", "viewing"],
  "tracker-place": ["neighbourhoods"],
}

/**
 * The record a link leads to, or null for another website, a phone number, or a
 * page of the site that isn't a record. Only a record's page can be checked
 * for being gone, so nothing is ever said about the others.
 */
export function ownPageOf(href: string, hosts: readonly string[]): { kind: OwnPageKind; slug: string } | null {
  let path = href
  if (!href.startsWith("/") || href.startsWith("//")) {
    if (!URL.canParse(href)) return null
    const url = new URL(href)
    if (!/^https?:$/.test(url.protocol) || !hosts.includes(url.host)) return null
    path = url.pathname
  }
  path = path.split(/[?#]/)[0]!.replace(/\/+$/, "")
  for (const [prefix, kind] of PLACES) {
    if (!path.startsWith(prefix)) continue
    let slug = path.slice(prefix.length)
    try {
      slug = decodeURIComponent(slug)
    } catch {
      return null
    }
    if (!slug || slug.includes("/")) return null
    if (NOT_RECORDS[kind]?.includes(slug)) return null
    return { kind, slug }
  }
  return null
}

/** A page the Link box offers by name. */
export type LinkTarget = {
  /** "Listing", "Event", as the row says it. */
  type: string
  title: string
  /** Its short address on this site, "/directory/pai". */
  path: string
}
