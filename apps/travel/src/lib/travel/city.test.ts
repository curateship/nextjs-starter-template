import { describe, expect, it } from "vitest"

import {
  cityAt,
  cityFields,
  cityFromParts,
  cityInWords,
  cityOf,
  cityTyped,
  NO_CITY,
  sameCity,
  whereFromAddress,
  whereIs,
  type AddressPart,
} from "@/lib/travel/city"

describe("reading a country from an address", () => {
  it("takes the country from the end and the city before it, without its postcode", () => {
    expect(whereFromAddress("Hanedakuko, Ota City, Tokyo 144-0041, Japan")).toEqual({ country: "Japan", city: "Tokyo" })
    expect(whereFromAddress("Rua Augusta, Lisbon, Portugal")).toEqual({ country: "Portugal", city: "Lisbon" })
    expect(whereFromAddress("Okutan")).toBeNull()
    expect(whereFromAddress(null)).toBeNull()
    // Google leaves the country off for a reader in it.
    for (const local of ["290 Bremner Blvd, Toronto, ON M5V 3L9", "20 W 34th St., New York, NY 10001", "Pariser Platz, 10117 Berlin"]) {
      expect(whereFromAddress(local)).toBeNull()
    }
    // No country at the end: its street is no city.
    expect(cityAt("6121 Mayfield Rd Unit 22, Brampton ON")).toBeNull()
    expect(whereFromAddress("Rue de Rivoli, 75001 Paris, France")).toEqual({ country: "France", city: "Paris" })
  })

  it.each([
    ["Japan, 〒151-0053 Tokyo, Shibuya, Yoyogi, 2 Chome−14−3 北斗第一ビル １F", "Japan", "Tokyo"],
    ["1 Kinkakujicho, Kita Ward, Kyoto, 603-8361, Japan", "Japan", "Kyoto"],
    ["290 Bremner Blvd, Toronto, ON M5V 3L9, Canada", "Canada", "Toronto"],
    ["20 W 34th St., New York, NY 10001, United States", "United States", "New York"],
    ["Boston, MA, USA", "USA", "Boston"],
    ["Westminster, London SW1A 1AA, United Kingdom", "United Kingdom", "London"],
    ["Bennelong Point, Sydney NSW 2000, Australia", "Australia", "Sydney"],
    ["Piazza del Colosseo, 1, 00184 Roma RM, Italy", "Italy", "Roma"],
    ["Museumstraat 1, 1071 XX Amsterdam, Netherlands", "Netherlands", "Amsterdam"],
    ["Copacabana, Rio de Janeiro - RJ, 22021-001, Brazil", "Brazil", "Rio de Janeiro"],
    ["10 Bayfront Ave, Singapore 018956", "Singapore", "Singapore"],
    ["10 Downing St, SW1A 2AA, UK", "UK", null],
  ])("reads the country and the town out of %s", (address, country, city) => {
    expect(whereFromAddress(address)).toEqual({ country, city })
  })
})

