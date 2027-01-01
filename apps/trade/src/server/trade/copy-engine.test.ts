import { PGlite } from "@electric-sql/pglite"
import { and, eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { WatchPlan } from "@/lib/trade/watch-order"
import type { CustomShellDb } from "@/server/db"
import { createTestDatabase, insertUser } from "@/server/test-support"
import {
  tradeCopies,
  tradeCopyFills,
  tradeCopyLegs,
  tradeCopyNotes,
  tradeCopyOrders,
  tradeSmartLadders,
  tradeWallets,
} from "@/server/trade/schema"

/** What the copier's practice wallet holds, by market. */
let copierHeld = new Map<string, { szi: number; entryPx: number }>()
let mark = 180

const openPartClose = vi.fn()
const writeTradeNotice = vi.fn()

vi.mock("@/server/trade/paper", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  settleWallet: async () => ({ positions: copierHeld }),
}))

vi.mock("@/server/trade/part-close", () => ({ openPartClose }))

vi.mock("@/server/trade/notices", () => ({ writeTradeNotice }))

vi.mock("@/server/trade/leverage-ceilings", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  userMarketRules: async () => ({
    sizeDecimals: 2,
    minOrderSize: null,
    priceTick: null,
    minOrderValueUsd: 10,
    maxLeverage: 20,
    volume24hUsd: 500_000_000,
  }),
}))

vi.mock("@/server/protocols/registry", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getProtocol: () => ({
    id: "hyperliquid",
    label: "Hyperliquid",
    markets: {
      prices: async (_network: string, ids: string[]) =>
        new Map(ids.map((id) => [id, mark])),
    },
    orders: {},
  }),
}))

const { actOnMove } = await import("@/server/trade/copy-engine")
const { recordCopiedFills } = await import("@/server/trade/copy-ledger")

const SOL = "hyperliquid:mainnet:SOL"
const SAM = "0x1234567890abcdef1234567890abcdef12345678"

let client: PGlite
let database: CustomShellDb
let copier: string
let copyId: string

/** Sam goes from holding one amount of SOL to another in a single order. */
async function samGoes(
  from: number,
  to: number,
  { px = 180, leverage = 3 }: { px?: number; leverage?: number } = {}
) {
  const [copy] = await database
    .select()
    .from(tradeCopies)
    .where(eq(tradeCopies.id, copyId))
  await actOnMove(
    copy,
    "Sam",
    SOL,
    {
      delta: to - from,
      px,
      heldBefore: from,
      heldAfter: to,
      dir: to > from ? "Open Long" : "Close Long",
      from: Date.now(),
      at: Date.now(),
      orderKeys: [`o-${Math.random()}`],
    },
    to === 0 ? "out" : leverage
  )
}

async function copyWatches(): Promise<WatchPlan[]> {
  const rows = await database
    .select()
    .from(tradeSmartLadders)
    .where(eq(tradeSmartLadders.userId, copier))
  return rows.map((row) => row.plan as WatchPlan)
}

async function notes(): Promise<string[]> {
  const rows = await database
    .select()
    .from(tradeCopyNotes)
    .where(eq(tradeCopyNotes.userId, copier))
  return rows.map((row) => row.note)
}

/** The copy bought 1.11 SOL when Sam bought 27.7, and still holds it. */
async function alreadyCopied() {
  await database.insert(tradeCopyLegs).values({ copyId, marketKey: SOL, traderSz: 27.7 })
  await database.insert(tradeCopyFills).values({
    copierUserId: copier,
    walletId: "copier-wallet",
    fillId: "bought",
    copyId,
    protocol: "hyperliquid",
    real: false,
    marketKey: SOL,
    side: "buy",
    notionalUsd: 200,
    px: 180,
    sz: 1.11,
    at: Date.now(),
  })
  copierHeld = new Map([[SOL, { szi: 1.11, entryPx: 180 }]])
}

