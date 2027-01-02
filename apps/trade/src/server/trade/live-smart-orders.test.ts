import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { WalletPosition } from "@/lib/protocols/contracts"
import type { DcaParams, LadderPlan } from "@/lib/trade/dca"
import type { SignalPlan } from "@/lib/trade/signal-order"
import type { TradeWallet } from "@/lib/trade/wallets"
import { encryptSecret } from "@/server/auth/encryption"
import { type CustomShellDb } from "@/server/db"
import {
  createTestDatabase,
  insertUser,
  insertWorkspace,
} from "@/server/test-support"
import { customShellNotifications } from "@/server/schema"
import { defaultGridParams, type GridPlan } from "@/lib/trade/grid"
import type { WatchPlan } from "@/lib/trade/watch-order"
import {
  cancelLiveGridRest,
  moveLiveGridExit,
  moveLiveGridRange,
  placeLiveGridOrder,
  reshapeLiveGrid,
  setLiveGridFollow,
  updateLiveGridEnd,
  updateLiveGridStop,
} from "@/server/trade/live-grid-orders"
import { endGridByHand } from "@/server/trade/grid-hand-over"
import {
  createPlanPostgresDatabase,
  deferred,
} from "@/server/trade/test-postgres"
import { withWalletPlanWrite } from "@/server/trade/db"
import {
  cancelLiveFlowLadderRemainder,
  nothingStood,
  cancelLiveFlowLadderRest,
  cancelLiveLadderRest,
  cancelLiveSignalRest,
  liveFreeCash,
  placeLiveDcaLadder,
  noteRowFailure,
  reconcileLiveLadders,
  reconcileLiveLaddersOnce,
  reshapeLiveLadder,
  resetRefusalHolds,
  resetRowFailureHolds,
  updateLiveLadderExits,
} from "@/server/trade/live-smart-orders"
import { resetWatchChaseGate } from "@/server/trade/smart-watch"
import { loadLiveRefusals } from "@/server/trade/live-fills"
import { POST_ONLY_RETRY_NOTE, POST_ONLY_PAUSED_NOTE } from "@/lib/trade/live"
import { clearMarketRulesCache } from "@/server/trade/market-rules"
import { dropEngineExchangeReads } from "@/server/trade/engine-exchange-reads"
import { cancelLiveOrder, placeLiveOrder } from "@/server/trade/live-orders"
import {
  tradeCopies,
  tradeCopyNotes,
  tradeCopyOrders,
  tradeLiveFills,
  tradeLiveJournal,
  tradeFlowRunOrders,
  tradeGridOrderRungs,
  tradeSmartLadders,
  tradeWallets,
  tradeWorkerHeartbeats,
} from "@/server/trade/schema"

const prices = vi.fn()
const account = vi.fn()
const portfolio = vi.fn()
const fills = vi.fn()
const fillsNeedRecovery = vi.fn()
const place = vi.fn()
const cancel = vi.fn()
const close = vi.fn()
const setBrackets = vi.fn()
const { recoverHyperliquidClientOrder, rememberUsedVenue, walletFeedHasSpoken } = vi.hoisted(() => ({
  recoverHyperliquidClientOrder: vi.fn(),
  rememberUsedVenue: vi.fn(),
  walletFeedHasSpoken: vi.fn(),
}))
let marketFloor: number | null = null
let marketMaxLeverage = 50

// Only `getProtocol` is replaced. The rest of the module comes through as
// itself, because `ordersOf` and its siblings live here too — a mock that
// listed just this one left them undefined, and every live test died on a
// call to nothing.
vi.mock("@/server/protocols/registry", async (importOriginal) => {
  const gridStops: Record<string, "exchange" | "watched"> = {
    lighter: "exchange",
  }
  // What only some venues offer, looked up by id as the real registry does.
  const fixedSizeStops = new Set(["lighter"])
  // Hyperliquid pushes its fills, as the real registry says. Without this the
  // Journal's background sweep read fill history whenever it happened to run
  // before a test's check, even with the pushed feed saying it was current.
  const pushedFills = new Set(["hyperliquid"])
  const recoverers: Record<string, typeof recoverHyperliquidClientOrder> = {
    hyperliquid: recoverHyperliquidClientOrder,
  }
  const { isHyperliquidPostOnlyRefusal } = await import(
    "@/server/protocols/hyperliquid/refusals"
  )
  const postOnlyRefusers: Record<string, (error: unknown) => boolean> = {
    hyperliquid: isHyperliquidPostOnlyRefusal,
  }
  return {
    ...(await importOriginal<object>()),
    getProtocol: (id: string) => ({
      id,
      label: "Hyperliquid",
      capabilities: { gridStop: gridStops[id] ?? "exchange" },
      markets: {
        fetch: async () => ({
          protocol: "hyperliquid",
          protocolLabel: "Hyperliquid",
          network: "testnet",
          networkLabel: "Testnet",
          rows: [
            {
              key: "hyperliquid:testnet:BTC",
              marketId: "BTC",
              symbol: "BTC",
              subExchange: null,
              category: "crypto",
              sizeDecimals: 3,
              minOrderValueUsd: marketFloor,
              maxLeverage: marketMaxLeverage,
              isolatedOnly: false,
              iconUrl: null,
              price: 100,
              change24h: null,
              volume24hUsd: 0,
              fundingHourly: null,
              openInterestUsd: null,
            },
          ],
        }),
        prices,
        candles: async () => [],
        roundPx: (px: number) => px,
      },
      account: { fetch: account },
      orders: {
        ...(fixedSizeStops.has(id) ? { fixedSizeStops: true } : {}),
        ...(pushedFills.has(id) ? { watchFills: () => {} } : {}),
        ...(recoverers[id] ? { recoverClientOrder: recoverers[id] } : {}),
        ...(postOnlyRefusers[id] ? { postOnlyRefused: postOnlyRefusers[id] } : {}),
        portfolio,
        fills,
        fillsNeedRecovery,
        place,
        cancel,
        close,
        setBrackets,
      },
    }),
  }
})

vi.mock("@/server/protocols/hyperliquid/orders", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  recoverHyperliquidClientOrder,
  rememberUsedVenue,
}))
vi.mock("@/server/protocols/hyperliquid/user-markets", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  walletFeedHasSpoken,
}))

const MARKET = "hyperliquid:testnet:BTC"
const LIGHTER_MARKET = "lighter:mainnet:BTC"
const ADDRESS = "0x1234567890abcdef1234567890abcdef12345678"
const KEY = "ab".repeat(32)

let client: { close: () => Promise<void>; waitForLock?: () => Promise<void> }
let database: CustomShellDb
let userId: string
let wallet: TradeWallet

function params(over: Partial<DcaParams> = {}): DcaParams {
  return {
    rungs: [{ deviation: 5 }, { deviation: 8 }],
    cascade: null,
    entryLimit: null,
    baseDetection: {
      searchBars: 36,
      holdBars: 8,
      withTrendOnly: true,
      minBarsApart: 20,
    },
    maxPositionPct: 20,
    sizeMultiplier: 2,
    compound: true,
    leverage: 1,
    maxOrderVolPct: 0,
    twoGreen: false,
    marketBuyFirst: false,
    // Inert: every ladder watches its rungs now, whatever this says. Still
    // here only because the saved-settings type carries the field.
    rungEntry: "limit",
    anchor: "click",
    takeProfit: null,
    stopLoss: null,
    ...over,
  }
}

function gridState(over: Partial<GridPlan> = {}): GridPlan {
  const levels = [80, 85].map((buyPx) => ({
    buyPx,
    sellPx: buyPx + 5,
    sz: 1,
    budget: buyPx,
    heldSz: 0,
    status: "waiting" as const,
    armed: true,
    dead: false,
    cycles: 0,
  }))
  return {
    handSetAt: null,
    direction: "long",
    reverseWhenStopped: false,
    reversedFrom: null,
    reverseFailReason: null,
    topPx: 90,
    bottomPx: 80,
    takeProfitPx: null,
    spacing: "even",
    sizing: "even",
    potPct: 20,
    maxOrderVolPct: 0,
    startedAt: Date.now() - 60_000,
    sizeDecimals: 3,
    priceTick: null,
    minOrderValueUsd: 10,
    leverage: 1,
    maxLeverage: 50,
    levels,
    carriedLevels: [],
    stopLoss: { mode: "percent", underPct: 5, px: null, base: null },
    baseDetection: defaultGridParams().baseDetection,
    baseWatch: null,
    aimedSlPx: null,
    pairedStop: null,
    seenFillsTo: 0,
    cycles: 0,
    follow: false,
    followDown: false,
    pairOut: false,
    entered: false,
    shifts: 0,
    downShifts: 0,
    carriedSoFar: 0,
    closedReason: null,
    ...over,
    manualSizing: over.manualSizing ?? false,
    manualRungPcts: over.manualRungPcts ?? null,
  }
}

/**
 * A live watch on a level the price has already gone past, so the next pass
 * takes the market rather than resting anything.
 */
async function watchThroughTheLevel(
  over: Partial<WatchPlan> = {}
): Promise<void> {
  const plan: WatchPlan = {
    triggerPx: 100,
    side: "buy",
    sz: 1,
    leverage: 1,
    maxLeverage: 50,
    sizeDecimals: 3,
    minOrderSize: null,
    minOrderValueUsd: null,
    priceTick: null,
    tpPx: null,
    slPx: null,
    reduceOnly: false,
    riskSized: false,
    maker: false,
    heldAtStart: 0,
    chaseGiveUp: 0,
    phase: "waiting",
    sent: false,
    orderId: null,
    orderPx: null,
    missingSince: 0,
    heldWhenPlaced: 0,
    ownSz: null,
    ownStop: null,
    chasedAt: 0,
    chases: 0,
    startedAt: Date.now() - 10_000,
    ...over,
  }
  await database.insert(tradeSmartLadders).values({
    userId,
    id: "watch-1",
    walletId: "live-1",
    marketKey: MARKET,
    kind: "watch",
    status: "active",
    plan,
    createdAt: new Date(Date.now() - 10_000),
    updatedAt: new Date(Date.now() - 10_000),
  })
  portfolio.mockResolvedValue({ positions: [], orders: [] })
  // Cheaper than the level. "Get me in, I will pay up to 100" is already met.
  prices.mockResolvedValue(new Map([["BTC", 94]]))
}

const chasePosition = {
  marketId: "BTC", szi: -2, entryPx: 100, leverage: 1, marginUsed: 200,
  liquidationPx: null, targets: [], tpPx: null, tpSz: null, tpOrderId: null,
  slPx: null, slOrderId: null, protectionOrderIds: [],
}

/** A live watch mid-chase: its order is resting and the gates are long open. */
async function chasingWatch(): Promise<void> {
  const plan: WatchPlan = {
    triggerPx: 100,
    side: "buy",
    sz: 1,
    leverage: 1,
    maxLeverage: 50,
    sizeDecimals: 3,
    minOrderSize: null,
    minOrderValueUsd: null,
    priceTick: null,
    tpPx: null,
    slPx: null,
    reduceOnly: true,
    riskSized: false,
    maker: true,
    heldAtStart: 2,
    chaseGiveUp: 0,
    phase: "taking",
    sent: true,
    orderId: "ord-old",
    orderPx: 100,
    missingSince: 0,
    heldWhenPlaced: 0,
    ownSz: null,
    ownStop: null,
    chasedAt: Date.now() - 60_000,
    chases: 0,
    startedAt: Date.now() - 120_000,
  }
  await database.insert(tradeSmartLadders).values({
    userId,
    id: "watch-1",
    walletId: "live-1",
    marketKey: MARKET,
    kind: "watch",
    status: "active",
    plan,
    createdAt: new Date(Date.now() - 120_000),
    updatedAt: new Date(Date.now() - 60_000),
  })
  // The order really is resting, exactly as the exchange would report it.
  portfolio.mockResolvedValue({
    positions: [chasePosition],
    orders: [
      {
        orderId: "ord-old",
        marketId: "BTC",
        side: "buy",
        px: 100,
        sz: 1,
        reduceOnly: true,
        maker: true,
        heldAtStart: 2,
      },
    ],
  })
  // Price walked up, so the chase wants to re-price the resting buy.
  prices.mockResolvedValue(new Map([["BTC", 105]]))
}

/** The working order belongs to a copy, whose fills are told apart by order id. */
async function madeByACopy() {
  await database
    .update(tradeSmartLadders)
    .set({ plan: { ...(await watchPlanNow()), copyId: "a-copy" } })
    .where(eq(tradeSmartLadders.userId, userId))
}
const copyOrders = async () =>
  (await database.select().from(tradeCopyOrders)).map((row) => row.orderId)

async function watchPlanNow(): Promise<WatchPlan> {
  const rows = await database
    .select()
    .from(tradeSmartLadders)
    .where(eq(tradeSmartLadders.id, "watch-1"))
  expect(rows).toHaveLength(1)
  return rows[0].plan as WatchPlan
}

async function ladder(): Promise<LadderPlan> {
  const rows = await database
    .select()
    .from(tradeSmartLadders)
    .where(eq(tradeSmartLadders.userId, userId))
  expect(rows).toHaveLength(1)
  return rows[0].plan as LadderPlan
}

beforeEach(async () => {
  const testDb = process.env.TRADE_TEST_POSTGRES_URL
    ? await createPlanPostgresDatabase()
    : await createTestDatabase()
  client = testDb.client
  database = testDb.db
  clearMarketRulesCache()
  resetWatchChaseGate()
  // Held per wallet and market in module state, so one test's refused buy
  // silently skipped the next test's.
  resetRefusalHolds()
  resetRowFailureHolds()
  marketFloor = null
  marketMaxLeverage = 50
  process.env.CUSTOM_SHELL_SECRET_ENCRYPTION_KEY = "a test-only secret"
  for (const mock of [
    prices,
    account,
    portfolio,
    fills,
    fillsNeedRecovery,
    place,
    cancel,
    close,
    setBrackets,
    recoverHyperliquidClientOrder,
    rememberUsedVenue,
    walletFeedHasSpoken,
  ]) {
    mock.mockReset()
  }
  prices.mockResolvedValue(new Map([["BTC", 100]]))
  account.mockResolvedValue({
    equity: 1_000,
    free: 1_000,
    inTrades: 0,
    openProfit: 0,
  })
  portfolio.mockResolvedValue({ positions: [], orders: [] })
  fills.mockResolvedValue([])
  fillsNeedRecovery.mockReturnValue(true)
  cancel.mockResolvedValue(undefined)
  close.mockResolvedValue({ avgPx: null, filledSz: null })
  setBrackets.mockResolvedValue({ slOrderId: null })
  recoverHyperliquidClientOrder.mockResolvedValue({ found: false, orderId: null })

  userId = (await insertUser(database)).id
  await database.insert(tradeWallets).values({
    userId,
    id: "live-1",
    label: "Live test",
    kind: "live",
    status: "active",
    protocol: "hyperliquid",
    network: "testnet",
    startingBalance: 1_000,
    address: ADDRESS,
    agentKeyEncrypted: encryptSecret(KEY),
  })
  await database.insert(tradeWorkerHeartbeats).values({
    id: "market-first-engine",
    kind: "ladders",
    startedAt: new Date(),
    lastSeenAt: new Date(),
    role: "leader",
    meta: {
      dcaMarketFirst: true,
      dcaMarketFirstExit: true,
      dcaLastRungStop: true,
    },
  })
  wallet = {
    id: "live-1",
    label: "Live test",
    kind: "live",
    status: "active",
    protocol: "hyperliquid",
    network: "testnet",
    startingBalance: 1_000,
    address: ADDRESS,
    hasKey: true,
    keyValidUntil: null,
  }
  dropEngineExchangeReads(wallet)
})

afterEach(async () => {
  await client.close()
})

