import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser, insertWorkspace } from "@/server/test-support"
import { fillSavedPlacePhoto } from "@/server/travel/place-photo"
import { changeSavedPlaces, createSavedPlace, updateSavedPlace } from "@/server/travel/saved-places"
import { travelSavedPlaces } from "@/server/travel/schema"

/** The photo of a saved place whose place was picked from Google, in New place or while editing it (Travel polish 7, part 24). */

vi.mock("@/server/media/storage", async (original) => ({
  ...(await original<object>()),
  getPublicMediaUrl: vi.fn(async (path: string) => `https://media.example/${path}`),
  uploadToR2: vi.fn(async () => undefined),
}))

const site = vi.hoisted(() => ({ id: "" }))
vi.mock("@/server/workspaces/for-request", async (original) => ({
  ...(await original<object>()),
  workspaceIdForRequest: vi.fn(async () => site.id),
}))

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser
const fetched = vi.fn()

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database)
  site.id = (await insertWorkspace(database)).id
  vi.stubEnv("GOOGLE_MAPS_API_KEY", "test-key")
  // The smallest bytes a JPEG opens with, which the library checks.
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1])
  fetched.mockReset().mockImplementation(async () => new Response(jpeg, { headers: { "content-type": "image/jpeg" } }))
  vi.stubGlobal("fetch", fetched)
})

afterEach(async () => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  await client.close()
})

const kinkaku = { name: "Kinkaku-ji", address: "1 Kinkakujicho, Kyoto", lat: 35.0394, lng: 135.7292, placeId: "ChIJkinkaku" }
const photoName = "places/ChIJkinkaku/photos/a"
const make = (place: typeof kinkaku | null = kinkaku) =>
  createSavedPlace(anna.id, { title: "Kinkaku-ji", typeId: null, place, website: null, phone: null }, database)
const pictureOf = async (id: string) =>
  (await database.select({ photoUrl: travelSavedPlaces.photoUrl }).from(travelSavedPlaces).where(eq(travelSavedPlaces.id, id)))[0].photoUrl

it("fills an empty picture with the place's own photo, and leaves one already there", async () => {
  const { id } = await make()
  expect(await fillSavedPlacePhoto(anna.id, { savedPlaceId: id, photoName }, database)).toEqual({ photoUrl: expect.stringContaining("https://media.example/") })
  const first = await pictureOf(id)
  expect(first).toContain("https://media.example/")
  expect(await fillSavedPlacePhoto(anna.id, { savedPlaceId: id, photoName }, database)).toEqual({ photoUrl: null })
  expect(await pictureOf(id)).toBe(first)
  expect(fetched).toHaveBeenCalledTimes(1)
})

it("never fetches another place's photo, one for a place typed by hand, or one for somebody else's place", async () => {
  const { id } = await make()
  const typed = await make(null)
  expect(await fillSavedPlacePhoto(anna.id, { savedPlaceId: id, photoName: "places/ChIJother/photos/a" }, database)).toEqual({ photoUrl: null })
  expect(await fillSavedPlacePhoto(anna.id, { savedPlaceId: typed.id, photoName }, database)).toEqual({ photoUrl: null })
  const ben = await insertUser(database, { email: "ben@example.com" })
  await expect(fillSavedPlacePhoto(ben.id, { savedPlaceId: id, photoName }, database)).rejects.toThrow()
  await changeSavedPlaces(anna.id, { ids: [id], change: "bin" }, database)
  await expect(fillSavedPlacePhoto(anna.id, { savedPlaceId: id, photoName }, database)).rejects.toThrow()
  expect(fetched).not.toHaveBeenCalled()
})

it("leaves the picture empty when another place was picked while the photo downloaded", async () => {
  const { id } = await make()
  fetched.mockImplementationOnce(async () => {
    await updateSavedPlace(anna.id, { savedPlaceId: id, place: { ...kinkaku, name: "Ryoan-ji", placeId: "ChIJryoan" } }, database)
    return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]), { headers: { "content-type": "image/jpeg" } })
  })
  expect(await fillSavedPlacePhoto(anna.id, { savedPlaceId: id, photoName }, database)).toEqual({ photoUrl: null })
  expect(await pictureOf(id)).toBeNull()
  // The new place's own photo still has room.
  const own = await fillSavedPlacePhoto(anna.id, { savedPlaceId: id, photoName: "places/ChIJryoan/photos/a" }, database)
  expect(own.photoUrl).toBe(await pictureOf(id))
  expect(own.photoUrl).toContain("https://media.example/")
})

it("keeps a picture added while the photo downloads, and leaves none when the photo fails or there is no key", async () => {
  const { id } = await make()
  fetched.mockImplementationOnce(async () => {
    await database.update(travelSavedPlaces).set({ photoUrl: "https://media.example/mine.jpg" }).where(eq(travelSavedPlaces.id, id))
    return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]), { headers: { "content-type": "image/jpeg" } })
  })
  expect(await fillSavedPlacePhoto(anna.id, { savedPlaceId: id, photoName }, database)).toEqual({ photoUrl: null })
  expect(await pictureOf(id)).toBe("https://media.example/mine.jpg")
  const other = await make({ ...kinkaku, name: "Ryoan-ji", placeId: "ChIJryoan" })
  const ask = { savedPlaceId: other.id, photoName: "places/ChIJryoan/photos/a" }
  fetched.mockImplementationOnce(async () => new Response("no", { status: 500 }))
  expect(await fillSavedPlacePhoto(anna.id, ask, database)).toEqual({ photoUrl: null })
  vi.stubEnv("GOOGLE_MAPS_API_KEY", "")
  expect(await fillSavedPlacePhoto(anna.id, ask, database)).toEqual({ photoUrl: null })
  expect(await pictureOf(other.id)).toBeNull()
})
