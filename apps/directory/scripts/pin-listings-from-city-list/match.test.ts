import { describe, expect, it } from "vitest"

import { buildIndex, matchAddresses, readAddress, streetKey } from "./match.mjs"

const row = (street: string, low: number, latitude: number, longitude: number, more: object = {}) => ({ street, low, suffix: "", high: null, borough: "", latitude, longitude, ...more })
const streets = buildIndex([
  row("Trinity St", 31, 43.6505, -79.3596),
  row("East Liberty St", 171, 43.6385, -79.4215),
  row("The Queensway", 643, 43.6272, -79.4978),
  row("Wilson Ave", 288, 43.7368, -79.4352, { suffix: "A" }),
  row("College St", 100, 43.66, -79.39, { high: 110 }),
  // One name in two old boroughs.
  row("Main St", 10, 43.651, -79.36),
  row("Main St", 10, 43.75, -79.25),
])
const pinOf = (address: string) => matchAddresses(["31 Trinity St, Toronto, ON M5A 3C4", "31 Trinity St, Toronto, ON M4Z 1A1", address], streets)[2]!

describe("reading an address", () => {
  it("reads the ways people write one", () => {
    expect(streetKey("Queen's Quay West")).toBe(streetKey("Queens Quay W"))
    expect(readAddress("Liberty Market Building, 171 E Liberty St Unit No. 121, Toronto", streets)).toEqual({ street: "e liberty st", numbers: ["171"] })
    expect(readAddress("643 Queensway #2, Etobicoke", streets)?.street).toBe("queensway")
    expect(readAddress("288-A Wilson Ave, North York", streets)?.numbers[0]).toBe("288a")
    expect(readAddress("5-643 The Queensway, Etobicoke", streets)?.numbers).toEqual(["643"])
    expect(readAddress("North York, ON M3K 2C1", streets)).toBeNull()
  })
})

describe("matching an address", () => {
  it("pins a match, a number inside a range, and the borough its postcode is in", () => {
    expect(pinOf("31 Trinity St., Toronto, ON M5A 3C4").pin).toEqual({ latitude: 43.6505, longitude: -79.3596 })
    expect(pinOf("104 College St, Toronto, ON M5A 1A1").pin).toEqual({ latitude: 43.66, longitude: -79.39 })
    expect(pinOf("10 Main St, Toronto, ON M5A 1A1").pin).toEqual({ latitude: 43.651, longitude: -79.36 })
  })

  it("gives no pin rather than a guess", () => {
    expect(pinOf("33 Trinity St, Toronto, ON M5A 3C4").reason).toContain("number not on that street")
    expect(pinOf("1416 Centre St, Thornhill, ON L4J 8A1").reason).toContain("street not in")
    expect(pinOf("643 The Queensway, Toronto, ON M5A 3C4").reason).toContain("not in its postcode area")
    expect(pinOf("31 Trinity St, Thornhill, ON L4J 8A1").reason).toContain("no Toronto postcode")
  })
})
