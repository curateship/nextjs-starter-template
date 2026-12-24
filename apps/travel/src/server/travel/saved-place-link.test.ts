import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { alreadySavedMessage, getTravelErrorMessage, TRAVEL_ERRORS } from "@/lib/travel/errors"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { readVenue } from "@/server/travel/maps-browser"
import { savePicture } from "@/server/travel/place-photo"
import { createSavedPlaceFromLink, fillSavedPlaceFromLink } from "@/server/travel/saved-place-link"
import { changeSavedPlaces, createSavedPlace, listSavedPlaces } from "@/server/travel/saved-places"
import { travelSavedPlaces } from "@/server/travel/schema"
import { listTypes } from "@/server/travel/types"

// The hidden browser never opens in a test, and a picture is "kept" at an address the test knows.
vi.mock("@/server/travel/maps-browser", () => ({ readVenue: vi.fn(async () => null) }))
vi.mock("@/server/travel/place-photo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/travel/place-photo")>()),
  savePicture: vi.fn(async () => "/api/media/fuunji.jpg"),
}))

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
let ben: CustomShellUser

const FUUNJI = "https://www.google.com/maps/place/Fuunji,+2-14-3+Yoyogi/@35.6866,139.6983,17z/data=!3d35.6866!4d139.6983"
const NO_PLACE = "https://www.google.com/maps/@35.6866,139.6983,17z"

/** Google's own answers, with a key; the picture's address answers too. */
function stubGoogle() {
  const asked = vi.fn(async (input: string | URL) => {
    const url = String(input)
    if (url.endsWith(":searchText")) return Response.json({ places: [{ id: "ChIJfuunji" }] })
    if (url.includes("/photos/")) return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } })
    return Response.json({
      id: "ChIJfuunji",
      displayName: { text: "Fuunji" },
      formattedAddress: "2-14-3 Yoyogi, Shibuya, Tokyo, Japan",
      location: { latitude: 35.6866, longitude: 139.6983 },
      websiteUri: "https://www.fu-unji.com/",
      internationalPhoneNumber: "+81 3-6413-8480",
      primaryType: "ramen_restaurant",
      photos: [{ name: "places/ChIJfuunji/photos/abc" }],
      rating: 4.2,
    })
  })
  vi.stubGlobal("fetch", asked)
  return asked
}

const typeOf = async (builtin: string) => (await listTypes(anna.id, database)).find((type) => type.builtin === builtin)!.id
const places = () => listSavedPlaces(anna.id, database)
const typed = (title: string) =>
  createSavedPlace(anna.id, { title, typeId: null, place: null, website: null, phone: null }, database)

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database)
  ben = await insertUser(database)
  vi.mocked(savePicture).mockClear()
  vi.stubEnv("GOOGLE_MAPS_API_KEY", "test-key")
})

afterEach(async () => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  await client.close()
})

