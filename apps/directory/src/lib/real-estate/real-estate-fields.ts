import type { CustomValues } from "@/lib/directory/custom-fields"
import { looksLikeEmail } from "@/lib/directory/submission-fields"
import { dollars } from "@/lib/jobs/job-fields"

/**
 * What a property holds and how each part reads (task real-estate/01, Parts 1
 * to 8). One list, read by the dashboard, the poster's window, the public
 * pages and the server, so none of them can word or check a property
 * differently. Browser-safe on purpose: nothing that reaches the database may
 * live here.
 *
 * On screen one record is a "property". In the code it is "real estate",
 * because `property-rows.tsx` already means a field's line.
 */

export const REAL_ESTATE_TITLE_MAX = 200
export const REAL_ESTATE_WRITE_UP_MAX = 8000
export const REAL_ESTATE_ADDRESS_MAX = 300
export const REAL_ESTATE_UNIT_MAX = 40
/** Who listed it, typed, when that is not one of the site's listings. */
export const REAL_ESTATE_LISTER_NAME_MAX = 200
export const REAL_ESTATE_EMAIL_MAX = 255
export const REAL_ESTATE_VIDEO_MAX = 600
export const REAL_ESTATE_REVIEW_NOTE_MAX = 500
export const REAL_ESTATE_BEDS_MAX = 50
export const REAL_ESTATE_SIZE_MAX = 10_000_000
export const REAL_ESTATE_LEASE_MONTHS_MAX = 120
/** A building's units. */
export const REAL_ESTATE_UNITS_MAX = 60
export const REAL_ESTATE_UNIT_NAME_MAX = 60
export const REAL_ESTATE_BROKERAGE_MAX = 200
export const REAL_ESTATE_POSTER_NAME_MAX = 200

/** /real-estate/<these> are pages of their own, so no property may use them. */
export const RESERVED_REAL_ESTATE_SLUGS: readonly string[] = [
  "neighbourhood",
  "sold",
  "prices",
  "compare",
  "open-houses.ics",
  // The page the "Keep it up" link in the reminder email opens (Part 7).
  "keep",
  // A poster's private page, and where a payment comes back to (Parts 12 and 13).
  "manage",
  "paid",
  // The page a visitor's link opens to cancel a viewing they booked (Part 36).
  "viewing",
]

export const DEALS = ["sale", "rent"] as const
export type Deal = (typeof DEALS)[number]
export const DEAL_LABELS: Record<Deal, string> = { sale: "For sale", rent: "For rent" }

/** Tyler, 22 Dec 2026: "90 days sale, 30 rent". */
export const REAL_ESTATE_DAYS: Record<Deal, number> = { sale: 90, rent: 30 }

const REAL_ESTATE_STATUSES = ["unconfirmed", "draft", "waiting", "unpaid", "active", "ended", "refused"] as const
export type RealEstateStatus = (typeof REAL_ESTATE_STATUSES)[number]

export const REAL_ESTATE_STATUS_LABELS: Record<RealEstateStatus, string> = {
  unconfirmed: "Email not confirmed",
  draft: "Draft",
  waiting: "Waiting",
  unpaid: "Waiting for payment",
  active: "Active",
  ended: "Ended",
  refused: "Not approved",
}

const END_REASONS = ["sold", "rented", "expired", "poster", "admin"] as const
export type EndReason = (typeof END_REASONS)[number]

export const END_REASON_LABELS: Record<EndReason, string> = {
  sold: "Sold",
  rented: "Rented",
  expired: "Ran out",
  poster: "Taken down",
  admin: "Taken down by an admin",
}

/**
 * What a visitor reads about a property that is no longer up: "Sold" or
 * "Rented" only where its poster chose to show that, as its own page does.
 */
export function endedWordsFor(property: { endReason: string | null; showAsEnded: boolean }): string {
  if (property.showAsEnded && property.endReason === "sold") return "Sold"
  if (property.showAsEnded && property.endReason === "rented") return "Rented"
  return "No longer available"
}

