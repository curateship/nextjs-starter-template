import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { readPageVisibility, readWorkspacePageOverrides, setPageVisibility } from "@/server/content/pages"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { realEstateAccessFor } from "@/server/real-estate/public"
import { realEstateSearchResults } from "@/server/real-estate/public-lists"
import { activeProperty, AT, house, realEstateWorld, type RealEstateWorld } from "@/server/real-estate/test-real-estate"
import { insertWorkspace } from "@/server/test-support"

/**
 * Tyler picked "Off to start with" on 22 Dec 2026: a site has no Real estate
 * page and no Post a property page until its admin switches each one on in
 * Admin → Pages. Every other page still starts on.
 */

let world: RealEstateWorld
beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  world = await realEstateWorld()
})
afterEach(async () => {
  await world.client.close()
})

const signedIn = async () => true

describe("a site nobody has set", () => {
  it("has the Real estate page and the Post a property page switched off", async () => {
    const { database } = world
    const fresh = await insertWorkspace(database, { name: "Gamma" })
    expect(await readWorkspacePageOverrides(fresh.id, database)).toEqual({})
    expect(await readPageVisibility(fresh.id, "/real-estate", database)).toBe("off")
    expect(await readPageVisibility(fresh.id, "/post-a-property", database)).toBe("off")
    expect(await realEstateAccessFor(fresh.id, signedIn, database)).toBe(false)
  })

  it("still has Jobs, Deals, Events and the directory on", async () => {
    const { database } = world
    const fresh = await insertWorkspace(database, { name: "Gamma" })
    for (const path of ["/jobs", "/deals", "/events", "/directory", "/add-listing"]) {
      expect(await readPageVisibility(fresh.id, path, database), path).toBe("everyone")
    }
  })
})

describe("switching the Real estate page", () => {
  it("is saved when it goes on, and the page stays on", async () => {
    const { database } = world
    const fresh = await insertWorkspace(database, { name: "Gamma" })
    await setPageVisibility(fresh.id, { path: "/real-estate", visibility: "everyone" }, database)
    expect(await readWorkspacePageOverrides(fresh.id, database)).toEqual({
      "/real-estate": { visibility: "everyone" },
    })
    expect(await readPageVisibility(fresh.id, "/real-estate", database)).toBe("everyone")
    expect(await realEstateAccessFor(fresh.id, async () => false, database)).toBe(true)
    // Its form is a switch of its own, and it is still off.
    expect(await readPageVisibility(fresh.id, "/post-a-property", database)).toBe("off")
  })

  it("stores nothing once it is switched back off", async () => {
    const { database } = world
    const fresh = await insertWorkspace(database, { name: "Gamma" })
    await setPageVisibility(fresh.id, { path: "/real-estate", visibility: "everyone" }, database)
    await setPageVisibility(fresh.id, { path: "/real-estate", visibility: "off" }, database)
    expect(await readWorkspacePageOverrides(fresh.id, database)).toEqual({})
    expect(await readPageVisibility(fresh.id, "/real-estate", database)).toBe("off")
  })

  it("can be kept for members", async () => {
    const { database } = world
    const fresh = await insertWorkspace(database, { name: "Gamma" })
    await setPageVisibility(fresh.id, { path: "/real-estate", visibility: "members" }, database)
    expect(await realEstateAccessFor(fresh.id, async () => false, database)).toBe(false)
    expect(await realEstateAccessFor(fresh.id, signedIn, database)).toBe(true)
  })

  it("on one site leaves it off on another", async () => {
    const { database, alpha } = world
    const fresh = await insertWorkspace(database, { name: "Gamma" })
    expect(await readPageVisibility(alpha.id, "/real-estate", database)).toBe("everyone")
    expect(await readPageVisibility(fresh.id, "/real-estate", database)).toBe("off")
  })

  it("off takes the site's properties out of its search", async () => {
    const { database, alpha } = world
    await activeProperty(world, house({ title: "Brick house" }))
    expect(await realEstateSearchResults(alpha.id, "brick", 5, database, AT)).toHaveLength(1)
    await setPageVisibility(alpha.id, { path: "/real-estate", visibility: "off" }, database)
    expect(await realEstateSearchResults(alpha.id, "brick", 5, database, AT)).toEqual([])
  })
})
