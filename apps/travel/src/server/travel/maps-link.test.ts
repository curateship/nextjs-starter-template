import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { alreadyOnTripMessage, TRAVEL_ERRORS } from "@/lib/travel/errors"
import { findMapsLinks, isMapsLink } from "@/lib/travel/maps-links"
import { uuid } from "@/server/auth/security"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { readVenue } from "@/server/travel/maps-browser"
import {
  builtinOf,
  builtinOfCategory,
  addActivityFromMapsLink,
  fillFromMapsLink,
  linkPicture,
  readLinkClues,
} from "@/server/travel/maps-link"
import { listSavedPlaces } from "@/server/travel/saved-places"
import { travelSavedPlaces } from "@/server/travel/schema"
import { createActivity, createTrip, loadTripPage } from "@/server/travel/trips"
import { listTypes } from "@/server/travel/types"

// The hidden browser never opens in a test; each test says what it would have read.
vi.mock("@/server/travel/maps-browser", () => ({ readVenue: vi.fn(async () => null) }))

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let ben: CustomShellUser

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database)
  ben = await insertUser(database)
  vi.stubEnv("GOOGLE_MAPS_API_KEY", "test-key")
})

afterEach(async () => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  await client.close()
})

const LONG =
  "https://www.google.com/maps/place/Senso-ji/@35.7147651,139.7966553,17z/data=!3m1!4b1!4m6!3m5!1s0x60188ec1!8m2!3d35.7147651!4d139.7966553"

describe("reading a Google Maps link", () => {
  it("knows Google's addresses from anything else", () => {
    expect(isMapsLink(LONG)).toBe(true)
    expect(isMapsLink("https://maps.app.goo.gl/AbC123")).toBe(true)
    expect(isMapsLink("https://www.google.co.jp/maps/place/Kyoto")).toBe(true)
    expect(isMapsLink("https://evil.example/maps/place/x")).toBe(false)
    expect(isMapsLink("http://maps.app.goo.gl/AbC123")).toBe(false)
    expect(isMapsLink("https://www.google.com/search?q=senso-ji")).toBe(false)
    expect(isMapsLink("https://google.com.evil.example/maps")).toBe(false)
  })

  it("reads the name and the pin's position", () => {
    expect(readLinkClues(new URL(LONG))).toEqual({ name: "Senso-ji", lat: 35.7147651, lng: 139.7966553, placeId: null })
    expect(readLinkClues(new URL("https://www.google.com/maps/search/?api=1&query=Fuunji&query_place_id=ChIJabc"))).toMatchObject({
      name: "Fuunji",
      placeId: "ChIJabc",
    })
  })

  it("turns Google's kinds of place into the built-in types", () => {
    expect(builtinOf(["buddhist_temple", "tourist_attraction"])).toBe("sight")
    expect(builtinOf(["ramen_restaurant"])).toBe("food")
    expect(builtinOf(["lodging"])).toBe("hotel")
    expect(builtinOf(["airport"])).toBe("flight")
    expect(builtinOf(["bank"])).toBe("other")
    // Google's main kind comes first, so a restaurant that also pours coffee stays one (Travel features 11, part 4).
    expect(builtinOf(["coffee_shop", "cafe", "food_store", "food"])).toBe("cafe")
    expect(builtinOf(["ramen_restaurant", "restaurant", "cafe", "food"])).toBe("food")
    expect(builtinOf(["bakery", "cafe", "food"])).toBe("food")
    expect(builtinOf(["food", "point_of_interest"])).toBe("food")
  })
})

