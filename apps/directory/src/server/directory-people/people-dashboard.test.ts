import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { ALL_PEOPLE_TABS, peopleTabOrder } from "@/lib/directory-people/people-dashboard-search"
import { getPeoplePage, savePeopleSections } from "@/server/directory-people/people-dashboard"
import { closePeopleWorld, peopleWorld, type PeopleWorld } from "@/server/directory-people/test-people"

let world: PeopleWorld
beforeEach(async () => {
  world = await peopleWorld()
})
afterAll(closePeopleWorld)

describe("the People header's dragged tabs", () => {
  it("are kept for the site, real ones only and each once, beside the hidden rows", async () => {
    await savePeopleSections(
      world.alpha,
      { hidden: ["fields"], order: [], tabs: ["claims", "published", "claims", "roles" as never] },
      world.database
    )
    const { sections } = await getPeoplePage(world.alpha, world.database)
    expect(sections).toEqual({ hidden: ["fields"], order: [], tabs: ["claims", "published"] })
  })

  it("start in the standard order, and always hold every tab once", () => {
    expect(peopleTabOrder([])).toEqual(ALL_PEOPLE_TABS)
    const order = peopleTabOrder(["claims", "published"])
    expect(order[0]).toBe("claims")
    expect(order).toHaveLength(ALL_PEOPLE_TABS.length)
    expect(new Set(order)).toEqual(new Set(ALL_PEOPLE_TABS))
  })
})
