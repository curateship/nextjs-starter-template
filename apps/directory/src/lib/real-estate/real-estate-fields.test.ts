import { describe, expect, it } from "vitest"

import {
  changedRealEstateParts,
  readBaths,
  readBeds,
  readRealEstateDraft,
  realEstateDraft,
} from "@/lib/real-estate/real-estate-draft"
import {
  addressWithoutNumber,
  bedroomsText,
  buildingPriceCents,
  emptyRealEstateDetails,
  freeFromText,
  fullAddressText,
  includesText,
  leaseText,
  PRICE_MISSING,
  PRICE_STAYS,
  priceAmountText,
  priceText,
  publishProblem,
  readPriceAmount,
  specsText,
  unitsFreeText,
  type RealEstateDetails,
} from "@/lib/real-estate/real-estate-fields"
import { cleanRealEstateDetails, cleanVideoUrl } from "@/lib/real-estate/real-estate-input"
import { enquiryDeletedOn } from "@/lib/real-estate/enquiry-fields"
import { realEstateDifferences } from "@/lib/real-estate/real-estate-lines"
import { realEstateTabOf } from "@/lib/real-estate/real-estate-sort"
import { rentalApplicationDeletedOn } from "@/lib/real-estate/rental-application-fields"
import { readRealEstateDashboardSearch, withoutUnknownRealEstateSection } from "@/lib/real-estate/real-estate-dashboard-search"

/** How a property's price, facts and address read, and what a typed box is taken as. */

const house = (overrides: Partial<RealEstateDetails> = {}): RealEstateDetails => ({
  ...emptyRealEstateDetails(),
  title: "Brick house",
  priceCents: 89_900_000,
  address: "48 Sample Ave, Toronto",
  enquiryEmail: "agent@harbour.test",
  ...overrides,
})

describe("a price", () => {
  it("is typed in dollars, with or without the sign and the commas", () => {
    expect(readPriceAmount("899000")).toBe(89_900_000)
    expect(readPriceAmount(" $899,000 ")).toBe(89_900_000)
    expect(readPriceAmount("2400.50")).toBe(240_050)
    expect(readPriceAmount("")).toBeNull()
    for (const wrong of ["0", "-5", "abc", "12.345", "1e6", "99999999999"]) {
      expect(() => readPriceAmount(wrong), wrong).toThrow("amount in dollars")
    }
    expect(priceAmountText(89_900_000)).toBe("899000")
    expect(priceAmountText(240_050)).toBe("2400.50")
    expect(priceAmountText(null)).toBe("")
  })

  it("reads as a sale, a rent, or a building's cheapest free unit", () => {
    expect(priceText({ deal: "sale", priceCents: 89_900_000 })).toBe("$899,000")
    expect(priceText({ deal: "rent", priceCents: 240_000 })).toBe("$2,400 a month")
    expect(priceText({ deal: "rent", priceCents: null })).toBe("")
    const units = [
      { rentCents: 275_000, rented: false },
      { rentCents: 210_000, rented: false },
      { rentCents: 150_000, rented: true },
    ]
    expect(priceText({ deal: "rent", priceCents: 1, units })).toBe("From $2,100 a month")
    expect(buildingPriceCents(units)).toBe(210_000)
    // With every unit rented the cheapest of them all stands in.
    expect(buildingPriceCents(units.map((unit) => ({ ...unit, rented: true })))).toBe(150_000)
    expect(buildingPriceCents([])).toBeNull()
    expect(unitsFreeText(units)).toBe("2 units free")
    expect(unitsFreeText([units[0]!])).toBe("1 unit free")
    expect(unitsFreeText([units[2]!])).toBe("Fully rented")
  })

  it("is asked for before a property goes up, and can never be taken off an active one", () => {
    expect(publishProblem(house())).toBeNull()
    expect(publishProblem(house({ priceCents: null }))).toBe(PRICE_MISSING)
    expect(publishProblem(house({ priceCents: null }), { active: true })).toBe(PRICE_STAYS)
    expect(publishProblem(house({ title: " " }))).toContain("title")
    expect(publishProblem(house({ address: "" }))).toContain("street address")
    expect(publishProblem(house({ enquiryEmail: "nobody" }))).toContain("email")
  })
})

