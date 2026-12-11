import { describe, expect, it } from "vitest"

import {
  DEFAULT_LIMITS,
  fullCheckFailedWords,
  fullCheckSummary,
  gradeProxy,
  hasSellerNote,
  kindFromNetwork,
  kindMismatch,
  locationSplit,
  qualityLines,
  sellerNote,
  speedWord,
  type GradeFacts,
} from "./proxy-quality"

const at = "2026-12-09T12:00:00.000Z"

const home = { at, address: "203.0.113.5", asn: "AS7922", org: "Comcast", hostname: "c-203.comcast.net", hosting: false, mobile: false, proxy: false, country: "US", city: "Dallas" }

function facts(change: Partial<GradeFacts> = {}): GradeFacts {
  return {
    kind: "residential",
    test: { ok: true, ip: "203.0.113.5", country: "US" },
    quality: { fullAt: at, speed: { at, connectMs: 60 }, network: home, lists: { at, address: "203.0.113.5", listed: [], checked: 3 } },
    boughtCountry: "",
    fixedAddress: false,
    stickyMinutes: null,
    addresses: { changesToday: 0, heldMinutes: null },
    sharedWith: [],
    leaks: [],
    captchasThisWeek: 0,
    ...change,
  }
}

const grade = (change: Partial<GradeFacts>) => gradeProxy(facts(change), DEFAULT_LIMITS).grade

describe("a proxy's grade (Tyler, 9 Dec 2026: Middle)", () => {
  it("is Good once every check has run and none failed", () => {
    expect(grade({})).toBe("good")
  })

  it("is not Good from one passing test alone", () => {
    expect(grade({ quality: { speed: { at, connectMs: 60 } } })).toBeNull()
  })

  it("is nothing until the proxy has been tested", () => {
    expect(grade({ test: null, quality: null })).toBeNull()
  })

  it("is Bad when dead, blacklisted, blocked by Google, the wrong kind or leaking", () => {
    expect(grade({ test: { ok: false, error: "The proxy did not answer within 12 seconds." } })).toBe("bad")
    expect(grade({ quality: { ...facts().quality, lists: { at, address: "x", listed: ["Spamhaus"], checked: 3 } } })).toBe("bad")
    expect(grade({ quality: { ...facts().quality, google: { at, blocked: true, how: "sends it to a captcha" } } })).toBe("bad")
    expect(grade({ quality: { ...facts().quality, network: { ...home, hosting: true, org: "OVH SAS" } } })).toBe("bad")
    expect(grade({ leaks: ["Profile 1: a second address was offered"] })).toBe("bad")
  })

  it("is only Watch when slow or the location databases disagree", () => {
    expect(grade({ quality: { ...facts().quality, speed: { at, connectMs: 350 } } })).toBe("watch")
    expect(grade({ quality: { ...facts().quality, network: { ...home, country: "CA" } } })).toBe("watch")
  })

  it("holds the IPQualityScore score to the limits", () => {
    const ipqs = (fraudScore: number, recentAbuse = false) => ({
      ...facts().quality,
      ipqs: { at, address: "x", fraudScore, proxy: false, vpn: false, tor: false, recentAbuse, bot: false, connectionType: "Residential", country: "US", city: "" },
    })
    expect(grade({ quality: ipqs(40) })).toBe("good")
    expect(grade({ quality: ipqs(80) })).toBe("watch")
    expect(grade({ quality: ipqs(85) })).toBe("bad")
    expect(grade({ quality: ipqs(10, true) })).toBe("bad")
  })

  it("says what failed, in the reasons", () => {
    const { reasons } = gradeProxy(facts({ boughtCountry: "US", test: { ok: true, ip: "203.0.113.5", country: "CA" } }), DEFAULT_LIMITS)
    expect(reasons).toContain("Sold as US, comes out in CA.")
  })
})