/**
 * A property's status in the words its poster reads, on My listings and on
 * the private page. They say what is being waited for, where the admin's own
 * labels only name the tab.
 */
export function posterStatusWords(status: RealEstateStatus, endReason: EndReason | null = null): string {
  switch (status) {
    case "waiting":
      return "Waiting for approval"
    case "unpaid":
      return "Approved, waiting for payment"
    case "draft":
      return "Not paid for"
    case "ended":
      return endReason ? END_REASON_LABELS[endReason] : "Ended"
    default:
      return REAL_ESTATE_STATUS_LABELS[status]
  }
}

/** Who made a property: an admin in the dashboard, an agent on My listings, or anyone through the public form. */
const REAL_ESTATE_SOURCES = ["admin", "listing", "form"] as const
export type RealEstateSource = (typeof REAL_ESTATE_SOURCES)[number]

/**
 * How an agent may be described. Ontario's regulation 567/05, section 12.1,
 * allows these words and no others, which is why it is a list and not a box.
 */
export const AGENT_TITLES = ["salesperson", "sales_representative", "real_estate_agent", "broker", "broker_of_record"] as const
export type AgentTitle = (typeof AGENT_TITLES)[number]
export const AGENT_TITLE_LABELS: Record<AgentTitle, string> = {
  salesperson: "Salesperson",
  sales_representative: "Sales representative",
  real_estate_agent: "Real estate agent",
  broker: "Broker",
  broker_of_record: "Broker of record",
}

/** What the rent covers, as ticks. */
export const RENT_INCLUDES = ["heat", "water", "electricity", "internet", "parking"] as const
export type RentInclude = (typeof RENT_INCLUDES)[number]
export const RENT_INCLUDE_LABELS: Record<RentInclude, string> = {
  heat: "Heat",
  water: "Water",
  electricity: "Electricity",
  internet: "Internet",
  parking: "Parking",
}

/** What a rental says beyond a sale. Each stays empty until somebody answers it. */
export type RentalDetails = {
  /** The day it is free, or null. A day that has passed reads "Now". */
  freeFrom: string | null
  leaseMonths: number | null
  /** Month to month, which never goes with a number of months. */
  leaseMonthly: boolean
  furnished: boolean | null
  pets: boolean | null
  includes: RentInclude[]
  /** Whether its page takes rental applications (Part 37). Only a rental's can. */
  applicationsOn: boolean
}

/** "1 view" or "1,204 views". */
export function viewsText(views: number): string {
  return views === 1 ? "1 view" : `${views.toLocaleString()} views`
}

/** How often a property's page was opened, and how many people asked about it, booked a viewing and applied to rent it (Part 38). */
export type RealEstateCounts = { views: number; enquiries: number; viewings: number; applications: number }

/** Everything about a property that its form asks for, apart from who listed it. */
export type RealEstateDetails = RentalDetails & {
  deal: Deal
  title: string
  /** The write-up. Plain text, and a blank line starts a new paragraph. */
  description: string
  kindId: string | null
  /** The asking price, or the rent for one month, in cents. A building's is its cheapest free unit. */
  priceCents: number | null
  beds: number | null
  /** Halves count, such as 2.5. */
  baths: number | null
  sizeSqft: number | null
  address: string
  unit: string
  /** One of the site's neighbourhoods, or null. Filled in from the address when Google names one. */
  neighbourhoodId: string | null
  /** "Hide the exact address": visitors read the street with no number, and the marker moves off the door. */
  hideAddress: boolean
  featuredImage: string
  gallery: string[]
  floorPlans: string[]
  videoUrl: string
  /** The address enquiries go to. No visitor ever sees it. */
  enquiryEmail: string
  /** An agent's brokerage, by its registered name, and how the agent is described. Both empty for anyone else. */
  brokerageName: string
  agentTitle: AgentTitle | null
  /** Answers to the site's own property fields. */
  customValues: CustomValues
}