describe("a property's facts", () => {
  it("read in words, with only what is known", () => {
    expect(specsText({ beds: 3, baths: 2.5, sizeSqft: 1450 })).toBe("3 bd · 2.5 ba · 1,450 sq ft")
    expect(specsText({ beds: 0, baths: null, sizeSqft: null })).toBe("Studio")
    expect(specsText({ beds: null, baths: null, sizeSqft: null })).toBe("")
    expect([bedroomsText(0), bedroomsText(1), bedroomsText(4), bedroomsText(null)]).toEqual(["Studio", "1 bedroom", "4 bedrooms", ""])
    expect(leaseText({ leaseMonths: 12, leaseMonthly: false })).toBe("12 months")
    expect(leaseText({ leaseMonths: 12, leaseMonthly: true })).toBe("Month to month")
    expect(leaseText({ leaseMonths: null, leaseMonthly: false })).toBe("")
    expect(includesText(["heat", "water", "internet"])).toBe("Heat, water and internet")
    expect(includesText(["parking"])).toBe("Parking")
    expect(includesText([])).toBe("")
  })

  it('say "Now" once the day a rental is free from has come', () => {
    expect(freeFromText("2099-02-01", "2099-01-31")).toBe("Feb 1, 2099")
    expect(freeFromText("2099-02-01", "2099-02-01")).toBe("Now")
    expect(freeFromText(null, "2099-02-01")).toBe("")
  })

  it("keep the unit beside the address, and lose the street number once it is gone", () => {
    expect(fullAddressText({ address: "48 Sample Ave, Toronto", unit: "3" })).toBe("48 Sample Ave, Toronto, unit 3")
    expect(fullAddressText({ address: "", unit: "3" })).toBe("")
    expect(addressWithoutNumber("48 Sample Ave, Toronto")).toBe("Sample Ave, Toronto")
    expect(addressWithoutNumber("12-48B Sample Ave")).toBe("Sample Ave")
    expect(addressWithoutNumber("Sample Ave, Toronto")).toBe("Sample Ave, Toronto")
  })

  it("lose a unit written before the number too, and leave a street's own name whole", () => {
    for (const address of [
      "Unit 3, 48 Sample Ave",
      "unit 3 - 48 Sample Ave",
      "Apt. 4B, 48 Sample Ave",
      "Suite 200-48 Sample Ave",
      "#3 48 Sample Ave",
      "Unit B, 48 Sample Ave",
      "#48 Sample Ave",
      "48, Sample Ave",
      "Unit 3, Sample Ave",
    ]) {
      expect(addressWithoutNumber(address), address).toBe("Sample Ave")
    }
    // A street whose name starts like a unit is not cut.
    for (const street of ["Flat Rock Rd, Gander", "Unity Rd, Kingston", "Ste-Catherine St W, Montreal", "Ste. Anne St"]) {
      expect(addressWithoutNumber(street)).toBe(street)
      expect(addressWithoutNumber(`12 ${street}`)).toBe(street)
    }
  })
})