describe("live Smart orders", () => {
  describe("wallet plan concurrency", () => {
    async function seedGrid() {
      await database.insert(tradeSmartLadders).values({
        id: "concurrent-grid",
        userId,
        walletId: wallet.id,
        marketKey: MARKET,
        kind: "grid",
        status: "active",
        plan: gridState(),
      })
    }

    async function expectStopped() {
      const [row] = await database
        .select()
        .from(tradeSmartLadders)
        .where(eq(tradeSmartLadders.id, "concurrent-grid"))
      expect(
        (row.plan as GridPlan).levels.every(
          (level) => level.status === "cancelled"
        )
      ).toBe(true)
      expect(place).not.toHaveBeenCalled()
    }

    it("keeps Stop after a worker pass already reading the plan", async () => {
      await seedGrid()
      const entered = deferred()
      const release = deferred()
      portfolio.mockImplementationOnce(async () => {
        entered.resolve()
        await release.promise
        return { positions: [], orders: [] }
      })
      const pass = reconcileLiveLadders(userId, wallet)
      await entered.promise
      const stop = cancelLiveGridRest(userId, wallet, {
        gridId: "concurrent-grid",
      })
      try {
        await client.waitForLock?.()
        expect(portfolio).toHaveBeenCalledTimes(1)
      } finally {
        release.resolve()
        await pass
      }
      expect(await stop).toEqual({ cancelled: 2 })
      await reconcileLiveLadders(userId, wallet)
      await expectStopped()
    })

    it("reads Stop when the worker arrives after the cancellation", async () => {
      await seedGrid()
      const entered = deferred()
      const release = deferred()
      const stop = withWalletPlanWrite(userId, wallet.id, async () => {
        const result = await cancelLiveGridRest(userId, wallet, {
          gridId: "concurrent-grid",
        })
        entered.resolve()
        await release.promise
        return result
      })
      await entered.promise
      const pass = reconcileLiveLadders(userId, wallet)
      try {
        await client.waitForLock?.()
      } finally {
        release.resolve()
        await stop
      }
      await pass
      await expectStopped()
    })

    it("reports no waiting buys to a second Stop", async () => {
      await seedGrid()
      const results = await Promise.all([
        cancelLiveGridRest(userId, wallet, { gridId: "concurrent-grid" }),
        cancelLiveGridRest(userId, wallet, { gridId: "concurrent-grid" }),
      ])
      expect(results.map((result) => result.cancelled).sort()).toEqual([0, 2])
      await expectStopped()
    })
  })

  describe("a rung the wallet cannot pay for", () => {
    it("says so once when it starts being skipped, and again only for a new rung", async () => {
      await insertWorkspace(database, { userId })
      await database.insert(tradeSmartLadders).values({
        id: "cash-skip-grid",
        userId,
        walletId: wallet.id,
        marketKey: MARKET,
        kind: "grid",
        status: "active",
        plan: gridState({ entered: true }),
      })
      account.mockResolvedValue({
        equity: 1_000,
        free: 0,
        inTrades: 1_000,
        openProfit: 0,
      })
      const pass = async (price: number) => {
        prices.mockResolvedValue(new Map([["BTC", price]]))
        await database
          .update(tradeSmartLadders)
          .set({ updatedAt: new Date(Date.now() - 3_000) })
          .where(eq(tradeSmartLadders.id, "cash-skip-grid"))
        dropEngineExchangeReads(wallet)
        await reconcileLiveLadders(userId, wallet)
      }

      // $84 reaches the $85 rung only.
      await pass(84)
      await pass(84)
      let notices = await database.select().from(customShellNotifications)
      expect(notices).toHaveLength(1)
      expect(notices[0].message).toBe("BTC grid skipped Rung 1")
      expect(notices[0].detail).toContain("needs $85.00")
      expect(notices[0].detail).toContain("Live test had $0.00 free")

      // $79 reaches the $80 rung as well: one more notice, for that rung.
      await pass(79)
      notices = await database.select().from(customShellNotifications)
      expect(notices).toHaveLength(2)
      expect(place).not.toHaveBeenCalled()
    })

    it("says nothing when the wallet's money could not be read, and still speaks on the next real shortage", async () => {
      await insertWorkspace(database, { userId })
      await database.insert(tradeSmartLadders).values({
        id: "cash-unknown-grid",
        userId,
        walletId: wallet.id,
        marketKey: MARKET,
        kind: "grid",
        status: "active",
        plan: gridState({ entered: true }),
      })
      const pass = async () => {
        prices.mockResolvedValue(new Map([["BTC", 84]]))
        await database
          .update(tradeSmartLadders)
          .set({ updatedAt: new Date(Date.now() - 3_000) })
          .where(eq(tradeSmartLadders.id, "cash-unknown-grid"))
        dropEngineExchangeReads(wallet)
        await reconcileLiveLadders(userId, wallet)
      }

      // The exchange refuses the account read: the rung waits, unannounced.
      account.mockRejectedValue(new Error("KUCOIN_AUTH"))
      await pass()
      expect(place).not.toHaveBeenCalled()
      expect(await database.select().from(customShellNotifications)).toHaveLength(0)

      // The next read is real and really has nothing free: that one is news.
      account.mockResolvedValue({
        equity: 1_000,
        free: 0,
        inTrades: 1_000,
        openProfit: 0,
      })
      await pass()
      const notices = await database.select().from(customShellNotifications)
      expect(notices).toHaveLength(1)
      expect(notices[0].message).toBe("BTC grid skipped Rung 1")
    })
  })

  describe("a real wallet's free money", () => {
    it("is the exchange's own figure, with no open loss taken off a second time", () => {
      // KuCoin says $100 is free, and its $100 already allows for the open
      // 10 coins bought at $100 now marked at $84 ($160 down).
      const position = {
        id: MARKET,
        walletId: wallet.id,
        marketKey: MARKET,
        szi: 10,
        entryPx: 100,
        leverage: 2,
        maxLeverage: 50,
        targets: [],
        tpPx: null,
        slPx: null,
        feesPaid: 0,
        updatedAt: Date.now(),
      }
      const book = {
        cash: 100 + (10 * 100) / 2,
        positions: new Map([[MARKET, position]]),
        marks: new Map([[MARKET, 84]]),
      } as unknown as Parameters<typeof liveFreeCash>[0]
      expect(liveFreeCash(book)).toBeCloseTo(100, 9)
    })
  })

  describe("ending a grid by hand", () => {
    /** Bought at $85 and selling at $90, with the $80 level still waiting. */
    async function seedHoldingGrid(over: Partial<GridPlan> = {}) {
      const plan = gridState(over)
      plan.levels[1] = { ...plan.levels[1], status: "holding", heldSz: 1 }
      await database.insert(tradeSmartLadders).values({
        id: "held-grid",
        userId,
        walletId: wallet.id,
        marketKey: MARKET,
        kind: "grid",
        status: "active",
        plan,
      })
      prices.mockResolvedValue(new Map([["BTC", 88]]))
      portfolio.mockResolvedValue({
        positions: [{ ...chasePosition, szi: 1, entryPx: 85, slOrderId: "stop-1" }],
        orders: [],
      })
    }

    async function rows() {
      return await database
        .select()
        .from(tradeSmartLadders)
        .where(eq(tradeSmartLadders.userId, userId))
    }

    it("takes back the grid's resting stop and keeps its sell as a manual order", async () => {
      await seedHoldingGrid({ fixedStopOrderId: "stop-1" })

      const ended = await endGridByHand(userId, wallet, { gridId: "held-grid" })

      expect(ended).toEqual({ cancelled: 1, kept: 1, dropped: 0 })
      expect(cancel).toHaveBeenCalledWith(
        "testnet",
        expect.anything(),
        expect.objectContaining({ orderId: "stop-1" })
      )
      const all = await rows()
      const grid = all.find((row) => row.kind === "grid")
      expect(grid?.status).toBe("done")
      expect((grid?.plan as GridPlan).fixedStopOrderId).toBeNull()
      const watches = all.filter((row) => row.kind === "watch")
      expect(watches).toHaveLength(1)
      expect(watches[0].plan).toMatchObject({
        side: "sell",
        triggerPx: 90,
        triggerDirection: "up",
        sz: 1,
        reduceOnly: true,
        phase: "waiting",
      })
      expect(place).not.toHaveBeenCalled()
    })

    it("changes nothing when the exchange will not take the stop back", async () => {
      await seedHoldingGrid({ fixedStopOrderId: "stop-1" })
      cancel.mockRejectedValue(new Error("busy"))

      await expect(
        endGridByHand(userId, wallet, { gridId: "held-grid" })
      ).rejects.toThrow("SMART_GRID_STOP_NOT_CANCELLED")

      const all = await rows()
      expect(all.filter((row) => row.kind === "watch")).toHaveLength(0)
      const grid = all.find((row) => row.kind === "grid")
      expect(grid?.status).toBe("active")
      expect((grid?.plan as GridPlan).levels[1].status).toBe("holding")
    })
  })

  it("shares one account and portfolio read across nearby passes and wallets", async () => {
    const placed = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params(),
    })
    const [saved] = await database
      .select()
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, placed.ladder.id))
    await database.insert(tradeWallets).values({
      userId,
      id: "live-2",
      label: "Same account",
      kind: "live",
      status: "active",
      protocol: wallet.protocol,
      network: wallet.network,
      startingBalance: 1_000,
      address: ADDRESS,
      agentKeyEncrypted: encryptSecret(KEY),
    })
    await database.insert(tradeSmartLadders).values({
      ...saved,
      id: "ladder-2",
      walletId: "live-2",
    })
    const sameAccount = { ...wallet, id: "live-2", label: "Same account" }
    dropEngineExchangeReads(wallet)
    account.mockClear()
    portfolio.mockClear()

    await reconcileLiveLadders(userId, wallet)
    await reconcileLiveLadders(userId, sameAccount)
    await reconcileLiveLadders(userId, wallet)

    expect(account).toHaveBeenCalledTimes(1)
    expect(portfolio).toHaveBeenCalledTimes(1)
  })

  it("does not hold a failed account or portfolio read", async () => {
    await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params(),
    })
    dropEngineExchangeReads(wallet)
    account.mockClear()
    portfolio.mockClear()
    account.mockRejectedValueOnce(new Error("account refused"))
    portfolio.mockRejectedValueOnce(new Error("portfolio refused"))
    const logged = vi.spyOn(console, "error").mockImplementation(() => {})

    try {
      await expect(reconcileLiveLadders(userId, wallet)).rejects.toThrow(
        "portfolio refused"
      )
      await expect(
        reconcileLiveLadders(userId, wallet)
      ).resolves.toBeUndefined()
    } finally {
      logged.mockRestore()
    }

    expect(account).toHaveBeenCalledTimes(2)
    expect(portfolio).toHaveBeenCalledTimes(2)
  })

  it("drops held reads after an order is placed or cancelled", async () => {
    await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params(),
    })
    dropEngineExchangeReads(wallet)
    account.mockClear()
    portfolio.mockClear()

    await reconcileLiveLadders(userId, wallet)
    place.mockResolvedValue({
      status: "resting",
      orderId: "fresh-order",
      avgPx: null,
      filledSz: null,
    })
    await placeLiveOrder(userId, {
      aimedPx: "sent",
      walletId: wallet.id,
      marketKey: MARKET,
      side: "buy",
      px: 90,
      sz: 1,
      leverage: 1,
      reduceOnly: false,
      tpPx: null,
      slPx: null,
      restingOnly: true,
    })
    await reconcileLiveLadders(userId, wallet)
    await cancelLiveOrder(userId, {
      walletId: wallet.id,
      marketKey: MARKET,
      orderId: "fresh-order",
    })
    await reconcileLiveLadders(userId, wallet)

    expect(account).toHaveBeenCalledTimes(3)
    expect(portfolio).toHaveBeenCalledTimes(4)
  })

  it("places a grid through the requests kept back after background reads are full", async () => {
    prices.mockImplementationOnce(
      async (
        _network: string,
        _marketIds: readonly string[],
        options?: { forOrder?: boolean }
      ) => {
        if (!options?.forOrder) throw new Error("EXCHANGE_BUSY")
        return new Map([["BTC", 100]])
      }
    )

    await expect(
      placeLiveGridOrder(userId, wallet, {
        marketKey: MARKET,
        topPx: 108,
        bottomPx: 92,
        params: defaultGridParams(),
      })
    ).resolves.toMatchObject({ levels: 12, grid: { status: "active" } })

    expect(prices).toHaveBeenCalledWith(wallet.network, ["BTC"], {
      forOrder: true,
    })
  })

  it("sends nothing to the exchange when placing — every rung is watched", async () => {
    const result = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params(),
    })

    expect(result).toMatchObject({
      placed: 2,
      passed: 0,
      ladder: { kind: "dca", marketKey: MARKET, status: "active" },
    })
    // Not one order. A resting rung ties up real margin for a buy that may
    // never happen; the engine sends the order when price reaches the rung.
    expect(place).not.toHaveBeenCalled()
    expect(prices).toHaveBeenCalledWith(wallet.network, ["BTC"], {
      forOrder: true,
    })
    const plan = await ladder()
    expect("marketBuyFirst" in plan).toBe(false)
    expect(plan.rungs.map((rung) => rung.status)).toEqual([
      "waiting",
      "waiting",
    ])
    expect(plan.rungs.map((rung) => rung.orderId)).toEqual([null, null])
  })

  it("queues rung 1 for the engine and leaves rung 2 watched", async () => {
    place.mockResolvedValue({
      status: "filled",
      orderId: "first-rung",
      avgPx: 100,
      filledSz: null,
    })

    const result = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({ marketBuyFirst: true }),
    })

    expect(place).not.toHaveBeenCalled()
    expect(result).toMatchObject({
      placed: 2,
      passed: 0,
      marketFirst: "queued",
    })
    expect(result.ladder.plan.rungs.map((rung) => rung.status)).toEqual([
      "waiting",
      "waiting",
    ])

    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.id, result.ladder.id))
    await reconcileLiveLadders(userId, wallet)

    expect(place).toHaveBeenCalledWith(
      wallet.network,
      expect.anything(),
      expect.objectContaining({
        marketId: "BTC",
        side: "buy",
        kind: "market",
      })
    )
    expect((await ladder()).rungs.map((rung) => rung.status)).toEqual([
      "filled",
      "waiting",
    ])
    expect((await ladder()).marketBuyFirst).toBe(true)
  })

  it("buys rung 1 before placing its previous-rung sell", async () => {
    place
      .mockResolvedValueOnce({
        status: "filled",
        orderId: "first-rung",
        avgPx: 102,
        filledSz: null,
      })
      .mockResolvedValueOnce({
        status: "resting",
        orderId: "first-exit",
        avgPx: null,
        filledSz: null,
      })

    const result = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({
        marketBuyFirst: true,
        marketFirstExitPct: 10,
        takeProfit: { mode: "prevRung", pct: 2 },
      }),
    })

    expect(result.marketFirst).toBe("queued")
    expect(result.ladder.plan.rungs[0]).toMatchObject({
      status: "waiting",
      sellOrderId: null,
    })
    expect(place).not.toHaveBeenCalled()

    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.id, result.ladder.id))
    await reconcileLiveLadders(userId, wallet)

    const boughtPlan = await ladder()
    expect(boughtPlan.rungs[0]).toMatchObject({
      status: "filled",
      sellOrderId: null,
    })
    expect(place).toHaveBeenCalledTimes(1)
    expect(place).toHaveBeenLastCalledWith(
      wallet.network,
      expect.anything(),
      expect.objectContaining({ side: "buy", kind: "market" })
    )

    const bought = boughtPlan.rungs[0]
    portfolio.mockResolvedValue({
      positions: [
        {
          marketId: "BTC",
          szi: bought.sz,
          entryPx: 102,
          leverage: 1,
          marginUsed: bought.budget,
          liquidationPx: null,
          targets: [],
          tpPx: null,
          tpSz: null,
          tpOrderId: null,
          slPx: null,
          slOrderId: null,
          protectionOrderIds: [],
        },
      ],
      orders: [],
    })
    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.id, result.ladder.id))

    await reconcileLiveLadders(userId, wallet)

    expect(place).toHaveBeenCalledTimes(2)
    expect(place).toHaveBeenLastCalledWith(
      wallet.network,
      expect.anything(),
      expect.objectContaining({
        side: "sell",
        kind: "postOnly",
        px: expect.any(Number),
      })
    )
    const exitRequest = place.mock.calls[1]?.[2]
    expect(exitRequest?.px).toBeCloseTo(112.2, 9)
    expect((await ladder()).rungs[0].sellOrderId).toBe("first-exit")
  })

  it("keeps a live nearest-rung target above the market-first buy", async () => {
    prices.mockResolvedValue(new Map([["BTC", 200]]))
    place.mockResolvedValue({
      status: "filled",
      orderId: "first-rung",
      avgPx: 200,
      filledSz: null,
    })

    const result = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 200,
      interval: "1m",
      params: params({
        marketBuyFirst: true,
        takeProfit: { mode: "nearestRung", pct: 2 },
      }),
    })
    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.id, result.ladder.id))
    await reconcileLiveLadders(userId, wallet)

    const bought = (await ladder()).rungs[0]
    portfolio.mockResolvedValue({
      positions: [
        {
          marketId: "BTC",
          szi: bought.sz,
          entryPx: 200,
          leverage: 1,
          marginUsed: bought.budget,
          liquidationPx: null,
          targets: [],
          tpPx: null,
          tpSz: null,
          tpOrderId: null,
          slPx: null,
          slOrderId: null,
          protectionOrderIds: [],
        },
      ],
      orders: [],
    })
    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.id, result.ladder.id))

    await reconcileLiveLadders(userId, wallet)

    expect(setBrackets).toHaveBeenCalledWith(
      wallet.network,
      expect.anything(),
      expect.objectContaining({
        targets: [expect.objectContaining({ px: expect.any(Number) })],
      })
    )
    const target = setBrackets.mock.calls.at(-1)?.[2]?.targets?.[0]?.px
    expect(target).toBeCloseTo(210, 9)
  })

  it("sends a live limit-exit as a post-only sell, never a target", async () => {
    prices.mockResolvedValue(new Map([["BTC", 200]]))
    place.mockResolvedValue({
      status: "filled",
      orderId: "first-rung",
      avgPx: 200,
      filledSz: null,
    })
    const result = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 200,
      interval: "1m",
      params: params({
        marketBuyFirst: true,
        takeProfit: { mode: "firstRung", pct: 2, limit: true },
      }),
    })
    const settleAgain = async () => {
      await database
        .update(tradeSmartLadders)
        .set({ updatedAt: new Date(Date.now() - 3_000) })
        .where(eq(tradeSmartLadders.id, result.ladder.id))
      await reconcileLiveLadders(userId, wallet)
    }
    await settleAgain()
    const bought = (await ladder()).rungs[0]
    portfolio.mockResolvedValue({
      positions: [
        {
          marketId: "BTC",
          szi: bought.sz,
          entryPx: 200,
          leverage: 1,
          marginUsed: bought.budget,
          liquidationPx: null,
          targets: [],
          tpPx: null,
          tpSz: null,
          tpOrderId: null,
          slPx: null,
          slOrderId: null,
          protectionOrderIds: [],
        },
      ],
      orders: [],
    })
    place.mockClear()
    setBrackets.mockClear()
    place.mockResolvedValue({ status: "resting", orderId: "limit-exit" })

    await settleAgain()

    expect(place).toHaveBeenCalledTimes(1)
    const sell = place.mock.calls[0]?.[2]
    expect(sell).toMatchObject({
      side: "sell",
      kind: "postOnly",
      reduceOnly: true,
    })
    expect(sell?.px).toBeCloseTo(210, 9)
    expect(sell?.sz).toBeCloseTo(bought.sz, 9)
    for (const call of setBrackets.mock.calls) {
      expect(call[2]?.targets ?? []).toEqual([])
    }
    expect((await ladder()).limitExitOrder).toMatchObject({
      orderId: "limit-exit",
      aimPx: 210,
    })

    // Half of it sells and the rest keeps resting. The order on the book is
    // already the right size for what is left, so it stays: cancelling it
    // would forget the half that sold and leave the ladder counting coins it
    // no longer has.
    const half = Math.round((bought.sz / 2) * 1000) / 1000
    portfolio.mockResolvedValue({
      positions: [
        {
          marketId: "BTC",
          szi: half,
          entryPx: 200,
          leverage: 1,
          marginUsed: bought.budget / 2,
          liquidationPx: null,
          targets: [],
          tpPx: null,
          tpSz: null,
          tpOrderId: null,
          slPx: null,
          slOrderId: null,
          protectionOrderIds: [],
        },
      ],
      orders: [
        {
          orderId: "limit-exit",
          marketId: "BTC",
          side: "sell",
          px: 210,
          sz: half,
          reduceOnly: true,
          trigger: false,
        },
      ],
    })
    place.mockClear()
    cancel.mockClear()
    await settleAgain()
    expect(cancel).not.toHaveBeenCalled()
    expect(place).not.toHaveBeenCalled()
    expect((await ladder()).limitExitOrder?.orderId).toBe("limit-exit")
  })

  // The exchange still carries the old target when an exit edit lands. The
  // edit is the ladder's own, so the next pass must re-aim that target to the
  // new rule, never read it as one a hand moved and freeze the ladder there.
  it("re-aims a live target after its exit mode is changed", async () => {
    prices.mockResolvedValue(new Map([["BTC", 200]]))
    place.mockResolvedValue({
      status: "filled",
      orderId: "first-rung",
      avgPx: 200,
      filledSz: null,
    })
    const result = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 200,
      interval: "1m",
      params: params({
        marketBuyFirst: true,
        takeProfit: { mode: "nearestRung", pct: 2 },
      }),
    })
    const settleAgain = async () => {
      await database
        .update(tradeSmartLadders)
        .set({ updatedAt: new Date(Date.now() - 3_000) })
        .where(eq(tradeSmartLadders.id, result.ladder.id))
      await reconcileLiveLadders(userId, wallet)
    }
    await settleAgain()
    const bought = (await ladder()).rungs[0]
    const heldWithTarget = (tpPx: number | null) => ({
      positions: [
        {
          marketId: "BTC",
          szi: bought.sz,
          entryPx: 200,
          leverage: 1,
          marginUsed: bought.budget,
          liquidationPx: null,
          targets: tpPx === null ? [] : [{ px: tpPx, sz: null, orderId: "tp" }],
          tpPx,
          tpSz: null,
          tpOrderId: tpPx === null ? null : "tp",
          slPx: null,
          slOrderId: null,
          protectionOrderIds: tpPx === null ? [] : ["tp"],
        },
      ],
      orders: [],
    })
    portfolio.mockResolvedValue(heldWithTarget(null))
    await settleAgain()
    expect(setBrackets.mock.calls.at(-1)?.[2]?.targets?.[0]?.px).toBeCloseTo(
      210,
      9
    )

    // The exchange now holds that $210 target. Switch to 10% above average.
    portfolio.mockResolvedValue(heldWithTarget(210))
    setBrackets.mockClear()
    await updateLiveLadderExits(userId, wallet, {
      ladderId: result.ladder.id,
      takeProfit: { mode: "average", pct: 10 },
      stopLoss: null,
    })

    expect((await ladder()).takeProfit?.mode).toBe("average")
    expect(setBrackets.mock.calls.at(-1)?.[2]?.targets?.[0]?.px).toBeCloseTo(
      220,
      9
    )
  })

  it("buys only rung 1 when market-first overrides two-green confirmation", async () => {
    prices.mockResolvedValue(new Map([["BTC", 80]]))
    place.mockResolvedValue({
      status: "filled",
      orderId: "first-rung",
      avgPx: 80,
      filledSz: null,
    })

    const result = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({ marketBuyFirst: true, twoGreen: true }),
    })

    expect(result).toMatchObject({
      placed: 1,
      passed: 1,
      marketFirst: "queued",
    })
    expect(result.ladder.plan.rungs.map((rung) => rung.status)).toEqual([
      "waiting",
      "skipped",
    ])
    expect(place).not.toHaveBeenCalled()

    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.id, result.ladder.id))
    await reconcileLiveLadders(userId, wallet)

    expect((await ladder()).rungs.map((rung) => rung.status)).toEqual([
      "filled",
      "skipped",
    ])
    expect(place).toHaveBeenCalledTimes(1)
  })

  it("leaves the first market buy waiting when the exchange refuses it", async () => {
    place.mockRejectedValue(
      new Error("LIVE_ORDER_REFUSED:The exchange refused this buy.")
    )

    const result = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({ marketBuyFirst: true }),
    })

    expect(place).not.toHaveBeenCalled()
    expect(result.marketFirst).toBe("queued")
    expect(result.placed).toBe(2)

    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.id, result.ladder.id))
    await reconcileLiveLadders(userId, wallet)

    expect(place).toHaveBeenCalledTimes(1)
    expect(result.ladder.plan.rungs.map((rung) => rung.status)).toEqual([
      "waiting",
      "waiting",
    ])
    expect((await ladder()).rungs[0].status).toBe("waiting")
  })

  it("saves and moves a last-rung stop on a live ladder without placing exchange orders", async () => {
    const result = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({
        stopLoss: { reference: "lastRung", pct: 2, base: null },
      }),
    })
    expect(result.ladder.plan.stopLoss).toMatchObject({
      mode: "lastRung",
      pct: 2,
    })
    const moved = await reshapeLiveLadder(userId, wallet, {
      ladderId: result.ladder.id,
      stopPx: 80,
    })
    const last = moved.ladder.plan.rungs.at(-1)!.px
    expect(last * (1 - moved.ladder.plan.stopLoss!.pct! / 100)).toBeCloseTo(
      80,
      9
    )
    expect(place).not.toHaveBeenCalled()
  })

  it("sends the last-rung stop to the exchange after the first buy", async () => {
    const result = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({ stopLoss: { reference: "lastRung", pct: 2, base: null } }),
    })
    const plan = result.ladder.plan
    plan.rungs[0].status = "filled"
    await database.update(tradeSmartLadders).set({
      plan,
      updatedAt: new Date(Date.now() - 3_000),
    }).where(eq(tradeSmartLadders.id, result.ladder.id))
    portfolio.mockResolvedValue({
      positions: [{
        marketId: "BTC", szi: plan.rungs[0].sz, entryPx: 95, leverage: 1,
        marginUsed: plan.rungs[0].budget, liquidationPx: null, targets: [],
        tpPx: null, tpSz: null, tpOrderId: null, slPx: null, slOrderId: null,
        protectionOrderIds: [],
      }],
      orders: [],
    })
    dropEngineExchangeReads(wallet)
    await reconcileLiveLadders(userId, wallet)
    expect(setBrackets).toHaveBeenCalledWith(
      wallet.network,
      expect.anything(),
      expect.objectContaining({ slPx: plan.rungs.at(-1)!.px * 0.98 })
    )
  })

  it("refuses last-rung stops until the live engine supports them", async () => {
    await database.delete(tradeWorkerHeartbeats)
    await expect(
      placeLiveDcaLadder(userId, wallet, {
        marketKey: MARKET,
        clickPx: 100,
        interval: "1m",
        params: params({
          stopLoss: { reference: "lastRung", pct: 2, base: null },
        }),
      })
    ).rejects.toThrow("LIVE_ENGINE_DCA_LAST_RUNG_STOP_OLD")
    expect(place).not.toHaveBeenCalled()
    expect(await database.select().from(tradeSmartLadders)).toHaveLength(0)
  })

  it("refuses market-first placement until the live engine supports it", async () => {
    await database.delete(tradeWorkerHeartbeats)

    await expect(
      placeLiveDcaLadder(userId, wallet, {
        marketKey: MARKET,
        clickPx: 100,
        interval: "1m",
        params: params({ marketBuyFirst: true }),
      })
    ).rejects.toThrow("LIVE_ENGINE_DCA_MARKET_FIRST_OLD")

    expect(place).not.toHaveBeenCalled()
    const rows = await database.select().from(tradeSmartLadders)
    expect(rows).toHaveLength(0)
  })

  it("cancels a recorded open rung whose id was wiped from the plan", async () => {
    const placed = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params(),
    })
    await database.insert(tradeFlowRunOrders).values({
      userId,
      walletId: wallet.id,
      orderId: "old-resting-rung",
      flowRunId: "old-run",
      ladderId: placed.ladder.id,
      marketKey: MARKET,
    })
    portfolio.mockResolvedValue({
      positions: [],
      orders: [
        {
          orderId: "old-resting-rung",
          marketId: "BTC",
          side: "buy",
          px: 95,
          sz: 1,
          reduceOnly: false,
          trigger: false,
        },
      ],
    })

    await expect(
      cancelLiveLadderRest(userId, wallet, { ladderId: placed.ladder.id })
    ).resolves.toEqual({ cancelled: 2, hasPosition: false })

    expect(cancel).toHaveBeenCalledWith(wallet.network, expect.anything(), {
      marketId: "BTC",
      orderId: "old-resting-rung",
    })
    const [finished] = await database
      .select({ status: tradeSmartLadders.status })
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, placed.ladder.id))
    expect(finished.status).toBe("done")
  })

  it("reports when cancelling live rungs leaves a position open", async () => {
    const placed = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params(),
    })
    const plan = await ladder()
    plan.rungs[0].status = "filled"
    await database
      .update(tradeSmartLadders)
      .set({ plan })
      .where(eq(tradeSmartLadders.id, placed.ladder.id))
    portfolio.mockResolvedValue({
      positions: [
        {
          marketId: "BTC",
          szi: plan.rungs[0].sz,
          entryPx: plan.rungs[0].px,
          leverage: 1,
          marginUsed: plan.rungs[0].budget,
          liquidationPx: null,
          targets: [],
          tpPx: null,
          tpSz: null,
          tpOrderId: null,
          slPx: null,
          slOrderId: null,
          protectionOrderIds: [],
        },
      ],
      orders: [],
    })

    await expect(
      cancelLiveLadderRest(userId, wallet, { ladderId: placed.ladder.id })
    ).resolves.toEqual({ cancelled: 1, hasPosition: true })

    const [row] = await database
      .select({ status: tradeSmartLadders.status })
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, placed.ladder.id))
    expect(row.status).toBe("active")
  })

  it("calls off a flow ladder without advancing its watched rungs", async () => {
    const placed = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params(),
    })
    prices.mockReset()
    account.mockReset()
    portfolio.mockResolvedValue({ positions: [], orders: [] })

    await expect(
      cancelLiveFlowLadderRest(userId, wallet, {
        ladderId: placed.ladder.id,
      })
    ).resolves.toEqual({ complete: true, done: true })

    expect(prices).not.toHaveBeenCalled()
    expect(account).not.toHaveBeenCalled()
    const [finished] = await database
      .select({ status: tradeSmartLadders.status })
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, placed.ladder.id))
    expect(finished.status).toBe("done")
  })

  it("calls off a removed coin's deeper rungs after one already bought", async () => {
    const placed = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params(),
    })
    const plan = (await ladder()) as LadderPlan
    plan.rungs[0].status = "filled"
    await database
      .update(tradeSmartLadders)
      .set({ plan })
      .where(eq(tradeSmartLadders.id, placed.ladder.id))
    await database.insert(tradeFlowRunOrders).values({
      userId,
      walletId: wallet.id,
      orderId: "held-exit",
      flowRunId: "old-run",
      ladderId: placed.ladder.id,
      marketKey: MARKET,
    })
    portfolio.mockResolvedValue({
      positions: [],
      orders: [
        {
          orderId: "held-exit",
          marketId: "BTC",
          side: "sell",
          px: 110,
          sz: 1,
          reduceOnly: true,
          trigger: false,
        },
      ],
    })

    await expect(
      cancelLiveFlowLadderRemainder(userId, wallet, {
        ladderId: placed.ladder.id,
      })
    ).resolves.toEqual({ complete: true, done: false })

    const after = await ladder()
    expect(after.rungs.map((rung) => rung.status)).toEqual([
      "filled",
      "cancelled",
    ])
    const [row] = await database
      .select({ status: tradeSmartLadders.status })
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, placed.ladder.id))
    expect(row.status).toBe("active")
    expect(cancel).not.toHaveBeenCalledWith(
      wallet.network,
      expect.anything(),
      expect.objectContaining({ orderId: "held-exit" })
    )
  })

  it("reports a recorded open rung when the exchange will not cancel it", async () => {
    const placed = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params(),
    })
    await database.insert(tradeFlowRunOrders).values({
      userId,
      walletId: wallet.id,
      orderId: "stuck-resting-rung",
      flowRunId: "old-run",
      ladderId: placed.ladder.id,
      marketKey: MARKET,
    })
    portfolio.mockResolvedValue({
      positions: [],
      orders: [
        {
          orderId: "stuck-resting-rung",
          marketId: "BTC",
          side: "buy",
          px: 95,
          sz: 1,
          reduceOnly: false,
          trigger: false,
        },
      ],
    })
    cancel.mockRejectedValue(new Error("exchange busy"))

    await expect(
      cancelLiveLadderRest(userId, wallet, { ladderId: placed.ladder.id })
    ).rejects.toThrow("exchange busy")
  })

  it("calls off a flow signal directly while normal wallet work is paused", async () => {
    const plan: SignalPlan = {
      signalPx: 100,
      signalAt: 1_000,
      chaseGiveUp: 0.02,
      stakeUsd: 100,
      sizeDecimals: 3,
      priceTick: null,
      maxLeverage: 50,
      phase: "buying",
      orderId: "signal-order",
      orderPx: 99,
      missingSince: 0,
      heldWhenPlaced: 0,
      chasedAt: 0,
      chases: 0,
      startedAt: 1_000,
    }
    await database.insert(tradeSmartLadders).values({
      userId,
      walletId: wallet.id,
      id: "signal-1",
      marketKey: MARKET,
      kind: "signal",
      status: "active",
      plan,
    })
    portfolio.mockResolvedValue({
      positions: [],
      orders: [
        {
          orderId: "signal-order",
          marketId: "BTC",
          side: "buy",
          px: 99,
          sz: 1,
          reduceOnly: false,
          trigger: false,
        },
      ],
    })

    await expect(
      cancelLiveSignalRest(userId, wallet, {
        signalId: "signal-1",
        now: 2_000,
      })
    ).resolves.toEqual({ complete: true, done: true })

    expect(cancel).toHaveBeenCalledWith(wallet.network, expect.anything(), {
      marketId: "BTC",
      orderId: "signal-order",
    })
    const [finished] = await database
      .select()
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, "signal-1"))
    expect(finished.status).toBe("done")
  })

  it("waits out one missing exchange read before finishing a signal stop", async () => {
    const plan: SignalPlan = {
      signalPx: 100,
      signalAt: 1_000,
      chaseGiveUp: 0.02,
      stakeUsd: 100,
      sizeDecimals: 3,
      priceTick: null,
      maxLeverage: 50,
      phase: "buying",
      orderId: "signal-order",
      orderPx: 99,
      missingSince: 0,
      heldWhenPlaced: 0,
      chasedAt: 0,
      chases: 0,
      startedAt: 1_000,
    }
    await database.insert(tradeSmartLadders).values({
      userId,
      walletId: wallet.id,
      id: "signal-1",
      marketKey: MARKET,
      kind: "signal",
      status: "active",
      plan,
    })
    portfolio.mockResolvedValue({ positions: [], orders: [] })

    await expect(
      cancelLiveSignalRest(userId, wallet, {
        signalId: "signal-1",
        now: 2_000,
      })
    ).resolves.toEqual({ complete: false, done: false })
    await expect(
      cancelLiveSignalRest(userId, wallet, {
        signalId: "signal-1",
        now: 17_000,
      })
    ).resolves.toEqual({ complete: true, done: true })

    expect(cancel).not.toHaveBeenCalled()
    const [finished] = await database
      .select()
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, "signal-1"))
    expect(finished.status).toBe("done")
  })

  it("uses the borrowing chosen for a real-money ladder", async () => {
    await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({ leverage: 3 }),
    })

    const plan = await ladder()
    expect(plan.leverage).toBe(3)
    expect(plan.rungs[0].sz).toBeCloseTo(2.105, 9)
  })

  it("fires a borrowed live rung when its margin fits", async () => {
    await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({
        rungs: [{ deviation: 5 }],
        maxPositionPct: 100,
        leverage: 3,
      }),
    })
    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.userId, userId))
    prices.mockResolvedValue(new Map([["BTC", 94]]))
    place.mockResolvedValue({
      status: "filled",
      orderId: "borrowed-buy",
      avgPx: 94,
      filledSz: null,
    })

    await reconcileLiveLadders(userId, wallet)

    expect(place).toHaveBeenCalledWith(
      wallet.network,
      expect.anything(),
      expect.objectContaining({ side: "buy", leverage: 3 })
    )
    expect((await ladder()).rungs[0].status).toBe("filled")
  })

  it("uses the market maximum when chosen borrowing is higher", async () => {
    marketMaxLeverage = 2
    clearMarketRulesCache()

    await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({ leverage: 3 }),
    })

    const plan = await ladder()
    expect(plan.leverage).toBe(2)
    expect(plan.rungs[0].sz).toBeCloseTo(1.403, 9)
  })

  it("places a watched ladder when the real wallet has no free money yet", async () => {
    account.mockResolvedValue({
      equity: 1_000,
      free: 0,
      inTrades: 1_000,
      openProfit: 0,
    })

    await expect(
      placeLiveDcaLadder(userId, wallet, {
        marketKey: MARKET,
        clickPx: 100,
        interval: "1m",
        params: params(),
      })
    ).resolves.toMatchObject({ placed: 2 })

    expect(
      (await ladder()).rungs.every((rung) => rung.status === "waiting")
    ).toBe(true)
  })

  it("keeps fixed sizing on the wallet's starting balance", async () => {
    account.mockResolvedValue({
      equity: 1_500,
      free: 1_500,
      inTrades: 0,
      openProfit: 0,
    })

    await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({ compound: false }),
    })

    // Sized from the $1,000 the wallet started with, not the $1,500 it holds.
    expect((await ladder()).rungs[0].sz).toBeCloseTo(0.701, 9)
  })

  it("reads fills from the ladder start so a restart cannot lose an old fill", async () => {
    await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params(),
    })
    const started = Date.now() - 2 * 60 * 60 * 1_000
    await database
      .update(tradeSmartLadders)
      .set({
        createdAt: new Date(started),
        updatedAt: new Date(Date.now() - 3_000),
      })
      .where(eq(tradeSmartLadders.userId, userId))
    fills.mockResolvedValue([
      {
        fillId: "gap-fill",
        orderId: "other-order",
        marketId: "BTC",
        side: "buy",
        px: 99,
        sz: 0.1,
        at: Date.now(),
        closedPnl: 0,
        fee: 0.01,
        dir: "Open Long",
        liquidation: false,
      },
    ])

    await reconcileLiveLadders(userId, wallet)

    expect(fills.mock.calls[0][2]).toBe(started - 60_000)
    const kept = await database
      .select({ fillId: tradeLiveFills.fillId })
      .from(tradeLiveFills)
      .where(eq(tradeLiveFills.userId, userId))
    expect(kept).toEqual([{ fillId: "gap-fill" }])
  })

  it("skips fill history while the pushed feed says it is current", async () => {
    await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params(),
    })
    fillsNeedRecovery.mockReturnValue(false)
    fills.mockClear()

    await reconcileLiveLadders(userId, wallet)

    expect(fillsNeedRecovery).toHaveBeenCalledWith(
      wallet.network,
      wallet.address,
      expect.any(Function)
    )
    expect(fills).not.toHaveBeenCalled()
  })

  it("keeps the ladder's stop when a grid shares the market", async () => {
    const placed = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({ stopLoss: { pct: 20, base: null } }),
    })
    const [savedLadder] = await database
      .select()
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, placed.ladder.id))
    const ladderPlan = savedLadder.plan as LadderPlan
    ladderPlan.rungs[0].status = "filled"
    ladderPlan.aimedSlPx = 80
    await database
      .update(tradeSmartLadders)
      .set({
        plan: ladderPlan,
        updatedAt: new Date(Date.now() - 3_000),
      })
      .where(eq(tradeSmartLadders.id, placed.ladder.id))

    await database.insert(tradeSmartLadders).values({
      userId,
      id: "grid-paired",
      walletId: wallet.id,
      marketKey: MARKET,
      kind: "grid",
      status: "active",
      plan: gridState({
        pairedStop: {
          orderId: "grid-stop",
          px: 90,
          sz: 1,
          placedAt: Date.now(),
        },
      }),
    })
    portfolio.mockResolvedValue({
      positions: [
        {
          marketId: "BTC",
          szi: 2,
          entryPx: 100,
          leverage: 1,
          marginUsed: 200,
          liquidationPx: null,
          targets: [],
          tpPx: null,
          tpSz: null,
          tpOrderId: null,
          slPx: 90,
          slOrderId: "grid-stop",
          protectionOrderIds: ["grid-stop", "1", "2"],
        },
      ],
      orders: [
        {
          orderId: "1",
          marketId: "BTC",
          side: "sell",
          px: 70,
          sz: 2,
          reduceOnly: true,
          trigger: true,
        },
        {
          orderId: "2",
          marketId: "BTC",
          side: "sell",
          px: 80,
          sz: 2,
          reduceOnly: true,
          trigger: true,
        },
      ],
    })

    await reconcileLiveLadders(userId, wallet)

    const [after] = await database
      .select()
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, placed.ladder.id))
    expect(after.plan).toMatchObject({
      stopLoss: { mode: "percent", pct: 20 },
      aimedSlPx: 80,
    })
  })

  it("survives a smart order it cannot advance, and writes it down", async () => {
    // **A throw must not take the wallet with it.** Ladders, grids and
    // watches share a pass because they share one look at the exchange, and a
    // throw anywhere in that pass used to stop all of it: no triggers, no
    // rungs, no stops, and nothing said so. On 20 Aug 2026 a single watched
    // order did exactly that on two exchanges for twenty minutes, while the
    // Workers screen went on calling the engine healthy.
    await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params(),
    })

    // Price crosses the first rung and the exchange breaks in a way nothing
    // along the way catches.
    prices.mockResolvedValue(new Map([["BTC", 94]]))
    place.mockRejectedValue(new TypeError("something broke"))
    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.userId, userId))

    // The pass finishes rather than throwing, so every other row on this
    // wallet still gets its turn.
    await expect(reconcileLiveLadders(userId, wallet)).resolves.toBeUndefined()

    // And it is written down rather than passed over in silence, which is the
    // half that made this cost an afternoon.
    const noted = await database.select().from(tradeLiveJournal)
    expect(
      noted.some((row) => row.marketKey === MARKET && row.action === "refused")
    ).toBe(true)
  })

  it("counts one continuing row failure instead of writing it every pass", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {})
    const startedAt = new Date("2026-08-29T12:00:00.000Z").getTime()

    try {
      for (let pass = 0; pass < 10; pass += 1) {
        vi.setSystemTime(startedAt + pass * 1_000)
        await noteRowFailure(
          userId,
          wallet.id,
          MARKET,
          new TypeError(`price ${100 + pass}.25 could not be read`)
        )
      }

      let notes = await database.select().from(tradeLiveJournal)
      expect(notes).toHaveLength(1)
      expect(notes.map((row) => row.note)).toContain(
        "The engine could not work this order: price 100.25 could not be read"
      )

      vi.setSystemTime(startedAt + 10_000)
      await noteRowFailure(
        userId,
        wallet.id,
        MARKET,
        new TypeError("the saved order has no size")
      )
      notes = await database.select().from(tradeLiveJournal)
      expect(notes).toHaveLength(2)
      expect(notes.map((row) => row.note)).toContain(
        "The engine could not work this order: the saved order has no size"
      )

      await database.insert(tradeWallets).values({
        userId,
        id: "live-2",
        label: "Second live test",
        kind: "live",
        status: "active",
        protocol: "hyperliquid",
        network: "testnet",
        startingBalance: 1_000,
        address: ADDRESS,
        agentKeyEncrypted: encryptSecret(KEY),
      })
      await noteRowFailure(
        userId,
        "live-2",
        MARKET,
        new TypeError("price 110.25 could not be read")
      )
      notes = await database.select().from(tradeLiveJournal)
      expect(notes).toHaveLength(3)
      expect(notes.filter((row) => row.walletId === "live-2")).toHaveLength(1)

      vi.setSystemTime(startedAt + 60_000)
      await noteRowFailure(
        userId,
        wallet.id,
        MARKET,
        new TypeError("price 111.25 could not be read")
      )
      notes = await database.select().from(tradeLiveJournal)
      expect(notes).toHaveLength(4)
      expect(notes.map((row) => row.note)).toContain(
        "The same engine failure has stopped this order 11 times in 1 minute."
      )

      vi.setSystemTime(startedAt + 61_000)
      await noteRowFailure(
        userId,
        wallet.id,
        MARKET,
        new TypeError("price 112.25 could not be read")
      )
      expect(await database.select().from(tradeLiveJournal)).toHaveLength(4)

      vi.setSystemTime(startedAt + 121_000)
      await noteRowFailure(
        userId,
        wallet.id,
        MARKET,
        new TypeError("price 113.25 could not be read")
      )
      notes = await database.select().from(tradeLiveJournal)
      expect(notes).toHaveLength(5)
      expect(notes.map((row) => row.note)).toContain(
        "The engine could not work this order: price 113.25 could not be read"
      )
      expect(consoleError).toHaveBeenCalledTimes(15)
    } finally {
      consoleError.mockRestore()
      vi.useRealTimers()
    }
  })

  it.each([
    {
      side: "buy" as const,
      triggerPx: 100,
      triggerDirection: "down" as const,
      status: "filled" as const,
    },
    {
      side: "buy" as const,
      triggerPx: 90,
      triggerDirection: "up" as const,
      status: "resting" as const,
    },
    {
      side: "sell" as const,
      triggerPx: 90,
      triggerDirection: "up" as const,
      status: "filled" as const,
    },
    {
      side: "sell" as const,
      triggerPx: 100,
      triggerDirection: "down" as const,
      status: "resting" as const,
    },
  ])(
    "sends a reached watched $side as a fixed limit",
    async ({ status, ...watch }) => {
      await watchThroughTheLevel(watch)
      place.mockResolvedValue({
        status,
        orderId: "watch-limit",
        avgPx: status === "filled" ? 94 : null,
        filledSz: status === "filled" ? 1 : null,
      })
      await reconcileLiveLadders(userId, wallet)
      expect(place).toHaveBeenCalledTimes(1)
      expect(place.mock.calls[0][2]).toMatchObject({
        kind: "limit",
        px: watch.triggerPx,
        side: watch.side,
      })
      expect(await watchPlanNow()).toMatchObject({ sent: true })
      await database
        .update(tradeSmartLadders)
        .set({ updatedAt: new Date(Date.now() - 3_000) })
        .where(eq(tradeSmartLadders.id, "watch-1"))
      dropEngineExchangeReads(wallet)
      await reconcileLiveLadders(userId, wallet)
      expect(place).toHaveBeenCalledTimes(1)
    },
  )

  it("does not resend an immediate limit fill after order bookkeeping fails", async () => {
    await watchThroughTheLevel({ triggerDirection: "down" })
    const flowOrders = await import("@/server/trade/flow-run-orders")
    const remember = vi
      .spyOn(flowOrders, "rememberFlowRunOrders")
      .mockRejectedValueOnce(new Error("test bookkeeping failure"))
    try {
      place.mockResolvedValue({
        status: "filled",
        orderId: "filled-limit",
        avgPx: 94,
        filledSz: 1,
      })
      await reconcileLiveLadders(userId, wallet)
      expect(await watchPlanNow()).toMatchObject({ sent: true, orderId: null })
      await database
        .update(tradeSmartLadders)
        .set({ updatedAt: new Date(Date.now() - 3_000) })
        .where(eq(tradeSmartLadders.id, "watch-1"))
      dropEngineExchangeReads(wallet)
      await reconcileLiveLadders(userId, wallet)
      expect(place).toHaveBeenCalledTimes(1)
    } finally {
      remember.mockRestore()
    }
  })

  it("voids the chase's replacement when the cancel did not cancel", async () => {
    // **The other half of the 20 Aug 2026 money bug.** The chase re-prices by
    // cancelling and re-placing, and a cancel usually fails because the order
    // already FILLED — placing the replacement then buys the same thing
    // twice. A failed cancel must void the replacement and leave the watch
    // waiting for the position that fill is about to become.
    await chasingWatch()
    cancel.mockRejectedValue(
      new Error("KUCOIN_100004:order cannot be cancelled")
    )

    await reconcileLiveLadders(userId, wallet)

    expect(cancel).toHaveBeenCalledTimes(1)
    expect(place).not.toHaveBeenCalled()
    const plan = await watchPlanNow()
    expect(plan.orderId).toBeNull()
    // Still true: money may be standing on the exchange, and only a proven
    // cancel may say otherwise.
    expect(plan.sent).toBe(true)
  })

  it("still swaps the order when the cancel really cancelled", async () => {
    // The counterpart, so the guard cannot quietly freeze every chase.
    await chasingWatch()
    cancel.mockResolvedValue(undefined)
    place.mockResolvedValue({
      status: "resting",
      orderId: "ord-new",
      avgPx: null,
      filledSz: null,
    })

    await reconcileLiveLadders(userId, wallet)

    expect(cancel).toHaveBeenCalledTimes(1)
    expect(place).toHaveBeenCalledTimes(1)
    const plan = await watchPlanNow()
    expect(plan.orderId).toBe("ord-new")
    expect(plan.sent).toBe(true)
  })

  it("keeps working the wallet when the fill feed refuses to answer", async () => {
    // **Why Phemex watches never fired, 20 Aug 2026.** That exchange refused
    // the fill feed all day with a plain 400, and the refusal took the whole
    // wallet's pass with it — so a watched level was never once compared
    // against the price. KuCoin's fill feed answered, and KuCoin's watches
    // fired all day, which is what pinned it to this read.
    //
    // Fills are the record of what already happened. A pass that misses them
    // catches up on the next one; a pass that dies trades nothing at all.
    await chasingWatch()
    fills.mockRejectedValue(
      new Error("PHEMEX_HTTP_400:/api-data/g-futures/trades")
    )
    cancel.mockResolvedValue(undefined)
    place.mockResolvedValue({
      status: "resting",
      orderId: "ord-new",
      avgPx: null,
      filledSz: null,
    })

    await reconcileLiveLadders(userId, wallet)

    // The chase ran: the level is still being worked despite the bad read.
    expect(place).toHaveBeenCalledTimes(1)
    expect((await watchPlanNow()).orderId).toBe("ord-new")
  })

  it("watches the level but spends nothing when the account will not answer", async () => {
    // The same rule where money is involved, drawn the other way: without a
    // cash figure the wallet cannot know it can afford anything, so it must
    // not buy — but that is a reason to wait a pass, not to stop watching.
    await watchThroughTheLevel()
    account.mockRejectedValue(new Error("EXCHANGE_BUSY"))
    cancel.mockResolvedValue(undefined)

    await reconcileLiveLadders(userId, wallet)

    // Nothing bought on an unknown balance, and nothing thrown either.
    expect(place).not.toHaveBeenCalled()
  })

  it("buys a crossed rung before placing its previous-rung sell", async () => {
    await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({ takeProfit: { mode: "prevRung", pct: 2 } }),
    })
    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.userId, userId))
    prices.mockResolvedValue(new Map([["BTC", 94]]))
    // Aster refuses a reduce-only sell while nothing is held (code -2022),
    // so a sell sent ahead of its buy never rests.
    place.mockImplementation(async (_network, _key, request) => {
      if (request.reduceOnly) {
        throw new Error("ASTER_REFUSED:code -2022")
      }
      return {
        status: "filled",
        orderId: "rung-buy",
        avgPx: 94,
        filledSz: null,
      }
    })

    await reconcileLiveLadders(userId, wallet)

    expect(place.mock.calls[0]?.[2]).toMatchObject({ side: "buy" })
    expect(place).not.toHaveBeenCalledWith(
      wallet.network,
      expect.anything(),
      expect.objectContaining({ reduceOnly: true })
    )
    const plan = await ladder()
    expect(plan.rungs[0]).toMatchObject({ status: "filled", sellOrderId: null })
  })

  it("puts a rung back when the exchange definitely refused its buy", async () => {
    await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params(),
    })

    // Price crosses the first rung; the engine fires it; the exchange
    // processes the order and refuses it outright — nothing stood.
    prices.mockResolvedValue(new Map([["BTC", 94]]))
    place.mockRejectedValue(
      new Error(
        "LIVE_ORDER_REFUSED:order 0: Insufficient margin to place order."
      )
    )
    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.userId, userId))

    await reconcileLiveLadders(userId, wallet)

    const plan = await ladder()
    // Not recorded as bought with nothing behind it — which used to end the
    // ladder and let a flow place a fresh one into the same refusal, forever.
    expect(plan.rungs[0].status).toBe("waiting")
    expect(place).toHaveBeenCalled()
    const rows = await database.select().from(tradeSmartLadders)
    expect(rows[0].status).toBe("active")
  })

  it("leaves a reached grid level waiting when the fresh quote moved above it", async () => {
    const plan: GridPlan = {
      handSetAt: null,
      direction: "long",
      reverseWhenStopped: false,
      reversedFrom: null,
      reverseFailReason: null,
      topPx: 100,
      bottomPx: 90,
      takeProfitPx: null,
      spacing: "even",
      sizing: "even",
      manualSizing: false,
      manualRungPcts: null,
      potPct: 20,
      maxOrderVolPct: 0,
      startedAt: Date.now() - 60_000,
      sizeDecimals: 3,
      priceTick: null,
      minOrderValueUsd: 10,
      leverage: 1,
      maxLeverage: 50,
      levels: [
        {
          buyPx: 90,
          sellPx: 95,
          sz: 1,
          budget: 90,
          heldSz: 0,
          status: "waiting",
          armed: true,
          dead: false,
          cycles: 0,
        },
        {
          buyPx: 95,
          sellPx: 100,
          sz: 1,
          budget: 95,
          heldSz: 0,
          status: "waiting",
          armed: true,
          dead: false,
          cycles: 0,
        },
      ],
      carriedLevels: [],
      stopLoss: null,
      baseDetection: defaultGridParams().baseDetection,
      baseWatch: null,
      aimedSlPx: null,
      pairedStop: null,
      seenFillsTo: 0,
      cycles: 0,
      follow: false,
      followDown: false,
      pairOut: false,
      entered: true,
      shifts: 0,
      downShifts: 0,
    carriedSoFar: 0,
      closedReason: null,
    }
    await database.insert(tradeSmartLadders).values({
      userId,
      id: "grid-price-race",
      walletId: wallet.id,
      marketKey: MARKET,
      kind: "grid",
      status: "active",
      plan,
      createdAt: new Date(Date.now() - 60_000),
      updatedAt: new Date(Date.now() - 3_000),
    })

    // The engine sees the $95 level reached at $94. Before the exchange call
    // leaves, the fresh quote is $96. Buying there would give this rung a
    // price it never agreed to, so the engine sends nothing and keeps waiting.
    prices
      .mockResolvedValueOnce(new Map([["BTC", 94]]))
      .mockResolvedValueOnce(new Map([["BTC", 96]]))
    place.mockResolvedValue({
      status: "filled",
      orderId: "grid-buy",
      avgPx: 96,
      filledSz: 1,
    })

    await reconcileLiveLadders(userId, wallet)

    expect(place).not.toHaveBeenCalled()
    const [grid] = await database
      .select()
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, "grid-price-race"))
    expect(grid.status).toBe("active")
    expect((grid.plan as GridPlan).levels[1]).toMatchObject({
      status: "waiting",
      heldSz: 0,
    })

    // The move is not an exchange refusal and carries no one-minute hold. A
    // later pass where both prices still reach the rung buys normally.
    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.id, "grid-price-race"))
    prices
      .mockResolvedValueOnce(new Map([["BTC", 94]]))
      .mockResolvedValueOnce(new Map([["BTC", 94]]))

    await reconcileLiveLadders(userId, wallet)

    expect(place).toHaveBeenCalledTimes(1)
    expect(place.mock.calls[0]?.[2]).toMatchObject({ kind: "market", px: 94 })
    const [filledGrid] = await database
      .select()
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, "grid-price-race"))
    expect((filledGrid.plan as GridPlan).levels[1].status).toBe("holding")
    const [rungRecord] = await database
      .select()
      .from(tradeGridOrderRungs)
      .where(eq(tradeGridOrderRungs.orderId, "grid-buy"))
    expect(rungRecord).toMatchObject({
      ladderId: "grid-price-race",
      direction: "long",
      rung: 1,
    })
  })

  it("keeps a watched order visible and records the protocol minimum when price makes it too small", async () => {
    marketFloor = 10
    clearMarketRulesCache()
    await watchThroughTheLevel({
      sz: 0.1,
      minOrderValueUsd: 10,
    })

    await reconcileLiveLadders(userId, wallet)

    expect(place).not.toHaveBeenCalled()
    const [watch] = await database
      .select()
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, "watch-1"))
    expect(watch.status).toBe("active")
    expect(watch.plan).toMatchObject({ phase: "waiting", sent: false })
    const refusals = await database
      .select()
      .from(tradeLiveJournal)
      .where(eq(tradeLiveJournal.action, "refused"))
    expect(refusals.at(-1)?.note).toBe(
      "Hyperliquid's smallest order here is $10.06, and this order is $9.40."
    )
  })

  it("ends a real part close whose leftover is rounding dust, sending nothing", async () => {
    // 2 Sep 2026: a 25.95 SOL close filled in full, but 51.91 less 25.96 is
    // 25.949999999999996 to a computer, and the 0.0000000000000036 SOL left
    // over went to Hyperliquid as an order for $0.00 five times running.
    marketFloor = 10
    clearMarketRulesCache()
    await watchThroughTheLevel({
      side: "buy",
      sz: 25.95,
      sizeDecimals: 2,
      minOrderValueUsd: 10,
      reduceOnly: true,
      maker: true,
      heldAtStart: 51.91,
      phase: "taking",
      sent: true,
      orderId: null,
      heldWhenPlaced: -51.91,
    })
    portfolio.mockResolvedValue({
      positions: [
        {
          marketId: "BTC",
          szi: -25.96,
          entryPx: 99.47,
          leverage: 1,
          marginUsed: 2570,
          liquidationPx: null,
          targets: [],
          tpPx: null,
          tpSz: null,
          tpOrderId: null,
          slPx: null,
          slOrderId: null,
          protectionOrderIds: [],
        },
      ],
      orders: [],
    })

    await reconcileLiveLadders(userId, wallet)

    expect(place).not.toHaveBeenCalled()
    // Finished, so deleted.
    expect(
      await database
        .select()
        .from(tradeSmartLadders)
        .where(eq(tradeSmartLadders.id, "watch-1"))
    ).toHaveLength(0)
    const refusals = await database
      .select()
      .from(tradeLiveJournal)
      .where(eq(tradeLiveJournal.action, "refused"))
    expect(refusals).toHaveLength(0)
  })

  it("keeps a resting sale on a hosted market when the engine starts again", async () => {
    await watchThroughTheLevel({
      side: "sell", sz: 2, reduceOnly: true, maker: true, heldAtStart: 5, phase: "taking", sent: true,
      orderId: "resting", orderPx: 100, heldWhenPlaced: 5, chasedAt: Date.now(),
    })
    await database
      .update(tradeSmartLadders)
      .set({ marketKey: "hyperliquid:testnet:xyz:GOOGL" })
      .where(eq(tradeSmartLadders.id, "watch-1"))
    prices.mockResolvedValue(new Map([["xyz:GOOGL", 100]]))
    // Just after a start Hyperliquid is asked about the main market alone,
    // until somebody names the group this market is hosted by.
    let named = false
    rememberUsedVenue.mockImplementation((_network, _address, marketId) => {
      const isNew = !named && marketId === "xyz:GOOGL"
      named ||= isNew
      return isNew
    })
    portfolio.mockImplementation(async () =>
      named
        ? {
            positions: [{ ...chasePosition, marketId: "xyz:GOOGL", szi: 5 }],
            orders: [{ orderId: "resting", marketId: "xyz:GOOGL", side: "sell", px: 100, sz: 2, reduceOnly: true }],
          }
        : { positions: [], orders: [] }
    )

    await reconcileLiveLadders(userId, wallet)

    // Left out, the position read as sold, the sale as finished, and a copy
    // then sold the same coins a second time.
    expect(await watchPlanNow()).toMatchObject({ orderId: "resting", missingSince: 0 })
    expect(cancel).not.toHaveBeenCalled()
    expect(place).not.toHaveBeenCalled()

    // Hyperliquid says by itself which markets a wallet uses from here on, and
    // naming them on every pass would cost a read every few seconds.
    rememberUsedVenue.mockClear()
    walletFeedHasSpoken.mockReturnValue(true)
    await reconcileLiveLadders(userId, wallet)
    expect(rememberUsedVenue).not.toHaveBeenCalled()
  })

  it("pauses one strategy after five refusals and writes one notice", async () => {
    await insertWorkspace(database, { userId })
    await watchThroughTheLevel()
    place.mockRejectedValue(
      new Error(
        "LIVE_ORDER_REFUSED:The order is below this market's minimum size."
      )
    )

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      resetRefusalHolds()
      await database
        .update(tradeSmartLadders)
        .set({ updatedAt: new Date(Date.now() - 3_000) })
        .where(eq(tradeSmartLadders.id, "watch-1"))
      await reconcileLiveLadders(userId, wallet)
      expect((await watchPlanNow()).refusalStreak).toBe(attempt)
    }

    const paused = await watchPlanNow()
    expect(paused.paused).toBe(true)
    expect(paused.pauseReason).toBe(
      "The order is below this market's minimum size."
    )
    expect(place).toHaveBeenCalledTimes(5)

    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.id, "watch-1"))
    await reconcileLiveLadders(userId, wallet)
    expect(place).toHaveBeenCalledTimes(5)

    const notices = await database.select().from(customShellNotifications)
    expect(notices).toHaveLength(1)
    expect(notices[0]).toMatchObject({
      message: "BTC watched order paused",
      type: "app_activity",
    })
    expect(notices[0].detail).toContain(
      "The order is below this market's minimum size."
    )
  })

  it.each([
    { part: "buy", reduceOnly: false, title: "Copying 0xaaaa…aaaa can't buy BTC" },
    { part: "sale", reduceOnly: true, title: "BTC watched order paused" },
  ])("says a copy's paused $part with one notice", async ({ reduceOnly, title }) => {
    await insertWorkspace(database, { userId })
    await database.insert(tradeCopies).values({
      id: "a-copy",
      copierUserId: userId,
      copierWalletId: "live-1",
      traderAddress: `0x${"a".repeat(40)}`,
      protocol: "hyperliquid",
      dollarsPerTrade: 200,
      maxOpenUsd: 1_000,
      maxLeverage: 5,
      priceAllowance: 0.01,
      status: "active",
    })
    await watchThroughTheLevel({ copyId: "a-copy", reduceOnly })
    if (reduceOnly) {
      portfolio.mockResolvedValue({ positions: [{ ...chasePosition, szi: -5 }], orders: [] })
    }
    place.mockRejectedValue(new Error("LIVE_ORDER_REFUSED:The order is below this market's minimum size."))
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      resetRefusalHolds()
      await database
        .update(tradeSmartLadders)
        .set({ updatedAt: new Date(Date.now() - 3_000) })
        .where(eq(tradeSmartLadders.id, "watch-1"))
      await reconcileLiveLadders(userId, wallet)
    }
    expect((await watchPlanNow()).paused).toBe(true)
    await vi.waitFor(async () =>
      expect((await database.select().from(customShellNotifications)).map((row) => row.message)).toEqual([title])
    )
    expect(await database.select().from(tradeCopyNotes)).toHaveLength(reduceOnly ? 0 : 1)
  })

  it("clears four refusals after the exchange accepts the order", async () => {
    await watchThroughTheLevel()
    place.mockRejectedValue(
      new Error("LIVE_ORDER_REFUSED:The order is below the market minimum.")
    )

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      resetRefusalHolds()
      await database
        .update(tradeSmartLadders)
        .set({ updatedAt: new Date(Date.now() - 3_000) })
        .where(eq(tradeSmartLadders.id, "watch-1"))
      await reconcileLiveLadders(userId, wallet)
    }
    expect((await watchPlanNow()).refusalStreak).toBe(4)

    resetRefusalHolds()
    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.id, "watch-1"))
    place.mockResolvedValue({
      status: "filled",
      orderId: "accepted",
      avgPx: 94,
      filledSz: 1,
    })
    await reconcileLiveLadders(userId, wallet)

    expect(await watchPlanNow()).toMatchObject({
      paused: false,
      pauseReason: null,
      refusalStreak: 0,
    })
  })

  it("puts a watched level back when its limit buy was refused", async () => {
    // **The 21 Aug 2026 freeze.** A Phemex watch on NFLX was drawn above the
    // price, so the engine went to take the market; the exchange refused it;
    // and the plan was saved carrying `sent` with no order to point at.
    // Nothing but a fill or a person ever clears that flag, so the level did
    // nothing for the next seventy-seven minutes while the price sat a dollar
    // under it.
    await watchThroughTheLevel()
    place.mockRejectedValue(
      new Error("LIVE_ORDER_REFUSED:PHEMEX_11150:TE_OI_LIMIT_REDUCE_ONLY")
    )

    await reconcileLiveLadders(userId, wallet)

    expect(place).toHaveBeenCalledTimes(1)
    const plan = await watchPlanNow()
    expect(plan.sent).toBe(false)
    expect(plan.phase).toBe("waiting")
    const rows = await database.select().from(tradeSmartLadders)
    expect(rows[0].status).toBe("active")
  })

  it("puts a watched level back when Aster refuses a pre-order setting", async () => {
    await watchThroughTheLevel()
    place.mockRejectedValue(
      new Error(
        "LIVE_MARGIN_MODE:Aster could not switch BTCUSDT to isolated margin, so nothing was ordered."
      )
    )

    await reconcileLiveLadders(userId, wallet)

    const plan = await watchPlanNow()
    expect(plan.sent).toBe(false)
    expect(plan.phase).toBe("waiting")
  })

  it("puts a watched level back when Aster returns a named refusal", async () => {
    await watchThroughTheLevel()
    place.mockRejectedValue(
      new Error(
        "ASTER_PRICE_STEP:Aster refused a price between its legal steps."
      )
    )

    await reconcileLiveLadders(userId, wallet)

    const plan = await watchPlanNow()
    expect(plan.sent).toBe(false)
    expect(plan.phase).toBe("waiting")
  })

  it("puts a watched level back when the exchange was too busy to look", async () => {
    // A rate limit is refused before a request is even built, so it is every
    // bit as certain as a refusal that nothing was placed. Treating it as a
    // maybe is what froze the same NFLX level a second time, eighty minutes
    // after the first.
    await watchThroughTheLevel()
    place.mockRejectedValue(new Error("EXCHANGE_BUSY"))

    await reconcileLiveLadders(userId, wallet)

    const plan = await watchPlanNow()
    expect(plan.sent).toBe(false)
    expect(plan.phase).toBe("waiting")
    expect(plan.refusalStreak ?? 0).toBe(0)

    // And the moment the exchange answers again, it buys — no minute's hold,
    // because the hold belongs to a refusal that would repeat.
    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.userId, userId))
    place.mockReset()
    place.mockResolvedValue({
      status: "filled",
      orderId: "ord-1",
      avgPx: 94,
      filledSz: 1,
    })
    await reconcileLiveLadders(userId, wallet)
    expect(place).toHaveBeenCalledTimes(1)
    expect((await watchPlanNow()).sent).toBe(true)
  })

  it("keeps a watched level spent when the refusal promises nothing", async () => {
    // The counterpart, and the reason the flag exists: a timeout mid-order
    // may have filled. That one stays `sent`, because buying twice is worse
    // than waiting.
    await watchThroughTheLevel()
    place.mockRejectedValue(
      Object.assign(new Error("LIVE_ORDER_UNKNOWN"), { name: "TimeoutError" })
    )
    recoverHyperliquidClientOrder.mockResolvedValue({
      found: true,
      orderId: "recovered-order",
    })
    await madeByACopy()

    await reconcileLiveLadders(userId, wallet)

    const plan = await watchPlanNow()
    expect(plan.sent).toBe(true)
    expect(plan.clientOrderId).toMatch(/^0x[0-9a-f]{32}$/)
    expect(recoverHyperliquidClientOrder).toHaveBeenCalledTimes(1)
    expect(plan.orderId).toBe("recovered-order")
    expect(place.mock.calls[0][2].clientOrderId).toBe(plan.clientOrderId)
    expect(await copyOrders()).toEqual(["recovered-order"])
  })

  it("recovers a watched order when Hyperliquid sees it after the lost reply", async () => {
    await watchThroughTheLevel()
    place.mockRejectedValue(
      Object.assign(new Error("LIVE_ORDER_UNKNOWN"), { name: "TimeoutError" })
    )
    recoverHyperliquidClientOrder
      .mockResolvedValueOnce({ found: false, orderId: null })
      .mockResolvedValueOnce({ found: true, orderId: "recovered-later" })
    await madeByACopy()

    await reconcileLiveLadders(userId, wallet)
    expect((await watchPlanNow()).orderId).toBeNull()

    // The placement response was lost. Once the exchange's read catches up,
    // Trade checks the same client id instead of submitting another buy.
    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.userId, userId))
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 3_000)
    try {
      await reconcileLiveLadders(userId, wallet)
    } finally {
      clock.mockRestore()
    }

    const plan = await watchPlanNow()
    expect(plan.orderId).toBe("recovered-later")
    expect(place).toHaveBeenCalledTimes(1)
    expect(await copyOrders()).toEqual(["recovered-later"])
  })

  it("stops checking a lost Hyperliquid reply and pauses the watch", async () => {
    // **Checking cannot go on for ever.** Hyperliquid stops mapping an old
    // client id, so a watch whose reply was lost long enough ago never gets an
    // answer — and the chart line sat on "Checking Hyperliquid order..." with
    // nothing to press (Tyler, 14 Sep 2026). It pauses instead, so the reason
    // is readable and Resume is one press away.
    await watchThroughTheLevel()
    place.mockRejectedValue(
      Object.assign(new Error("LIVE_ORDER_UNKNOWN"), { name: "TimeoutError" })
    )
    recoverHyperliquidClientOrder.mockResolvedValue({
      found: false,
      orderId: null,
    })

    await reconcileLiveLadders(userId, wallet)
    expect((await watchPlanNow()).paused ?? false).toBe(false)

    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.userId, userId))
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 6 * 60_000)
    try {
      await reconcileLiveLadders(userId, wallet)
    } finally {
      clock.mockRestore()
    }

    const plan = await watchPlanNow()
    expect(plan.paused).toBe(true)
    expect(plan.pauseReason).toContain("never learned what became of it")
    // Nothing was placed again: Trade still cannot prove the order is gone.
    expect(place).toHaveBeenCalledTimes(1)
    expect(plan.sent).toBe(true)
  })

  it("does not claim an unrelated manual fill at the same price", async () => {
    await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params(),
    })
    const plan = await ladder()
    fills.mockResolvedValue([
      {
        fillId: "manual-fill",
        orderId: "999",
        marketId: "BTC",
        side: "buy",
        px: plan.rungs[0].px,
        sz: plan.rungs[0].sz,
        at: Date.now(),
      },
    ])
    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.userId, userId))

    await reconcileLiveLadders(userId, wallet)

    // A watched rung has no order for that fill to belong to. Somebody's
    // hand-placed buy at the same price is theirs, and the rung keeps waiting
    // for its own moment.
    expect((await ladder()).rungs[0].status).toBe("waiting")
  })

  it("replaces an exit ladder's temporary sell id with the exchange id", async () => {
    await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({ takeProfit: { mode: "exitLadder", pct: 2 } }),
    })
    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.userId, userId))
    prices.mockResolvedValue(new Map([["BTC", 95]]))
    place
      .mockResolvedValueOnce({
        status: "filled",
        orderId: "buy-1",
        avgPx: 95,
        filledSz: null,
      })
      .mockResolvedValueOnce({
        status: "resting",
        orderId: "exit-1",
        avgPx: null,
        filledSz: null,
      })

    await reconcileLiveLadders(userId, wallet)

    // The buy goes out alone. Its exit waits for the exchange to report the
    // coins, because a reduce-only sell sent first finds nothing to reduce.
    const bought = await ladder()
    expect(bought.rungs[0].status).toBe("filled")
    expect(bought.exitRungs[0].orderId).toBeNull()
    expect(place).toHaveBeenCalledTimes(1)
    expect(place).toHaveBeenNthCalledWith(
      1,
      wallet.network,
      expect.anything(),
      expect.objectContaining({ side: "buy" })
    )

    portfolio.mockResolvedValue({
      positions: [
        {
          marketId: "BTC",
          szi: bought.rungs[0].sz,
          entryPx: 95,
          leverage: 1,
          marginUsed: 95 * bought.rungs[0].sz,
          liquidationPx: null,
          targets: [],
          tpPx: null,
          tpSz: null,
          tpOrderId: null,
          slPx: null,
          slOrderId: null,
          protectionOrderIds: [],
        },
      ],
      orders: [],
    })
    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.userId, userId))

    await reconcileLiveLadders(userId, wallet)

    const plan = await ladder()
    expect(plan.exitRungs[0]).toMatchObject({
      status: "waiting",
      orderId: "exit-1",
      armedSz: plan.rungs[0].sz,
    })
    expect(place).toHaveBeenNthCalledWith(
      2,
      wallet.network,
      expect.anything(),
      expect.objectContaining({ side: "sell", reduceOnly: true })
    )
  })

  it("replaces a live sell from the old empty-anchor shape", async () => {
    const placed = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({ takeProfit: { mode: "exitLadder", pct: 2 } }),
    })
    const plan = await ladder()
    plan.exitLadderVersion = 1
    plan.rungs[0].status = "filled"
    plan.exitRungs = [
      {
        status: "waiting",
        orderId: "old-exit",
        armedSz: plan.rungs[0].sz,
      },
      { status: "waiting", orderId: null, armedSz: 0 },
    ]
    await database
      .update(tradeSmartLadders)
      .set({ plan, updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.id, placed.ladder.id))
    portfolio.mockResolvedValue({
      positions: [
        {
          marketId: "BTC",
          szi: plan.rungs[0].sz,
          entryPx: 95,
          leverage: 1,
          marginUsed: 100,
          liquidationPx: null,
          targets: [],
          tpPx: null,
          tpSz: null,
          tpOrderId: null,
          slPx: null,
          slOrderId: null,
          protectionOrderIds: [],
        },
      ],
      orders: [
        {
          orderId: "old-exit",
          marketId: "BTC",
          side: "sell",
          px: 105,
          sz: plan.rungs[0].sz,
          reduceOnly: true,
          trigger: false,
        },
      ],
    })
    place.mockResolvedValue({
      status: "resting",
      orderId: "new-exit",
      avgPx: null,
      filledSz: null,
    })
    prices.mockResolvedValue(new Map([["BTC", 95]]))
    dropEngineExchangeReads(wallet)

    await reconcileLiveLadders(userId, wallet)

    expect(cancel).toHaveBeenCalledWith(
      wallet.network,
      expect.anything(),
      expect.objectContaining({ orderId: "old-exit" })
    )
    expect(place).toHaveBeenCalledWith(
      wallet.network,
      expect.anything(),
      expect.objectContaining({ side: "sell", px: 100, reduceOnly: true })
    )
    const upgraded = await ladder()
    expect(upgraded.exitLadderVersion).toBe(2)
    expect(upgraded.exitRungs[0].orderId).toBe("new-exit")
  })

  it("drags every live exit after cancelling the funded sell", async () => {
    const placed = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({
        takeProfit: { mode: "exitLadder", pct: 2, exitGapPct: 0 },
      }),
    })
    const plan = await ladder()
    plan.rungs[0].status = "filled"
    plan.exitRungs = [
      {
        status: "waiting",
        orderId: "old-exit",
        armedSz: plan.rungs[0].sz,
      },
      { status: "waiting", orderId: null, armedSz: 0 },
    ]
    await database
      .update(tradeSmartLadders)
      .set({ plan, updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.id, placed.ladder.id))
    portfolio.mockResolvedValue({
      positions: [
        {
          marketId: "BTC",
          szi: plan.rungs[0].sz,
          entryPx: 95,
          leverage: 1,
          marginUsed: 100,
          liquidationPx: null,
          targets: [],
          tpPx: null,
          tpSz: null,
          tpOrderId: null,
          slPx: null,
          slOrderId: null,
          protectionOrderIds: [],
        },
      ],
      orders: [
        {
          orderId: "old-exit",
          marketId: "BTC",
          side: "sell",
          px: 105,
          sz: plan.rungs[0].sz,
          reduceOnly: true,
          trigger: false,
        },
      ],
    })
    place.mockResolvedValue({
      status: "resting",
      orderId: "moved-exit",
      avgPx: null,
      filledSz: null,
    })
    dropEngineExchangeReads(wallet)

    const moved = await reshapeLiveLadder(userId, wallet, {
      ladderId: placed.ladder.id,
      exitIndex: 0,
      exitPx: 110,
    })

    expect(cancel).toHaveBeenCalledWith(
      wallet.network,
      expect.anything(),
      expect.objectContaining({ orderId: "old-exit" })
    )
    expect(place).toHaveBeenCalledWith(
      wallet.network,
      expect.anything(),
      expect.objectContaining({
        side: "sell",
        px: expect.closeTo(110, 9),
        reduceOnly: true,
      })
    )
    expect(moved.ladder.plan.takeProfit?.exitGapPct).toBeCloseTo(10, 9)
    expect(moved.ladder.plan.exitRungs[0].orderId).toBe("moved-exit")
  })

  it("changes every untouched live setting without touching the exchange", async () => {
    const placed = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params(),
    })
    place.mockClear()
    const settings = params({
      rungs: [{ deviation: 6 }, { deviation: 9 }, { deviation: 12 }],
      maxPositionPct: 30,
      sizeMultiplier: 3,
      leverage: 2,
      maxOrderVolPct: 1,
      twoGreen: true,
      takeProfit: { mode: "average", pct: 4, exitGapPct: 0 },
      stopLoss: { pct: 5, base: { underPct: 1, reclaimDays: 2 } },
    })

    const changed = await reshapeLiveLadder(userId, wallet, {
      ladderId: placed.ladder.id,
      settings,
      greenInterval: "15m",
    })

    expect(changed.ladder.plan).toMatchObject({
      leverage: 2,
      maxPositionPct: 30,
      sizeMultiplier: 3,
      maxOrderVolPct: 1,
      twoGreen: true,
      greenInterval: "15m",
      takeProfit: { mode: "average", pct: 4 },
      stopLoss: { mode: "percent", pct: 5 },
    })
    expect(changed.ladder.plan.rungs).toHaveLength(3)
    expect(place).not.toHaveBeenCalled()

    const started = structuredClone(changed.ladder.plan)
    started.rungs[0].status = "cancelled"
    await database
      .update(tradeSmartLadders)
      .set({ plan: started })
      .where(eq(tradeSmartLadders.id, placed.ladder.id))
    dropEngineExchangeReads(wallet)
    await expect(
      reshapeLiveLadder(userId, wallet, {
        ladderId: placed.ladder.id,
        settings,
        greenInterval: "15m",
      })
    ).rejects.toThrow("SMART_LADDER_STARTED")
  })

  it("keeps the old live exit and gap when its cancellation fails", async () => {
    const placed = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({
        takeProfit: { mode: "exitLadder", pct: 2, exitGapPct: 0 },
      }),
    })
    const plan = await ladder()
    plan.rungs[0].status = "filled"
    plan.exitRungs = [
      {
        status: "waiting",
        orderId: "old-exit",
        armedSz: plan.rungs[0].sz,
      },
      { status: "waiting", orderId: null, armedSz: 0 },
    ]
    await database
      .update(tradeSmartLadders)
      .set({ plan, updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.id, placed.ladder.id))
    portfolio.mockResolvedValue({
      positions: [
        {
          marketId: "BTC",
          szi: plan.rungs[0].sz,
          entryPx: 95,
          leverage: 1,
          marginUsed: 100,
          liquidationPx: null,
          targets: [],
          tpPx: null,
          tpSz: null,
          tpOrderId: null,
          slPx: null,
          slOrderId: null,
          protectionOrderIds: [],
        },
      ],
      orders: [
        {
          orderId: "old-exit",
          marketId: "BTC",
          side: "sell",
          px: 105,
          sz: plan.rungs[0].sz,
          reduceOnly: true,
          trigger: false,
        },
      ],
    })
    cancel.mockRejectedValue(new Error("exchange busy"))
    dropEngineExchangeReads(wallet)

    await expect(
      reshapeLiveLadder(userId, wallet, {
        ladderId: placed.ladder.id,
        exitIndex: 0,
        exitPx: 110,
      })
    ).rejects.toThrow("exchange busy")

    const unchanged = await ladder()
    expect(unchanged.takeProfit?.exitGapPct).toBe(0)
    expect(unchanged.exitRungs[0]).toMatchObject({
      orderId: "old-exit",
      armedSz: plan.rungs[0].sz,
    })
    expect(place).not.toHaveBeenCalled()
  })

  it("records each live exit cancelled before a later cancellation fails", async () => {
    const placed = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({
        takeProfit: { mode: "exitLadder", pct: 2, exitGapPct: 0 },
      }),
    })
    const plan = await ladder()
    for (const rung of plan.rungs) rung.status = "filled"
    plan.exitRungs = [
      {
        status: "waiting",
        orderId: "old-exit-1",
        armedSz: plan.rungs[1].sz,
      },
      {
        status: "waiting",
        orderId: "old-exit-2",
        armedSz: plan.rungs[0].sz,
      },
    ]
    await database
      .update(tradeSmartLadders)
      .set({ plan, updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.id, placed.ladder.id))
    const heldSz = plan.rungs[0].sz + plan.rungs[1].sz
    portfolio.mockResolvedValue({
      positions: [
        {
          marketId: "BTC",
          szi: heldSz,
          entryPx: 91,
          leverage: 1,
          marginUsed: 200,
          liquidationPx: null,
          targets: [],
          tpPx: null,
          tpSz: null,
          tpOrderId: null,
          slPx: null,
          slOrderId: null,
          protectionOrderIds: [],
        },
      ],
      orders: [
        {
          orderId: "old-exit-1",
          marketId: "BTC",
          side: "sell",
          px: 105,
          sz: plan.rungs[1].sz,
          reduceOnly: true,
          trigger: false,
        },
        {
          orderId: "old-exit-2",
          marketId: "BTC",
          side: "sell",
          px: 113.4,
          sz: plan.rungs[0].sz,
          reduceOnly: true,
          trigger: false,
        },
      ],
    })
    cancel
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("exchange busy"))
    dropEngineExchangeReads(wallet)

    await expect(
      reshapeLiveLadder(userId, wallet, {
        ladderId: placed.ladder.id,
        exitIndex: 0,
        exitPx: 110,
      })
    ).rejects.toThrow("exchange busy")

    const partial = await ladder()
    expect(partial.takeProfit?.exitGapPct).toBe(0)
    expect(partial.exitRungs).toEqual([
      { status: "waiting", orderId: null, armedSz: 0 },
      {
        status: "waiting",
        orderId: "old-exit-2",
        armedSz: plan.rungs[0].sz,
      },
    ])
    expect(place).not.toHaveBeenCalled()
  })

  it("matches a filled live exit order back to its exit rung", async () => {
    const placed = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({ takeProfit: { mode: "exitLadder", pct: 2 } }),
    })
    const plan = await ladder()
    plan.rungs[0].status = "filled"
    plan.exitRungs = [
      {
        status: "waiting",
        orderId: "exit-filled",
        armedSz: plan.rungs[0].sz,
      },
      { status: "waiting", orderId: null, armedSz: 0 },
    ]
    await database
      .update(tradeSmartLadders)
      .set({ plan, updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.id, placed.ladder.id))
    fills.mockResolvedValue([
      {
        fillId: "exit-fill",
        orderId: "exit-filled",
        marketId: "BTC",
        side: "sell",
        px: 105,
        sz: plan.rungs[0].sz,
        at: Date.now(),
      },
    ])

    await reconcileLiveLadders(userId, wallet)

    const [row] = await database
      .select()
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, placed.ladder.id))
    expect(row.status).toBe("done")
    expect((row.plan as LadderPlan).rungs[0].status).toBe("sold")
    expect((row.plan as LadderPlan).exitRungs[0]).toMatchObject({
      status: "sold",
      orderId: null,
      armedSz: 0,
    })
  })

  it("places no replacement exits when the old partial exit was not cancelled", async () => {
    const placed = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({ takeProfit: { mode: "exitLadder", pct: 2 } }),
    })
    const plan = await ladder()
    plan.exitLadderVersion = 1
    for (const rung of plan.rungs) rung.status = "filled"
    plan.exitRungs = [
      {
        status: "waiting",
        orderId: "old-partial-exit",
        armedSz: plan.rungs[0].sz,
      },
      { status: "waiting", orderId: null, armedSz: 0 },
    ]
    await database
      .update(tradeSmartLadders)
      .set({ plan, updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.id, placed.ladder.id))
    portfolio.mockResolvedValue({
      positions: [
        {
          marketId: "BTC",
          szi: plan.rungs.reduce((sum, rung) => sum + rung.sz, 0),
          entryPx: 90,
          leverage: 1,
          marginUsed: 200,
          liquidationPx: null,
          targets: [],
          tpPx: null,
          tpSz: null,
          tpOrderId: null,
          slPx: null,
          slOrderId: null,
          protectionOrderIds: [],
        },
      ],
      orders: [
        {
          orderId: "old-partial-exit",
          marketId: "BTC",
          side: "sell",
          px: 105,
          sz: plan.rungs[0].sz,
          reduceOnly: true,
          trigger: false,
        },
      ],
    })
    cancel.mockRejectedValue(new Error("order already filled"))
    dropEngineExchangeReads(wallet)

    await reconcileLiveLadders(userId, wallet)

    expect(cancel).toHaveBeenCalledTimes(1)
    expect(place).not.toHaveBeenCalled()
    const unchanged = await ladder()
    expect(unchanged.exitLadderVersion).toBe(1)
    expect(unchanged.exitRungs).toEqual([
      {
        status: "waiting",
        orderId: "old-partial-exit",
        armedSz: plan.rungs[0].sz,
      },
      { status: "waiting", orderId: null, armedSz: 0 },
    ])
  })

  it("keeps a finished ladder active until its last live exit is cancelled", async () => {
    const placed = await placeLiveDcaLadder(userId, wallet, {
      marketKey: MARKET,
      clickPx: 100,
      interval: "1m",
      params: params({ takeProfit: { mode: "exitLadder", pct: 2 } }),
    })
    const plan = await ladder()
    plan.rungs[0].status = "sold"
    plan.rungs[1].status = "cancelled"
    plan.exitRungs = [
      {
        status: "waiting",
        orderId: "last-live-exit",
        armedSz: plan.rungs[0].sz,
      },
      { status: "waiting", orderId: null, armedSz: 0 },
    ]
    await database
      .update(tradeSmartLadders)
      .set({ plan, updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.id, placed.ladder.id))
    portfolio.mockResolvedValue({
      positions: [],
      orders: [
        {
          orderId: "last-live-exit",
          marketId: "BTC",
          side: "sell",
          px: 105,
          sz: plan.rungs[0].sz,
          reduceOnly: true,
          trigger: false,
        },
      ],
    })
    cancel.mockRejectedValue(new Error("order still live"))
    dropEngineExchangeReads(wallet)

    await reconcileLiveLadders(userId, wallet)

    const [row] = await database
      .select()
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, placed.ladder.id))
    expect(cancel).toHaveBeenCalledWith(
      wallet.network,
      expect.anything(),
      expect.objectContaining({ orderId: "last-live-exit" })
    )
    expect(row.status).toBe("active")
    expect((row.plan as LadderPlan).exitRungs[0]).toMatchObject({
      orderId: "last-live-exit",
      armedSz: plan.rungs[0].sz,
    })
  })
})

