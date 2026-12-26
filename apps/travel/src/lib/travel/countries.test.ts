import { describe, expect, it } from "vitest"

import { COUNTRY_CODES, countryCodeOf, countryName, flagAndName, flagOf, isCountryCode } from "@/lib/travel/countries"

describe("countryCodeOf", () => {
  it.each([
    ["USA", "US"],
    ["U.S.A.", "US"],
    ["United States", "US"],
    ["UK", "GB"],
    ["England", "GB"],
    ["Scotland", "GB"],
    ["Wales", "GB"],
    ["Turkey", "TR"],
    ["Türkiye", "TR"],
    ["Czech Republic", "CZ"],
    ["Czechia", "CZ"],
    ["Holland", "NL"],
    ["The Netherlands", "NL"],
    ["Hong Kong", "HK"],
    ["Macau", "MO"],
    ["Macao", "MO"],
    ["Korea", "KR"],
    ["South Korea", "KR"],
    ["Trinidad and Tobago", "TT"],
    ["Saint Lucia", "LC"],
    ["Kosovo", "XK"],
  ])("reads %s", (name, code) => {
    expect(countryCodeOf(name)).toBe(code)
  })

  it.each([
    ["日本", "JP"],
    ["대한민국", "KR"],
    ["中国", "CN"],
    ["Deutschland", "DE"],
    ["España", "ES"],
    ["Italia", "IT"],
    ["ประเทศไทย", "TH"],
    ["Việt Nam", "VN"],
    ["Ελλάδα", "GR"],
  ])("reads %s, as Google writes it there", (name, code) => {
    expect(countryCodeOf(name)).toBe(code)
  })

  it("ignores capitals, accents and spaces", () => {
    expect(countryCodeOf("  jApAn ")).toBe("JP")
    expect(countryCodeOf("espana")).toBe("ES")
    expect(countryCodeOf("cote d'ivoire")).toBe("CI")
  })

  it("says null for a town, a state's letters, or nothing", () => {
    for (const name of ["Tokyo", "Florida", "CA", "Paris and London", "", null, undefined]) expect(countryCodeOf(name)).toBeNull()
  })

  it("finds every country by the name it is shown with", () => {
    expect(COUNTRY_CODES.filter((code) => countryCodeOf(countryName(code)) !== code)).toEqual([])
  })
})

describe("a country's name and flag", () => {
  it("writes both", () => {
    expect(flagOf("JP")).toBe("🇯🇵")
    expect(flagAndName("JP")).toBe("🇯🇵 Japan")
    expect(countryName("HK")).toBe("Hong Kong")
  })

  it("knows its own codes only", () => {
    expect(isCountryCode("JP")).toBe(true)
    expect(isCountryCode("ZZ")).toBe(false)
    expect(isCountryCode("jp")).toBe(false)
  })
})
