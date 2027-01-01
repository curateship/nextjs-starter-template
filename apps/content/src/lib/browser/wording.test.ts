import { describe, expect, it } from "vitest"

import {
  aOrAn,
  addressWords,
  graphicsCardName,
  identityRows,
  deleteSignOutWords,
  countryJumpWarning,
  namesList,
  proxyDeleteWords,
  proxyKindWords,
  proxyTestWords,
  proxyUsersCount,
  proxyUsersText,
  signedInWords,
} from "./wording"

const NOW = new Date("2099-06-10T12:00:00.000Z")
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 60 * 60_000)

describe("what a proxy's address record says on its row", () => {
  it("has nothing to say before a test has worked", () => {
    expect(addressWords({ total: 0, changesToday: 0, currentSince: null }, NOW)).toBe("Not checked yet")
  })

  it("counts the days one address has held", () => {
    expect(addressWords({ total: 1, changesToday: 0, currentSince: hoursAgo(24 * 12 + 3) }, NOW)).toBe(
      "Same address for 12 days"
    )
    expect(addressWords({ total: 1, changesToday: 0, currentSince: hoursAgo(30) }, NOW)).toBe(
      "Same address for 1 day"
    )
  })

  it("calls out a proxy rotating more than once a day", () => {
    expect(addressWords({ total: 15, changesToday: 14, currentSince: hoursAgo(0.1) }, NOW)).toBe(
      "Address changed 14 times today"
    )
  })

  it("tells a first sighting today from a change today", () => {
    expect(addressWords({ total: 1, changesToday: 0, currentSince: hoursAgo(2) }, NOW)).toBe(
      "Same address since today"
    )
    expect(addressWords({ total: 2, changesToday: 1, currentSince: hoursAgo(2) }, NOW)).toBe(
      "Address changed once today"
    )
  })
})

describe("a proxy's last test in a few words", () => {
  it("reads untested, failed, or the country and speed", () => {
    expect(proxyTestWords(null)).toBe("Not checked yet")
    expect(proxyTestWords({ ok: false, error: "refused" })).toBe("Failed")
    expect(proxyTestWords({ ok: true, country: "US", latencyMs: 412 })).toBe("US · 412ms")
  })
})

describe("the warning before a profile changes country", () => {
  it("warns when the new proxy goes out from somewhere else", () => {
    expect(countryJumpWarning("US", "DE")).toContain("last went out from US")
    expect(countryJumpWarning("US", "DE")).toContain("goes out from DE")
  })

  it("stays quiet when either country is unknown, or they match", () => {
    expect(countryJumpWarning("", "DE")).toBeNull()
    expect(countryJumpWarning("US", "")).toBeNull()
    expect(countryJumpWarning("US", "US")).toBeNull()
  })
})

describe("names in a sentence", () => {
  it("joins two or three, and counts the rest", () => {
    expect(namesList(["Main"])).toBe("Main")
    expect(namesList(["Main", "Second"])).toBe("Main and Second")
    expect(namesList(["A", "B", "C", "D", "E"])).toBe("A, B, C and 2 more")
  })
})

describe("who is signed in inside a profile", () => {
  it("reads as the network and the name", () => {
    expect(signedInWords({ platform: "reddit", handle: "a_persona", blocked: false })).toBe("Reddit: u/a_persona")
    expect(signedInWords({ platform: "reddit", handle: "", blocked: false })).toBe("Reddit: signed out")
    expect(signedInWords({ platform: "reddit", handle: "a_persona", blocked: true })).toBe("Reddit: needs a person")
  })

  it("spells each network the way the network does", () => {
    expect(signedInWords({ platform: "linkedin", handle: "", blocked: true })).toBe("LinkedIn: needs a person")
    expect(signedInWords({ platform: "youtube", handle: "", blocked: false })).toBe("YouTube: signed out")
    expect(signedInWords({ platform: "tiktok", handle: "sam", blocked: false })).toBe("TikTok: sam")
    expect(signedInWords({ platform: "app", handle: "", blocked: false })).toBe("App: signed out")
  })
})

