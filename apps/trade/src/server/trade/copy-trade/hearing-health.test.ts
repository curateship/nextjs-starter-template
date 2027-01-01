import type { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { readListenState, type ListenState } from "@/lib/copy-trade/listen-state"
import type { CustomShellDb } from "@/server/db"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { tradeCopies, tradeTraderMarks, tradeWallets } from "@/server/trade/schema"

const writeTradeNotice = vi.fn()
vi.mock("@/server/trade/notices", () => ({ writeTradeNotice }))

const { monitorHearing } = await import("@/server/trade/copy-trade/hearing-health")
const { saveListenState, setListening } = await import("@/server/trade/copy-trade/settings")

const MINUTE = 60_000
const start = Date.UTC(2027, 0, 1, 19, 0)
const trader = `0x${"a".repeat(40)}`

let client: PGlite
let database: CustomShellDb
let me: string

/** The engine says how the line is, and then the background pass looks. */
async function look(at: number, line: Partial<ListenState>) {
  await saveListenState({ ...readListenState({}), at, startedAt: start - 60 * MINUTE, drops: 1, ...line })
  await monitorHearing(at)
}
const down = (minutes: number) => look(start + minutes * MINUTE, { openSince: null, heardAt: start })
const up = (minutes: number) => look(start + minutes * MINUTE, { openSince: start, heardAt: start + minutes * MINUTE })
const said = () => writeTradeNotice.mock.calls.map(([notice]) => notice)

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  writeTradeNotice.mockReset()
  writeTradeNotice.mockResolvedValue(undefined)
  me = (await insertUser(database, { role: "admin" })).id
  await setListening(true, database)
  await database.insert(tradeWallets).values({
    userId: me, id: "mine", label: "Practice", kind: "paper", protocol: "hyperliquid", network: "mainnet", startingBalance: 10_000,
  })
  await database.insert(tradeCopies).values({
    id: "one",
    copierUserId: me,
    copierWalletId: "mine",
    traderAddress: trader,
    protocol: "hyperliquid",
    dollarsPerTrade: 200,
    maxOpenUsd: 1_000,
    maxLeverage: 5,
    priceAllowance: 0.01,
    status: "active",
  })
})
afterEach(async () => {
  await client.close()
})

describe("the bell for a line that hears nothing", () => {
  it("rings once after five minutes, and once when it is back", async () => {
    for (const minute of [1, 3, 4.9]) await down(minute)
    expect(said()).toEqual([])
    for (const minute of [5, 6]) await down(minute)
    expect(said()).toHaveLength(1)
    expect(said()[0]).toMatchObject({
      userId: me,
      href: "/copy-trade?view=copying",
      body: "The line to Hyperliquid has been down since 2:00 PM EST. Your copy can't follow its trader until it is back.",
    })
    for (const minute of [7, 8]) await up(minute)
    expect(said()).toHaveLength(2)
    expect(said()[1].body).toMatch(/^The line to Hyperliquid was down for 7 minutes\. Your copies now sell/)
  })

  it("says nothing of a drop of a minute, and counts the next one from its own start", async () => {
    await down(1)
    await up(2)
    await look(start + 7 * MINUTE, { openSince: null, heardAt: start + 4 * MINUTE })
    expect(said()).toEqual([])
  })

  it("leaves it to the engine's own notice while the engine says nothing", async () => {
    await down(1)
    await monitorHearing(start + 30 * MINUTE)
    expect(said()).toEqual([])
  })

  it("is quiet once listening is switched off, also about being back", async () => {
    await down(6)
    await setListening(false, database)
    await monitorHearing(start + 7 * MINUTE)
    await setListening(true, database)
    await up(8)
    expect(said()).toHaveLength(1)
  })

  it("tells somebody who only follows, and nobody who does neither", async () => {
    await database.update(tradeCopies).set({ status: "stopped" })
    await down(6)
    expect(said()).toEqual([])
    await up(7)
    await database.insert(tradeTraderMarks).values({ userId: me, address: trader, followingSince: new Date() })
    await look(start + 20 * MINUTE, { openSince: null, heardAt: start + 10 * MINUTE })
    expect(said()[0].body).toContain("You get no notices of your favorites")
  })
})