/** The names of `RealEstateDetails`, in the order the record and the change window show them. */
export const REAL_ESTATE_DETAIL_KEYS = [
  "deal",
  "title",
  "priceCents",
  "kindId",
  "beds",
  "baths",
  "sizeSqft",
  "address",
  "unit",
  "neighbourhoodId",
  "hideAddress",
  "freeFrom",
  "leaseMonths",
  "leaseMonthly",
  "furnished",
  "pets",
  "includes",
  "applicationsOn",
  "featuredImage",
  "gallery",
  "floorPlans",
  "videoUrl",
  "enquiryEmail",
  "brokerageName",
  "agentTitle",
  "customValues",
  "description",
] as const satisfies readonly (keyof RealEstateDetails)[]

/**
 * Details the clean-up settles together: no number of months beside "Month to
 * month", and no rental answers on a property for sale. A save that sends one
 * half always sends the others, so the server judges them as the person sees
 * them, never against a stored half.
 */
export const PAIRED_REAL_ESTATE_DETAILS: readonly (readonly (keyof RealEstateDetails)[])[] = [
  ["leaseMonths", "leaseMonthly"],
  ["deal", "freeFrom", "leaseMonths", "leaseMonthly", "furnished", "pets", "includes", "applicationsOn"],
]

/** A property's details alone, picked out of a fuller record: for a form, a copy, or the same one posted again. */
export function copyOfDetails(property: RealEstateDetails): RealEstateDetails {
  return Object.fromEntries(REAL_ESTATE_DETAIL_KEYS.map((key) => [key, property[key]])) as unknown as RealEstateDetails
}

export function emptyRentalDetails(): RentalDetails {
  return {
    freeFrom: null,
    leaseMonths: null,
    leaseMonthly: false,
    furnished: null,
    pets: null,
    includes: [],
    applicationsOn: false,
  }
}

export function emptyRealEstateDetails(): RealEstateDetails {
  return {
    ...emptyRentalDetails(),
    deal: "sale",
    title: "",
    description: "",
    kindId: null,
    priceCents: null,
    beds: null,
    baths: null,
    sizeSqft: null,
    address: "",
    unit: "",
    neighbourhoodId: null,
    hideAddress: false,
    featuredImage: "",
    gallery: [],
    floorPlans: [],
    videoUrl: "",
    enquiryEmail: "",
    brokerageName: "",
    agentTitle: null,
    customValues: {},
  }
}

function known<T extends string>(value: unknown, list: readonly T[]): T | null {
  return list.find((item) => item === value) ?? null
}

export function readRealEstateStatus(value: string): RealEstateStatus {
  const status = known(value, REAL_ESTATE_STATUSES)
  if (!status) throw new Error(`A property has a status this app does not know: ${value}.`)
  return status
}

export const readDeal = (value: unknown): Deal => known(value, DEALS) ?? "sale"
export const readRealEstateSource = (value: unknown): RealEstateSource => known(value, REAL_ESTATE_SOURCES) ?? "admin"
export const readAgentTitle = (value: unknown): AgentTitle | null => known(value, AGENT_TITLES)
export const readEndReason = (value: unknown) => known(value, END_REASONS)

/** The ticked ones in their own order, without repeats or anything unknown. */
export function readRentIncludes(value: readonly unknown[]): RentInclude[] {
  return RENT_INCLUDES.filter((item) => value.includes(item))
}

// ---------------------------------------------------------------------------
// A building's units (Part 8)
// ---------------------------------------------------------------------------

/** One unit of a building for rent. */
export type RealEstateUnit = {
  id: string
  /** Its name or number, such as "204". */
  name: string
  rentCents: number
  beds: number | null
  baths: number | null
  sizeSqft: number | null
  freeFrom: string | null
  rented: boolean
}