describe("the picture a link carries, with no key", () => {
  const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0])
  function stubPage(html: string, asked: string[] = []) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input)
        asked.push(url)
        if (url.startsWith("https://www.google.com/maps")) return new Response(html, { headers: { "content-type": "text/html" } })
        return new Response(JPEG, { headers: { "content-type": "image/jpeg" } })
      })
    )
    return asked
  }

  it("takes a place photo from the page when there is one", async () => {
    const asked = stubPage('<script>["https://lh5.googleusercontent.com/p/AF1QipAbc-123"]</script>')
    expect(await linkPicture(new URL(LONG))).toEqual({ mimeType: "image/jpeg", data: JPEG })
    expect(asked[1]).toBe("https://lh5.googleusercontent.com/p/AF1QipAbc-123=w1200-h800-k-no")
  })

  it("falls back to the map snapshot in the link's preview", async () => {
    const asked = stubPage(
      '<meta content="https://maps.google.com/maps/api/staticmap?center=35.7%2C139.8&amp;zoom=17&amp;size=900x900" property="og:image">'
    )
    expect(await linkPicture(new URL(LONG))).toEqual({ mimeType: "image/jpeg", data: JPEG, isMap: true })
    expect(asked[1]).toBe("https://maps.google.com/maps/api/staticmap?center=35.7%2C139.8&zoom=17&size=900x900")
  })

  it("never downloads a preview from anywhere but Google", async () => {
    const asked = stubPage('<meta content="https://evil.example/x.jpg" property="og:image">')
    expect(await linkPicture(new URL(LONG))).toBeNull()
    expect(asked).toHaveLength(1)
  })
})