const legs = () =>
  database.select().from(tradeCopyLegs).where(eq(tradeCopyLegs.copyId, copyId))

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  copierHeld = new Map()
  mark = 180
  openPartClose.mockReset()
  openPartClose.mockResolvedValue({ kind: "chasing", sz: 0, px: 180 })
  writeTradeNotice.mockReset()
  writeTradeNotice.mockResolvedValue(undefined)

  copier = (await insertUser(database)).id
  await database.insert(tradeWallets).values({
    userId: copier,
    id: "copier-wallet",
    label: "Practice",
    kind: "paper",
    protocol: "hyperliquid",
    network: "mainnet",
    startingBalance: 10_000,
  })
  copyId = "copy-1"
  await database.insert(tradeCopies).values({
    id: copyId,
    copierUserId: copier,
    copierWalletId: "copier-wallet",
    traderAddress: SAM,
    protocol: "hyperliquid",
    dollarsPerTrade: 200,
    maxOpenUsd: 1_000,
    maxLeverage: 5,
    coins: null,
    priceAllowance: 0.01,
    lossLimitUsd: null,
    status: "active",
    createdAt: new Date(Date.now() - 60_000),
  })
})

afterEach(async () => {
  await client.close()
})

describe("a practice wallet copying a real trader", () => {
  it("places the same trade, scaled to the copier's dollars per trade", async () => {
    // Sam buys 27.7 SOL at $180, about $5,000, at 3x. Alex copies with $200.
    await samGoes(0, 27.7)

    const [plan] = await copyWatches()
    expect(plan).toMatchObject({
      copyId,
      side: "buy",
      // $200 at $180 is 1.111 SOL, floored to the market's two decimals.
      sz: 1.11,
      leverage: 3,
      maker: true,
      reduceOnly: false,
      chaseGiveUp: 0.01,
      triggerPx: 180,
      phase: "taking",
      traderTrade: { px: 180 },
    })
    expect(await legs()).toMatchObject([{ marketKey: SOL, traderSz: 27.7 }])
  })

  it("closes the same share when the trader closes part", async () => {
    await alreadyCopied()
    // Sam sells 11.08 of 27.7 SOL: 40 out of every 100.
    await samGoes(27.7, 16.62, { px: 198 })

    expect(openPartClose).toHaveBeenCalledTimes(1)
    const [userId, wallet, input] = openPartClose.mock.calls[0]
    expect(userId).toBe(copier)
    expect(wallet.id).toBe("copier-wallet")
    expect(input).toMatchObject({ marketKey: SOL, how: "limit", copyId })
    expect(input.size.unit).toBe("coins")
    expect(input.size.amount).toBeCloseTo(1.11 * 0.4, 6)
  })

  it("closes all of it when the trader's stop sells everything", async () => {
    await alreadyCopied()
    await samGoes(27.7, 0, { px: 170 })

    expect(openPartClose.mock.calls[0][2]).toMatchObject({
      size: { unit: "all" },
      how: "limit",
    })
    // Kept at nothing until the copy's own coins are gone; see `finishLeaving`.
    expect(await legs()).toMatchObject([{ traderSz: 0 }])
  })

  it("calls off its own unfinished buying, paused or not, when the trader closes", async () => {
    await samGoes(0, 27.7)
    // The chase was refused five times in a row and paused itself.
    const [row] = await database
      .select()
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.userId, copier))
    await database
      .update(tradeSmartLadders)
      .set({
        plan: { ...(row.plan as WatchPlan), paused: true, pauseReason: "Refused" },
      })
      .where(eq(tradeSmartLadders.id, row.id))

    await samGoes(27.7, 0)

    const [plan] = await copyWatches()
    expect(plan).toMatchObject({ phase: "stopping", paused: false })
    // Nothing was bought yet, so there was nothing to sell.
    expect(openPartClose).not.toHaveBeenCalled()
  })

  it("skips a copy that would break the copier's cap, and says so in the Journal", async () => {
    await database
      .update(tradeCopies)
      .set({ maxOpenUsd: 300 })
      .where(eq(tradeCopies.id, copyId))
    await alreadyCopied()
    await samGoes(27.7, 37.7)

    expect(await copyWatches()).toEqual([])
    expect(await notes()).toEqual([
      "This copy would bring your copied positions to $400, above your $300 limit.",
    ])
    // The trader's size is still followed, so a later sale measures right.
    expect(await legs()).toMatchObject([{ traderSz: 37.7 }])
  })

  it("skips a copy when the price already moved past the allowance", async () => {
    mark = 183
    await samGoes(0, 27.7)

    expect(await copyWatches()).toEqual([])
    expect(await notes()).toEqual([
      "SOL moved from $180 to $183 before the copy could start, more than the $1 in every $100 you allow.",
    ])
  })

  it("skips a trader's leverage above what the copier accepts", async () => {
    await samGoes(0, 27.7, { leverage: 10 })

    expect(await copyWatches()).toEqual([])
    expect(await notes()).toEqual(["Sam used 10x, above the 5x you accept."])
  })

  it("pauses without closing anything once the copy lost its limit", async () => {
    await database
      .update(tradeCopies)
      .set({ lossLimitUsd: 50 })
      .where(eq(tradeCopies.id, copyId))
    await database
      .insert(tradeCopyOrders)
      .values({ userId: copier, walletId: "copier-wallet", orderId: "lost", copyId, marketKey: SOL })
    await recordCopiedFills(
      database,
      copier,
      { id: "copier-wallet", kind: "paper", protocol: "hyperliquid" },
      [{ fillId: "l", orderId: "lost", marketKey: SOL, side: "sell", px: 130, sz: 1, closedPnl: -49.9, fee: 0.1, at: Date.now() }]
    )
    copierHeld = new Map([[SOL, { szi: 1.11, entryPx: 180 }]])
    await samGoes(27.7, 0)

    const [copy] = await database
      .select()
      .from(tradeCopies)
      .where(eq(tradeCopies.id, copyId))
    expect(copy).toMatchObject({ status: "paused", pausedReason: "loss-limit" })
    expect(openPartClose).not.toHaveBeenCalled()
    expect(writeTradeNotice).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: copier,
        title: "Copying Sam paused",
        href: expect.stringContaining(copyId),
      })
    )
  })
})