/** The units a filter, a sort and the card's price look at: the free ones, or all of them once none is free. */
function unitsThatCount<Unit extends { rented: boolean }>(units: readonly Unit[]): Unit[] {
  const free = units.filter((unit) => !unit.rented)
  return free.length ? free : [...units]
}

/** A building's price for sorting and for "From $2,100": its cheapest free unit. */
export function buildingPriceCents(units: readonly Pick<RealEstateUnit, "rentCents" | "rented">[]): number | null {
  const counted = unitsThatCount(units)
  return counted.length ? Math.min(...counted.map((unit) => unit.rentCents)) : null
}

/** "3 units free", "1 unit free" or "Fully rented". */
export function unitsFreeText(units: readonly Pick<RealEstateUnit, "rented">[]): string {
  const free = units.filter((unit) => !unit.rented).length
  if (!free) return "Fully rented"
  return free === 1 ? "1 unit free" : `${free} units free`
}

// ---------------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------------

/** A billion dollars, far past any real price and well inside what the column and the browser hold. */
export const PRICE_MAX_CENTS = 100_000_000_000

const PRICE_WRONG = "The price is an amount in dollars, like 899000 or 2400."

/**
 * A typed amount as cents: "899000", "$899,000" and "2400.50" all work. Null
 * for an empty box, and a refusal in words for anything that is not an amount.
 */
export function readPriceAmount(typed: string): number | null {
  const text = typed.replace(/[$,\s]/g, "")
  if (!text) return null
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(text)) throw new Error(PRICE_WRONG)
  const cents = Math.round(Number(text) * 100)
  if (cents < 1 || cents > PRICE_MAX_CENTS) throw new Error(PRICE_WRONG)
  return cents
}

/** Cents as they are typed back into a box: "899000", "2400.50". */
export function priceAmountText(cents: number | null): string {
  if (cents === null) return ""
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2)
}

/** What the price reads from: the deal, the amount, and the units when it is a building. */
export type PricedRealEstate = Pick<RealEstateDetails, "deal" | "priceCents"> & {
  units?: readonly Pick<RealEstateUnit, "rentCents" | "rented">[]
}

/** "$899,000", "$2,400 a month", "From $2,100 a month", or empty with no price. */
export function priceText(property: PricedRealEstate): string {
  if (property.units?.length) {
    const from = buildingPriceCents(property.units)
    return from === null ? "" : `From ${dollars(from)} a month`
  }
  if (property.priceCents === null) return ""
  return `${dollars(property.priceCents)}${property.deal === "rent" ? " a month" : ""}`
}

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

/** "Studio", "3", or empty when nobody has said. */
export function bedsText(beds: number | null): string {
  if (beds === null) return ""
  return beds === 0 ? "Studio" : String(beds)
}

/** "Studio", "1 bedroom", "3 bedrooms", or empty. */
export function bedroomsText(beds: number | null): string {
  if (beds === null) return ""
  if (beds === 0) return "Studio"
  return beds === 1 ? "1 bedroom" : `${beds} bedrooms`
}

/** "1 bathroom", "2.5 bathrooms", or empty. */
export function bathroomsText(baths: number | null): string {
  if (baths === null) return ""
  return baths === 1 ? "1 bathroom" : `${baths} bathrooms`
}

/** "1,450 sq ft", or empty. */
export function sizeText(sizeSqft: number | null): string {
  return sizeSqft === null ? "" : `${sizeSqft.toLocaleString("en-CA")} sq ft`
}

/** "3 bd · 2 ba · 1,450 sq ft", with whatever is known. */
export function specsText(property: Pick<RealEstateDetails, "beds" | "baths" | "sizeSqft">): string {
  return [
    property.beds === null ? "" : property.beds === 0 ? "Studio" : `${property.beds} bd`,
    property.baths === null ? "" : `${property.baths} ba`,
    sizeText(property.sizeSqft),
  ]
    .filter(Boolean)
    .join(" · ")
}

