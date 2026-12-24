import { DEAL_LABELS, priceText, type Deal } from "@/lib/real-estate/real-estate-fields"
import { bedsFilterLabel, type RealEstatePageSearch } from "@/lib/real-estate/real-estate-page"

/**
 * "Email me new ones" on the Real estate page (task real-estate/01, Part 40).
 * An alert keeps the tab and four of the filters that were in view: the kind,
 * the neighbourhood, the price and the bedrooms. Nothing else narrows one, so
 * the search words, the place and the rental answers are left behind.
 */

/** How many alerts one account keeps on one site. */
export const REAL_ESTATE_ALERTS_MOST = 20

/** What "Email me new ones" sends: the tab and filters, as the page's address holds them. */
export type RealEstateAlertSearch = Pick<RealEstatePageSearch, "tab" | "kind" | "area" | "min" | "max" | "beds">

/** The part of a page's address an alert keeps. */
export function alertSearchOf(search: RealEstatePageSearch): RealEstateAlertSearch {
  return { tab: search.tab, kind: search.kind, area: search.area, min: search.min, max: search.max, beds: search.beds }
}

/** What an alert keeps, in words, for the button's hint. */
export const ALERT_KEEPS = "this tab, kind, neighbourhood, price and bedrooms"

/** The filters in view that an alert leaves behind, by the names the page gives them. */
export function leftOutOfAlert(search: RealEstatePageSearch): string[] {
  return [
    search.q ? "the search words" : "",
    search.near ? "the distance" : "",
    search.baths !== undefined ? "Bathrooms" : "",
    search.free ? "Free by" : "",
    search.furnished ? "Furnished" : "",
    search.pets ? "Pets allowed" : "",
    search.filter ? "this site's own filters" : "",
    search.open ? "open houses this weekend" : "",
    search.by ? "who listed it" : "",
  ].filter(Boolean)
}

/** One alert as its owner reads it, with the page it came from. */
export type RealEstateAlert = {
  id: string
  /** "For rent, Condo, Leslieville, up to $2,500 a month, 2+ beds". */
  words: string
  /** The Real estate page with this alert's tab and filters, to look at what it matches now. */
  search: RealEstateAlertSearch
}

type AlertParts = {
  deal: Deal
  kindName: string | null
  neighbourhoodName: string | null
  minCents: number | null
  maxCents: number | null
  beds: number | null
}

function priceWords({ deal, minCents, maxCents }: AlertParts): string {
  const money = (cents: number) => priceText({ deal, priceCents: cents })
  if (minCents !== null && maxCents !== null) return `${priceText({ deal: "sale", priceCents: minCents })} to ${money(maxCents)}`
  if (maxCents !== null) return `up to ${money(maxCents)}`
  if (minCents !== null) return `from ${money(minCents)}`
  return ""
}

/** An alert in words: its tab first, then only the filters it has. */
export function alertWords(parts: AlertParts): string {
  return [
    DEAL_LABELS[parts.deal],
    parts.kindName ?? "",
    parts.neighbourhoodName ?? "",
    priceWords(parts),
    parts.beds === null ? "" : parts.beds === 0 ? "Studio" : `${bedsFilterLabel(parts.beds)} beds`,
  ]
    .filter(Boolean)
    .join(", ")
}

/** The Real estate page narrowed to an alert's tab and filters, as a path with its query. */
export function alertPath(search: RealEstateAlertSearch): string {
  const query = new URLSearchParams()
  for (const key of ["tab", "kind", "area", "min", "max", "beds"] as const) {
    const value = search[key]
    if (value !== undefined) query.set(key, String(value))
  }
  const text = query.toString()
  return text ? `/real-estate?${text}` : "/real-estate"
}

/** Whether two addresses mean the same alert, which is what lights the page's button. */
export function sameAlert(a: RealEstateAlertSearch, b: RealEstateAlertSearch): boolean {
  return (["tab", "kind", "area", "min", "max", "beds"] as const).every((key) => a[key] === b[key])
}