describe("the city a place is in (Travel features 11, part 2)", () => {
  it.each([
    ["2-14-3 Yoyogi, Shibuya City, Tokyo 151-0053, Japan", "Tokyo", "JP"],
    ["1-1-83 Shimorenjaku, Mitaka, Tokyo 181-0013, Japan", "Tokyo", "JP"],
    ["2301 Sannai, Nikko, Tochigi 321-1431, Japan", "Nikko", "JP"],
    ["Japan, 〒321-1431 Tochigi, Nikko, Sannai, 2301", "Nikko", "JP"],
    ["Japan, 〒605-0862 Kyoto, Higashiyama Ward, Kiyomizu, 1-chome", "Kyoto", "JP"],
    ["68 Fukakusa Yabunouchicho, Fushimi Ward, Kyoto, 612-0882, Japan", "Kyoto", "JP"],
    ["1-2 Minatomirai, Nishi Ward, Yokohama, Kanagawa 220-0012, Japan", "Yokohama", "JP"],
    ["Yumoto, Hakone, Ashigarashimo District, Kanagawa 250-0311, Japan", "Hakone", "JP"],
    ["Rue de Rivoli, 75001 Paris, France", "Paris", "FR"],
    ["Westminster, London SW1A 1AA, UK", "London", "GB"],
    ["200 Eastern Pkwy, Brooklyn, NY 11238, USA", "New York", "US"],
    ["Bennelong Point, Sydney NSW 2000, Australia", "Sydney", "AU"],
    ["10 Bayfront Ave, Singapore 018956", "Singapore", "SG"],
  ])("reads the city of %s", (address, name, country) => {
    expect(cityAt(address)).toEqual({ name, country })
  })

  const part = (type: string, longText: string, shortText = longText): AddressPart => ({ longText, shortText, types: [type, "political"] })
  it("takes Google's own split by the same rules", () => {
    const japan = part("country", "Japan", "JP")
    expect(cityFromParts([part("locality", "Shibuya City"), part("administrative_area_level_1", "Tokyo"), japan])).toEqual({ name: "Tokyo", country: "JP" })
    expect(cityFromParts([part("locality", "Nikko"), part("administrative_area_level_1", "Tochigi"), japan])).toEqual({ name: "Nikko", country: "JP" })
    expect(cityFromParts([part("sublocality_level_1", "Brooklyn"), part("country", "United States", "US")])).toEqual({ name: "New York", country: "US" })
    expect(cityFromParts([part("locality", "Westminster"), part("postal_town", "London"), part("country", "United Kingdom", "GB")])).toEqual({ name: "London", country: "GB" })
    expect(cityFromParts([part("country", "Singapore", "SG")])).toEqual({ name: "Singapore", country: "SG" })
    expect(cityFromParts(undefined)).toBeNull()
  })

  it("reads the address again once it changes, and never over a city typed by hand", () => {
    const kyoto = { address: "Nanzen-ji, Kyoto 606-8435, Japan" }
    const nikko = { address: "2301 Sannai, Nikko, Tochigi 321-1431, Japan" }
    const read = cityFields(kyoto)
    expect(read).toEqual({ city: "Kyoto", cityCountry: "JP", cityFor: kyoto.address, cityByHand: false })
    expect(cityOf({ ...read, place: kyoto })?.name).toBe("Kyoto")
    expect(cityOf({ ...read, place: nikko })?.name).toBe("Nikko")
    expect(cityOf({ ...NO_CITY, place: kyoto })?.name).toBe("Kyoto")
    const typed = cityTyped("Uji", kyoto)
    expect(cityOf({ ...typed, place: nikko })).toEqual({ name: "Uji", country: "JP" })
    expect(cityTyped("", kyoto)).toEqual(read)
    expect(cityTyped("Osaka, Japan", null)).toMatchObject({ city: "Osaka", cityCountry: "JP", cityByHand: true })
    expect(whereIs({ ...cityTyped("Osaka, Japan", null), place: null })).toEqual({ code: "JP", name: "Japan", city: "Osaka" })
  })

  it("takes two spellings for one city, unless their countries differ", () => {
    expect(sameCity({ name: "Kyōto", country: "JP" }, { name: "kyoto", country: null })).toBe(true)
    expect(sameCity({ name: "New York City", country: "US" }, { name: "New York", country: "US" })).toBe(true)
    expect(sameCity({ name: "London", country: "GB" }, { name: "London", country: "CA" })).toBe(false)
    expect(sameCity({ name: "Kyoto", country: "JP" }, { name: "Tokyo", country: "JP" })).toBe(false)
  })

  it.each([
    ["Tokyo, Japan", "JP", { name: "Tokyo", country: "JP" }],
    ["Austin, TX", "US", { name: "Austin", country: "US" }],
    ["Austin, Texas, USA", "US", { name: "Austin", country: "US" }],
    ["Atlanta, Georgia", "US", { name: "Atlanta", country: "US" }],
    ["Kyoto", "JP", { name: "Kyoto", country: "JP" }],
    ["Singapore", "SG", { name: "Singapore", country: "SG" }],
    ["Japan", "JP", null],
    ["Tokyo, Kyoto and Osaka", "JP", null],
    ["Tokyo and Kyoto, Japan", "JP", null],
    ["", null, null],
  ])("reads a destination of %s", (words, country, city) => {
    expect(cityInWords(words, country)).toEqual(city)
  })
})
