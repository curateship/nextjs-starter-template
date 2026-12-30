import { readFile } from "node:fs/promises"

import type { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { DEFAULT_TYPES } from "@/lib/travel/activity-types"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { travelActivityTypes } from "@/server/travel/schema"
import { builtinTypeId, deleteType, listTypes } from "@/server/travel/types"

/** Travel features 11, part 4: Food becomes Restaurant and Cafe joins it, for the people who had types before. */

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database, { name: "Anna" })
})
afterEach(async () => await client.close())

const migrate = async () =>
  await client.exec(await readFile(new URL("../../../drizzle/0149_travel_cafe_type.sql", import.meta.url), "utf8"))
const types = () => listTypes(anna.id, database)
const named = async () => (await types()).map((type) => type.name)

/** The seven types somebody had before Cafe, then their own, in Settings' order. */
async function before(...own: string[]) {
  const seven = DEFAULT_TYPES.filter((type) => type.builtin !== "cafe").map((type) => (type.builtin === "food" ? { ...type, name: "Food" } : type))
  const all = [...seven, ...own.map((name) => ({ name, icon: "star", color: "red", builtin: null }))]
  await database.insert(travelActivityTypes).values(all.map((type, position) => ({ ...type, id: `t${position}`, ownerUserId: anna.id, position })))
}

describe("the Restaurant and Cafe types", () => {
  it("renames Food and puts Cafe just after it, once", async () => {
    await before("Beach")
    await migrate()
    await migrate()
    expect(await named()).toEqual(["Flight", "Hotel", "Restaurant", "Cafe", "Sight", "Transport", "Work", "Other", "Beach"])
    expect((await types()).map((type) => type.position)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
    expect((await types())[2]).toMatchObject({ builtin: "food", id: "t2" })
    expect((await types())[3]).toMatchObject({ builtin: "cafe", icon: "coffee" })
  })

  it("takes on a type of their own called cafe as it is, so there is one and not two", async () => {
    await before("cafe", "Café")
    await migrate()
    const cafes = (await types()).filter((type) => type.builtin === "cafe")
    expect(cafes).toMatchObject([{ name: "cafe", icon: "star", color: "red", position: 7 }])
    expect(await types()).toHaveLength(9)
  })

  it("keeps a renamed Food, and Food beside a type of their own called Restaurant", async () => {
    await before("Restaurant")
    await migrate()
    expect((await named()).filter((name) => name === "Restaurant" || name === "Food")).toEqual(["Food", "Restaurant"])
    await client.exec(`UPDATE travel_activity_types SET name = 'Eats' WHERE builtin = 'food'`)
    await migrate()
    expect((await types()).find((type) => type.builtin === "food")?.name).toBe("Eats")
  })

  it("adds no Cafe for somebody with 30 types, whose cafes are then Restaurants", async () => {
    await before(...Array.from({ length: 23 }, (_, index) => `Mine ${index}`))
    await migrate()
    expect(await named()).toHaveLength(30)
    expect(await builtinTypeId(anna.id, "cafe", database)).toBe("t2")
  })

  it("doesn't come back once it is removed", async () => {
    const cafe = (await types()).find((type) => type.builtin === "cafe")!
    await deleteType(anna.id, cafe.id, database)
    expect(await named()).not.toContain("Cafe")
  })
})
