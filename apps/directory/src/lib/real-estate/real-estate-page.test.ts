import { describe, expect, it } from "vitest"

import { leftOutOfAlert } from "@/lib/real-estate/real-estate-alerts"
import { priceMarkerIcon, realEstateMapCapNotice } from "@/lib/real-estate/real-estate-map"
import { shortPriceText, shownAddressText } from "@/lib/real-estate/real-estate-fields"
import {
  readRealEstatePageSearch,
  readTypedDollars,
  realEstateFilterCount,
  realEstateListHref,
  searchForTab,
  withoutPanelFilters,
} from "@/lib/real-estate/real-estate-page"

/** The Real estate page's address, which holds every filter (task real-estate/01, Parts 15 to 19). */

describe("a price typed into the filter", () => {
  it("is read as the person meant it", () => {
    const read = (typed: string) => readTypedDollars(typed)
    expect([read("2400"), read("$2,400"), read(" 2 400 "), read("2400.50"), read("2400.")]).toEqual([2400, 2400, 2400, 2400, 2400])
    expect([read("900k"), read("$900K"), read("1.2m"), read("1.15M"), read(".5m"), read("2.5k")]).toEqual([
      900_000, 900_000, 1_200_000, 1_150_000, 500_000, 2_500,
    ])
    for (const wrong of ["", "lots", "k", "1.2.3", "-5", "0", "0.40", "2400 a month", "9999999m"]) expect(read(wrong), wrong).toBeNull()
  })
})

describe("Email me new ones", () => {
  it("says which filters in view it can't use", () => {
    expect(leftOutOfAlert({ tab: "rent", kind: "condo", area: "leslieville", min: 1500, beds: 2, sort: "price_low" })).toEqual([])
    expect(leftOutOfAlert({ q: "shaw", near: "43.6,-79.4", baths: 2, pets: "yes" })).toEqual([
      "the search words",
      "the distance",
      "Bathrooms",
      "Pets allowed",
    ])
  })
})

describe("the Real estate page's address", () => {
  it("keeps what it understands and drops the rest", () => {
    expect(
      readRealEstatePageSearch({
        tab: "rent",
        page: "2",
        q: "shaw",
        min: "1500",
        max: 2500,
        beds: "2",
        baths: 1,
        kind: "0b1c2d3e-aaaa-bbbb-cccc-000000000001",
        area: "leslieville",
        free: "2099-02-01",
        furnished: "yes",
        pets: "yes",
        sort: "price_low",
        view: "map",
        by: "harbour-realty",
      })
    ).toEqual({
      tab: "rent",
      page: 2,
      q: "shaw",
      min: 1500,
      max: 2500,
      beds: 2,
      baths: 1,
      kind: "0b1c2d3e-aaaa-bbbb-cccc-000000000001",
      area: "leslieville",
      free: "2099-02-01",
      furnished: "yes",
      pets: "yes",
      sort: "price_low",
      view: "map",
      by: "harbour-realty",
    })
    expect(
      readRealEstatePageSearch({
        tab: "lease",
        min: "-5",
        max: "lots",
        beds: 9,
        baths: 0.5,
        kind: "'; drop table",
        area: "Not A Slug",
        sort: "cheapest",
        view: "satellite",
        radius: 5,
      })
    ).toEqual({})
  })

  it("reads a range typed backwards the right way round, and a studio as 0", () => {
    expect(readRealEstatePageSearch({ min: 900_000, max: 400_000, beds: 0 })).toEqual({ min: 400_000, max: 900_000, beds: 0 })
  })

  it("keeps a rental's own answers off the For sale tab", () => {
    expect(readRealEstatePageSearch({ free: "2099-02-01", furnished: "yes", pets: "yes" })).toEqual({})
  })

  it("orders by Nearest only once there is somewhere to measure from", () => {
    expect(readRealEstatePageSearch({ sort: "distance" })).toEqual({})
    expect(readRealEstatePageSearch({ sort: "distance", near: "43.65,-79.42", place: "Queen West" })).toMatchObject({
      sort: "distance",
      near: "43.65,-79.42",
      radius: expect.any(Number),
      place: "Queen West",
    })
    // Newest is where the page starts, so it is never written.
    expect(readRealEstatePageSearch({ sort: "newest" })).toEqual({})
  })

  it("never carries a price, or a rental's answers, across the two tabs", () => {
    const rent = { tab: "rent", max: 2500, free: "2099-02-01", furnished: "yes", pets: "yes", beds: 2, sort: "price_low", page: 3 } as const
    expect(searchForTab(rent, "sale")).toEqual({ beds: 2, sort: "price_low" })
    expect(searchForTab({ min: 400_000, beds: 2, area: "leslieville" }, "rent")).toEqual({ tab: "rent", beds: 2, area: "leslieville" })
  })

  it("counts the filters that are on, and takes only those off", () => {
    const search = { tab: "rent", q: "shaw", min: 1500, max: 2500, beds: 2, pets: "yes", filter: "a.b,c.d:x", sort: "price_low" } as const
    expect(realEstateFilterCount(search)).toBe(5)
    expect(withoutPanelFilters(search)).toEqual({ tab: "rent", q: "shaw", sort: "price_low" })
  })

  it("writes the same address for the same filters, with page 1 left off", () => {
    expect(realEstateListHref({ sort: "price_low", beds: 2, tab: "rent", page: 1 })).toBe("/real-estate?tab=rent&beds=2&sort=price_low")
    expect(realEstateListHref({ page: 2 }, "/real-estate/neighbourhood/leslieville")).toBe("/real-estate/neighbourhood/leslieville?page=2")
    expect(realEstateListHref({})).toBe("/real-estate")
  })
})

describe("what a visitor is shown", () => {
  it("is the street with no number and no unit when the address is hidden", () => {
    const property = { address: "48 Sample Ave, Toronto, ON M6J 1G3", unit: "3" }
    expect(shownAddressText({ ...property, hideAddress: false })).toBe("48 Sample Ave, Toronto, ON M6J 1G3, unit 3")
    expect(shownAddressText({ ...property, hideAddress: true })).toBe("Sample Ave, Toronto, ON M6J 1G3")
  })

  it("is a short price on a map marker", () => {
    expect(shortPriceText(89_900_000)).toBe("$899K")
    expect(shortPriceText(150_000_000)).toBe("$1.5M")
    expect(shortPriceText(240_000)).toBe("$2,400")
    // The marker is a picture, so its words cannot break out of it.
    expect(decodeURIComponent(priceMarkerIcon(`"><script>`))).not.toContain("<script>")
  })

  it("says when the map holds fewer than match", () => {
    expect(realEstateMapCapNotice(100, 140)).toMatch(/100 of 140/)
    expect(realEstateMapCapNotice(12, 12)).toBeNull()
  })
})