describe("what deleting a profile signs out", () => {
  it("names the accounts, signed in or not", () => {
    expect(deleteSignOutWords([{ platform: "reddit", handle: "a_persona" }])).toBe(
      "The Reddit account u/a_persona inside is signed out, and kept with no profile until one is picked under Runs on, in its right panel."
    )
    expect(deleteSignOutWords([{ platform: "reddit", handle: "" }])).toBe(
      "The Reddit account inside is signed out, and kept with no profile until one is picked under Runs on, in its right panel."
    )
    expect(deleteSignOutWords([])).toBeNull()
  })
})

describe("a profile's identity in words", () => {
  it("reads a graphics card the way a person names one", () => {
    expect(
      graphicsCardName("ANGLE (NVIDIA, NVIDIA GeForce GTX 980 Direct3D11 vs_5_0 ps_5_0), or similar")
    ).toBe("NVIDIA GeForce GTX 980")
    expect(graphicsCardName("Mesa Intel(R) UHD Graphics")).toBe("Mesa Intel(R) UHD Graphics")
    // A bracket inside the card's own name, read from a real launch on 6 Oct 2026.
    expect(
      graphicsCardName("ANGLE (Intel, Intel(R) HD Graphics Direct3D11 vs_5_0 ps_5_0), or similar")
    ).toBe("Intel(R) HD Graphics")
  })

  it("lists the machine, then the clock and language", () => {
    const rows = identityRows({
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:156.0) Gecko/20100101 Firefox/156.0",
      platform: "Win32",
      oscpu: "Windows NT 10.0; Win64; x64",
      hardwareConcurrency: 8,
      screen: { width: 1536, height: 960, colorDepth: 24 },
      devicePixelRatio: 1,
      gpuVendor: "Google Inc. (NVIDIA)",
      gpuRenderer: "ANGLE (NVIDIA, NVIDIA GeForce GTX 980 Direct3D11 vs_5_0 ps_5_0), or similar",
      fonts: ["Arial", "Calibri"],
      timezone: "UTC",
      languages: ["en-US", "en"],
    })
    expect(Object.fromEntries(rows.map((row) => [row.label, row.value]))).toEqual({
      "Operating system": "Windows",
      Browser: "Firefox 156",
      Screen: "1536 × 960",
      "Graphics card": "NVIDIA GeForce GTX 980",
      Fonts: "2 of the common ones",
      Clock: "UTC",
      Language: "en-US, en",
    })
  })
})

describe("a proxy's kind in a sentence (Polish/13 Part 18)", () => {
  it("keeps ISP in capitals and picks a or an by the sound", () => {
    expect(aOrAn(proxyKindWords("isp"))).toBe("an ISP")
    expect(aOrAn(proxyKindWords("residential"))).toBe("a residential")
    expect(aOrAn("US")).toBe("a US")
    expect(aOrAn("FR")).toBe("an FR")
  })
})

describe("who uses a proxy", () => {
  const named = (...names: string[]) => names.map((name) => ({ name }))

  it("names one, counts more, and tells phones from profiles", () => {
    expect(proxyUsersText({ usedBy: [], usedByPhones: named("Pixel 7") })).toBe("Pixel 7")
    expect(proxyUsersText({ usedBy: named("Main", "Warm"), usedByPhones: named("Pixel 7") })).toBe("2 profiles and 1 phone")
    expect(proxyUsersCount({ usedBy: named("Main"), usedByPhones: [] })).toBe("1 profile")
    expect(proxyUsersCount({ usedBy: [], usedByPhones: [] })).toBe("")
  })

  it("says in the Delete window that a phone's jobs are refused, and says nothing changes only when nobody uses it", () => {
    expect(proxyDeleteWords([], ["Pixel 7"], false)).toBe(
      "The phone Pixel 7 goes out through it, and its jobs are refused until it is given another proxy."
    )
    expect(proxyDeleteWords(["Main"], ["Pixel 7", "Pixel 8"], true)).toContain("The phones Pixel 7 and Pixel 8 go out through them")
    expect(proxyDeleteWords([], [], false)).toBe("No browser profile or phone uses it, so nothing else changes.")
  })
})