describe("changing a live grid while it is flat", () => {
  /**
   * A grid from $80 to $90 on a market trading at $100, so every level is
   * waiting and nothing is held. That is a grid's ordinary state between one
   * cycle and the next, not a broken one.
   */
  async function restingGrid(
    takeProfitPx: number | null = null,
    marketKey = MARKET
  ): Promise<void> {
    const plan = gridState({ takeProfitPx })
    await database.insert(tradeSmartLadders).values({
      userId,
      id: "grid-1",
      walletId: "live-1",
      marketKey,
      kind: "grid",
      status: "active",
      plan,
      createdAt: new Date(Date.now() - 120_000),
      updatedAt: new Date(Date.now() - 60_000),
    })
  }

  async function gridPlan(): Promise<GridPlan> {
    const rows = await database
      .select()
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, "grid-1"))
    expect(rows).toHaveLength(1)
    return rows[0].plan as GridPlan
  }

  async function selectLighterWallet(): Promise<void> {
    await database
      .update(tradeWallets)
      .set({ protocol: "lighter", network: "mainnet" })
      .where(eq(tradeWallets.id, wallet.id))
    wallet = { ...wallet, protocol: "lighter", network: "mainnet" }
  }

  function lighterPosition(): WalletPosition {
    return {
      marketId: "BTC",
      szi: 1,
      entryPx: 85,
      leverage: 1,
      marginUsed: 85,
      liquidationPx: null,
      targets: [],
      tpPx: null,
      tpSz: null,
      tpOrderId: null,
      slPx: null,
      slSz: 0,
      slOrderId: null,
      protectionOrderIds: [],
    }
  }

  it("removes a live grid stop only after the exchange accepts removal", async () => {
    await restingGrid()
    portfolio.mockResolvedValue({ positions: [{ ...lighterPosition(), slPx: 76, slOrderId: "stop-1" }], orders: [] })
    setBrackets.mockImplementation(async (_network, _auth, input) => {
      if (input.slPx === null) throw new Error("exchange refused removal")
      return { slOrderId: "stop-1" }
    })
    await expect(updateLiveGridStop(userId, wallet, { gridId: "grid-1", stopLoss: null })).rejects.toThrow()
    expect((await gridPlan()).stopLoss).not.toBeNull()
    setBrackets.mockResolvedValue({ slOrderId: null })
    await updateLiveGridStop(userId, wallet, { gridId: "grid-1", stopLoss: null })
    expect(setBrackets).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), expect.objectContaining({ slPx: null }))
    expect((await gridPlan()).stopLoss).toBeNull()
    expect((await gridPlan()).reverseWhenStopped).toBe(false)
    expect(close).not.toHaveBeenCalled()
  })

  it("removes a short grid's exchange stop", async () => {
    await restingGrid()
    const plan = await gridPlan()
    plan.direction = "short"
    plan.paused = true
    plan.stopLoss = { mode: "fixed", px: 110, underPct: 5, base: null }
    plan.aimedSlPx = 110
    await database.update(tradeSmartLadders).set({ plan }).where(eq(tradeSmartLadders.id, "grid-1"))
    portfolio.mockResolvedValue({ positions: [{ ...lighterPosition(), szi: -1, slPx: 110, slOrderId: "old-stop" }], orders: [] })
    await updateLiveGridStop(userId, wallet, { gridId: "grid-1", stopLoss: null })
    expect(setBrackets).toHaveBeenCalledWith("testnet", expect.anything(), expect.objectContaining({ slPx: null, position: expect.objectContaining({ szi: -1 }) }))
    expect((await gridPlan()).stopLoss).toBeNull()
    expect(close).not.toHaveBeenCalled()
  })

  it("keeps End Grid when upward following is switched on", async () => {
    await restingGrid(110)

    await setLiveGridFollow(userId, wallet, {
      gridId: "grid-1",
      follow: true,
    })

    expect(await gridPlan()).toMatchObject({
      follow: true,
      takeProfitPx: 110,
    })
  })

  it("changes borrowing while every grid level is waiting", async () => {
    await restingGrid()
    const logged = vi.spyOn(console, "error").mockImplementation(() => {})
    prices.mockImplementation(
      async (
        _network: string,
        _marketIds: readonly string[],
        options?: { forOrder?: boolean }
      ) => {
        if (!options?.forOrder) throw new Error("EXCHANGE_BUSY")
        return new Map([["BTC", 100]])
      }
    )

    try {
      await reshapeLiveGrid(userId, wallet, {
        gridId: "grid-1",
        leverage: 3,
      })
    } finally {
      logged.mockRestore()
    }
    const plan = await gridPlan()
    expect(plan.leverage).toBe(3)
    expect(plan.levels[0].budget).toBeCloseTo(300, 0)
    expect(prices).toHaveBeenCalledWith(wallet.network, ["BTC"], {
      forOrder: true,
    })
  })

  it("moves a whole live grid while every level is waiting", async () => {
    await restingGrid()

    await moveLiveGridRange(userId, wallet, {
      gridId: "grid-1",
      end: "whole",
      px: 102,
    })

    // The middle went from $85 to $102, up 20%, and so did every rung.
    const plan = await gridPlan()
    expect(plan).toMatchObject({ topPx: 108, bottomPx: 96 })
    expect(plan.levels.map((level) => level.buyPx)).toEqual([96, 102])
    expect(place).not.toHaveBeenCalled()
    expect(cancel).not.toHaveBeenCalled()
  })

  it("compresses a live grid around its one open entry", async () => {
    const base = gridState()
    await restingGrid(null)
    await database
      .update(tradeSmartLadders)
      .set({
        plan: {
          ...base,
          levels: [
            base.levels[0],
            {
              ...base.levels[1],
              status: "holding",
              heldSz: base.levels[1].sz,
            },
          ],
        },
      })
      .where(eq(tradeSmartLadders.id, "grid-1"))
    prices.mockResolvedValue(new Map([["BTC", 85]]))
    portfolio.mockResolvedValue({
      positions: [
        {
          marketId: "BTC",
          szi: 1,
          buyPx: 85,
          leverage: 1,
          protectionOrderIds: [],
        },
      ],
      orders: [],
    })

    await moveLiveGridRange(userId, wallet, {
      gridId: "grid-1",
      end: "top",
      px: 95,
    })

    const plan = await gridPlan()
    expect(plan).toMatchObject({ topPx: 95, bottomPx: 75 })
    expect(plan.levels[1]).toMatchObject({
      status: "holding",
      buyPx: 85,
      sellPx: 95,
      heldSz: 1,
      budget: 85,
    })
    expect(place).not.toHaveBeenCalled()
    expect(cancel).not.toHaveBeenCalled()
  })

  it("switches End Grid on and off", async () => {
    await restingGrid()

    const enabled = await updateLiveGridEnd(userId, wallet, {
      gridId: "grid-1",
      abovePct: 5,
    })
    expect(enabled.grid.plan.takeProfitPct).toBe(5)
    expect(enabled.grid.plan.takeProfitPx).toBeCloseTo(105, 9)

    const disabled = await updateLiveGridEnd(userId, wallet, {
      gridId: "grid-1",
      abovePct: null,
    })
    expect(disabled.grid.plan.takeProfitPx).toBeNull()
  })

  it("keeps a dragged stop's price when only Reverse on stop loss changes", async () => {
    await restingGrid(105)
    const plan = await gridPlan()
    const stopLoss = { mode: "fixed", underPct: 2, px: 70, base: null }
    await database
      .update(tradeSmartLadders)
      .set({ plan: { ...plan, stopLoss } as GridPlan })
      .where(eq(tradeSmartLadders.id, "grid-1"))
    await updateLiveGridStop(userId, wallet, {
      gridId: "grid-1",
      stopLoss: { underPct: 2, base: null },
      reverseWhenStopped: true,
    })
    expect(await gridPlan()).toMatchObject({ reverseWhenStopped: true, stopLoss })

    // Clearing a line alert does not bring an old dragged price back.
    await updateLiveGridStop(userId, wallet, {
      gridId: "grid-1",
      stopLoss: { underPct: 2, base: null },
      lineStop: null,
    })
    expect((await gridPlan()).stopLoss?.mode).toBe("percent")
  })

  it("takes Reverse on stop loss off with End grid and leaves the stop alone", async () => {
    await restingGrid(105)
    const plan = await gridPlan()
    const stopLoss = { mode: "fixed", underPct: 2, px: 70, base: null }
    await database
      .update(tradeSmartLadders)
      .set({ plan: { ...plan, reverseWhenStopped: true, stopLoss } as GridPlan })
      .where(eq(tradeSmartLadders.id, "grid-1"))

    const { grid } = await updateLiveGridEnd(userId, wallet, {
      gridId: "grid-1",
      abovePct: null,
    })
    expect(grid.plan.reverseWhenStopped).toBe(false)
    expect(grid.plan.stopLoss).toMatchObject(stopLoss)
  })

  it("keeps the grid running when its adjustment price is refused", async () => {
    await restingGrid()
    const logged = vi.spyOn(console, "error").mockImplementation(() => {})
    prices.mockRejectedValue(
      new Error("EXCHANGE_BUSY:spent 40 of 40 this minute")
    )

    try {
      await expect(
        updateLiveGridEnd(userId, wallet, {
          gridId: "grid-1",
          abovePct: 5,
        })
      ).rejects.toThrow("SMART_GRID_ADJUST_BUSY")
    } finally {
      logged.mockRestore()
    }
    expect((await gridPlan()).takeProfitPx).toBeNull()
    const [grid] = await database
      .select({ status: tradeSmartLadders.status })
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, "grid-1"))
    expect(grid.status).toBe("active")
  })

  it("saves a stop dragged while the grid holds nothing", async () => {
    // The exchange has no position, because the grid has not bought yet. This
    // used to throw LIVE_POSITION_GONE, which threw the drag away with it: the
    // stop the hand had just moved was never saved, and the Journal gained a
    // "refused" row for something nobody had done wrong.
    await restingGrid()
    portfolio.mockResolvedValue({ positions: [], orders: [] })

    const moved = await moveLiveGridExit(userId, wallet, {
      gridId: "grid-1",
      which: "stopLoss",
      px: 70,
    })
    expect(moved).toMatchObject({
      moved: true,
      grid: { id: "grid-1", status: "active" },
    })

    const plan = await gridPlan()
    expect(plan.stopLoss).toMatchObject({ mode: "fixed", px: 70 })
    // Nothing was written to the exchange, so nothing is remembered as written.
    // Claiming otherwise would make the next pass read a stop it never wrote as
    // one a hand had moved, and leave it alone for good.
    expect(plan.aimedSlPx).toBeNull()
    expect(setBrackets).not.toHaveBeenCalled()
  })

  it("still writes the stop to the exchange when coins are held", async () => {
    await restingGrid()
    portfolio.mockResolvedValue({
      positions: [
        {
          marketId: "BTC",
          szi: 1,
          buyPx: 85,
          leverage: 1,
          protectionOrderIds: [],
        },
      ],
      orders: [],
    })

    await moveLiveGridExit(userId, wallet, {
      gridId: "grid-1",
      which: "stopLoss",
      px: 70,
    })

    expect(setBrackets).toHaveBeenCalled()
    expect(await gridPlan()).toMatchObject({ aimedSlPx: 70 })
  })

  it("writes the Lighter stop after the grid's first entry", async () => {
    await selectLighterWallet()
    await restingGrid(null, LIGHTER_MARKET)
    prices.mockResolvedValue(new Map([["BTC", 84]]))
    portfolio.mockResolvedValue({ positions: [lighterPosition()], orders: [] })
    place.mockResolvedValue({
      orderId: "first-entry",
      avgPx: 84,
      filledSz: 1,
      protection: null,
    })
    setBrackets.mockResolvedValue({ slOrderId: "first-stop" })
    await reconcileLiveLadders(userId, wallet, { positions: [], orders: [] })
    expect(place).toHaveBeenCalled()
    expect(setBrackets).toHaveBeenCalledWith(
      "mainnet",
      expect.anything(),
      expect.objectContaining({ slPx: 76 })
    )
    expect(await gridPlan()).toMatchObject({ fixedStopOrderId: "first-stop" })
  })

  it("moves a Lighter grid stop on the exchange", async () => {
    await selectLighterWallet()
    await restingGrid(null, LIGHTER_MARKET)
    portfolio.mockResolvedValue({ positions: [lighterPosition()], orders: [] })
    setBrackets.mockResolvedValue({ slOrderId: "grid-stop" })
    await moveLiveGridExit(userId, wallet, {
      gridId: "grid-1",
      which: "stopLoss",
      px: 70,
    })
    expect(await gridPlan()).toMatchObject({
      stopLoss: { mode: "fixed", px: 70 },
      aimedSlPx: 70,
      fixedStopOrderId: "grid-stop",
    })
    expect(setBrackets).toHaveBeenCalledWith(
      "mainnet",
      expect.anything(),
      expect.objectContaining({ slPx: 70, targets: [] })
    )
  })

  it("moves a Lighter short grid's exchange stop", async () => {
    await selectLighterWallet()
    await restingGrid(null, LIGHTER_MARKET)
    const plan = await gridPlan()
    plan.direction = "short"
    plan.levels[0] = { ...plan.levels[0], status: "holding", heldSz: 1 }
    plan.levels[1].status = "cancelled"
    plan.stopLoss = { mode: "fixed", px: 110, underPct: 5, base: null }
    plan.aimedSlPx = 110
    await database.update(tradeSmartLadders).set({ plan }).where(eq(tradeSmartLadders.id, "grid-1"))
    portfolio.mockResolvedValue({ positions: [{ ...lighterPosition(), szi: -1, slPx: 110, slSz: 1, slOrderId: "old-stop", protectionOrderIds: ["old-stop"] }], orders: [] })
    setBrackets.mockResolvedValue({ slOrderId: "moved-short-stop" })
    await moveLiveGridExit(userId, wallet, { gridId: "grid-1", which: "stopLoss", px: 115 })
    expect(setBrackets).toHaveBeenCalledWith("mainnet", expect.anything(), expect.objectContaining({ slPx: 115, position: expect.objectContaining({ szi: -1 }) }))
    expect(await gridPlan()).toMatchObject({ fixedStopOrderId: "moved-short-stop", aimedSlPx: 115 })
  })

  async function holdingLighterGrid() {
    await selectLighterWallet()
    await restingGrid(null, LIGHTER_MARKET)
    const plan = await gridPlan()
    plan.levels[0] = {
      ...plan.levels[0],
      status: "holding",
      heldSz: 1,
    }
    plan.levels[1] = { ...plan.levels[1], status: "cancelled" }
    plan.stopLoss = { mode: "fixed", underPct: 5, px: 70, base: null }
    plan.aimedSlPx = 70
    await database
      .update(tradeSmartLadders)
      .set({ plan })
      .where(eq(tradeSmartLadders.id, "grid-1"))
    prices.mockResolvedValue(new Map([["BTC", 75]]))
    setBrackets.mockResolvedValue({ slOrderId: "grid-stop" })
  }

  it("places a missing Lighter stop for held grid coins", async () => {
    await holdingLighterGrid()
    const current = { positions: [lighterPosition()], orders: [] }
    portfolio.mockResolvedValue(current)
    await reconcileLiveLadders(userId, wallet, current)
    expect(await gridPlan()).toMatchObject({
      aimedSlPx: 70,
      fixedStopOrderId: "grid-stop",
    })
    expect(setBrackets).toHaveBeenCalledWith(
      "mainnet",
      expect.anything(),
      expect.objectContaining({ slPx: 70 })
    )
    expect(close).not.toHaveBeenCalled()
  })

  it.each([0.5, 2])(
    "resizes a Lighter stop from %s coins to the current position",
    async (slSz) => {
      await holdingLighterGrid()
      const current = {
        positions: [
          {
            ...lighterPosition(),
            slPx: 70,
            slSz,
            slOrderId: "old-stop",
            protectionOrderIds: ["old-stop"],
          },
        ],
        orders: [],
      }
      portfolio.mockResolvedValue(current)
      await reconcileLiveLadders(userId, wallet, current)
      expect(setBrackets).toHaveBeenCalledTimes(1)
      expect(setBrackets).toHaveBeenCalledWith(
        "mainnet",
        expect.anything(),
        expect.objectContaining({
          position: expect.objectContaining({ szi: 1 }),
          slPx: 70,
        })
      )
    }
  )

  it("waits without trading or replacing a Lighter stop when its order read failed", async () => {
    await holdingLighterGrid()
    const position = lighterPosition()
    delete position.slSz
    const current = { positions: [position], orders: [] }
    portfolio.mockResolvedValue(current)
    const warning = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      await reconcileLiveLadders(userId, wallet, current)
      expect(place).not.toHaveBeenCalled()
      expect(setBrackets).not.toHaveBeenCalled()
      expect(cancel).not.toHaveBeenCalled()
      expect(await gridPlan()).toMatchObject({ closedReason: null })
    } finally {
      warning.mockRestore()
    }
  })

  it("does not rewrite a Lighter stop whose price and size match", async () => {
    await holdingLighterGrid()
    const current = {
      positions: [
        {
          ...lighterPosition(),
          slPx: 70,
          slSz: 1,
          slOrderId: "grid-stop",
          protectionOrderIds: ["grid-stop"],
        },
      ],
      orders: [],
    }
    portfolio.mockResolvedValue(current)
    await reconcileLiveLadders(userId, wallet, current)
    expect(setBrackets).not.toHaveBeenCalled()
  })

  it("does not run the old watched close at a Lighter grid stop", async () => {
    await holdingLighterGrid()
    prices.mockResolvedValue(new Map([["BTC", 70]]))
    const current = {
      positions: [
        {
          ...lighterPosition(),
          slPx: 70,
          slSz: 1,
          slOrderId: "grid-stop",
          protectionOrderIds: ["grid-stop"],
        },
      ],
      orders: [],
    }
    portfolio.mockResolvedValue(current)
    await reconcileLiveLadders(userId, wallet, current)
    expect(close).not.toHaveBeenCalled()
    expect(setBrackets).not.toHaveBeenCalled()
    expect(await gridPlan()).toMatchObject({ closedReason: null })
  })

  it("keeps Lighter stop protection when Stop only cancels future entries", async () => {
    await holdingLighterGrid()
    const current = {
      positions: [
        {
          ...lighterPosition(),
          slPx: 70,
          slSz: 1,
          slOrderId: "grid-stop",
          protectionOrderIds: ["grid-stop"],
        },
      ],
      orders: [],
    }
    portfolio.mockResolvedValue(current)
    await cancelLiveGridRest(userId, wallet, { gridId: "grid-1" })
    expect(cancel).not.toHaveBeenCalledWith(
      "mainnet",
      expect.anything(),
      expect.objectContaining({ orderId: "grid-stop" })
    )
    expect(close).not.toHaveBeenCalled()
  })

  it("does not forget a flat Lighter grid's stop after a failed order read", async () => {
    await selectLighterWallet()
    await restingGrid(null, LIGHTER_MARKET)
    const plan = await gridPlan()
    plan.levels.forEach((level) => { level.status = "cancelled" })
    plan.fixedStopOrderId = "grid-stop"
    await database.update(tradeSmartLadders).set({ plan }).where(eq(tradeSmartLadders.id, "grid-1"))
    const warning = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      await reconcileLiveLadders(userId, wallet, { positions: [], orders: [], ordersUnavailable: true })
      expect(cancel).not.toHaveBeenCalled()
      expect(await gridPlan()).toMatchObject({ fixedStopOrderId: "grid-stop", closedReason: null })
    } finally {
      warning.mockRestore()
    }
  })

  it("keeps a failed Lighter stop cancellation active for another pass", async () => {
    await selectLighterWallet()
    await restingGrid(null, LIGHTER_MARKET)
    const plan = await gridPlan()
    plan.levels.forEach((level) => {
      level.status = "cancelled"
    })
    plan.fixedStopOrderId = "grid-stop"
    await database
      .update(tradeSmartLadders)
      .set({ plan })
      .where(eq(tradeSmartLadders.id, "grid-1"))
    const current = {
      positions: [],
      orders: [
        {
          orderId: "grid-stop",
          marketId: "BTC",
          side: "sell" as const,
          px: 70,
          sz: 1,
          reduceOnly: true,
          trigger: true,
        },
      ],
    }
    portfolio.mockResolvedValue(current)
    cancel.mockRejectedValue(new Error("exchange busy"))
    await reconcileLiveLadders(userId, wallet, current)
    const [row] = await database
      .select()
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, "grid-1"))
    expect(row.status).toBe("active")
    expect(await gridPlan()).toMatchObject({ fixedStopOrderId: "grid-stop" })
    cancel.mockResolvedValue(undefined)
    await reconcileLiveLaddersOnce(userId, wallet, current, true)
    expect(await gridPlan()).toMatchObject({ fixedStopOrderId: null })
  })

  it("removes a remembered Lighter stop when a flat grid ends", async () => {
    await selectLighterWallet()
    await restingGrid(null, LIGHTER_MARKET)
    const plan = await gridPlan()
    plan.levels.forEach((level) => {
      level.status = "cancelled"
    })
    plan.fixedStopOrderId = "grid-stop"
    await database
      .update(tradeSmartLadders)
      .set({ plan })
      .where(eq(tradeSmartLadders.id, "grid-1"))
    const current = {
      positions: [],
      orders: [
        {
          orderId: "grid-stop",
          marketId: "BTC",
          side: "sell" as const,
          px: 70,
          sz: 1,
          reduceOnly: true,
          trigger: true,
        },
      ],
    }
    portfolio.mockResolvedValue(current)
    await reconcileLiveLadders(userId, wallet, current)
    expect(cancel).toHaveBeenCalledWith(
      "mainnet",
      expect.anything(),
      expect.objectContaining({ orderId: "grid-stop" })
    )
    expect(await gridPlan()).toMatchObject({
      fixedStopOrderId: null,
      closedReason: "flat",
    })
  })
})

