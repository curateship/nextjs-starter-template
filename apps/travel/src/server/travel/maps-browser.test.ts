import { beforeEach, describe, expect, it, vi } from "vitest"

import { inEnglishWithCountry, isGoogle, largerPhoto, readVenue, searchAddress } from "@/server/travel/maps-browser"

/** A stand-in for the hidden page: Google's cookie question first, then the venue, once `lets` is true. */
const fake = vi.hoisted(() => ({ at: "", lets: true, opened: [] as string[] }))
const CONSENT = "https://consent.google.com/m?continue="

vi.mock("playwright-core", () => {
  const heading = () => (fake.at.startsWith(CONSENT) ? "Bevor Sie zu Google weitergehen" : "Louvre Museum")
  const found = {
    or: () => found,
    first: () => found,
    filter: () => found,
    click: async () => void (fake.lets && (fake.at = fake.at.slice(CONSENT.length))),
    waitFor: async () => undefined,
    innerText: async () => heading(),
  }
  const page = {
    route: async () => undefined,
    goto: async (address: string) => {
      fake.opened.push(address)
      fake.at = CONSENT + address
    },
    url: () => fake.at,
    locator: () => found,
    getByRole: () => found,
    waitForURL: async () => {
      if (fake.at.startsWith(CONSENT)) throw new Error("Timeout")
    },
    evaluate: async () => ({ name: heading(), category: "Museum", address: null, phone: null, website: null, photoUrl: null }),
  }
  return { chromium: { launch: async () => ({ newContext: async () => ({ newPage: async () => page, close: async () => undefined }), close: async () => undefined }) } }
})

describe("Google's cookie question", () => {
  const link = new URL("https://www.google.com/maps/place/Louvre+Museum/@48.86,2.33,17z")
  const fallback = { name: "Louvre Museum", lat: 48.86, lng: 2.33 }

  beforeEach(() => {
    fake.at = ""
    fake.opened = []
  })

  it("is turned down, and the venue behind it is read", async () => {
    fake.lets = true
    expect(await readVenue(link, fallback)).toMatchObject({ name: "Louvre Museum", category: "Museum" })
  })

  it("is never read as the place when it won't go away", async () => {
    fake.lets = false
    expect(await readVenue(link, fallback)).toBeNull()
  })

  it("every page is asked for in English, with the country in its address", async () => {
    fake.lets = true
    await readVenue(link, fallback)
    expect(fake.opened).toEqual([`${link}?hl=en&gl=li`])
    expect(inEnglishWithCountry("https://www.google.com/maps?q=tea&hl=de")).toBe("https://www.google.com/maps?q=tea&hl=en&gl=li")
  })
})

describe("reading a venue in the hidden browser", () => {
  it("opens only Google's own addresses", () => {
    for (const ok of ["https://www.google.com/maps", "https://www.google.co.jp/", "https://google.com.au/", "https://lh3.googleusercontent.com/p/x", "https://maps.gstatic.com/a"]) {
      expect(isGoogle(new URL(ok))).toBe(true)
    }
    for (const bad of ["https://google.evil.io/", "https://notgoogle.com/", "http://www.google.com/", "https://www.google.com.evil.net/", "https://127.0.0.1/"]) {
      expect(isGoogle(new URL(bad))).toBe(false)
    }
  })

  it("asks Google for the photo at card size", () => {
    expect(largerPhoto("https://lh3.googleusercontent.com/grass-cs/ABC=w408-h306-k-no")).toBe(
      "https://lh3.googleusercontent.com/grass-cs/ABC=w1200-h900-k-no"
    )
    expect(largerPhoto("https://lh3.googleusercontent.com/p/ABC")).toBe("https://lh3.googleusercontent.com/p/ABC")
  })

  it("searches a venue at its pin when the link holds no place", () => {
    expect(searchAddress("Ichiran Shibuya", 35.661, 139.7012)).toBe(
      "https://www.google.com/maps/search/Ichiran%20Shibuya/@35.661,139.7012,17z"
    )
    expect(searchAddress("Park Hyatt Tokyo", null, null)).toBe("https://www.google.com/maps/search/Park%20Hyatt%20Tokyo")
  })
})
