import type { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { COPY_RULES } from "@/lib/copy-trade/rule-sets"
import type { CustomShellDb } from "@/server/db"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { tradeCopyTradeSettings } from "@/server/trade/schema"

vi.mock("@/server/protocols/market-catalog", () => ({
  loadRawMarketCatalog: async () => ({ rows: [{ marketId: "DOGE" }, { marketId: "xyz:GOOGL" }] }),
}))

const { createRuleSet, deleteRuleSet, loadDefaultRules, loadRuleSets, makeRuleSetDefault, saveRuleSet } = await import(
  "@/server/trade/copy-trade/rule-sets"
)
const { loadCopyBudget, saveCopyBudget } = await import("@/server/trade/copy-trade/settings")

let client: PGlite
let database: CustomShellDb
let me: string

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  me = (await insertUser(database, { role: "admin" })).id
})
afterEach(async () => {
  await client.close()
})

describe("sets of trade rules", () => {
  it("makes the first set from the numbers saved before, for every account, and only once", async () => {
    await database.update(tradeCopyTradeSettings).set({ copies: { dollarsPerTrade: 75, maxLeverage: 3, budgetUsd: 900 } })
    const [first, ...more] = await loadRuleSets(me)
    expect(more).toEqual([])
    expect(first).toMatchObject({ name: "My rules", isDefault: true, rules: { ...COPY_RULES, dollarsPerTrade: 75, maxLeverage: 3 } })
    expect(await loadRuleSets(me)).toEqual([first])
    const other = (await insertUser(database, { email: "other@example.com", role: "admin" })).id
    expect((await loadRuleSets(other))[0].id).not.toBe(first.id)
  })

  it("keeps the numbers the first set is made from when the budget is saved", async () => {
    await database.update(tradeCopyTradeSettings).set({ copies: { dollarsPerTrade: 75 } })
    await saveCopyBudget(500)
    expect(await loadCopyBudget()).toBe(500)
    expect((await loadDefaultRules(me)).dollarsPerTrade).toBe(75)
    await saveCopyBudget(null)
    expect(await loadCopyBudget()).toBeNull()
  })

  it("starts a set as a copy of another, changes one and not the other, and moves the default", async () => {
    const [first] = await loadRuleSets(me)
    const { id, sets } = await createRuleSet(me, { name: "  Careful ", likeId: first.id })
    expect(sets.map((set) => [set.name, set.isDefault])).toEqual([["My rules", true], ["Careful", false]])
    await saveRuleSet(me, id, { rules: { ...first.rules, dollarsPerTrade: 20, coinsOut: ["doge", "XYZ:GOOGL"] } })
    const [same, careful] = await loadRuleSets(me)
    expect(same).toEqual(first)
    expect(careful.rules).toMatchObject({ dollarsPerTrade: 20, coinsOut: ["DOGE", "xyz:GOOGL"] })
    await makeRuleSetDefault(me, id)
    expect((await loadDefaultRules(me)).dollarsPerTrade).toBe(20)
    await expect(deleteRuleSet(me, id)).rejects.toThrow("New copies start with this set")
    expect((await deleteRuleSet(me, first.id)).map((set) => set.name)).toEqual(["Careful"])
  })

  it("refuses a name taken, a coin that is none, and a set that is somebody else's", async () => {
    const [first] = await loadRuleSets(me)
    await expect(createRuleSet(me, { name: "my RULES", likeId: first.id })).rejects.toThrow("already have a set")
    await expect(saveRuleSet(me, first.id, { name: " " })).rejects.toThrow("Give the set a name")
    await expect(
      saveRuleSet(me, first.id, { rules: { ...first.rules, coinsOut: ["DOGGE"] } })
    ).rejects.toThrow("no coin called DOGGE")
    const { id } = await createRuleSet(me, { name: "Stocks", likeId: first.id })
    await expect(saveRuleSet(me, id, { name: "My rules" })).rejects.toThrow("already have a set")
    const other = (await insertUser(database, { email: "other@example.com", role: "admin" })).id
    for (const work of [
      saveRuleSet(other, id, { name: "Mine now" }),
      makeRuleSetDefault(other, id),
      deleteRuleSet(other, id),
    ]) {
      await expect(work).rejects.toThrow("no longer exists")
    }
  })
})
