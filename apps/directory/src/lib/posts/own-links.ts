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

/** Longest first, so /directory/category/pizza is a category and not a listing. */
const PLACES: [prefix: string, kind: OwnPageKind][] = [
  ["/directory/category/", "category"],
  ["/posts/series/", "series"],
  ["/posts/kind/", "post-kind"],
  ["/people/role/", "person-role"],
  ["/directory/", "listing"],
  ["/people/", "person"],
  ["/festivals/", "festival"],
  ["/events/", "event"],
  ["/posts/", "post"],
  ["/deals/", "promotion"],
  ["/jobs/", "job"],
  ["/real-estate/", "property"],
]

/** Real estate's own pages beside its properties. None of them is a property. */
const REAL_ESTATE_PAGES = ["compare", "keep", "manage", "paid", "prices", "sold", "viewing"]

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
    if (kind === "property" && REAL_ESTATE_PAGES.includes(slug)) return null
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