describe("which refusals promise nothing stood", () => {
  it("trusts the post-only refusal even when it arrives out of a modify", () => {
    expect(
      nothingStood(
        new Error(
          "LIVE_EXCHANGE:Error placing new order during modify: Post only order would have immediately matched, bbo was 2440.1@2440.2"
        )
      )
    ).toBe(true)
  })

  it("still trusts it from a plain place", () => {
    expect(
      nothingStood(
        new Error(
          "LIVE_ORDER_REFUSED:Post only order would have immediately matched, bbo was 84.1@84.2"
        )
      )
    ).toBe(true)
  })

  it("keeps not trusting an ambiguous transport failure", () => {
    expect(nothingStood(new Error("LIVE_EXCHANGE:fetch failed"))).toBe(false)
  })
})

describe("post-only watch recovery", () => {
  const rejected = new Error(
    "LIVE_EXCHANGE:Hyperliquid says this post-only order would trade straight away. Move it behind the current best price and try again."
  )
  const position = {
    marketId: "BTC",
    szi: 4,
    entryPx: 90,
    leverage: 1,
    marginUsed: 360,
    liquidationPx: null,
    targets: [],
    tpPx: null,
    tpSz: null,
    tpOrderId: null,
    slPx: null,
    slOrderId: null,
    protectionOrderIds: [],
  }
  async function startClose() {
    await watchThroughTheLevel({
      maker: true,
      reduceOnly: true,
      side: "sell",
      sz: 1,
      heldAtStart: 4,
      phase: "taking",
    })
    portfolio.mockResolvedValue({ positions: [position], orders: [] })
  }
  async function nextPass() {
    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 3_000) })
      .where(eq(tradeSmartLadders.id, "watch-1"))
    dropEngineExchangeReads(wallet)
    await reconcileLiveLadders(userId, wallet)
  }
  it("retries a refused part close at a fresh price and stops after its fill", async () => {
    await startClose()
    place.mockRejectedValueOnce(rejected).mockResolvedValueOnce({
      status: "resting",
      orderId: "accepted-close",
      avgPx: null,
      filledSz: null,
      protection: null,
      protectionNote: null,
    })
    await nextPass()
    expect(await watchPlanNow()).toMatchObject({
      sent: false,
      orderId: null,
      refusalStreak: 1,
    })
    expect(await loadLiveRefusals(userId, [wallet.id])).toEqual([
      expect.objectContaining({ retrying: true, note: POST_ONLY_RETRY_NOTE }),
    ])
    prices.mockResolvedValue(new Map([["BTC", 101]]))
    await nextPass()
    expect(place).toHaveBeenCalledTimes(2)
    expect(place.mock.calls[1][2]).toMatchObject({
      kind: "postOnly",
      reduceOnly: true,
      sz: 1,
    })
    expect(place.mock.calls[1][2].px).toBeGreaterThan(place.mock.calls[0][2].px)
    expect(await watchPlanNow()).toMatchObject({
      orderId: "accepted-close",
      sent: true,
      refusalStreak: 0,
    })
    // The placement journal is intentionally written behind the answer.
    await vi.waitFor(async () =>
      expect(await loadLiveRefusals(userId, [wallet.id])).toEqual([])
    )
    portfolio.mockResolvedValue({
      positions: [{ ...position, szi: 3 }],
      orders: [],
    })
    await nextPass()
    expect(place).toHaveBeenCalledTimes(2)
    // Finished, so deleted.
    expect(
      await database
        .select()
        .from(tradeSmartLadders)
        .where(eq(tradeSmartLadders.id, "watch-1"))
    ).toHaveLength(0)
  })
  it("retries a price rejected locally without sending the stale order", async () => {
    await startClose()
    prices
      .mockResolvedValueOnce(new Map([["BTC", 100]]))
      .mockResolvedValueOnce(new Map([["BTC", 102]]))
    await nextPass()
    expect(place).not.toHaveBeenCalled()
    expect(await watchPlanNow()).toMatchObject({
      sent: false,
      refusalStreak: 1,
    })
    expect((await loadLiveRefusals(userId, [wallet.id]))[0]).toMatchObject({
      retrying: true,
    })
  })
  it("stands further off the market on each refused attempt, at one price", async () => {
    /**
     * **The price does not have to move for the refusals to repeat.** This
     * pass prices against the socket's live mark and the order path checks
     * against Hyperliquid's mids, cached for two seconds and taken from the
     * middle of the book, so the two can disagree by more than the offset and
     * refuse every attempt at the same distance. A DOGE part close died that
     * way on 21 Sep 2026 and an AVNT one twice the fortnight before. The mark
     * is held at one price here so only the widening can move the ask.
     */
    await startClose()
    place.mockRejectedValue(rejected)
    for (let attempt = 0; attempt < 4; attempt++) await nextPass()
    expect(place).toHaveBeenCalledTimes(4)
    const asked = place.mock.calls.map((call) => call[2].px as number)
    const mark = (await prices.mock.results[0].value).get("BTC") as number
    for (const px of asked) expect(px).toBeGreaterThan(mark)
    // Each refusal doubles the distance: 0.02%, 0.04%, 0.08%, 0.16%.
    expect(asked[1] - mark).toBeCloseTo((asked[0] - mark) * 2, 4)
    expect(asked[2] - mark).toBeCloseTo((asked[0] - mark) * 4, 4)
    expect(asked[3] - mark).toBeCloseTo((asked[0] - mark) * 8, 4)
  })
  it("pauses and reports persistent post-only refusals after five attempts", async () => {
    await insertWorkspace(database, { userId })
    await startClose()
    place.mockRejectedValue(rejected)
    for (let attempt = 0; attempt < 5; attempt++) await nextPass()
    expect(await watchPlanNow()).toMatchObject({
      paused: true,
      refusalStreak: 5,
      pauseReason: POST_ONLY_PAUSED_NOTE,
    })
    const [refusal] = await loadLiveRefusals(userId, [wallet.id])
    expect(refusal.note).toBe(POST_ONLY_PAUSED_NOTE)
    expect(refusal.retrying).not.toBe(true)
    await nextPass()
    expect(place).toHaveBeenCalledTimes(5)
  })
  it("retries a refused replacement only after the old order was cancelled", async () => {
    await chasingWatch()
    place.mockRejectedValueOnce(rejected).mockResolvedValueOnce({
      status: "resting",
      orderId: "replacement",
      avgPx: null,
      filledSz: null,
    })
    await nextPass()
    expect(cancel).toHaveBeenCalledTimes(1)
    expect(place).toHaveBeenCalledTimes(1)
    expect(await watchPlanNow()).toMatchObject({ sent: false, orderId: null })
    portfolio.mockResolvedValue({ positions: [chasePosition], orders: [] })
    await nextPass()
    expect(place).toHaveBeenCalledTimes(2)
    expect(await watchPlanNow()).toMatchObject({
      sent: true,
      orderId: "replacement",
    })
  })
  it("does not place a replacement when cancellation is unconfirmed", async () => {
    await chasingWatch()
    cancel.mockRejectedValue(new Error("LIVE_EXCHANGE:fetch failed"))
    await nextPass()
    expect(place).not.toHaveBeenCalled()
    expect(await watchPlanNow()).toMatchObject({ sent: true })
  })
  it("does not repeat a part close after an ambiguous placement failure or a partial fill", async () => {
    await startClose()
    place.mockRejectedValue(new Error("LIVE_EXCHANGE:fetch failed"))
    await nextPass()
    expect(await watchPlanNow()).toMatchObject({ sent: true, orderId: null })
    await nextPass()
    portfolio.mockResolvedValue({
      positions: [{ ...position, szi: 3.5 }],
      orders: [],
    })
    await nextPass()
    expect(place).toHaveBeenCalledTimes(1)
    expect((await loadLiveRefusals(userId, [wallet.id]))[0].retrying).not.toBe(
      true
    )
  })
})


