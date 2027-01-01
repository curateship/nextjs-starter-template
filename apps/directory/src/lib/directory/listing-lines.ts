import { menuLinkLabel, type MenuLink, type MenuLinkType } from "@/lib/directory/contact-links"
import { formatListingTime, wallClockWeekdays, type ListingHours } from "@/lib/directory/listing-details"
import { wallClockAt } from "@/lib/events/event-time"
import { formatDate } from "@/lib/format/format-time"
import { writtenPageText, type WrittenPageNode } from "@/lib/pages/written-page-body"

/** The words the open listing's lines read, on the Listings dashboard's right panel. */

/**
 * Today's hours by the site's own clock: "11 AM to 9 PM", "Open 24 hours",
 * "Closed today", or null when no day of the week is switched on.
 */
export function todaysHoursWords(hours: ListingHours, timeZone: string, at: Date): string | null {
  if (!Object.values(hours).some(Boolean)) return null
  const today = hours[wallClockWeekdays(wallClockAt(timeZone, at)).today]
  if (!today) return "Closed today"
  if (today.open === today.close) return "Open 24 hours"
  return `${formatListingTime(today.open)} to ${formatListingTime(today.close)}`
}

/** The first link of a kind, said nicely, and how many more of it there are. Null when there is none. */
export function firstLinkOfKind(links: readonly MenuLink[], type: MenuLinkType): { words: string; more: number } | null {
  const [first, ...rest] = links.filter((link) => link.type === type && link.value.trim())
  // The value itself, not the label it wears on the public page: a phone line reads the number.
  return first ? { words: menuLinkLabel({ ...first, label: "" }), more: rest.length } : null
}

/**
 * How the write-up begins, for its line, which cuts it to fit. A bold or linked
 * word is a piece of its own in the stored write-up, so the pieces are joined
 * with single spaces and none before a comma or a full stop.
 */
export function writeUpStart(body: WrittenPageNode): string {
  return writtenPageText(body)
    .replace(/\s+/g, " ")
    .replace(/ ([,.;:!?)])/g, "$1")
    .trim()
    .slice(0, 160)
}

/** The Featured line, in Featured listings' words: a monthly spot renews, any other ends. */
export function featuredLineWords(spot: { renews: boolean; at: Date }): string {
  return spot.renews ? `Renews ${formatDate(spot.at)}` : `Until ${formatDate(spot.at)}`
}

/**
 * The header's grey line: the primary category, then the neighbourhood, which
 * is the category sitting straight under the one the site picked as
 * Neighbourhoods, in the left ⋮ of Listings. Null when the listing has neither.
 */
export function whatThePlaceIs(
  chosen: readonly { id: string; name: string; parentId: string | null }[],
  primaryCategoryId: string | null,
  neighbourhoodCategoryId: string | null
): string | null {
  const primary = chosen.find((category) => category.id === primaryCategoryId)
  const neighbourhood = neighbourhoodCategoryId
    ? chosen.find((category) => category.parentId === neighbourhoodCategoryId)
    : undefined
  return [...new Set([primary?.name, neighbourhood?.name])].filter(Boolean).join(" · ") || null
}

/**
 * A search in the address that finds the record a line opens. Outreach,
 * Duplicates and Featured listings each show a page at a time and open their first
 * row when the one asked for is not on it, so the line narrows the row to the
 * listing's name as well. The rows take 120 letters at most.
 */
export function searchForTitle(title: string): string {
  return title.trim().slice(0, 100)
}