describe("the record of copied fills", () => {
  it("writes one row per copied fill, real money or practice, and charges nothing", async () => {
    await database.insert(tradeWallets).values({
      userId: copier,
      id: "copier-real",
      label: "Real",
      kind: "live",
      protocol: "hyperliquid",
      network: "mainnet",
      startingBalance: 1_000,
      address: "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd",
    })
    await database.insert(tradeCopyOrders).values([
      { userId: copier, walletId: "copier-real", orderId: "open", copyId, marketKey: SOL },
      { userId: copier, walletId: "copier-real", orderId: "close", copyId, marketKey: SOL },
      { userId: copier, walletId: "copier-wallet", orderId: "practice", copyId, marketKey: SOL },
    ])
    const real = { id: "copier-real", kind: "live" as const, protocol: "hyperliquid" as const }
    const practice = { id: "copier-wallet", kind: "paper" as const, protocol: "hyperliquid" as const }
    const base = { marketKey: SOL, closedPnl: 0, fee: 0, at: Date.now() }
    await recordCopiedFills(database, copier, real, [
      { ...base, fillId: "a", orderId: "open", side: "buy", px: 180, sz: 200 / 180 },
      { ...base, fillId: "b", orderId: "close", side: "sell", px: 198, sz: 200 / 180, closedPnl: 20 },
      // A fill of the copier's own order is not a copy and gets no row.
      { ...base, fillId: "c", orderId: "by-hand", side: "buy", px: 180, sz: 1 },
    ])
    // Repeating the same fills changes nothing.
    await recordCopiedFills(database, copier, real, [
      { ...base, fillId: "a", orderId: "open", side: "buy", px: 180, sz: 200 / 180 },
    ])
    await recordCopiedFills(database, copier, practice, [
      { ...base, fillId: "p", orderId: "practice", side: "buy", px: 180, sz: 1 },
    ])

    const rows = await database
      .select()
      .from(tradeCopyFills)
      .where(and(eq(tradeCopyFills.copierUserId, copier), eq(tradeCopyFills.copyId, copyId)))
      .orderBy(tradeCopyFills.fillId)
    expect(rows.map((row) => [row.fillId, row.real, row.feeUsd, row.traderShareUsd])).toEqual([
      ["a", true, 0, 0],
      ["b", true, 0, 0],
      ["p", false, 0, 0],
    ])
    expect(rows[1]).toMatchObject({ traderAddress: SAM, traderUserId: null, closedPnl: 20 })
  })
})
