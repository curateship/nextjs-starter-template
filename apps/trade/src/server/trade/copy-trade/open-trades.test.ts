import type { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { dayKeyOf, dayStart } from "@/lib/trade/pnl/periods"
import type { CustomShellDb } from "@/server/db"
import { createTestDatabase, insertUser } from "@/server/test-support"
import {
  tradeCopies,
  tradeCopyFills,
  tradeCopyLegs,
  tradeCopyOpen,
  tradePaperJournal,
  tradeWallets,
} from "@/server/trade/schema"

const writeTradeNotice = vi.fn()
let prices: Map<string, number>

vi.mock("@/server/trade/notices", () => ({ writeTradeNotice }))
vi.mock("@/server/trade/live-marks", () => ({
  pushedMarks: (keys: string[]) => ({
    marks: new Map(keys.flatMap((key) => (prices.has(key) ? [[key, prices.get(key)]] : []))),
    missing: keys.filter((key) => !prices.has(key)),
  }),
}))

const { measureOpenTrades } = await import("@/server/trade/copy-trade/open-trades")
const { pauseCopiesPastTheirLimit } = await import("@/server/trade/copy-engine")
const { loadCopies, loadCopyTrades, resumeCopying } = await import("@/server/trade/copy-trade/copies")

const SOL = "hyperliquid:mainnet:SOL"
const ETH = "hyperliquid:mainnet:ETH"

let client: PGlite
let database: CustomShellDb
let me: string
let at: number
let ids = 0

const fill = async (side: "buy" | "sell", sz: number, px: number, extra: object = {}) =>
  database.insert(tradeCopyFills).values({
    copierUserId: me,
    walletId: "mine",
    fillId: `f${(ids += 1)}`,
    copyId: "one",
    protocol: "hyperliquid",
    real: false,
    marketKey: SOL,
    side,
    notionalUsd: sz * px,
    px,
    sz,
    at: (at += 1),
    ...extra,
  })
const byHand = async (side: "buy" | "sell", sz: number) =>
  database.insert(tradePaperJournal).values({
    userId: me,
    walletId: "mine",
    id: `hand-${(ids += 1)}`,
    marketKey: SOL,
    side,
    px: 100,
    sz,
    fee: 0,
    reason: "manual",
    fillTime: new Date((at += 1)),
  })
const row = async () => (await loadCopies(me)).rows[0]
const status = async () => (await database.select().from(tradeCopies))[0]

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  writeTradeNotice.mockReset()
  writeTradeNotice.mockResolvedValue(undefined)
  prices = new Map([[SOL, 100]])
  at = Date.now() - 1_000
  me = (await insertUser(database, { role: "admin" })).id
  await database.insert(tradeWallets).values({
    userId: me, id: "mine", label: "Practice", kind: "paper", protocol: "hyperliquid", network: "mainnet", startingBalance: 10_000,
  })
  await database.insert(tradeCopies).values({
    id: "one",
    copierUserId: me,
    copierWalletId: "mine",
    traderAddress: `0x${"a".repeat(40)}`,
    protocol: "hyperliquid",
    dollarsPerTrade: 200,
    maxOpenUsd: 1_000,
    maxLeverage: 5,
    priceAllowance: 0.01,
    lossLimitUsd: 50,
    status: "active",
    heardFrom: at,
  })
  // $200 in SOL at $100.
  await database.insert(tradeCopyLegs).values({ copyId: "one", marketKey: SOL, traderSz: 10, openedAt: at })
  await fill("buy", 2, 100)
})
afterEach(async () => {
  await client.close()
})

describe("the trades a copy still holds", () => {
  it("shows the loss in Made, The trader and Today, and a percent on the trade", async () => {
    prices.set(SOL, 90)
    await measureOpenTrades()
    expect(await row()).toMatchObject({ madeUsd: -20, made: -2, trader: -2, today: -2, unpriced: [] })
    expect((await loadCopyTrades(me, "one")).trades[0]).toMatchObject({ closedAt: null, yours: -10, trader: -10 })
    expect((await status()).status).toBe("active")
  })

  it("pauses once closed and open losses together reach the limit, and can't resume there", async () => {
    await fill("sell", 1, 70, { closedPnl: -30 })
    prices.set(SOL, 81)
    await measureOpenTrades()
    expect((await status()).status).toBe("active")
    prices.set(SOL, 80)
    await measureOpenTrades()
    await measureOpenTrades()
    expect(await status()).toMatchObject({ status: "paused", pausedReason: "loss-limit" })
    expect(writeTradeNotice).toHaveBeenCalledTimes(1)
    await expect(resumeCopying(me, "one")).rejects.toThrow("lost more than the limit")
  })

  it("counts a sale once while the open trade has not been measured again", async () => {
    prices.set(SOL, 85)
    await measureOpenTrades()
    // Half of it is sold for a loss of $15, and $15 is still open: $30 of the
    // $50 it may lose, not the $45 and then $60 of counting the sale twice.
    await fill("sell", 1, 85, { closedPnl: -15 })
    await pauseCopiesPastTheirLimit()
    await fill("sell", 1, 85, { closedPnl: -15 })
    await pauseCopiesPastTheirLimit()
    expect((await status()).status).toBe("active")
    await measureOpenTrades()
    expect(await row()).toMatchObject({ madeUsd: -30 })
    expect((await status()).status).toBe("active")
  })

  it("leaves out a position you closed yourself, and the coins you added", async () => {
    await byHand("buy", 5)
    prices.set(SOL, 90)
    await measureOpenTrades()
    expect((await row()).madeUsd).toBe(-20)
    await byHand("sell", 7)
    await measureOpenTrades()
    expect(await row()).toMatchObject({ madeUsd: 0, today: 0, unpriced: [] })
    expect((await loadCopyTrades(me, "one")).trades[0]).toMatchObject({ leftCopy: true, yours: null })
  })

  it("says so when a price can't be read, and never pauses for a price it never had", async () => {
    await database.insert(tradeCopyLegs).values({ copyId: "one", marketKey: ETH, traderSz: 1, openedAt: at })
    await fill("buy", 1, 200, { marketKey: ETH })
    expect((await row()).unpriced.sort()).toEqual(["ETH", "SOL"])
    prices.set(SOL, 90)
    await measureOpenTrades()
    expect(await row()).toMatchObject({ unpriced: ["ETH"], madeUsd: -20 })
    expect((await status()).status).toBe("active")
  })

  it("keeps a trade that ended today until tomorrow, then lets go of it", async () => {
    const midnight = dayStart(dayKeyOf(Date.now()))
    await database.update(tradeCopyFills).set({ at: midnight - 1 })
    await database.update(tradeCopyLegs).set({ openedAt: midnight - 1 })
    await measureOpenTrades()
    // Up $30 at midnight, and sold today for $50 up.
    await database.update(tradeCopyOpen).set({ dayCoins: 2, dayUsd: 30 })
    await fill("sell", 2, 125, { closedPnl: 50 })
    await database.delete(tradeCopyLegs)
    await measureOpenTrades()
    expect((await row()).today).toBeCloseTo(2)
    await measureOpenTrades(Date.now() + 26 * 60 * 60_000)
    expect(await database.select().from(tradeCopyOpen)).toEqual([])
  })
})