describe("a saved place from a Maps link (Travel features 7, part 1)", () => {
  it("with a key, has its name, type, address, stars, links and picture", async () => {
    stubGoogle()
    const made = await createSavedPlaceFromLink(anna.id, { link: FUUNJI, title: "", typeId: null }, database)
    // A saved place keeps no opening hours, so none are said to be missing.
    expect(made.missing).toEqual([])
    expect(await places()).toEqual([
      expect.objectContaining({
        id: made.id,
        title: "Fuunji",
        typeId: await typeOf("food"),
        place: expect.objectContaining({ address: "2-14-3 Yoyogi, Shibuya, Tokyo, Japan", placeId: "ChIJfuunji", rating: 4.2 }),
        website: "https://www.fu-unji.com/",
        phone: "+81 3-6413-8480",
        photoUrl: "/api/media/fuunji.jpg",
        been: false,
      }),
    ])
  })

  it("with no key, takes what the hidden browser read, and what the link says when it read nothing", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "")
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html></html>", { headers: { "content-type": "text/html" } })))
    vi.mocked(readVenue).mockResolvedValueOnce({
      name: "Fuunji",
      category: "Ramen restaurant",
      address: "2 Chome-14-3 Yoyogi, Shibuya, Tokyo",
      phone: "+81 3-6413-8480",
      website: null,
      photoUrl: null,
    })
    expect((await createSavedPlaceFromLink(anna.id, { link: FUUNJI, title: "", typeId: null }, database)).missing).toEqual(["photo"])
    expect((await places())[0]).toMatchObject({ title: "Fuunji", typeId: await typeOf("food"), phone: "+81 3-6413-8480" })
    const bens = await createSavedPlaceFromLink(ben.id, { link: FUUNJI, title: "", typeId: null }, database)
    expect(bens.missing).toEqual(["website", "phone", "photo"])
  })

  it("keeps the name typed and the type picked", async () => {
    stubGoogle()
    const sight = await typeOf("sight")
    await createSavedPlaceFromLink(anna.id, { link: FUUNJI, title: "Best ramen", typeId: sight }, database)
    expect((await places())[0]).toMatchObject({ title: "Best ramen", typeId: sight, place: { name: "Fuunji" } })
  })

  it("makes nothing for a place already saved, and fetches no picture for it", async () => {
    stubGoogle()
    await createSavedPlaceFromLink(anna.id, { link: FUUNJI, title: "", typeId: null }, database)
    const again = createSavedPlaceFromLink(anna.id, { link: FUUNJI, title: "", typeId: null }, database)
    await expect(again).rejects.toThrow(alreadySavedMessage("Fuunji"))
    expect(savePicture).toHaveBeenCalledTimes(1)
    expect(await places()).toHaveLength(1)
    // One in the Bin doesn't count.
    await changeSavedPlaces(anna.id, { ids: [(await places())[0].id], change: "bin" }, database)
    await createSavedPlaceFromLink(anna.id, { link: FUUNJI, title: "", typeId: null }, database)
    expect(await places()).toHaveLength(1)
  })

  it("makes nothing for a link it can't read", async () => {
    stubGoogle()
    await expect(createSavedPlaceFromLink(anna.id, { link: NO_PLACE, title: "Ramen", typeId: null }, database)).rejects.toThrow(
      TRAVEL_ERRORS.mapsLinkNoPlace
    )
    await expect(
      createSavedPlaceFromLink(anna.id, { link: "https://evil.example/maps", title: "", typeId: null }, database)
    ).rejects.toThrow(TRAVEL_ERRORS.notMapsLink)
    expect(await places()).toEqual([])
  })

  it("asks Google nothing past the limit, or with someone else's type", async () => {
    const asked = stubGoogle()
    const bensType = (await listTypes(ben.id, database))[0].id
    await expect(createSavedPlaceFromLink(anna.id, { link: FUUNJI, title: "", typeId: bensType }, database)).rejects.toThrow(
      TRAVEL_ERRORS.typeNotFound
    )
    await database.insert(travelSavedPlaces).values(
      Array.from({ length: 500 }, (_, index) => ({
        id: `full-${index}`,
        ownerUserId: anna.id,
        title: `Place ${index}`,
        notes: "",
        createdAt: new Date(),
      }))
    )
    await expect(createSavedPlaceFromLink(anna.id, { link: FUUNJI, title: "", typeId: null }, database)).rejects.toThrow(
      TRAVEL_ERRORS.tooManySavedPlaces
    )
    expect(asked).not.toHaveBeenCalled()
  })
})

describe("filling a saved place from a Maps link (Travel features 7, part 3)", () => {
  it("replaces its name, type and whole place, and answers with it as saved", async () => {
    stubGoogle()
    const { id } = await typed("Ramen place")
    const { place, missing } = await fillSavedPlaceFromLink(anna.id, { savedPlaceId: id, link: FUUNJI }, database)
    expect(missing).toEqual([])
    expect(place).toEqual((await places())[0])
    expect(place).toMatchObject({
      id,
      title: "Fuunji",
      typeId: await typeOf("food"),
      place: { lat: 35.6866, lng: 139.6983 },
      phone: "+81 3-6413-8480",
      photoUrl: "/api/media/fuunji.jpg",
    })
    // The same link again is the place itself, not a second one.
    await fillSavedPlaceFromLink(anna.id, { savedPlaceId: id, link: FUUNJI }, database)
    // It had a picture by then, so none was fetched.
    expect(savePicture).toHaveBeenCalledTimes(1)
  })

  it("keeps an uploaded picture, and never says its photo is missing", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "")
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html></html>", { headers: { "content-type": "text/html" } })))
    const { id } = await createSavedPlace(
      anna.id,
      { title: "Ramen place", typeId: null, place: null, website: null, phone: null, photoUrl: "/api/media/mine.jpg" },
      database
    )
    const { place, missing } = await fillSavedPlaceFromLink(anna.id, { savedPlaceId: id, link: FUUNJI }, database)
    expect(place.photoUrl).toBe("/api/media/mine.jpg")
    expect(missing).toEqual(["website", "phone"])
  })

  it("refuses a place already saved, someone else's, and one in the Bin", async () => {
    stubGoogle()
    await createSavedPlaceFromLink(anna.id, { link: FUUNJI, title: "", typeId: null }, database)
    const { id } = await typed("Ramen place")
    const fill = (userId: string) => fillSavedPlaceFromLink(userId, { savedPlaceId: id, link: FUUNJI }, database)
    await expect(fill(anna.id)).rejects.toThrow("Fuunji is already in Saved places.")
    await expect(fill(ben.id)).rejects.toThrow(TRAVEL_ERRORS.savedPlaceNotFound)
    await changeSavedPlaces(anna.id, { ids: [id], change: "bin" }, database)
    await expect(fill(anna.id)).rejects.toThrow(TRAVEL_ERRORS.savedPlaceNotFound)
  })

  it("shows the refusal as written", () => {
    expect(getTravelErrorMessage(new Error(alreadySavedMessage("Fuunji")))).toBe("Fuunji is already in Saved places.")
  })
})