describe("the kind a network points to", () => {
  it("reads a data centre as datacenter, a carrier as mobile, the rest as residential", () => {
    expect(kindFromNetwork({ hosting: true, mobile: false })).toBe("datacenter")
    expect(kindFromNetwork({ hosting: false, mobile: true })).toBe("mobile")
    expect(kindFromNetwork({ hosting: false, mobile: false })).toBe("residential")
  })

  it("calls out a residential or ISP proxy on a data centre", () => {
    expect(kindMismatch("residential", { hosting: true, mobile: false, org: "OVH SAS" })).toBe(
      "Sold as residential, but this address belongs to OVH SAS, a data centre."
    )
    expect(kindMismatch("isp", { hosting: true, mobile: false, org: "OVH SAS" })).toContain("Sold as ISP")
    expect(kindMismatch("datacenter", { hosting: true, mobile: false, org: "OVH SAS" })).toBeNull()
    expect(kindMismatch("mobile", { hosting: false, mobile: false, org: "Comcast" })).toContain("not a mobile network")
  })
})

describe("the speed verdict", () => {
  it("uses Tyler's 100ms and 300ms", () => {
    expect(speedWord(84, DEFAULT_LIMITS)).toBe("Fast")
    expect(speedWord(100, DEFAULT_LIMITS)).toBe("OK")
    expect(speedWord(300, DEFAULT_LIMITS)).toBe("Slow")
  })
})

describe("the location databases", () => {
  it("speak up only when the countries differ", () => {
    expect(locationSplit("US", { network: home })).toBeNull()
    expect(locationSplit("US", { network: { ...home, country: "CA" } })).toBe("The location databases disagree: ipinfo says US, ip-api says CA.")
  })
})

describe("the spam lists line", () => {
  it("says nothing either way when no list would answer", () => {
    const lines = qualityLines(facts({ quality: { lists: { at, address: "x", listed: [], checked: 0 } } }), DEFAULT_LIMITS)
    expect(lines.find((line) => line.id === "lists")?.verdict).toBe("noted")
  })
})

describe("the note for the seller", () => {
  it("lists each failed check with when it ran", () => {
    const { lines } = gradeProxy(facts({ quality: { ...facts().quality, speed: { at, connectMs: 400 } } }), DEFAULT_LIMITS)
    const note = sellerNote("US 1", "gate.example.test:8080", lines, new Date(at))
    expect(note).toContain("gate.example.test:8080 (US 1)")
    expect(note).toContain("- Speed: Slow, 400ms to connect.")
    expect(note).toContain("(checked Wed, 09 Dec 2026 12:00 UTC)")
  })

  it("is offered only when a check came back Bad or Watch", () => {
    expect(hasSellerNote(gradeProxy(facts(), DEFAULT_LIMITS).lines)).toBe(false)
    const slow = gradeProxy(facts({ quality: { ...facts().quality, speed: { at, connectMs: 400 } } }), DEFAULT_LIMITS)
    expect(hasSellerNote(slow.lines)).toBe(true)
  })
})

describe("Full check words (Polish/13 Parts 7 and 8)", () => {
  it("puts the reason in a sentence of its own, with one full stop", () => {
    expect(fullCheckFailedWords("US 3", "The proxy refused the username or password.")).toBe(
      "US 3's Full check failed. The proxy refused the username or password."
    )
    expect(fullCheckFailedWords("US 3", "it did not answer")).toBe("US 3's Full check failed. It did not answer.")
    expect(fullCheckFailedWords("US 3", null)).toBe("US 3's Full check failed. It did not answer.")
  })

  it("counts what several checks came out as", () => {
    expect(fullCheckSummary(["bad", "watch", "good", "bad", null])).toBe("5 checked: 2 Bad, 1 Watch")
    expect(fullCheckSummary(["good", "good"])).toBe("2 checked: all Good")
    expect(fullCheckSummary(["good", null])).toBe("2 checked")
  })
})