describe("filling an activity from a link", () => {
  it("with no key, fills from the venue the hidden browser read", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "")
    vi.mocked(readVenue).mockResolvedValueOnce({
      name: "Fuunji Shinjuku",
      category: "Ramen restaurant",
      address: "2 Chome-14-3 Yoyogi, Shibuya, Tokyo",
      phone: "+81 3-6413-8480",
      website: "https://www.fu-unji.com/?utm_source=gbp?utm_medium=organic",
      photoUrl: "https://lh3.googleusercontent.com/grass-cs/ABC=w1200-h900-k-no",
    })
    const asked: string[] = []
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        asked.push(String(input))
        return new Response(new Uint8Array([0xff, 0xd8, 0xff]), { headers: { "content-type": "image/jpeg" } })
      })
    )
    const { id: tripId } = await createTrip(anna.id, { name: "Tokyo", days: 3, currency: "JPY", startDate: null }, database)
    const { id } = await createActivity(anna.id, { tripId, day: 1, title: "New place" }, database)
    const link = "https://www.google.com/maps/place/Fuunji/@35.6866,139.6983,17z"
    expect(await fillFromMapsLink(anna.id, { activityId: id, link }, database)).toMatchObject({
      title: "Fuunji Shinjuku",
      // This test's server has nowhere to keep a picture.
      missing: ["opening hours", "photo"],
    })
    const activity = (await loadTripPage(anna.id, tripId, database)).activities[0]
    const food = (await listTypes(anna.id, database)).find((type) => type.builtin === "food")!
    expect(activity.typeId).toBe(food.id)
    expect(activity.place?.address).toBe("2 Chome-14-3 Yoyogi, Shibuya, Tokyo")
    expect(activity.phone).toBe("+81 3-6413-8480")
    expect(activity.website).toBe("https://www.fu-unji.com/")
    // The venue's photo is downloaded from Google's picture host (storage isn't set up in tests, so it isn't kept).
    expect(asked).toContain("https://lh3.googleusercontent.com/grass-cs/ABC=w1200-h900-k-no")
  })

  it("reads Google's categories as the built-in types", () => {
    expect(builtinOfCategory("Ramen restaurant")).toBe("food")
    expect(builtinOfCategory("Buddhist temple")).toBe("sight")
    expect(builtinOfCategory("Hotel")).toBe("hotel")
    expect(builtinOfCategory("Train station")).toBe("transport")
    expect(builtinOfCategory("International airport")).toBe("flight")
    expect(builtinOfCategory("Bank")).toBe("other")
    expect(builtinOfCategory("Coffee shop")).toBe("cafe")
    expect(builtinOfCategory("Café")).toBe("cafe")
    expect(builtinOfCategory("Cafe restaurant")).toBe("food")
    expect(builtinOfCategory("Cafeteria")).toBe("food")
  })

  it("fills name, type, place, hours, website and phone; no storage means no picture", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input)
        if (url.endsWith(":searchText")) return Response.json({ places: [{ id: "ChIJsensoji" }] })
        if (url.includes("/photos/")) return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } })
        return Response.json({
          id: "ChIJsensoji",
          displayName: { text: "Senso-ji" },
          formattedAddress: "2-3-1 Asakusa, Taito City, Tokyo",
          location: { latitude: 35.7148, longitude: 139.7967 },
          regularOpeningHours: { periods: [{ open: { day: 1, hour: 6, minute: 0 }, close: { day: 1, hour: 17, minute: 0 } }] },
          websiteUri: "https://www.senso-ji.jp/",
          internationalPhoneNumber: "+81 3-3842-0181",
          primaryType: "buddhist_temple",
          photos: [{ name: "places/ChIJsensoji/photos/abc" }],
          rating: 4.5,
          userRatingCount: 98765,
          priceLevel: "PRICE_LEVEL_FREE",
        })
      })
    )
    const { id: tripId } = await createTrip(anna.id, { name: "Tokyo", days: 3, currency: "JPY", startDate: null }, database)
    const { id } = await createActivity(anna.id, { tripId, day: 1, title: "New place" }, database)
    const result = await fillFromMapsLink(anna.id, { activityId: id, link: LONG }, database)
    expect(result).toEqual({ title: "Senso-ji", photo: false, missing: [], inPlaces: null })
    const activity = (await loadTripPage(anna.id, tripId, database)).activities[0]
    const sight = (await listTypes(anna.id, database)).find((type) => type.builtin === "sight")!
    expect(activity.title).toBe("Senso-ji")
    expect(activity.typeId).toBe(sight.id)
    expect(activity.place).toMatchObject({ address: "2-3-1 Asakusa, Taito City, Tokyo", placeId: "ChIJsensoji" })
    // More Travel features part 1: Google's stars, reviews and price come with the place.
    expect(activity.place).toMatchObject({ rating: 4.5, ratingCount: 98765, priceLevel: 0, kinds: ["buddhist_temple"] })
    expect(activity.openingHours?.[1]).toEqual([{ open: "06:00", close: "17:00" }])
    expect(activity.website).toBe("https://www.senso-ji.jp/")
    expect(activity.phone).toBe("+81 3-3842-0181")
  })

  it("refuses a link that isn't Google Maps or someone else's activity", async () => {
    const { id: tripId } = await createTrip(anna.id, { name: "Tokyo", days: 3, currency: "JPY", startDate: null }, database)
    const { id } = await createActivity(anna.id, { tripId, day: 1, title: "x" }, database)
    await expect(fillFromMapsLink(anna.id, { activityId: id, link: "https://evil.example/maps" }, database)).rejects.toThrow(
      TRAVEL_ERRORS.notMapsLink
    )
    await expect(fillFromMapsLink(ben.id, { activityId: id, link: LONG }, database)).rejects.toThrow(
      TRAVEL_ERRORS.activityNotFound
    )
  })

  it("with no key, fills the name, address and pin the link itself carries", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "")
    // The page has no picture and Wikipedia has no article, so nothing is downloaded or saved.
    const fetched = vi.fn(async (input: string | URL) =>
      String(input).includes("wikipedia.org") ? Response.json({}) : new Response("<html></html>", { headers: { "content-type": "text/html" } })
    )
    vi.stubGlobal("fetch", fetched)
    const { id: tripId } = await createTrip(anna.id, { name: "Tokyo", days: 3, currency: "JPY", startDate: null }, database)
    const { id } = await createActivity(anna.id, { tripId, day: 1, title: "New place" }, database)
    const link =
      "https://www.google.com/maps/place/Fuunji,+2-14-3+Yoyogi,+Shibuya+City/@35.6866,139.6983,17z/data=!3d35.6866!4d139.6983"
    expect(await fillFromMapsLink(anna.id, { activityId: id, link }, database)).toEqual({
      title: "Fuunji",
      photo: false,
      inPlaces: null,
      missing: ["opening hours", "website", "phone", "photo"],
    })
    const activity = (await loadTripPage(anna.id, tripId, database)).activities[0]
    expect(activity.title).toBe("Fuunji")
    expect(activity.place).toEqual({ name: "Fuunji", address: "2-14-3 Yoyogi, Shibuya City", lat: 35.6866, lng: 139.6983, placeId: null })
    expect(fetched.mock.calls.every(([url]) => /google\.com\/maps|wikipedia\.org/.test(String(url)))).toBe(true)
  })

  it("follows a short link through Google's cookie question to the place", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "")
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input)
        if (url.startsWith("https://maps.app.goo.gl/")) {
          return new Response(null, {
            status: 302,
            headers: { location: `https://consent.google.com/m?continue=${encodeURIComponent(LONG)}` },
          })
        }
        if (url.startsWith("https://www.google.com/maps")) return new Response("<html></html>")
        throw new Error(`unexpected ${url}`)
      })
    )
    const { id: tripId } = await createTrip(anna.id, { name: "Tokyo", days: 3, currency: "JPY", startDate: null }, database)
    const { id } = await createActivity(anna.id, { tripId, day: 1, title: "New place" }, database)
    expect((await fillFromMapsLink(anna.id, { activityId: id, link: "https://maps.app.goo.gl/AbC123" }, database)).title).toBe("Senso-ji")
  })
})