describe.runIf(!!process.env.TRADE_TEST_POSTGRES_URL)("live grids linked to drawing alerts", () => {
  async function firedGrid(reverseWhenStopped = false, fire = true) {
    await insertWorkspace(database, { userId })
    const { uuid } = await import("@/server/auth/security")
    const { saveChartDrawing, setChartDrawingAlert } = await import("./drawings")
    const { checkDrawingAlerts } = await import("./drawing-alerts")
    const drawingId = uuid()
    await saveChartDrawing(userId, MARKET, { id: drawingId, shape: { kind: "level", price: 70 } })
    const drawing = await setChartDrawingAlert(userId, { id: drawingId, on: true, currentPrice: 110, buffer: 2 })
    const plan = gridState({ takeProfitPx: reverseWhenStopped ? 110 : null, reverseWhenStopped })
    plan.lineStop = { drawingId, armedAt: drawing.alert!.armedAt }
    plan.paused = true
    plan.levels[0] = { ...plan.levels[0], status: "holding", heldSz: 1 }
    await database.insert(tradeSmartLadders).values({ userId, walletId: wallet.id, id: "line-grid", kind: "grid", marketKey: MARKET, status: "active", plan, updatedAt: new Date(Date.now() - 60_000) })
    if (fire) await checkDrawingAlerts({ database, pushedMarks: () => ({ marks: new Map([[MARKET, 68]]), missing: [] }) })
  }
  function held(szi = 1): WalletPosition {
    return { marketId: "BTC", szi, entryPx: 85, leverage: 1, marginUsed: 85, liquidationPx: null, targets: [], tpPx: null, tpSz: null, tpOrderId: null, slPx: null, slOrderId: null, protectionOrderIds: [] }
  }
  async function status() {
    const [row] = await database.select().from(tradeSmartLadders).where(eq(tradeSmartLadders.id, "line-grid"))
    return row.status
  }
  async function pass() {
    const { reconcileLiveLaddersOnce } = await import("./live-smart-orders")
    await reconcileLiveLaddersOnce(userId, wallet, undefined, true)
  }
  it("retains the drawing link when the exchange refuses its replacement stop", async () => {
    await firedGrid(false, false)
    const { updateLiveGridStop } = await import("./live-grid-orders")
    const { tradeGridLineStops } = await import("./schema")
    portfolio.mockResolvedValue({ positions: [held()], orders: [] })
    setBrackets.mockRejectedValueOnce(new Error("exchange refused replacement"))
    await expect(updateLiveGridStop(userId, wallet, { gridId: "line-grid", stopLoss: { underPct: 5, base: null }, lineStop: null })).rejects.toThrow()
    const [row] = await database.select().from(tradeSmartLadders).where(eq(tradeSmartLadders.id, "line-grid"))
    expect((row.plan as GridPlan).lineStop).toBeTruthy()
    expect((await database.select().from(tradeGridLineStops))[0].state).toBe("watching")
    setBrackets.mockResolvedValue({ slOrderId: "replacement-stop" })
    await updateLiveGridStop(userId, wallet, { gridId: "line-grid", stopLoss: { underPct: 5, base: null }, lineStop: null })
    expect((await database.select().from(tradeGridLineStops))[0].state).toBe("released")
  })

  it("closes a paused grid once after the line fires, even at a recovered price", async () => {
    await firedGrid()
    portfolio.mockResolvedValue({ positions: [held()], orders: [] })
    close.mockResolvedValue({ avgPx: 105, filledSz: 1 })
    prices.mockResolvedValue(new Map([["BTC", 105]]))
    await pass()
    expect(await status()).toBe("done")
    expect(close).toHaveBeenCalledTimes(1)
    await pass()
    expect(close).toHaveBeenCalledTimes(1)
    expect(place).not.toHaveBeenCalled()
  })
  it.each([false, true])("does not close an opposite position, changed during the fresh read=%s", async (changedDuringRead) => {
    await firedGrid()
    portfolio.mockResolvedValue({ positions: [held(-1)], orders: [] })
    if (changedDuringRead) portfolio.mockResolvedValueOnce({ positions: [held()], orders: [] })
    close.mockResolvedValue({ avgPx: 105, filledSz: 1 })
    await pass()
    expect(close).not.toHaveBeenCalled()
    expect(await status()).toBe("active")
    expect(place).not.toHaveBeenCalled()
  })

  it("keeps closing after a refusal and a partial fill", async () => {
    await firedGrid()
    portfolio.mockResolvedValue({ positions: [held()], orders: [] })
    close.mockRejectedValueOnce(new Error("exchange unavailable"))
    await pass()
    expect(await status()).toBe("active")
    close.mockResolvedValueOnce({ avgPx: 105, filledSz: 0.4 })
    await pass()
    expect(await status()).toBe("active")
    dropEngineExchangeReads(wallet)
    portfolio.mockResolvedValue({ positions: [held(0.6)], orders: [] })
    close.mockResolvedValueOnce({ avgPx: 105, filledSz: 0.6 })
    await pass()
    expect(await status()).toBe("done")
    expect(place).not.toHaveBeenCalled()
  })
  it("does not treat a missing position read as confirmed closure", async () => {
    await firedGrid()
    portfolio.mockResolvedValue({ positions: [], orders: [] })
    await pass()
    expect(await status()).toBe("active")
    expect(close).not.toHaveBeenCalled()
    expect(place).not.toHaveBeenCalled()
  })
  it("does not reverse into an opposite position opened outside the grid", async () => {
    await firedGrid(true)
    const { recordGridLineStopClose } = await import("./grid-line-stops")
    await recordGridLineStopClose(userId, "line-grid", 1, true)
    portfolio.mockResolvedValue({ positions: [held(-1)], orders: [] })
    await pass()
    const rows = await database.select().from(tradeSmartLadders)
    expect(rows).toHaveLength(1)
    expect(rows[0].status).toBe("done")
    expect((rows[0].plan as GridPlan).reverseFailReason).toContain("opposite position")
    expect(close).not.toHaveBeenCalled()
    expect(place).not.toHaveBeenCalled()
  })

  it("recovers a confirmed close after restart and reverses only once", async () => {
    await firedGrid(true)
    const { recordGridLineStopClose } = await import("./grid-line-stops")
    await expect(database.transaction(async () => {
      await recordGridLineStopClose(userId, "line-grid", 1, true)
      throw new Error("process lost its plan transaction")
    })).rejects.toThrow("process lost")
    portfolio.mockResolvedValue({ positions: [], orders: [] })
    await pass()
    expect(await status()).toBe("done")
    const rows = await database.select().from(tradeSmartLadders)
    expect(rows).toHaveLength(2)
    const reversed = rows.find((row) => row.id !== "line-grid")!.plan as GridPlan
    expect(reversed.direction).toBe("short")
    expect(reversed.lineStop).toBeUndefined()
    expect(reversed.reverseWhenStopped).toBe(false)
    await pass()
    expect(await database.select().from(tradeSmartLadders)).toHaveLength(2)
    expect(close).not.toHaveBeenCalled()
  })
  it("recovers saved close fills without counting a repeated feed fill twice", async () => {
    await firedGrid()
    const { recordGridLineStopClose } = await import("./grid-line-stops")
    await recordGridLineStopClose(userId, "line-grid", 2, false)
    const at = Date.now() + 1
    await database.insert(tradeLiveFills).values({ userId, walletId: wallet.id, marketKey: MARKET, fillId: "close-fill", orderId: "close-order", side: "sell", px: 100, sz: 1, at, dir: "Close Long" })
    fills.mockResolvedValue([{ marketId: "BTC", fillId: "close-fill", orderId: "close-order", side: "sell", px: 100, sz: 1, at, dir: "Close Long", fee: 0, closedPnl: 15, liquidation: false }])
    portfolio.mockResolvedValue({ positions: [], orders: [] })
    await pass()
    expect(await status()).toBe("active")
    await database.insert(tradeLiveFills).values({ userId, walletId: wallet.id, marketKey: MARKET, fillId: "remaining-close", orderId: "close-order", side: "sell", px: 100, sz: 1, at: at + 1, dir: "Close Long" })
    await pass()
    expect(await status()).toBe("done")
    expect(close).not.toHaveBeenCalled()
  })

})

