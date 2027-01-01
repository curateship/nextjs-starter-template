import { answerText, isBlankValue, type CustomSection } from "@/lib/directory/custom-fields"
import { NO_KIND } from "@/lib/directory/listing-types"
import { plural } from "@/lib/format/plural"
import {
  AGENT_TITLE_LABELS,
  bathroomsText,
  bedroomsText,
  bedsText,
  dayText,
  DEAL_LABELS,
  fullAddressText,
  includesText,
  leaseText,
  priceText,
  sizeText,
  yesNoText,
  type RealEstateDetails,
  type RealEstateUnit,
} from "@/lib/real-estate/real-estate-fields"

/** One line of a property as an admin reads it, with nothing filled in shown as None. */
type Line = { label: string; text: string }

const NONE = "None"

const countText = (count: number, one: string, many: string) => (count ? `${count} ${plural(count, one, many)}` : "")

/** A property with its building's units, when it has any. */
type WithUnits = RealEstateDetails & { units?: readonly Omit<RealEstateUnit, "id">[] }

/** One unit on one line: "204, $2,100 a month, 1 bedroom, 1 bathroom, 500 sq ft, free from Jan 1, 2027". */
function unitText(unit: Omit<RealEstateUnit, "id">): string {
  return [
    unit.name,
    priceText({ deal: "rent", priceCents: unit.rentCents }),
    bedroomsText(unit.beds),
    bathroomsText(unit.baths),
    sizeText(unit.sizeSqft),
    unit.rented ? "rented" : unit.freeFrom ? `free from ${dayText(unit.freeFrom)}` : "",
  ]
    .filter(Boolean)
    .join(", ")
}

function linesOf(property: WithUnits, kindName: string, areaName: string, sections: CustomSection[]): Line[] {
  const rent = property.deal === "rent"
  return [
    { label: "For sale or for rent", text: DEAL_LABELS[property.deal] },
    { label: "Title", text: property.title },
    { label: "Price", text: priceText(property) },
    { label: "Units", text: (property.units ?? []).map(unitText).join("\n") },
    { label: "Type", text: kindName || NO_KIND },
    { label: "Bedrooms", text: bedsText(property.beds) },
    { label: "Bathrooms", text: property.baths === null ? "" : String(property.baths) },
    { label: "Size", text: sizeText(property.sizeSqft) },
    { label: "Address", text: fullAddressText(property) },
    { label: "Exact address", text: property.hideAddress ? "Hidden from visitors" : "" },
    { label: "Neighbourhood", text: areaName },
    { label: "Free from", text: rent && property.freeFrom ? dayText(property.freeFrom) : "" },
    { label: "Lease", text: rent ? leaseText(property) : "" },
    { label: "Furnished", text: rent ? yesNoText(property.furnished) : "" },
    { label: "Pets", text: rent ? yesNoText(property.pets) : "" },
    { label: "Rent includes", text: rent ? includesText(property.includes) : "" },
    { label: "Apply form", text: rent && property.applicationsOn ? "On its page" : "" },
    ...sections.flatMap((section) =>
      section.fields.map((field) => {
        const value = property.customValues[section.slug]?.[field.key]
        return { label: field.label, text: value === undefined || isBlankValue(field, value) ? "" : answerText(field, value) }
      })
    ),
    { label: "Photos", text: countText((property.featuredImage ? 1 : 0) + property.gallery.length, "photo", "photos") },
    { label: "Floor plans", text: countText(property.floorPlans.length, "floor plan", "floor plans") },
    { label: "Video", text: property.videoUrl },
    { label: "Enquiries go to", text: property.enquiryEmail },
    { label: "Brokerage", text: property.brokerageName },
    { label: "Agent's title", text: property.agentTitle ? AGENT_TITLE_LABELS[property.agentTitle] : "" },
    { label: "Description", text: property.description },
  ]
}

export type RealEstateDifference = { label: string; was: string; now: string }

/**
 * Only the lines a poster's change would move, the live property beside it.
 * Read as words, so two ways of saying the same thing are not a difference.
 * Photos swapped one for one read the same, so the pictures themselves are
 * compared as well.
 */
export function realEstateDifferences(
  live: WithUnits,
  next: WithUnits,
  kinds: { id: string; name: string }[],
  sections: CustomSection[] = [],
  neighbourhoods: { id: string; name: string }[] = []
): RealEstateDifference[] {
  const nameIn = (named: { id: string; name: string }[], id: string | null) =>
    id ? (named.find((each) => each.id === id)?.name ?? id) : ""
  const lines = (property: WithUnits) =>
    linesOf(property, nameIn(kinds, property.kindId), nameIn(neighbourhoods, property.neighbourhoodId), sections)
  const before = lines(live)
  const after = lines(next)
  const pictures = (property: RealEstateDetails) => JSON.stringify([property.featuredImage, property.gallery])
  const plans = (property: RealEstateDetails) => JSON.stringify(property.floorPlans)
  return before.flatMap((line, index) => {
    const now = after[index]!.text
    const swapped =
      (line.label === "Photos" && pictures(live) !== pictures(next)) ||
      (line.label === "Floor plans" && plans(live) !== plans(next))
    if (line.text === now && !swapped) return []
    return [{ label: line.label, was: line.text || NONE, now: swapped && line.text === now ? `${now || NONE}, changed` : now || NONE }]
  })
}