describe("what is typed into the record", () => {
  it("is read box by box, and a wrong one names its box", () => {
    const draft = realEstateDraft(house({ beds: 3, baths: 2.5, sizeSqft: 1450 }))
    expect(draft).toMatchObject({ price: "899000", beds: "3", baths: "2.5", size: "1450", lease: "" })
    expect(readRealEstateDraft(draft)).toMatchObject({ problem: null, details: { priceCents: 89_900_000, baths: 2.5 } })
    expect(readRealEstateDraft({ ...draft, price: "lots" })).toMatchObject({ details: null, field: "price" })
    expect(readRealEstateDraft({ ...draft, baths: "2.3" })).toMatchObject({ details: null, field: "baths" })
    expect(readRealEstateDraft({ ...draft, size: "0" })).toMatchObject({ details: null, field: "size" })
    expect(readRealEstateDraft({ ...draft, videoUrl: "https://vimeo.com/1" })).toMatchObject({ details: null, field: "video" })
    expect(readRealEstateDraft({ ...draft, enquiryEmail: "nobody" })).toMatchObject({ details: null, field: "email" })
    // Month to month never reads the months box, whatever was left in it.
    expect(readRealEstateDraft({ ...draft, deal: "rent", leaseMonthly: true, lease: "soon" })).toMatchObject({
      details: { leaseMonths: null },
    })
    expect([readBeds("studio"), readBeds(" 0 "), readBeds("")]).toEqual([0, 0, null])
    expect([readBaths(".5"), readBaths("2"), readBaths("")]).toEqual([0.5, 2, null])
    expect(() => readBeds("three")).toThrow()
    expect(() => readBaths(".")).toThrow()
  })

  it("is saved as only the parts that changed, a pair together", () => {
    const was = house({ deal: "rent", leaseMonths: 12 })
    expect(changedRealEstateParts(was, { ...was, title: "Red house" })).toEqual({ title: "Red house" })
    // For sale or for rent and the rental answers are one group: the server judges them together.
    expect(Object.keys(changedRealEstateParts(was, { ...was, leaseMonthly: true })).sort()).toEqual(
      ["applicationsOn", "deal", "freeFrom", "furnished", "includes", "leaseMonthly", "leaseMonths", "pets"].sort()
    )
    expect(changedRealEstateParts(was, { ...was })).toEqual({})
  })

  it("is kept trimmed, with a sale's rental answers dropped", () => {
    const kept = cleanRealEstateDetails(
      house({
        title: "  Brick   house ",
        address: " 48  Sample Ave ",
        enquiryEmail: " Agent@Harbour.Test ",
        featuredImage: "javascript:alert(1)",
        gallery: ["/media/a.jpg", "/media/a.jpg", "javascript:alert(2)"],
        furnished: true,
        includes: ["heat"],
        applicationsOn: true,
      })
    )
    expect(kept).toMatchObject({
      title: "Brick house",
      address: "48 Sample Ave",
      enquiryEmail: "agent@harbour.test",
      featuredImage: "",
      furnished: null,
      includes: [],
      applicationsOn: false,
    })
    expect(kept.gallery).toEqual(["/media/a.jpg"])
    expect(() => cleanRealEstateDetails(house({ title: "  " }))).toThrow("title")
    expect(() => cleanRealEstateDetails(house({ enquiryEmail: "nobody" }))).toThrow("email")
  })

  it("takes a video from YouTube, TikTok or Instagram and nowhere else", () => {
    expect(cleanVideoUrl(" https://youtu.be/dQw4w9WgXcQ ")).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ")
    expect(cleanVideoUrl("")).toBe("")
    expect(() => cleanVideoUrl("https://vimeo.com/123")).toThrow()
    expect(() => cleanVideoUrl("javascript:alert(1)")).toThrow()
  })
})