/** "2027-02-01" as "Feb 1, 2027", read as a day and never as a moment. */
export function dayText(date: string): string {
  const [year, month, day] = date.split("-").map(Number)
  return new Date(Date.UTC(year!, month! - 1, day!)).toLocaleDateString("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  })
}

/** "Now" once the day has come, "Feb 1, 2027" before it, or empty when nobody has said. */
export function freeFromText(freeFrom: string | null, today: string): string {
  if (!freeFrom) return ""
  return freeFrom <= today ? "Now" : dayText(freeFrom)
}

/** "Month to month", "12 months", "1 month", or empty. */
export function leaseText(rental: Pick<RentalDetails, "leaseMonths" | "leaseMonthly">): string {
  if (rental.leaseMonthly) return "Month to month"
  if (rental.leaseMonths === null) return ""
  return rental.leaseMonths === 1 ? "1 month" : `${rental.leaseMonths} months`
}

/** "Heat, water and internet", or empty. */
export function includesText(includes: readonly RentInclude[]): string {
  const words = readRentIncludes(includes).map((item, index) =>
    index === 0 ? RENT_INCLUDE_LABELS[item] : RENT_INCLUDE_LABELS[item].toLowerCase()
  )
  return words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`
}

/** "Yes", "No", or empty when nobody has said. */
export function yesNoText(value: boolean | null): string {
  return value === null ? "" : value ? "Yes" : "No"
}

// ---------------------------------------------------------------------------
// The address
// ---------------------------------------------------------------------------

/** The address as people read it: "48 Sample Ave, unit 3". */
export function fullAddressText(property: Pick<RealEstateDetails, "address" | "unit">): string {
  const address = property.address.trim()
  const unit = property.unit.trim()
  return unit && address ? `${address}, unit ${unit}` : address
}

/**
 * A unit written before the street number: "Unit 3, ", "Apt. 4B - ", "#3 ".
 * The word has to be followed by a number or by one letter, so "Flat Rock
 * Rd", "Unity Rd" and "Ste-Catherine St" stay whole. Both patterns are
 * written with plain classes and no flags of their own, because the
 * database's search runs these very strings (`searchableAddress`): a number
 * hidden on the page and still found by a search would give the door away.
 */
export const ADDRESS_UNIT_FIRST =
  "^\\s*(?:(?:unit|apt|apartment|suite|ste|flat)\\.?(?:[\\s#]+(?:[0-9][A-Za-z0-9_/-]*|[a-z])|[0-9][A-Za-z0-9_/-]*)|#\\s*(?:[0-9][A-Za-z0-9_/-]*|[a-z]))[\\s,;-]+"
/** The street number, once any unit is off: "48 ", "12-48B ", "48, ". */
export const ADDRESS_NUMBER_FIRST = "^\\s*[0-9#][A-Za-z0-9_#/-]*[\\s,]+"

/**
 * The address with its unit and its street number taken off the front: "48
 * Sample Ave, Toronto" and "Unit 3, 48 Sample Ave, Toronto" both read "Sample
 * Ave, Toronto". What a hidden address shows, and what a property that ended
 * without "Show it as Sold" keeps showing (Part 6), so the page no longer
 * points at one door. A number written anywhere else, as in "Sample Ave 48",
 * is not found and stays.
 */
export function addressWithoutNumber(address: string): string {
  return address
    .trim()
    .replace(new RegExp(ADDRESS_UNIT_FIRST, "i"), "")
    .replace(new RegExp(ADDRESS_NUMBER_FIRST), "")
}

/**
 * The address a visitor reads. A property whose poster ticked "Hide the exact
 * address" (Part 19) shows its street with no number and no unit.
 */
export function shownAddressText(property: Pick<RealEstateDetails, "address" | "unit" | "hideAddress">): string {
  return property.hideAddress ? addressWithoutNumber(property.address) : fullAddressText(property)
}

/** How long a property carries the New tag after it goes up (Part 16). */
export const NEW_TAG_DAYS = 7

/** A new price is a drop only when it is below every price of this many days (Part 30). */
export const PRICE_DROP_LOOK_BACK_DAYS = 30

/** How long "Price reduced" and the crossed-out price show after a drop. */
const PRICE_DROP_SHOWN_DAYS = 14

/**
 * The price a property came down from, while that is still worth saying: for
 * 14 days after the drop, and only while it is still below it. Null otherwise.
 */
export function reducedFromCents(
  property: { priceCents: number | null; priceWasCents: number | null; priceDroppedAt: Date | null },
  at: Date
): number | null {
  const { priceCents, priceWasCents, priceDroppedAt } = property
  if (priceCents === null || priceWasCents === null || priceDroppedAt === null) return null
  if (priceWasCents <= priceCents) return null
  return at.getTime() - priceDroppedAt.getTime() < PRICE_DROP_SHOWN_DAYS * 24 * 60 * 60 * 1000 ? priceWasCents : null
}

/** A price short enough for a map marker: "$899K", "$1.2M", "$2,400". */
export function shortPriceText(priceCents: number): string {
  const dollars = priceCents / 100
  if (dollars >= 1_000_000) return `$${trimZero((dollars / 1_000_000).toFixed(dollars >= 10_000_000 ? 0 : 1))}M`
  if (dollars >= 10_000) return `$${Math.round(dollars / 1_000)}K`
  return `$${Math.round(dollars).toLocaleString("en-CA")}`
}

const trimZero = (text: string) => text.replace(/\.0$/, "")

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

/** "Harbour Realty Inc., Brokerage · Sales representative", with whatever was given. */
export function brokerageText(property: Pick<RealEstateDetails, "brokerageName" | "agentTitle">): string {
  return [property.brokerageName.trim(), property.agentTitle ? AGENT_TITLE_LABELS[property.agentTitle] : ""]
    .filter(Boolean)
    .join(" · ")
}

export const BROKERAGE_MISSING = "Add your brokerage's registered name. Ontario asks for it on every agent's ad."
export const AGENT_TITLE_MISSING = "Pick your title. Ontario allows an agent's ad to use only the ones in the list."
export const AGENT_CONSENT_MISSING = "Tick that the owner agreed in writing to this ad. Ontario asks for it."
export const OWNER_TICK_MISSING = "Tick that you own this property or are its landlord. An agent claims their listing instead."

/** What an agent's ad still needs beyond any property's (Part 10), or null. */
export function agentPublishProblem(
  property: Pick<RealEstateDetails, "brokerageName" | "agentTitle">,
  consent: boolean
): string | null {
  if (!property.brokerageName.trim()) return BROKERAGE_MISSING
  if (!property.agentTitle) return AGENT_TITLE_MISSING
  return consent ? null : AGENT_CONSENT_MISSING
}

export const PRICE_MISSING = "Add the price first. A property can't be published without one."
export const PRICE_STAYS = "An active property always shows a price. Change it, or take the property down."

/**
 * What still has to be filled in before visitors can see this property, or
 * null. The server asks it on every send, publish and approval, and on every
 * save of a property that is already up (Tyler, 22 Dec 2026, on whether a
 * price must show: "Yes, always").
 */
export function publishProblem(
  property: Pick<RealEstateDetails, "title" | "priceCents" | "address" | "enquiryEmail">,
  options: { active?: boolean } = {}
): string | null {
  if (!property.title.trim()) return "Give the property a title first."
  if (property.priceCents === null) return options.active ? PRICE_STAYS : PRICE_MISSING
  if (!property.address.trim()) return "Add the street address first, so people know where it is."
  if (!looksLikeEmail(property.enquiryEmail)) return "Add the email enquiries go to first."
  return null
}