describe("a watched order's own stop", () => {
  const ownStop = { orderId: "own-stop", px: 90, sz: 1, placedAt: 1 }
  const heldPosition = (protectionOrderIds: string[]): WalletPosition => ({
    marketId: "BTC", szi: 3, entryPx: 100, leverage: 1, marginUsed: 300,
    liquidationPx: null, targets: [], tpPx: null, tpSz: null, tpOrderId: null,
    slPx: 90, slOrderId: protectionOrderIds[0] ?? null, protectionOrderIds,
  })

  async function holdingWatch(over: Partial<WatchPlan> = {}): Promise<void> {
    const plan: WatchPlan = {
      triggerPx: 100, side: "buy", sz: 1, leverage: 1, maxLeverage: 50,
      sizeDecimals: 3, minOrderSize: null, minOrderValueUsd: null,
      priceTick: null, tpPx: null, slPx: 90, reduceOnly: false,
      riskSized: false, maker: false, heldAtStart: 0, chaseGiveUp: 0,
      phase: "holding", sent: true, orderId: null, orderPx: null,
      missingSince: 0, heldWhenPlaced: 0, chasedAt: 0, chases: 0,
      startedAt: Date.now() - 120_000, ownSz: 1, ownStop,
      ...over,
    }
    await database.insert(tradeSmartLadders).values({
      userId, id: "watch-1", walletId: "live-1", marketKey: MARKET,
      kind: "watch", status: "active", plan,
      createdAt: new Date(Date.now() - 120_000),
      updatedAt: new Date(Date.now() - 60_000),
    })
    prices.mockResolvedValue(new Map([["BTC", 100]]))
  }

  async function watchRow() {
    const [row] = await database
      .select()
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, "watch-1"))
    return row
  }

  it("keeps a stop the exchange still lists", async () => {
    await holdingWatch()
    portfolio.mockResolvedValue({
      positions: [heldPosition(["own-stop"])],
      orders: [],
    })

    await reconcileLiveLadders(userId, wallet)

    const row = await watchRow()
    expect(row.status).toBe("active")
    expect((row.plan as WatchPlan).ownStop).toEqual(ownStop)
    expect(setBrackets).not.toHaveBeenCalled()
  })

  it("waits 15 seconds, then ends a row whose stop has gone", async () => {
    // On 17 Sep 2026 a DASH row believed in a stop cancelled by hand for 75
    // minutes, then retried cancelling it every two seconds for twelve hours.
    await holdingWatch()
    portfolio.mockResolvedValue({ positions: [heldPosition([])], orders: [] })

    await reconcileLiveLadders(userId, wallet)
    const first = await watchRow()
    expect(first.status).toBe("active")
    expect((first.plan as WatchPlan).ownStop?.missingSince).toBeGreaterThan(0)

    // Missing for longer than an exchange's list can lag.
    await database
      .update(tradeSmartLadders)
      .set({
        plan: {
          ...(first.plan as WatchPlan),
          ownStop: { ...ownStop, missingSince: Date.now() - 16_000 },
        },
        updatedAt: new Date(Date.now() - 60_000),
      })
      .where(eq(tradeSmartLadders.id, "watch-1"))
    dropEngineExchangeReads(wallet)
    await reconcileLiveLaddersOnce(userId, wallet, undefined, true)

    // Finished, so deleted.
    expect(await watchRow()).toBeUndefined()
    // Never put back: a stop that fired would sell coins already sold.
    expect(setBrackets).not.toHaveBeenCalled()
    expect(cancel).not.toHaveBeenCalled()
  })

  it("forgets its stop and its stop price when the stop is cancelled by hand", async () => {
    await holdingWatch()

    await cancelLiveOrder(userId, {
      walletId: "live-1",
      marketKey: MARKET,
      orderId: "own-stop",
    })

    const plan = (await watchRow()).plan as WatchPlan
    expect(plan.ownStop).toBeNull()
    expect(plan.slPx).toBeNull()
    expect(plan.phase).toBe("holding")

    // The coins are still held, and the next pass finishes the row without
    // placing a new stop.
    portfolio.mockResolvedValue({ positions: [heldPosition([])], orders: [] })
    await database
      .update(tradeSmartLadders)
      .set({ updatedAt: new Date(Date.now() - 60_000) })
      .where(eq(tradeSmartLadders.id, "watch-1"))
    dropEngineExchangeReads(wallet)
    await reconcileLiveLaddersOnce(userId, wallet, undefined, true)
    expect(await watchRow()).toBeUndefined()
    expect(setBrackets).not.toHaveBeenCalled()
  })

  it("forgets its stop when the exchange says it was already gone", async () => {
    await holdingWatch()
    cancel.mockRejectedValue(
      new Error(
        "LIVE_EXCHANGE:Hyperliquid says this order is no longer open. Refresh the account before trying another change."
      )
    )

    await expect(
      cancelLiveOrder(userId, {
        walletId: "live-1",
        marketKey: MARKET,
        orderId: "own-stop",
      })
    ).rejects.toThrow("no longer open")

    expect(((await watchRow()).plan as WatchPlan).ownStop).toBeNull()
  })

  it("leaves the record alone when a different order is cancelled", async () => {
    await holdingWatch()

    await cancelLiveOrder(userId, {
      walletId: "live-1",
      marketKey: MARKET,
      orderId: "someone-else",
    })

    expect(((await watchRow()).plan as WatchPlan).ownStop).toEqual(ownStop)
  })

  it("forgets a grid's stop but keeps its stop price", async () => {
    await database.insert(tradeSmartLadders).values({
      userId, id: "grid-own", walletId: "live-1", marketKey: MARKET,
      kind: "grid", status: "active",
      plan: gridState({ pairedStop: { ...ownStop, orderId: "grid-stop" } }),
    })
    const before = (
      await database
        .select()
        .from(tradeSmartLadders)
        .where(eq(tradeSmartLadders.id, "grid-own"))
    )[0].plan as GridPlan

    await cancelLiveOrder(userId, {
      walletId: "live-1",
      marketKey: MARKET,
      orderId: "grid-stop",
    })

    const [row] = await database
      .select()
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, "grid-own"))
    const plan = row.plan as GridPlan
    expect(plan.pairedStop).toBeNull()
    expect(plan.stopLoss).toEqual(before.stopLoss)
  })
})