describe("a change beside the live property", () => {
  it("lists only the lines that moved", () => {
    const live = house({ kindId: "k1", gallery: ["/media/a.jpg"] })
    const kinds = [
      { id: "k1", name: "House" },
      { id: "k2", name: "Condo" },
    ]
    expect(realEstateDifferences(live, live, kinds)).toEqual([])
    expect(realEstateDifferences(live, { ...live, priceCents: 91_000_000, kindId: "k2", beds: 0 }, kinds)).toEqual([
      { label: "Price", was: "$899,000", now: "$910,000" },
      { label: "Type", was: "House", now: "Condo" },
      { label: "Bedrooms", was: "None", now: "Studio" },
    ])
    // A building's units are compared unit by unit, as the words an admin reads.
    const unit = { name: "204", rentCents: 210_000, beds: 1, baths: 1, sizeSqft: 500, freeFrom: null, rented: false }
    const lofts = { ...live, deal: "rent" as const, units: [unit] }
    expect(realEstateDifferences(lofts, lofts, kinds)).toEqual([])
    expect(
      realEstateDifferences(lofts, { ...lofts, units: [{ ...unit, rented: true }, { ...unit, name: "305", beds: 0 }] }, kinds)
    ).toEqual([
      // The only free unit is the new one, so the building's own price follows it.
      {
        label: "Units",
        was: "204, $2,100 a month, 1 bedroom, 1 bathroom, 500 sq ft",
        now: "204, $2,100 a month, 1 bedroom, 1 bathroom, 500 sq ft, rented\n305, $2,100 a month, Studio, 1 bathroom, 500 sq ft",
      },
    ])
    // One photo swapped for another reads as the same count, so it is said.
    expect(realEstateDifferences(live, { ...live, gallery: ["/media/b.jpg"] }, kinds)).toEqual([
      { label: "Photos", was: "1 photo", now: "1 photo, changed" },
    ])
  })
})

describe("where a property's row is", () => {
  it("is the tab its status is on, with an unpaid one under Waiting", () => {
    expect((["active", "waiting", "unpaid", "ended", "draft", "refused"] as const).map(realEstateTabOf)).toEqual([
      undefined,
      "waiting",
      "waiting",
      "ended",
      "draft",
      undefined,
    ])
  })
})

describe("the day people are deleted", () => {
  it("is 90 days after the property ends for an enquiry or a viewing, and 30 for an application", () => {
    expect(enquiryDeletedOn("2027-01-04T15:00:00Z").toISOString()).toBe("2027-04-04T15:00:00.000Z")
    expect(rentalApplicationDeletedOn(new Date("2027-01-04T15:00:00Z")).toISOString()).toBe("2027-02-03T15:00:00.000Z")
  })
})

describe("the dashboard's address", () => {
  it("is read safely, with anything unknown left out", () => {
    // Messages sort by columns of their own, and a word of another list is no order.
    expect(readRealEstateDashboardSearch({ section: "enquiries", sort: "person" }).sort).toBe("person")
    expect(readRealEstateDashboardSearch({ section: "enquiries", sort: "price" }).sort).toBeUndefined()
    expect(readRealEstateDashboardSearch({ sort: "person" }).sort).toBeUndefined()
    expect(readRealEstateDashboardSearch({ section: "kinds", tab: "ended", deal: "rent", sort: "price", direction: "desc" })).toEqual({
      section: "kinds",
      tab: "ended",
      deal: "rent",
      sort: "price",
      direction: "desc",
    })
    expect(readRealEstateDashboardSearch({ section: "nope", tab: "open", deal: "lease", kind: "a b", open: "<script>" })).toEqual({})
    // The defaults are not written into the address.
    expect(readRealEstateDashboardSearch({ section: "properties", tab: "active" })).toEqual({})
    // The rows of people keep their own narrowing: a stage, one property, and the viewings that have passed.
    expect(
      readRealEstateDashboardSearch({ section: "viewings", when: "passed", property: "prop-1", stage: "viewing_booked" })
    ).toEqual({ section: "viewings", when: "passed", property: "prop-1", stage: "viewing_booked" })
    expect(readRealEstateDashboardSearch({ section: "enquiries", when: "soon", property: "a b", stage: "hired" })).toEqual({
      section: "enquiries",
    })
    expect(withoutUnknownRealEstateSection({ section: "automations", tab: "ended" })).toEqual({ tab: "ended" })
    expect(withoutUnknownRealEstateSection({ section: "overview" })).toBeNull()
  })
})