describe("pasting several Maps links (Travel features part 6)", () => {
  it("picks every Maps link out of pasted text once, in order, leaving other links and a closing full stop", () => {
    const text = [
      "Places for Kyoto:",
      "https://maps.app.goo.gl/AbC123",
      "ramen https://www.google.com/maps/place/Fuunji/@35.6866,139.6983,17z. and the temple",
      "(https://maps.app.goo.gl/XyZ789)",
      "https://evil.example/maps/place/x https://www.google.com/search?q=senso-ji",
      "https://maps.app.goo.gl/AbC123 again",
    ].join("\n")
    expect(findMapsLinks(text)).toEqual([
      "https://maps.app.goo.gl/AbC123",
      "https://www.google.com/maps/place/Fuunji/@35.6866,139.6983,17z",
      "https://maps.app.goo.gl/XyZ789",
    ])
    expect(findMapsLinks("no links here")).toEqual([])
  })

  it("makes one filled card in Ideas per link", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "")
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html></html>", { headers: { "content-type": "text/html" } })))
    const { id: tripId } = await createTrip(anna.id, { name: "Tokyo", days: 3, currency: "JPY", startDate: null }, database)
    const link = "https://www.google.com/maps/place/Fuunji,+2-14-3+Yoyogi/@35.6866,139.6983,17z/data=!3d35.6866!4d139.6983"
    const made = await addActivityFromMapsLink(anna.id, { tripId, link }, database)
    expect(made).toMatchObject({ title: "Fuunji", missing: ["opening hours", "website", "phone", "photo"] })
    const activities = (await loadTripPage(anna.id, tripId, database)).activities
    expect(activities).toHaveLength(1)
    expect(activities[0]).toMatchObject({ id: made.id, day: null, title: "Fuunji" })
  })

  it("makes no card for a link it can't read, or someone else's trip", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "")
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html></html>", { headers: { "content-type": "text/html" } })))
    const { id: tripId } = await createTrip(anna.id, { name: "Tokyo", days: 3, currency: "JPY", startDate: null }, database)
    // A Maps link with no place in it, and one that isn't Google Maps at all.
    await expect(
      addActivityFromMapsLink(anna.id, { tripId, link: "https://www.google.com/maps/@35.6866,139.6983,17z" }, database)
    ).rejects.toThrow(TRAVEL_ERRORS.mapsLinkNoPlace)
    await expect(addActivityFromMapsLink(anna.id, { tripId, link: "https://evil.example/maps" }, database)).rejects.toThrow(
      TRAVEL_ERRORS.notMapsLink
    )
    await expect(addActivityFromMapsLink(ben.id, { tripId, link: LONG }, database)).rejects.toThrow(TRAVEL_ERRORS.tripNotFound)
    expect((await loadTripPage(anna.id, tripId, database)).activities).toEqual([])
  })

  it("skips a place already on the trip and says where it is (More Travel features part 3)", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "")
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html></html>", { headers: { "content-type": "text/html" } })))
    const { id: tripId } = await createTrip(anna.id, { name: "Tokyo", days: 3, currency: "JPY", startDate: null }, database)
    const link = "https://www.google.com/maps/place/Fuunji,+2-14-3+Yoyogi/@35.6866,139.6983,17z/data=!3d35.6866!4d139.6983"
    await addActivityFromMapsLink(anna.id, { tripId, link }, database)
    await expect(addActivityFromMapsLink(anna.id, { tripId, link }, database)).rejects.toThrow(
      alreadyOnTripMessage("Fuunji", null)
    )
    // New activity keeps a card whose link can't be read, but never one already on the trip.
    await expect(
      addActivityFromMapsLink(anna.id, { tripId, link, day: 2, title: "Ramen" }, database, { keepOnFailure: true })
    ).rejects.toThrow("Fuunji is already in Ideas.")
    expect((await loadTripPage(anna.id, tripId, database)).activities).toHaveLength(1)
  })

  it("saves each to Places too when asked, once, and keeps its card when Places is full (Travel features 11, part 35)", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "")
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html></html>", { headers: { "content-type": "text/html" } })))
    const { id: tripId } = await createTrip(anna.id, { name: "Tokyo", days: 3, currency: "JPY", startDate: null }, database)
    const link = (name: string) => `https://www.google.com/maps/place/${name},+2-14-3+Yoyogi/@35.6866,139.6983,17z/data=!3d35.6866!4d139.6983`
    const titles = async () => (await listSavedPlaces(anna.id, database)).map((place) => place.title)
    await addActivityFromMapsLink(anna.id, { tripId, link: link("Unasked") }, database)
    expect(await titles()).toEqual([])
    expect((await addActivityFromMapsLink(anna.id, { tripId, link: link("Fuunji") }, database, { save: true })).notSaved).toBeUndefined()
    // On the trip already, so it isn't saved either.
    await expect(addActivityFromMapsLink(anna.id, { tripId, link: link("Unasked") }, database, { save: true })).rejects.toThrow()
    expect(await titles()).toEqual(["Fuunji"])

    const full = Array.from({ length: 499 }, (_, index) => ({ id: uuid(), ownerUserId: anna.id, title: `Place ${index}`, notes: "", createdAt: new Date() }))
    await database.insert(travelSavedPlaces).values(full)
    const made = await addActivityFromMapsLink(anna.id, { tripId, link: link("Ichiran") }, database, { save: true })
    expect(made).toMatchObject({ title: "Ichiran", notSaved: TRAVEL_ERRORS.tooManySavedPlaces })
    expect((await loadTripPage(anna.id, tripId, database)).activities.map((card) => card.title)).toContain("Ichiran")
  })

  // Travel polish 6, part 23, with and without a Google key.
  it.each(["", "key"])("keeps the name typed and the type picked in New activity over the link's (key %j)", async (key) => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", key)
    vi.mocked(readVenue).mockResolvedValueOnce(
      key ? null : { name: "Senso-ji", category: "Buddhist temple", address: "Asakusa", phone: null, website: null, photoUrl: null }
    )
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input)
        if (url.endsWith(":searchText")) return Response.json({ places: [{ id: "ChIJsensoji" }] })
        if (url.startsWith("https://places.googleapis.com/")) {
          return Response.json({ id: "ChIJsensoji", displayName: { text: "Senso-ji" }, primaryType: "buddhist_temple" })
        }
        return new Response("<html></html>", { headers: { "content-type": "text/html" } })
      })
    )
    const { id: tripId } = await createTrip(anna.id, { name: "Tokyo", days: 3, currency: "JPY", startDate: null }, database)
    const food = (await listTypes(anna.id, database)).find((type) => type.builtin === "food")!
    const made = await addActivityFromMapsLink(
      anna.id,
      { tripId, link: LONG, day: 1, title: "Dinner with Sam", typeId: food.id },
      database,
      { keepOnFailure: true }
    )
    expect(made.title).toBe("Dinner with Sam")
    const [card] = (await loadTripPage(anna.id, tripId, database)).activities
    expect(card).toMatchObject({ title: "Dinner with Sam", typeId: food.id, place: { name: "Senso-ji" } })
  })

  it("keeps New activity's card, named as typed, when its link can't be read", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "")
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html></html>", { headers: { "content-type": "text/html" } })))
    const { id: tripId } = await createTrip(anna.id, { name: "Tokyo", days: 3, currency: "JPY", startDate: null }, database)
    const made = await addActivityFromMapsLink(
      anna.id,
      { tripId, link: "https://www.google.com/maps/@35.6866,139.6983,17z", day: 2, title: "Lunch", startTime: "12:30" },
      database,
      { keepOnFailure: true }
    )
    expect(made).toMatchObject({ title: "Lunch", failed: TRAVEL_ERRORS.mapsLinkNoPlace })
    const [card] = (await loadTripPage(anna.id, tripId, database)).activities
    expect(card).toMatchObject({ id: made.id, day: 2, title: "Lunch", startTime: "12:30" })
  })
})