describe("a grid's own stop going missing", () => {
  const position = (protectionOrderIds: string[]): WalletPosition => ({
    marketId: "BTC", szi: 2, entryPx: 85, leverage: 1, marginUsed: 170,
    liquidationPx: null, targets: [], tpPx: null, tpSz: null, tpOrderId: null,
    slPx: 76, slOrderId: protectionOrderIds[0] ?? null, protectionOrderIds,
  })

  async function gridWithStop(missingSince?: number): Promise<void> {
    await database.insert(tradeSmartLadders).values({
      userId, id: "grid-1", walletId: "live-1", marketKey: MARKET,
      kind: "grid", status: "active",
      plan: gridState({
        entered: true,
        pairedStop: {
          orderId: "grid-stop", px: 76, sz: 1,
          placedAt: Date.now() - 60_000, missingSince,
        },
      }),
      createdAt: new Date(Date.now() - 120_000),
      updatedAt: new Date(Date.now() - 60_000),
    })
    prices.mockResolvedValue(new Map([["BTC", 88]]))
  }

  async function gridRow() {
    const [row] = await database
      .select()
      .from(tradeSmartLadders)
      .where(eq(tradeSmartLadders.id, "grid-1"))
    return { ...row, plan: row.plan as GridPlan }
  }

  it("does not close on one read that misses the stop", async () => {
    // On 17 Sep 2026 the INTC and TSLA grids closed in the same second while
    // Hyperliquid still had both stops open.
    await gridWithStop()
    portfolio.mockResolvedValue({ positions: [position([])], orders: [] })

    await reconcileLiveLaddersOnce(userId, wallet, undefined, true)

    const row = await gridRow()
    expect(row.status).toBe("active")
    expect(row.plan.closedReason).toBeNull()
    expect(row.plan.pairedStop?.missingSince).toBeGreaterThan(0)
  })

  it("closes once the stop has been missing for 15 seconds", async () => {
    await gridWithStop(Date.now() - 16_000)
    portfolio.mockResolvedValue({ positions: [position([])], orders: [] })

    await reconcileLiveLaddersOnce(userId, wallet, undefined, true)

    const row = await gridRow()
    expect(row.status).toBe("done")
    expect(row.plan.closedReason).toBe("stop")
  })

  it("proves nothing from a read that cannot see the position", async () => {
    await gridWithStop(Date.now() - 16_000)
    portfolio.mockResolvedValue({ positions: [], orders: [] })

    await reconcileLiveLaddersOnce(userId, wallet, undefined, true)

    const row = await gridRow()
    expect(row.plan.closedReason).toBeNull()
  })

  it("forgets the wait once the stop is listed again", async () => {
    await gridWithStop(Date.now() - 5_000)
    portfolio.mockResolvedValue({
      positions: [position(["grid-stop"])],
      orders: [],
    })

    await reconcileLiveLaddersOnce(userId, wallet, undefined, true)

    const row = await gridRow()
    expect(row.status).toBe("active")
    expect(row.plan.pairedStop?.missingSince).toBeUndefined()
  })
})
