import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { createListing, duplicateListing, saveListingAsAdmin } from "@/server/directory/listings"
import { directoryListings } from "@/server/directory/schema"
import { createTestDatabase, insertWorkspace, type TestDatabase } from "@/server/test-support"

/** A listing's map pin, from its street address. Google is faked, and `lookups` counts every question asked. */

let client: PGlite
let database: TestDatabase
let site: string
let id: string
let answer: () => Promise<Response>
let lookups: string[]

const found = (lat: number, lng: number) => async () =>
  new Response(JSON.stringify({ status: "OK", results: [{ geometry: { location: { lat, lng } } }] }))
const save = (input: Parameters<typeof saveListingAsAdmin>[2]) => saveListingAsAdmin(site, id, input, "admin", database)
const at = (address: string) => save({ contactLinks: { address, menuLinks: [], socialLinks: [] } })
async function stored(listingId = id) {
  const [row] = await database.select().from(directoryListings).where(eq(directoryListings.id, listingId))
  return { latitude: row!.latitude, longitude: row!.longitude, locatedFor: row!.locatedFor }
}

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  site = (await insertWorkspace(database, { name: "Alpha" })).id
  id = (await createListing(site, { title: "Premier" }, database)).id
  lookups = []
  answer = found(43.81, -79.46)
  vi.stubEnv("GOOGLE_MAPS_GEOCODING_API_KEY", "test-key")
  vi.stubGlobal("fetch", async (url: string) => {
    lookups.push(new URL(url).searchParams.get("address") ?? "")
    return answer()
  })
})
afterEach(async () => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  await client.close()
})

describe("a listing's map pin", () => {
  it("fills in from the address once, and follows it when it changes", async () => {
    expect(await at("1416 Centre St")).toMatchObject({ latitude: 43.81, longitude: -79.46 })
    await save({ title: "Premier Restaurant" })
    await at(" 1416 Centre St ")
    expect(lookups).toEqual(["1416 Centre St"])

    answer = found(43.65, -79.38)
    expect(await at("1 King St W")).toMatchObject({ latitude: 43.65, longitude: -79.38 })
    expect(await stored()).toEqual({ latitude: 43.65, longitude: -79.38, locatedFor: "1 King St W" })

    await at("")
    expect(await stored()).toEqual({ latitude: null, longitude: null, locatedFor: null })
    expect(lookups).toHaveLength(2)
  })

  it("never moves a pin placed by hand, and never puts back one taken off", async () => {
    await save({ latitude: 43.7, longitude: -79.4 })
    await at("1416 Centre St")
    expect(await stored()).toEqual({ latitude: 43.7, longitude: -79.4, locatedFor: null })

    await save({ latitude: null, longitude: null })
    await save({ title: "Premier Restaurant" })
    expect(await stored()).toEqual({ latitude: null, longitude: null, locatedFor: "1416 Centre St" })
    expect(lookups).toEqual([])
  })

  it("asks once about an address Google cannot find", async () => {
    answer = async () => new Response(JSON.stringify({ status: "ZERO_RESULTS", results: [] }))
    await at("Nowhere Lane")
    await save({ title: "Premier Restaurant" })
    expect(lookups).toHaveLength(1)
    expect(await stored()).toEqual({ latitude: null, longitude: null, locatedFor: "Nowhere Lane" })
  })

  it("saves without Google, and tries again next time", async () => {
    answer = async () => {
      throw new Error("offline")
    }
    expect((await at("1416 Centre St")).contactLinks.address).toBe("1416 Centre St")
    expect(await stored()).toEqual({ latitude: null, longitude: null, locatedFor: null })
    answer = found(43.81, -79.46)
    expect((await save({ title: "Premier Restaurant" })).latitude).toBe(43.81)
  })

  it("asks nothing without a key, and a copy keeps where its pin came from", async () => {
    await at("1416 Centre St")
    const copy = await duplicateListing(site, id, database)
    expect(await stored(copy.id)).toEqual(await stored())
    vi.stubEnv("GOOGLE_MAPS_GEOCODING_API_KEY", "")
    await at("1 King St W")
    expect(lookups).toHaveLength(1)
    expect(await stored()).toEqual({ latitude: null, longitude: null, locatedFor: null })
  })
})
