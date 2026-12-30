import { readFile } from "node:fs/promises"

import type { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { DEFAULT_TYPES } from "@/lib/travel/activity-types"
import type { CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { travelActivityTypes } from "@/server/travel/schema"
import { deleteType, listTypes } from "@/server/travel/types"

/** Travel features 9, part 9: Work reaches the people who had types before it did. */

let client: PGlite
let database: CustomShellDb
let anna: CustomShellUser

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  anna = await insertUser(database, { name: "Anna" })
})
afterEach(async () => await client.close())

const migrate = async () =>
  await client.exec(await readFile(new URL("../../../drizzle/0143_travel_work_type.sql", import.meta.url), "utf8"))
const named = async () => (await listTypes(anna.id, database)).map((type) => type.name)

/** The six types somebody had before Work, then their own, in Settings' order. */
async function before(...own: string[]) {
  const six = DEFAULT_TYPES.filter(({ builtin }) => builtin !== "work" && builtin !== "cafe").map((type) =>
    type.builtin === "food" ? { ...type, name: "Food" } : type
  )
  const all = [...six, ...own.map((name) => ({ name, icon: "star", color: "red", builtin: null }))]
  await database.insert(travelActivityTypes).values(all.map((type, position) => ({ ...type, id: `t${position}`, ownerUserId: anna.id, position })))
}

describe("the Work type", () => {
  it("comes with the others for somebody new, just before Other", async () => {
    expect(await named()).toEqual(["Flight", "Hotel", "Restaurant", "Cafe", "Sight", "Transport", "Work", "Other"])
  })

  it("goes in before Other for somebody with types already, once", async () => {
    await before("Beach")
    await migrate()
    const after = ["Flight", "Hotel", "Food", "Sight", "Transport", "Work", "Other", "Beach"]
    expect(await named()).toEqual(after)
    expect((await listTypes(anna.id, database)).map((type) => type.position)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    await migrate()
    expect(await named()).toEqual(after)
  })

  it("takes on a type of their own called Work as it is, and only the first of two", async () => {
    await before("WORK", " work ")
    await migrate()
    await migrate()
    const types = await listTypes(anna.id, database)
    expect(types).toHaveLength(8)
    expect(types.filter((type) => type.builtin === "work")).toMatchObject([{ name: "WORK", icon: "star", color: "red", position: 6 }])
  })

  it("adds nothing for somebody with 30 types", async () => {
    await before(...Array.from({ length: 24 }, (_, index) => `Mine ${index}`))
    await migrate()
    expect(await named()).toHaveLength(30)
    expect(await named()).not.toContain("Work")
  })

  it("leaves a built-in type renamed to Work alone, with no second one", async () => {
    await before()
    await client.exec(`UPDATE travel_activity_types SET name = 'Work' WHERE builtin = 'sight'`)
    await migrate()
    expect((await listTypes(anna.id, database)).filter((type) => type.name === "Work").map((type) => type.builtin)).toEqual(["sight"])
  })

  it("doesn't come back once it is removed", async () => {
    const work = (await listTypes(anna.id, database)).find((type) => type.builtin === "work")!
    await deleteType(anna.id, work.id, database)
    expect(await named()).not.toContain("Work")
  })
})
