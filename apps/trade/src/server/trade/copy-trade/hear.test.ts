import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { HeardFill } from "@/lib/copy-trade/trader-moves"
import type { WatchPlan } from "@/lib/trade/watch-order"
import { dayKeyOf, dayStart } from "@/lib/trade/pnl/periods"
import type { TradeWallet } from "@/lib/trade/wallets"
import type { CustomShellDb } from "@/server/db"
import { createTestDatabase, insertUser } from "@/server/test-support"
import {
  tradeCopies,
  tradeCopyFills,
  tradeCopyLegs,
  tradeCopyNotes,
  tradeCopyOrders,
  tradeLiveFills,
  tradePaperJournal,
  tradeSmartLadders,
  tradeTraderHeard,
  tradeTraderListings,
  tradeTraderMarks,
  tradeTraderMoves,
  tradeWallets,
} from "@/server/trade/schema"

/** Everything the trader ever did, as Hyperliquid would answer it. */
let history: HeardFill[] = []
/** What its TWAPs did, which Hyperliquid answers apart, and how often that was asked. */
let twaps: HeardFill[] = []
let twapsAsked = 0
/** Runs after the first list was asked and before the second. */
let between: (() => void) | null = null
/** What the trader holds now, and whether that can be read. */
let traderHolds = new Map<string, { szi: number; entryPx: number; leverage: number }>()
let holdingsFail = false
/** Groups that host their own markets and can't be read, and when one was read if not now. */
const unreadHosts = new Set<string>()
const readAt = new Map<string, number>()
/** How many reads of the copier's wallet fail next, and what runs as a price is read. */
let walletFails = 0
let onPrice: (() => Promise<unknown>) | null = null
/** What the copier's practice wallet holds. */
let copierHeld = new Map<string, { szi: number; entryPx: number }>()
/** What it is worth, or null while that can't be read. */
let worth: number | null = 10_000
const openPartClose = vi.fn()
const rememberUsedVenue = vi.fn()
const writeTradeNotice = vi.fn()

vi.mock("@/server/protocols/hyperliquid/trader-reads", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  readFillsSince: async (_address: string, since: number) => {
    const fills = history.filter((fill) => fill.at >= since)
    return { fills, rows: fills.length, newest: fills.at(-1)?.at ?? null }
  },
  readTwapsSince: async (_address: string, since: number) => {
    twapsAsked += 1
    between?.()
    between = null
    const fills = twaps.filter((fill) => fill.at >= since)
    return { fills, rows: fills.length, newest: fills.at(-1)?.at ?? null }
  },
  readTraderHoldings: async (_address: string, host = "") => {
    if (holdingsFail || unreadHosts.has(host)) throw new Error("429")
    const held = new Map([...traderHolds].filter(([id]) => (id.includes(":") ? id.split(":")[0] : "") === host))
    return { at: readAt.get(host) ?? Date.now(), held }
  },
}))
vi.mock("@/server/protocols/hyperliquid/orders", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  rememberUsedVenue,
}))
vi.mock("@/server/protocols/hyperliquid/trades-feed", () => ({
  listenToEveryTrade: vi.fn(),
  stopListeningToTrades: vi.fn(),
  tradesFeedState: () => ({}),
}))
vi.mock("@/server/trade/paper", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  settleWallet: async () => {
    if (walletFails > 0) {
      walletFails -= 1
      throw new Error("429")
    }
    return { positions: copierHeld }
  },
  paperWalletFigures: async (_userId: string, [wallet]: { id: string }[]) =>
    new Map(worth === null ? [] : [[wallet.id, { equity: worth }]]),
}))
vi.mock("@/server/trade/live-orders", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  liveHeldPositions: async () => [...copierHeld].map(([marketKey, held]) => ({ marketKey, held })),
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
      prices: async (_network: string, ids: string[]) => {
        await onPrice?.()
        return new Map(ids.map((id) => [id, 100]))
      },
    },
    orders: {},
  }),
}))

const { hearOutsideTraders, lookAgain, lookOnce, resetHearingAllowance, stopHearing } = await import("@/server/trade/copy-trade/hear")
const { FollowedTraders } = await import("@/server/trade/copy-trade/followed")
const { callOffIdleEntries, finishLeaving, sellWhatIsOwed } = await import("@/server/trade/copy-engine")
const { pauseCopying, resumeCopying, stopCopying } = await import("@/server/trade/copy-trade/copies")
const { copyOf: copyOfPlan, recordCopiedFills, recordCopyOrders, recordFreshCopiedFills, setRealMoneyCopying } = await import("@/server/trade/copy-ledger")
const { saveCopyBudget, setListening } = await import("@/server/trade/copy-trade/settings")

const ANN = `0x${"a".repeat(40)}`
const BOB = `0x${"b".repeat(40)}`
const SOL = "hyperliquid:mainnet:SOL"
const GOOGL = "hyperliquid:mainnet:xyz:GOOGL"

let client: PGlite
let database: CustomShellDb
let me: string
let start: number
let clock: number
let ids = 0

type Trader = Parameters<typeof lookOnce>[0]
const hearing = (address: string, extra: Partial<Trader> = {}): Trader => ({
  address,
  copies: "",
  heard: new Map(),
  done: new Set(),
  square: false,
  look: true,
  againAt: null,
  timer: null,
  looking: false,
  tries: 0,
  failed: 0,
  ...extra,
})

/** One piece the trader filled, each a moment after the last. */
function trades(
  side: "buy" | "sell",
  sz: number,
  heldBefore: number,
  extra: Partial<HeardFill> = {}
): HeardFill {
  ids += 1
  clock += 1
  const orderKey = extra.orderKey ?? `order-${ids}`
  const fill: HeardFill = {
    fillId: `fill-${ids}`,
    orderId: orderKey,
    orderKey,
    marketId: "SOL",
    side,
    px: 100,
    sz,
    at: clock,
    closedPnl: 0,
    fee: 0,
    dir: "",
    liquidation: false,
    heldBefore,
    ...extra,
  }
  history.push(fill)
  const after = heldBefore + (side === "buy" ? sz : -sz)
  if (after === 0) traderHolds.delete(fill.marketId)
  else traderHolds.set(fill.marketId, { szi: after, entryPx: 100, leverage: 3 })
  return fill
}

async function copyOf(id: string, address: string, extra: object = {}) {
  await database.insert(tradeCopies).values({
    id,
    copierUserId: me,
    copierWalletId: "mine",
    traderAddress: address,
    protocol: "hyperliquid",
    dollarsPerTrade: 200,
    maxOpenUsd: 1_000,
    maxLeverage: 5,
    coins: null,
    priceAllowance: 0.01,
    lossLimitUsd: null,
    status: "active",
    heardFrom: start - 1,
    ...extra,
  })
  await database
    .insert(tradeTraderHeard)
    .values({ address, heardUpTo: start - 1, twapsUpTo: start - 1 })
    .onConflictDoNothing()
}

const buys = async () =>
  (await database.select().from(tradeSmartLadders))
    .map((row) => ({ marketKey: row.marketKey, plan: row.plan as WatchPlan }))
    .filter(({ plan }) => plan.reduceOnly === false)
const notes = async () => (await database.select().from(tradeCopyNotes)).map((row) => row.note)
const legs = async () =>
  (await database.select().from(tradeCopyLegs)).map((leg) => ({
    copyId: leg.copyId,
    traderSz: leg.traderSz,
    waiting: leg.waiting,
  }))
/** The copy's working buy filled: the coins are there, written down, and the order is done. */
async function filled(sz: number, { late = false, on = SOL } = {}) {
  const before = copierHeld.get(on)?.szi ?? 0
  copierHeld.set(on, { szi: sz, entryPx: 100 })
  const [buy] = await database.select().from(tradeSmartLadders).where(eq(tradeSmartLadders.status, "active"))
  await database.update(tradeSmartLadders).set({ status: "done" })
  if (!late) await wroteDown((buy.plan as WatchPlan).copyId ?? "", sz - before, on)
}
/** Now, and never the same moment twice. */
let lastFill = 0
const fillAt = () => (lastFill = Math.max(Date.now(), lastFill + 1))
const wroteDown = (copyId: string, sz: number, marketKey = SOL) =>
  database.insert(tradeCopyFills).values({
    copierUserId: me,
    walletId: "mine",
    fillId: `mine-${(ids += 1)}`,
    copyId,
    protocol: "hyperliquid",
    real: false,
    marketKey,
    side: sz > 0 ? "buy" : "sell",
    notionalUsd: Math.abs(sz) * 100,
    px: 100,
    sz: Math.abs(sz),
    at: fillAt(),
  })
/** The copier trades the coin themselves, in the same wallet. */
async function byHand(sz: number) {
  copierHeld.set(SOL, { szi: (copierHeld.get(SOL)?.szi ?? 0) + sz, entryPx: 100 })
  await database.insert(tradePaperJournal).values({
    userId: me,
    walletId: "mine",
    id: `hand-${(ids += 1)}`,
    marketKey: SOL,
    side: sz > 0 ? "buy" : "sell",
    px: 100,
    sz: Math.abs(sz),
    fee: 0,
    reason: "manual",
    fillTime: new Date(fillAt()),
  })
}
const sales = () => openPartClose.mock.calls.map(([, , { size }]) => size.amount ?? size.unit)
/** The engine's next look, later than any before it, because it paces itself. */
let lookedAt = 0
const listensAgain = async () => {
  resetHearingAllowance()
  await hearOutsideTraders((lookedAt = Math.max(Date.now(), lookedAt) + 6_000))
}
/** What the engine does every few seconds, trade or no trade. */
async function tick(now = Date.now()) {
  await callOffIdleEntries()
  await finishLeaving(now)
  await sellWhatIsOwed(now)
}

beforeEach(async () => {
  resetHearingAllowance()
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  start = Date.now() - 20_000
  clock = start
  history = []
  twaps = []
  twapsAsked = 0
  between = null
  traderHolds = new Map()
  holdingsFail = false
  unreadHosts.clear()
  readAt.clear()
  rememberUsedVenue.mockReset()
  walletFails = 0
  onPrice = null
  copierHeld = new Map()
  worth = 10_000
  openPartClose.mockReset()
  openPartClose.mockResolvedValue({ kind: "chasing", sz: 0, px: 100 })
  writeTradeNotice.mockReset()
  writeTradeNotice.mockResolvedValue(undefined)
  me = (await insertUser(database, { role: "admin" })).id
  await database.insert(tradeWallets).values({
    userId: me,
    id: "mine",
    label: "Practice",
    kind: "paper",
    protocol: "hyperliquid",
    network: "mainnet",
    startingBalance: 10_000,
  })
})
afterEach(async () => {
  await client.close()
})

describe("copying a Hyperliquid address", () => {
  it("copies an open once, however often it looks", async () => {
    await copyOf("one", ANN)
    const fill = trades("buy", 10, 0)
    expect(await lookOnce(hearing(ANN))).toBeNull()
    await lookOnce(hearing(ANN))
    const [buy, ...more] = await buys()
    expect(more).toEqual([])
    expect(buy.plan).toMatchObject({
      copyId: "one",
      sz: 2,
      traderTrade: { at: fill.at, px: 100 },
    })
  })

  it("copies a trader who has been quiet for days", async () => {
    await copyOf("one", ANN)
    await database.update(tradeTraderHeard).set({ heardUpTo: start - 2 * 86_400_000, twapsUpTo: start - 2 * 86_400_000 })
    const fill = trades("buy", 10, 0)
    await lookOnce(hearing(ANN, { look: false, heard: new Map([[fill.fillId, fill.at]]) }))
    expect(await buys()).toHaveLength(1)
  })

  it("counts one order once when it fills in pieces over several looks", async () => {
    await copyOf("one", ANN)
    trades("buy", 4, 0, { orderKey: "big" })
    await lookOnce(hearing(ANN))
    trades("buy", 6, 4, { orderKey: "big" })
    await lookOnce(hearing(ANN))
    await filled(2)
    trades("buy", 5, 10, { orderKey: "big" })
    await lookOnce(hearing(ANN))
    expect(await buys()).toHaveLength(1)
    expect(await legs()).toEqual([{ copyId: "one", traderSz: 15, waiting: false }])
    // A second order is an add, and costs the copier again.
    trades("buy", 5, 15, { orderKey: "another" })
    await lookOnce(hearing(ANN))
    expect(await buys()).toHaveLength(2)
  })

  it("copies a TWAP once, however many pieces and looks it takes", async () => {
    await copyOf("one", ANN)
    // The first look finds the ordinary list a piece short and tries again.
    const slice = async (sz: number, before: number) => {
      const fill = trades("buy", sz, before, { orderKey: "twap:7" })
      twaps.push(history.pop() as HeardFill)
      const trader = hearing(ANN, { look: false, heard: new Map([[fill.fillId, fill.at]]) })
      expect(await lookOnce(trader)).toBe(500)
      return lookOnce(trader)
    }
    expect(await slice(4, 0)).toBeNull()
    expect(await buys()).toHaveLength(1)
    await filled(2)
    expect(await slice(6, 4)).toBeNull()
    expect(await buys()).toHaveLength(1)
    expect(await legs()).toEqual([{ copyId: "one", traderSz: 10, waiting: false }])
    // Sold by an ordinary order, which is in the first list.
    twapsAsked = 0
    const sold = trades("sell", 10, 10)
    await lookOnce(hearing(ANN, { look: false, heard: new Map([[sold.fillId, sold.at]]) }))
    expect(twapsAsked).toBe(0)
    expect(openPartClose).toHaveBeenCalledTimes(1)
  })

  it("loses nothing that lands between asking the two lists", async () => {
    await copyOf("one", ANN)
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    await filled(2)
    // The whole exit, by an ordinary order, after the ordinary orders were asked.
    between = () => {
      trades("sell", 10, 10)
      trades("buy", 1, 0, { orderKey: "twap:9", marketId: "ETH" })
      twaps.push(history.pop() as HeardFill)
    }
    await lookOnce(hearing(ANN))
    expect(openPartClose).not.toHaveBeenCalled()
    await lookOnce(hearing(ANN))
    expect(openPartClose).toHaveBeenCalledTimes(1)
  })

  it("does not sell twice for an older sale it reads second", async () => {
    await copyOf("one", ANN)
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    await filled(2)
    // Half is sold just after the ordinary orders were asked, then a TWAP piece.
    between = () => {
      trades("sell", 5, 10)
      trades("sell", 1, 5, { orderKey: "twap:9" })
      twaps.push(history.pop() as HeardFill)
    }
    await lookOnce(hearing(ANN))
    expect(openPartClose.mock.calls[0][2].size.amount).toBeCloseTo(1.2)
    await lookOnce(hearing(ANN))
    expect(openPartClose).toHaveBeenCalledTimes(1)
    expect((await legs())[0].traderSz).toBe(4)
  })

  it("still sells its share after a price could not be read", async () => {
    await copyOf("one", ANN)
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    await filled(2)
    openPartClose.mockRejectedValueOnce(new Error("PART_CLOSE_NO_PRICE"))
    trades("sell", 5, 10)
    await lookOnce(hearing(ANN))
    await sellWhatIsOwed()
    expect(openPartClose).toHaveBeenCalledTimes(2)
    expect(openPartClose.mock.calls[1][2]).toMatchObject({ size: { unit: "coins", amount: 1 } })
    await sellWhatIsOwed()
    expect(openPartClose).toHaveBeenCalledTimes(2)
  })

  describe("a trader who sells by TWAP", () => {
    /** Sells as `openPartClose` does: no order under $10, and none that would leave less. */
    const sellsLikeTheExchange = ({ slowly = false } = {}) =>
      openPartClose.mockImplementation(async (_user, _wallet, { size, copyId, marketKey }) => {
        const held = copierHeld.get(marketKey)?.szi ?? 0
        const tooSmall = (coins: number) => coins * 100 + 1e-9 < 10
        const sz = size.unit === "all" || tooSmall(held - size.amount) ? held : size.amount
        if (tooSmall(sz)) throw new Error("PART_CLOSE_TOO_SMALL:Too small.")
        if (!slowly) {
          copierHeld.set(marketKey, { szi: held - sz, entryPx: 100 })
          await wroteDown(copyId, -sz)
        } else {
          await database.insert(tradeSmartLadders).values({
            userId: me,
            id: `close-${(ids += 1)}`,
            walletId: "mine",
            marketKey,
            kind: "watch",
            status: "active",
            plan: { copyId, reduceOnly: true, sz } as never,
          })
        }
        return { kind: "chasing", sz, px: 100 }
      })
    /** Twenty slices, each a look of its own. */
    const sellDown = async (from: number, to: number) => {
      const each = (from - to) / 20
      for (let slice = 0; slice < 20; slice += 1) {
        trades("sell", each, from - slice * each, { orderKey: "twap:7" })
        twaps.push(history.pop() as HeardFill)
        resetHearingAllowance()
        await lookOnce(hearing(ANN))
      }
    }
    const held = () => copierHeld.get(SOL)?.szi ?? 0

    beforeEach(async () => {
      await copyOf("one", ANN)
      trades("buy", 10, 0)
      await lookOnce(hearing(ANN))
      await filled(2)
    })

    it("follows half of it out though every slice is too small to sell", async () => {
      sellsLikeTheExchange()
      await sellDown(10, 5)
      // One coin is half of the two it held. Less than one $10 order is owed.
      expect(held()).toBeGreaterThan(0.99)
      expect(held()).toBeLessThan(1.1)
      expect(await notes()).toHaveLength(1)
      expect((await notes())[0]).toContain("in pieces too small for your copy")
    })

    it("follows all of it out, a piece at a time and not only at the end", async () => {
      sellsLikeTheExchange()
      await sellDown(10, 0.5)
      expect(held()).toBeLessThan(0.21)
      trades("sell", 0.5, 0.5, { orderKey: "twap:7" })
      await lookOnce(hearing(ANN))
      expect(held()).toBeCloseTo(0)
      await finishLeaving()
      expect(await legs()).toEqual([])
    })

    it("has one sale working at a time, and never sells more than its share", async () => {
      sellsLikeTheExchange({ slowly: true })
      await sellDown(10, 5)
      // The first slice was too small, and the second made it an order.
      expect(openPartClose).toHaveBeenCalledTimes(2)
      // Still working, so what came after it keeps waiting.
      await sellWhatIsOwed()
      expect(openPartClose).toHaveBeenCalledTimes(2)
      const first = openPartClose.mock.calls.at(-1)?.[2].size.amount as number
      copierHeld.set(SOL, { szi: 2 - first, entryPx: 100 })
      await wroteDown("one", -first)
      await database.update(tradeSmartLadders).set({ status: "done" })
      sellsLikeTheExchange()
      await sellWhatIsOwed()
      expect(held()).toBeCloseTo(1)
      await sellWhatIsOwed()
      expect(openPartClose).toHaveBeenCalledTimes(3)
    })
  })

  it("waits for a piece the history does not show yet, and acts on nothing", async () => {
    await copyOf("one", ANN)
    trades("buy", 10, 0)
    const trader = hearing(ANN, { heard: new Map([["not-there-yet", clock + 1]]) })
    expect(await lookOnce(trader)).toBeGreaterThan(0)
    expect(await buys()).toEqual([])
    history.push({ ...history[0], fillId: "not-there-yet", at: clock + 1, heldBefore: 10 })
    expect(await lookOnce(trader)).toBeNull()
    expect(await buys()).toHaveLength(1)
    expect(trader.heard.size).toBe(0)
  })

  it("reads later, and loses nothing, once a minute's reads are used up", async () => {
    await copyOf("one", ANN)
    let waited: number | null = null
    for (let look = 0; look < 30 && waited === null; look += 1) {
      waited = await lookOnce(hearing(ANN))
    }
    // A few seconds, whenever in the minute it ran out. A copy that waited for
    // the next minute bought 51 seconds behind its trader.
    expect(waited).toBeGreaterThan(0)
    expect(waited).toBeLessThan(10_000)
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    expect(await buys()).toEqual([])
    resetHearingAllowance()
    await lookOnce(hearing(ANN))
    expect(await buys()).toHaveLength(1)
  })

  it("comes back for the last TWAP piece when Hyperliquid lists it late", async () => {
    await copyOf("one", ANN)
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    await filled(2)
    // The last piece out is heard, and every try finds it in neither list.
    const last = trades("sell", 10, 10, { orderKey: "twap:7" })
    history.pop()
    const trader = hearing(ANN, { look: false, heard: new Map([[last.fillId, last.at]]), tries: 5 })
    expect(await lookOnce(trader)).toBeNull()
    expect(openPartClose).not.toHaveBeenCalled()
    twaps.push(last)
    lookAgain([trader], Date.now() + 10_000)
    expect(trader.look).toBe(false)
    lookAgain([trader], Date.now() + 31_000)
    if (trader.timer) clearTimeout(trader.timer)
    expect(trader.look).toBe(true)
    await lookOnce(trader)
    expect(openPartClose).toHaveBeenCalledTimes(1)
    expect(trader.againAt).toBeNull()
  })

  it("asks for the TWAPs only once a second look still misses something", async () => {
    await copyOf("one", ANN)
    const trader = hearing(ANN)
    await lookOnce(trader)
    twapsAsked = 0
    trader.heard.set("not-there-yet", Date.now())
    expect(await lookOnce(trader)).toBeGreaterThan(0)
    expect(twapsAsked).toBe(0)
    await lookOnce(trader)
    expect(twapsAsked).toBe(1)
  })

  it("closes, and does not reopen on top of its own closing, when both came in one gap", async () => {
    await copyOf("one", ANN)
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    await filled(2)
    trades("sell", 10, 10)
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    expect(openPartClose).toHaveBeenCalledTimes(1)
    expect(openPartClose.mock.calls[0][2]).toMatchObject({ size: { unit: "all" } })
    expect(await buys()).toHaveLength(1)
    expect((await notes()).join()).toContain("was still closing")
  })

  it("lets the first of two traders keep the coin, even in the same second", async () => {
    await copyOf("ann", ANN)
    await copyOf("bob", BOB)
    await database.insert(tradeTraderListings).values({
      address: ANN,
      name: "Ann",
      ...Object.fromEntries(
        ["accountValue", "dayPnl", "dayPercent", "monthPnl", "monthPercent", "monthVolume", "allPnl", "allPercent", "allVolume"].map(
          (key) => [key, 0]
        )
      ),
    } as typeof tradeTraderListings.$inferInsert)
    trades("buy", 10, 0)
    await Promise.all([lookOnce(hearing(ANN)), lookOnce(hearing(BOB))])
    expect(await buys()).toHaveLength(1)
    const [note] = await notes()
    expect(note).toContain("the first trader keeps the coin")
  })

  it("counts an order still buying against the budget for all copies", async () => {
    await saveCopyBudget(300, database)
    await copyOf("one", ANN)
    trades("buy", 10, 0)
    trades("buy", 10, 0, { marketId: "ETH" })
    await lookOnce(hearing(ANN))
    expect(await buys()).toHaveLength(1)
    expect(await notes()).toEqual([
      "This copy would bring the money in all your copies to $400, above the $300 you allow.",
    ])
  })

  it("starts once the trader has put in enough, and says so once", async () => {
    await copyOf("one", ANN, { minTraderUsd: 1_500 })
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    trades("buy", 2, 10)
    await lookOnce(hearing(ANN))
    expect(await buys()).toEqual([])
    expect(await legs()).toEqual([{ copyId: "one", traderSz: 12, waiting: true }])
    expect(await notes()).toHaveLength(1)
    trades("buy", 8, 12)
    await lookOnce(hearing(ANN))
    expect(await buys()).toHaveLength(1)
    expect(await legs()).toEqual([{ copyId: "one", traderSz: 20, waiting: false }])
  })

  it.each([
    [{ side: "short" }, "you copy shorts only"],
    [{ coinsOut: ["sol"] }, "on your list of coins to leave out"],
    [{ coins: ["BTC"] }, "not on your list"],
    [{ maxLeverage: 2 }, "above the 2x you accept"],
  ])("skips what the choices %j rule out", async (choice, words) => {
    await copyOf("one", ANN, choice)
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    expect(await buys()).toEqual([])
    expect((await notes()).join()).toContain(words)
  })

  it("does not guess the leverage when it could not be read", async () => {
    await copyOf("one", ANN)
    trades("buy", 10, 0)
    holdingsFail = true
    await lookOnce(hearing(ANN))
    expect(await buys()).toEqual([])
    expect((await notes()).join()).toContain("could not read how much leverage")
  })

  it("leaves alone what the trader held before, and says it once a day", async () => {
    await copyOf("one", ANN)
    trades("buy", 1, 50)
    trades("sell", 5, 51)
    trades("buy", 1, 46)
    await lookOnce(hearing(ANN))
    expect(await buys()).toEqual([])
    expect(openPartClose).not.toHaveBeenCalled()
    expect(await notes()).toHaveLength(1)
  })

  it("never copies trades from before it started or was resumed", async () => {
    await copyOf("one", ANN)
    trades("buy", 10, 0)
    await database.update(tradeCopies).set({ heardFrom: clock })
    await lookOnce(hearing(ANN))
    expect(await buys()).toEqual([])
    expect(await notes()).toEqual([])
  })

  it("puts a copy back in step after trades nobody acted on", async () => {
    await copyOf("one", ANN)
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    await filled(2)
    // Claimed by an engine that stopped before acting: half was sold.
    trades("sell", 5, 10)
    await database.update(tradeTraderHeard).set({ heardUpTo: clock })
    await lookOnce(hearing(ANN, { square: true }))
    expect(openPartClose).toHaveBeenCalledTimes(1)
    expect(openPartClose.mock.calls[0][2]).toMatchObject({ size: { unit: "coins", amount: 1 } })
    expect(await legs()).toEqual([{ copyId: "one", traderSz: 5, waiting: false }])
  })

  it("closes what filled behind a close, and only what the copy bought", async () => {
    await copyOf("one", ANN)
    await database.insert(tradeCopyLegs).values({ copyId: "one", marketKey: SOL, traderSz: 0 })
    copierHeld.set(SOL, { szi: 3, entryPx: 100 })
    const wallet = { id: "mine", kind: "paper", protocol: "hyperliquid", network: "mainnet" } as const
    await recordCopyOrders(database, {
      userId: me,
      wallet,
      copyId: "one",
      marketKey: SOL,
      orderIds: ["o1"],
      traderTrade: { at: clock, px: 99 },
    })
    const writeDown = (fillId: string, side: "buy" | "sell", at: number) =>
      recordCopiedFills(database, me, wallet, [
        { fillId, orderId: "o1", marketKey: SOL, side, px: 100, sz: 2, at, closedPnl: 0, fee: 0.07 },
      ] as unknown as Parameters<typeof recordCopiedFills>[3])
    await writeDown("x", "buy", clock + 900)
    await finishLeaving()
    expect(openPartClose.mock.calls[0][2]).toMatchObject({ size: { unit: "coins", amount: 2 } })
    // It keeps the trader's side of the trade, and owes nobody a fee.
    const [row] = await database.select().from(tradeCopyFills)
    expect(row).toMatchObject({ traderAddress: ANN, traderAt: clock, traderPx: 99, feeUsd: 0, traderShareUsd: 0 })
    // Gone from the wallet and written down, so the trade is forgotten.
    copierHeld.clear()
    await writeDown("y", "sell", clock + 1_900)
    await finishLeaving()
    expect(await legs()).toEqual([])
    expect(await database.select().from(tradeCopyOrders)).toHaveLength(1)
  })
})

describe("a copy with its own rules for an add and a part sale", () => {
  const share = (sz: number) => sales().map((sold) => Number(sold) / sz)

  it("buys $200 once, stays at $200 on the add, and sells half when they sell half", async () => {
    await copyOf("one", ANN, { adds: "same" })
    trades("buy", 100, 0)
    await lookOnce(hearing(ANN))
    await filled(2)
    trades("buy", 100, 100)
    await lookOnce(hearing(ANN))
    expect(await buys()).toHaveLength(1)
    expect(await legs()).toEqual([{ copyId: "one", traderSz: 200, waiting: false }])
    trades("sell", 100, 200)
    await lookOnce(hearing(ANN))
    expect(share(2)).toEqual([0.5])
    expect(await notes()).toEqual([])
  })

  it("keeps buying on every add in a copy that was there before it could choose", async () => {
    await copyOf("one", ANN)
    trades("buy", 100, 0)
    await lookOnce(hearing(ANN))
    await filled(2)
    trades("buy", 100, 100)
    await lookOnce(hearing(ANN))
    expect(await buys()).toHaveLength(2)
  })

  it("says nothing of an add to a trade it is not in, which is its own rule too", async () => {
    await copyOf("one", ANN, { adds: "same" })
    trades("buy", 5, 50)
    await lookOnce(hearing(ANN))
    expect(await notes()).toEqual([])
  })

  it("still opens on the add that reaches the smallest trade it copies", async () => {
    await copyOf("one", ANN, { adds: "same", minTraderUsd: 1_500 })
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    expect(await buys()).toEqual([])
    trades("buy", 10, 10)
    await lookOnce(hearing(ANN))
    expect(await buys()).toHaveLength(1)
  })

  it("keeps all of it until they are out, heard live or caught up with", async () => {
    await copyOf("one", ANN, { partSales: "keep" })
    trades("buy", 100, 0)
    await lookOnce(hearing(ANN))
    await filled(2)
    trades("sell", 40, 100)
    await lookOnce(hearing(ANN))
    expect(sales()).toEqual([])
    // Sold while nobody was listening, so only what they hold now says it.
    traderHolds.set("SOL", { szi: 20, entryPx: 100, leverage: 3 })
    await lookOnce(hearing(ANN, { square: true }))
    expect(sales()).toEqual([])
    expect(await legs()).toEqual([{ copyId: "one", traderSz: 20, waiting: false }])
    // After the moment that catch-up counted up to.
    clock = Date.now()
    trades("sell", 20, 20)
    await lookOnce(hearing(ANN))
    expect(sales()).toEqual(["all"])
  })

  it("lets go of a part it owed once it is told to keep all", async () => {
    await copyOf("one", ANN)
    trades("buy", 100, 0)
    await lookOnce(hearing(ANN))
    await filled(2)
    await database.update(tradeCopyLegs).set({ owedFrom: 200, owedWaits: true })
    await database.update(tradeCopies).set({ partSales: "keep" })
    await tick()
    expect(sales()).toEqual([])
    expect((await database.select().from(tradeCopyLegs))[0]).toMatchObject({ owedFrom: null, owedWaits: false, traderSz: 100 })
  })

  it("puts in a percent of what the wallet is worth, and says so when that is too little", async () => {
    await copyOf("one", ANN, { percentPerTrade: 3 })
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    // 3% of $10,000 at a price of $100.
    expect((await buys())[0].plan.sz).toBe(3)
    await copyOf("two", BOB, { percentPerTrade: 0.1, adds: "same" })
    history = []
    worth = 5_000
    trades("buy", 10, 0, { marketId: "ETH" })
    await lookOnce(hearing(BOB))
    expect(await buys()).toHaveLength(1)
    expect(await notes()).toEqual(["0.1% of your wallet is $5.00, and the smallest order here is $10.00."])
    worth = null
    trades("buy", 10, 0, { marketId: "AVAX" })
    await lookOnce(hearing(BOB))
    expect(await buys()).toHaveLength(1)
    expect((await notes()).at(-1)).toBe(
      "Trade could not read what your wallet is worth, so it could not work out the size of the AVAX copy."
    )
  })
})

describe("most trades a day", () => {
  const LIMIT = (opened: number) =>
    `Your copy already opened ${opened} ${opened === 1 ? "trade" : "trades"} today. It opens new ones again after midnight.`
  const opens = async (marketId: string, sz = 10, before = 0) => {
    // Five looks use up what may be asked at once.
    resetHearingAllowance()
    trades("buy", sz, before, { marketId })
    await lookOnce(hearing(ANN))
  }
  const coins = async () => (await buys()).map(({ marketKey }) => marketKey.split(":").at(-1))
  /** The engine sent the working buy on a coin, again each time it follows the price. */
  const sent = async (marketId: string, at = new Date(), times = 1) => {
    const buy = (await buys()).find(({ marketKey }) => marketKey.endsWith(`:${marketId}`))
    if (!buy) throw new Error(`No buy of ${marketId}`)
    for (let time = 0; time < times; time += 1) {
      const orderId = `sent-${(ids += 1)}`
      await recordCopyOrders(database, {
        userId: me,
        wallet: { id: "mine", kind: "paper", protocol: "hyperliquid" },
        ...(copyOfPlan(buy.plan) ?? { copyId: "" }),
        marketKey: buy.marketKey,
        orderIds: [orderId],
      })
      await database
        .update(tradeCopyOrders)
        .set({ createdAt: new Date(at.getTime() + time * 1_000) })
        .where(eq(tradeCopyOrders.orderId, orderId))
    }
  }
  const finishBuys = () => database.delete(tradeSmartLadders)

  it("opens two and skips the third, also when all three came before anything was sent", async () => {
    await copyOf("one", ANN, { tradesPerDay: 2 })
    for (const marketId of ["SOL", "ETH", "AVAX"]) trades("buy", 10, 0, { marketId })
    await lookOnce(hearing(ANN))
    expect(await coins()).toHaveLength(2)
    expect(await notes()).toEqual([LIMIT(2)])
    expect(writeTradeNotice).not.toHaveBeenCalled()
  })

  it("still counts a trade that opened and closed today, and one followed by many orders once", async () => {
    await copyOf("one", ANN, { tradesPerDay: 2 })
    await opens("SOL")
    await sent("SOL", new Date(), 4)
    await finishBuys()
    await database.delete(tradeCopyLegs)
    await opens("ETH")
    expect(await coins()).toEqual(["ETH"])
    await sent("ETH")
    await finishBuys()
    await opens("AVAX")
    expect(await coins()).toEqual([])
    expect(await notes()).toEqual([LIMIT(2)])
  })

  it("starts again at midnight, and a buy still following the price then stays yesterday's", async () => {
    await copyOf("one", ANN, { tradesPerDay: 1 })
    await opens("SOL")
    const midnight = dayStart(dayKeyOf(Date.now()))
    await sent("SOL", new Date(midnight - 1_500), 4)
    await opens("ETH")
    expect((await coins()).sort()).toEqual(["ETH", "SOL"])
    expect(await notes()).toEqual([])
  })

  it("adds and sells at the limit, and neither counts", async () => {
    await copyOf("one", ANN, { tradesPerDay: 2 })
    await opens("SOL")
    await sent("SOL")
    await filled(2)
    await finishBuys()
    await opens("SOL", 10, 10)
    await sent("SOL")
    expect(await database.select({ part: tradeCopyOrders.part }).from(tradeCopyOrders)).toEqual([
      { part: "open" },
      { part: "add" },
    ])
    await finishBuys()
    await opens("ETH")
    expect(await coins()).toEqual(["ETH"])
    await sent("ETH")
    await finishBuys()
    // The limit is reached now.
    await opens("SOL", 10, 20)
    expect(await coins()).toEqual(["SOL"])
    await finishBuys()
    trades("sell", 30, 30)
    await lookOnce(hearing(ANN))
    expect(sales()).toEqual(["all"])
    expect(await notes()).toEqual([])
  })

  it("never follows a small trade opened after the limit, but still opens one that waited before it", async () => {
    await copyOf("one", ANN, { tradesPerDay: 1, minTraderUsd: 1_500 })
    await opens("AVAX")
    expect(await legs()).toEqual([{ copyId: "one", traderSz: 10, waiting: true }])
    await opens("SOL", 20)
    await sent("SOL", new Date(dayStart(dayKeyOf(Date.now())) + 1))
    await finishBuys()
    await opens("ETH")
    expect((await notes()).at(-1)).toBe(LIMIT(1))
    // Smaller than it copies still, so the one that was there first waits on.
    await opens("AVAX", 1, 10)
    expect((await legs()).map((leg) => [leg.traderSz, leg.waiting])).toContainEqual([11, true])
    // The next day.
    await database.update(tradeCopyOrders).set({ createdAt: new Date(Date.now() - 48 * 3_600_000) })
    await opens("ETH", 20, 10)
    expect(await coins()).toEqual([])
    await opens("AVAX", 10, 11)
    expect(await coins()).toEqual(["AVAX"])
  })
})

describe("the bell for a copy that can't buy", () => {
  it("rings when the wallet's worth can't be read, and for no trade its own rules skip", async () => {
    await copyOf("one", ANN, { percentPerTrade: 3, maxLeverage: 2 })
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    expect(writeTradeNotice).not.toHaveBeenCalled()
    worth = null
    trades("buy", 10, 0, { marketId: "ETH" })
    await lookOnce(hearing(ANN))
    expect(writeTradeNotice).toHaveBeenCalledTimes(1)
    expect(writeTradeNotice.mock.calls[0][0]).toMatchObject({
      title: "Copying 0xaaaa…aaaa can't buy ETH",
      body: "Trade could not read what your wallet is worth, so it could not work out the size of the ETH copy. This copy uses the wallet Practice.",
      level: "warning",
      href: "/copy-trade?view=copying&open=one&full=1",
      once: true,
    })
    // The same reason about another coin is the same reason.
    trades("buy", 10, 0, { marketId: "AVAX" })
    await lookOnce(hearing(ANN))
    const [first, second] = writeTradeNotice.mock.calls.map(([notice]) => notice.noticeKey)
    expect(second).toBe(first)
  })

  it("rings for a buy that failed and not for a sale that did", async () => {
    await copyOf("one", ANN)
    walletFails = 1
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    expect(writeTradeNotice).toHaveBeenCalledTimes(1)
    expect(writeTradeNotice.mock.calls[0][0].title).toContain("can't buy SOL")
    writeTradeNotice.mockClear()
    await database.insert(tradeCopyLegs).values({ copyId: "one", marketKey: "hyperliquid:mainnet:ETH", traderSz: 10 })
    walletFails = 1
    trades("sell", 10, 10, { marketId: "ETH" })
    await lookOnce(hearing(ANN))
    expect(await notes()).toHaveLength(2)
    expect(writeTradeNotice).not.toHaveBeenCalled()
  })
})

describe("a paused copy that still sells", () => {
  const statusOf = async () =>
    (await database.select({ status: tradeCopies.status, why: tradeCopies.pausedReason }).from(tradeCopies))[0]
  /** Holding 2 coins of a trader who holds 10. */
  const inATrade = async (extra: object = {}) => {
    await copyOf("one", ANN, { sellsPaused: true, ...extra })
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    await filled(2)
  }

  it("sells in step and buys nothing, also after Resume for what was opened meanwhile", async () => {
    await inATrade()
    await pauseCopying(me, "one")
    trades("buy", 10, 10)
    trades("buy", 7, 0, { marketId: "ETH" })
    await lookOnce(hearing(ANN))
    // The add is counted and not bought, so half of 20 is half of the copy.
    expect(await legs()).toEqual([{ copyId: "one", traderSz: 20, waiting: false }])
    trades("sell", 10, 20)
    await lookOnce(hearing(ANN))
    expect(sales()).toEqual([1])
    await resumeCopying(me, "one")
    clock = Date.now() + 5
    trades("buy", 7, 7, { marketId: "ETH" })
    await lookOnce(hearing(ANN))
    expect(await buys()).toHaveLength(1)
    expect(await legs()).toEqual([{ copyId: "one", traderSz: 10, waiting: false }])
  })

  it("does nothing with the choice off", async () => {
    await inATrade({ sellsPaused: false })
    await pauseCopying(me, "one")
    trades("sell", 10, 10)
    await lookOnce(hearing(ANN))
    await tick()
    expect(sales()).toEqual([])
    expect(await legs()).toEqual([{ copyId: "one", traderSz: 10, waiting: false }])
  })

  it("follows out the very sale that finds it past its loss limit, and then buys nothing", async () => {
    await inATrade({ lossLimitUsd: 40, adds: "again" })
    await database.update(tradeCopyFills).set({ closedPnl: -50 })
    trades("sell", 5, 10)
    await lookOnce(hearing(ANN))
    expect(sales()).toEqual([1])
    expect(await statusOf()).toEqual({ status: "paused", why: "loss-limit" })
    expect(writeTradeNotice.mock.calls[0][0].body).toBe(
      "Your copied trades lost more than the limit you set. It still sells when the trader sells, and buys nothing."
    )
    trades("buy", 5, 5)
    await lookOnce(hearing(ANN))
    expect(await buys()).toHaveLength(1)
    // Said once, however many trades follow.
    expect(writeTradeNotice).toHaveBeenCalledTimes(1)
  })

  it("sells what it owed, and what filled behind a close", async () => {
    await inATrade()
    await pauseCopying(me, "one")
    await database.update(tradeCopyLegs).set({ traderSz: 5, owedFrom: 10, owedWaits: true })
    await tick()
    expect(sales()).toEqual([1])
    openPartClose.mockClear()
    await database.update(tradeCopyLegs).set({ traderSz: 0, owedFrom: null, owedWaits: false })
    await tick()
    expect(sales()).toEqual([2])
  })

  it("pauses again, and says so, once its wallet can't sell", async () => {
    await inATrade()
    await pauseCopying(me, "one")
    await database.update(tradeWallets).set({ status: "inactive" })
    trades("sell", 5, 10)
    await lookOnce(hearing(ANN))
    expect(sales()).toEqual([])
    expect(await statusOf()).toEqual({ status: "paused", why: "wallet-gone" })
    expect(writeTradeNotice.mock.calls[0][0].body).toBe(
      "The wallet the copies went in was removed or switched off. Your copied positions stay open until you close them."
    )
  })

  it("is listened to while it is paused", async () => {
    await inATrade()
    await setListening(true, database)
    const heardNow = async () => {
      await listensAgain()
      return (globalThis as { __tradeHearing?: { copied: Map<string, unknown> } }).__tradeHearing?.copied.has(ANN)
    }
    await pauseCopying(me, "one")
    expect(await heardNow()).toBe(true)
    await database.update(tradeCopies).set({ sellsPaused: false })
    expect(await heardNow()).toBe(false)
    stopHearing()
  })
})

describe("whose coins a copy sells", () => {
  const annOpens = async (extra: object = {}) => {
    await copyOf("one", ANN, extra)
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
  }
  const annLeaves = async () => {
    trades("sell", 10, 10)
    await lookOnce(hearing(ANN))
    await tick()
  }

  it("leaves the copier's coins alone while the copy waits for a bigger trade", async () => {
    await annOpens({ minTraderUsd: 5_000 })
    await byHand(7)
    await annLeaves()
    expect(sales()).toEqual([])
    expect(await legs()).toEqual([])
  })

  it("leaves alone what the copier did after the copy's buy gave up", async () => {
    await annOpens()
    await database.delete(tradeSmartLadders)
    await byHand(-7)
    await annLeaves()
    expect(sales()).toEqual([])
  })

  it("leaves another copy's coins alone", async () => {
    await annOpens({ minTraderUsd: 5_000 })
    const anns = history
    history = []
    await copyOf("bob", BOB)
    trades("buy", 10, 0)
    await lookOnce(hearing(BOB))
    await filled(2)
    history = anns
    await annLeaves()
    expect(sales()).toEqual([])
  })

  it("leaves alone what the copier bought after closing the copy themselves", async () => {
    await annOpens()
    await filled(2)
    await byHand(-2)
    await byHand(7)
    await annLeaves()
    expect(sales()).toEqual([])
  })

  it("sells its own two and not the five the copier added", async () => {
    await annOpens()
    await filled(2)
    await byHand(5)
    trades("sell", 5, 10)
    await lookOnce(hearing(ANN))
    expect(sales()).toEqual([1])
    copierHeld.set(SOL, { szi: 6, entryPx: 100 })
    await wroteDown("one", -1)
    trades("sell", 5, 5)
    await lookOnce(hearing(ANN))
    expect(sales()).toEqual([1, 1])
  })

  it("tells them apart in a real wallet too", async () => {
    await database.insert(tradeWallets).values({
      userId: me, id: "real", label: "Real", kind: "live", protocol: "hyperliquid", network: "mainnet", startingBalance: 0, address: BOB,
    })
    await copyOf("one", ANN, { copierWalletId: "real" })
    await database.insert(tradeCopyLegs).values({ copyId: "one", marketKey: SOL, traderSz: 0, openedAt: start })
    const real = { id: "real", kind: "live", protocol: "hyperliquid" } as const
    const wallet = { userId: me, walletId: "real", marketKey: SOL, px: 100 }
    await database.insert(tradeLiveFills).values([
      // From before the copy opened, and long gone.
      { ...wallet, fillId: "old", orderId: "x", side: "sell", sz: 50, at: start - 5 },
      { ...wallet, fillId: "copied", orderId: "ours", side: "buy", sz: 2, at: start + 1 },
      { ...wallet, fillId: "hand", orderId: "y", side: "buy", sz: 5, at: start + 2 },
      { ...wallet, fillId: "trim", orderId: "z", side: "sell", sz: 1, at: start + 3 },
    ])
    await recordCopyOrders(database, {
      userId: me, wallet: real, copyId: "one", marketKey: SOL, orderIds: ["ours"], traderTrade: { at: start, px: 100 },
    })
    // The copy's two are sold already, and that is not written down yet.
    copierHeld.set(SOL, { szi: 4, entryPx: 100 })
    await finishLeaving()
    expect(sales()).toEqual([])
    copierHeld.set(SOL, { szi: 6, entryPx: 100 })
    await finishLeaving()
    expect(sales()).toEqual([2])
  })

  it("does not forget a trade whose fill is written down late", async () => {
    await annOpens()
    await filled(2, { late: true })
    await annLeaves()
    expect(sales()).toEqual([])
    expect(await legs()).toHaveLength(1)
    await wroteDown("one", 2)
    await tick()
    expect(sales()).toEqual([2])
    // Coins that are still nobody's after five minutes are the copier's.
    await database.delete(tradeCopyFills)
    await tick(Date.now() + 6 * 60_000)
    expect(await legs()).toEqual([])
  })
})

describe("while something of the copy is still on its way", () => {
  const annOpens = async (extra: object = {}) => {
    await copyOf("one", ANN, extra)
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
  }
  const annSells = async (sz: number, heldBefore: number) => {
    trades("sell", sz, heldBefore)
    await lookOnce(hearing(ANN))
  }

  it("still sells the trader's half once its own buy is written down", async () => {
    await annOpens()
    await filled(2, { late: true })
    await annSells(5, 10)
    await tick()
    expect(sales()).toEqual([])
    await wroteDown("one", 2)
    await tick()
    expect(sales()).toEqual([1])
  })

  it("keeps a sale it owes until its own buy is written down", async () => {
    await annOpens()
    // The buy is still at the exchange, so the sale waits for it.
    await annSells(5, 10)
    await filled(2, { late: true })
    await tick()
    await tick()
    expect(sales()).toEqual([])
    await wroteDown("one", 2)
    await tick()
    expect(sales()).toEqual([1])
  })

  it("stops waiting after five minutes for a fill that never comes", async () => {
    await annOpens()
    await annSells(5, 10)
    await filled(2, { late: true })
    await tick(Date.now() + 6 * 60_000)
    expect(sales()).toEqual([])
    expect((await database.select().from(tradeCopyLegs))[0]).toMatchObject({ traderSz: 5, owedFrom: null, owedWaits: false })
  })

  it("owes nothing once a buy that was called off ends with nothing bought", async () => {
    await annOpens()
    await annSells(5, 10)
    await database.update(tradeSmartLadders).set({ status: "done" })
    await tick()
    expect(sales()).toEqual([])
    expect((await database.select().from(tradeCopyLegs))[0]).toMatchObject({ traderSz: 5, owedFrom: null, owedWaits: false })
  })

  it("does not open again beside a buy that is still being called off", async () => {
    await annOpens()
    await annSells(10, 10)
    expect((await buys())[0].plan.phase).toBe("stopping")
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    expect(await buys()).toHaveLength(1)
    expect((await notes()).at(-1)).toContain("was still closing")
  })

  it("does not add beside a buy that is still being called off", async () => {
    await annOpens()
    await annSells(5, 10)
    trades("buy", 5, 5)
    await lookOnce(hearing(ANN))
    expect(await buys()).toHaveLength(1)
    expect((await notes()).at(-1)).toContain("is still buying")
  })

  it("counts a buy that is still being called off against the most at once", async () => {
    await annOpens({ maxOpenUsd: 300 })
    await annSells(10, 10)
    trades("buy", 10, 0, { marketId: "BTC" })
    await lookOnce(hearing(ANN))
    expect(await buys()).toHaveLength(1)
    expect((await notes()).at(-1)).toContain("above your $300 limit")
  })
})

describe("when something goes wrong half way", () => {
  it("still sells with the trader after a read of the wallet failed", async () => {
    await copyOf("one", ANN)
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    await filled(2)
    const sold = trades("sell", 10, 10)
    walletFails = 2
    const trader = hearing(ANN, { look: false, heard: new Map([[sold.fillId, sold.at]]) })
    const first = await lookOnce(trader)
    resetHearingAllowance()
    const second = await lookOnce(trader)
    expect(first).toBeGreaterThan(0)
    expect(second).toBeGreaterThan(first ?? 0)
    expect(openPartClose).not.toHaveBeenCalled()
    resetHearingAllowance()
    expect(await lookOnce(trader)).toBeNull()
    expect(openPartClose).toHaveBeenCalledTimes(1)
    expect(trader.square).toBe(false)
  })

  it("has one copy's failure hold up no other", async () => {
    await copyOf("one", ANN)
    await database.insert(tradeWallets).values({
      userId: me, id: "other", label: "Other", kind: "paper", protocol: "hyperliquid", network: "mainnet", startingBalance: 10_000,
    })
    await copyOf("two", ANN, { copierWalletId: "other" })
    walletFails = 1
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    expect(await buys()).toHaveLength(1)
  })

  it("buys nothing for a copy stopped while it was deciding", async () => {
    await copyOf("one", ANN)
    trades("buy", 10, 0)
    onPrice = () => stopCopying(me, "one", true)
    await lookOnce(hearing(ANN))
    expect(await buys()).toEqual([])
    expect(await legs()).toEqual([])
  })

  it.each([
    ["paused", () => pauseCopying(me, "one")],
    ["stopped", () => stopCopying(me, "one", false)],
  ])("calls off the buying of a %s copy", async (_how, act) => {
    await copyOf("one", ANN)
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    await tick()
    expect((await buys())[0].plan.phase).toBe("taking")
    await act()
    await tick()
    expect((await buys())[0].plan.phase).toBe("stopping")
  })

  it("sells once, on the next look, what the trader sold while the copy was paused", async () => {
    await copyOf("one", ANN)
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    await filled(2)
    await setListening(true, database)
    const looks = async () => {
      await listensAgain()
      await new Promise((done) => setTimeout(done, 150))
    }
    await looks()
    await pauseCopying(me, "one")
    // Another copy of the same trader keeps running, so the trades are read.
    await database.insert(tradeWallets).values({
      userId: me, id: "other", label: "Other", kind: "paper", protocol: "hyperliquid", network: "mainnet", startingBalance: 10_000,
    })
    await copyOf("two", ANN, { copierWalletId: "other", heardFrom: Date.now() })
    trades("sell", 5, 10)
    await looks()
    await looks()
    expect(sales()).toEqual([])
    await resumeCopying(me, "one")
    await looks()
    await looks()
    stopHearing()
    expect(sales()).toEqual([1])
  })

  it("closes a stopped copy however often a read fails, and only its own coins", async () => {
    await copyOf("one", ANN)
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    await filled(2)
    await byHand(5)
    await stopCopying(me, "one", true)
    walletFails = 2
    await tick()
    await tick()
    expect(sales()).toEqual([])
    await tick()
    expect(sales()).toEqual([2])
  })
})

describe("which of the trader's trades count", () => {
  it("does not copy an open 50 minutes old for an add that is new", async () => {
    const old = Date.now() - 50 * 60_000
    await copyOf("one", ANN, { heardFrom: old - 1 })
    await database.update(tradeTraderHeard).set({ heardUpTo: old - 1, twapsUpTo: old - 1 })
    trades("buy", 10, 0, { at: old })
    trades("buy", 1, 10, { at: Date.now() - 2_000 })
    await lookOnce(hearing(ANN))
    expect(await buys()).toEqual([])
    expect((await notes()).join()).toContain("50 minutes after it happened")
  })

  it("does not copy an open from before it was resumed for an add after", async () => {
    await copyOf("one", ANN)
    trades("buy", 10, 0)
    await database.update(tradeCopies).set({ heardFrom: clock })
    trades("buy", 1, 10)
    await lookOnce(hearing(ANN))
    expect(await buys()).toEqual([])
    expect((await notes()).join()).toContain("began before your copy followed it")
  })

  it("does not sell again what an older piece it reads later had sold", async () => {
    await copyOf("one", ANN)
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    await filled(2)
    // Half was sold, and put right from what the trader holds before it was listed.
    const late = trades("sell", 5, 10)
    history.pop()
    await lookOnce(hearing(ANN, { square: true }))
    expect(sales()).toEqual([1])
    copierHeld.set(SOL, { szi: 1, entryPx: 100 })
    await wroteDown("one", -1)
    history.push({ ...late, at: late.at })
    await database.update(tradeTraderHeard).set({ heardUpTo: start, twapsUpTo: start })
    trades("sell", 0.5, 5, { at: Date.now() + 5 })
    await lookOnce(hearing(ANN))
    expect(sales()).toHaveLength(2)
    expect(sales()[1]).toBeCloseTo(0.1)
  })

  it("does not add while its own sale is working, nor while it is still buying", async () => {
    await copyOf("one", ANN)
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    // Half bought, and the order still working.
    copierHeld.set(SOL, { szi: 1, entryPx: 100 })
    await wroteDown("one", 1)
    trades("buy", 5, 10)
    await lookOnce(hearing(ANN))
    expect(await buys()).toHaveLength(1)
    expect((await notes()).join()).toContain("still buying")
    await filled(2)
    openPartClose.mockImplementation(async (_user, _wallet, { copyId, marketKey }) => {
      await database.insert(tradeSmartLadders).values({
        userId: me, id: "sale", walletId: "mine", marketKey, kind: "watch", status: "active",
        plan: { copyId, reduceOnly: true, sz: 1, heldAtStart: 2, phase: "taking" } as never,
      })
    })
    trades("sell", 5, 15)
    await lookOnce(hearing(ANN))
    trades("buy", 5, 10)
    await lookOnce(hearing(ANN))
    expect(await buys()).toHaveLength(1)
    expect((await notes()).join()).toContain("still selling")
  })

  it("keeps one trader copied into two wallets inside the budget", async () => {
    await database.insert(tradeWallets).values({
      userId: me, id: "other", label: "Other", kind: "paper", protocol: "hyperliquid", network: "mainnet", startingBalance: 10_000,
    })
    await saveCopyBudget(300, database)
    await copyOf("one", ANN)
    await copyOf("two", ANN, { copierWalletId: "other" })
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    expect(await buys()).toHaveLength(1)
  })
})

describe("on a market another group hosts", () => {
  const google = { marketId: "xyz:GOOGL" }
  /** A copy in SOL and in GOOGL, $200 each. */
  const inBoth = async () => {
    await copyOf("one", ANN)
    trades("buy", 10, 0)
    await lookOnce(hearing(ANN))
    await filled(2)
    trades("buy", 10, 0, google)
    await lookOnce(hearing(ANN))
    await filled(2, { on: GOOGL })
  }

  it("buys and sells with the trader", async () => {
    await inBoth()
    expect((await buys()).map((buy) => buy.marketKey)).toEqual([SOL, GOOGL])
    expect(await notes()).toEqual([])
    trades("sell", 10, 10, google)
    await lookOnce(hearing(ANN))
    expect(openPartClose.mock.calls.map(([, , sale]) => [sale.marketKey, sale.size.unit])).toEqual([[GOOGL, "all"]])
  })

  it("does not say the trader is out when the group could not be read", async () => {
    await copyOf("one", ANN)
    unreadHosts.add("xyz")
    trades("buy", 10, 0, google)
    await lookOnce(hearing(ANN))
    expect(await buys()).toEqual([])
    expect((await notes()).join()).toContain("could not read how much leverage")
  })

  it("sells nothing there until the group can be read, and comes back for it", async () => {
    await inBoth()
    // Sold while nobody was listening: half of one, and all of the other.
    traderHolds.set("SOL", { szi: 5, entryPx: 100, leverage: 3 })
    traderHolds.delete("xyz:GOOGL")
    unreadHosts.add("xyz")
    const ann = hearing(ANN, { square: true })
    expect(await lookOnce(ann)).toBeGreaterThan(0)
    expect(openPartClose.mock.calls.map(([, , sale]) => sale.marketKey)).toEqual([SOL])
    expect(ann.square).toBe(true)
    unreadHosts.clear()
    resetHearingAllowance()
    expect(await lookOnce(ann)).toBeNull()
    expect(openPartClose.mock.calls.map(([, , sale]) => sale.marketKey)).toEqual([SOL, GOOGL])
    expect(ann.square).toBe(false)
  })

  it("sells once what was sold between reading one group and the next", async () => {
    await inBoth()
    clock = Date.now()
    readAt.set("", clock)
    trades("sell", 5, 10, google)
    readAt.set("xyz", clock + 1)
    await lookOnce(hearing(ANN, { square: true }))
    expect(sales()).toEqual([1])
    readAt.clear()
    await database.update(tradeCopyLegs).set({ owedFrom: null, owedWaits: false })
    await lookOnce(hearing(ANN))
    expect(sales()).toEqual([1])
  })

  it("names the groups of a real wallet's copies before asking what it holds", async () => {
    await database.insert(tradeWallets).values({
      userId: me, id: "real", label: "Real", kind: "live", protocol: "hyperliquid", network: "mainnet", startingBalance: 0, address: BOB,
    })
    await copyOf("one", ANN, { copierWalletId: "real" })
    await database.insert(tradeCopyLegs).values({ copyId: "one", marketKey: GOOGL, traderSz: 0, openedAt: start })
    await finishLeaving()
    expect(rememberUsedVenue).toHaveBeenCalledWith("mainnet", BOB, "xyz:GOOGL")
  })

  it("counts Hyperliquid's own closing at a stock split as the copy's sale, and sends no order", async () => {
    await database.insert(tradeWallets).values({
      userId: me, id: "real", label: "Real", kind: "live", protocol: "hyperliquid", network: "mainnet", startingBalance: 0, address: BOB, agentKeyEncrypted: "sealed",
    })
    await setRealMoneyCopying(true)
    await copyOf("one", ANN, { copierWalletId: "real" })
    await database.insert(tradeCopyLegs).values({ copyId: "one", marketKey: GOOGL, traderSz: 10, openedAt: start })
    const real = { id: "real", kind: "live", protocol: "hyperliquid", network: "mainnet" } as TradeWallet
    const row = { userId: me, walletId: "real", marketKey: GOOGL }
    const bought = { fillId: "copied", orderId: "ours", side: "buy" as const, px: 100, sz: 2, at: start + 1, closedPnl: 0, fee: 0, dir: "Open Long" }
    const settled = { fillId: "split", orderId: "theirs", side: "sell" as const, px: 120, sz: 2, at: start + 2, closedPnl: 40, fee: 0, dir: "Settlement" }
    const heardOf = (...fills: (typeof bought | typeof settled)[]) =>
      recordFreshCopiedFills(me, real, fills.map((fill) => ({ ...fill, marketId: "xyz:GOOGL", liquidation: false })))
    await recordCopyOrders(database, {
      userId: me, wallet: real, copyId: "one", marketKey: GOOGL, orderIds: ["ours"], traderTrade: { at: start, px: 100 },
    })
    await database.insert(tradeLiveFills).values({ ...row, ...bought })
    await heardOf(bought)
    // The trader was settled at the same moment, and both hold nothing. The
    // wallet's own fill is not written down yet.
    trades("sell", 10, 10, { ...google, dir: "Settlement", px: 120 })
    await lookOnce(hearing(ANN))
    await finishLeaving()
    expect(await legs()).toHaveLength(1)
    await database.insert(tradeLiveFills).values({ ...row, ...settled })
    await heardOf(settled)
    const own = await database.select().from(tradeCopyFills).where(eq(tradeCopyFills.fillId, "split"))
    expect(own).toMatchObject([{ copyId: "one", closedPnl: 40, sz: 2, traderPx: null }])
    await finishLeaving()
    expect(await legs()).toEqual([])
    expect(openPartClose).not.toHaveBeenCalled()
    expect((await database.select().from(tradeCopies))[0].status).toBe("active")
    await setRealMoneyCopying(false)
  })

  it("leaves a forced close alone when some of the coin was bought by hand", async () => {
    await database.insert(tradeWallets).values({
      userId: me, id: "real", label: "Real", kind: "live", protocol: "hyperliquid", network: "mainnet", startingBalance: 0, address: BOB,
    })
    await copyOf("one", ANN, { copierWalletId: "real" })
    await database.insert(tradeCopyLegs).values({ copyId: "one", marketKey: GOOGL, traderSz: 10, openedAt: start })
    const real = { id: "real", kind: "live", protocol: "hyperliquid", network: "mainnet" } as TradeWallet
    const row = { userId: me, walletId: "real", marketKey: GOOGL, px: 100, closedPnl: 0, fee: 0 }
    const forced = { fillId: "forced", orderId: "theirs", side: "sell" as const, px: 50, sz: 3, at: start + 3, closedPnl: -150, fee: 0, dir: "Liquidated Cross Long" }
    await recordCopyOrders(database, { userId: me, wallet: real, copyId: "one", marketKey: GOOGL, orderIds: ["ours"], traderTrade: null })
    await database.insert(tradeLiveFills).values([
      { ...row, fillId: "copied", orderId: "ours", side: "buy", sz: 2, at: start + 1 },
      { ...row, fillId: "hand", orderId: "mine", side: "buy", sz: 1, at: start + 2 },
      { ...row, ...forced },
    ])
    await recordFreshCopiedFills(me, real, [
      { ...row, fillId: "copied", orderId: "ours", side: "buy", sz: 2, at: start + 1, dir: "Open Long", marketId: "xyz:GOOGL", liquidation: false },
      { ...forced, marketId: "xyz:GOOGL", liquidation: true },
    ])
    expect((await database.select().from(tradeCopyFills)).map((fill) => fill.fillId)).toEqual(["copied"])
  })
})

describe("the bell for a followed trader", () => {
  const heard = (side: "buy" | "sell", sz: number, px: number) => ({
    address: ANN, marketId: "SOL", side, sz, px, at: Date.now(), fillId: `p${(ids += 1)}`,
  })

  it("knows what they held with every group, so trimming an old long opens no short", async () => {
    await database.insert(tradeTraderMarks).values({ userId: me, address: ANN, followingSince: new Date() })
    traderHolds.set("xyz:GOOGL", { szi: 10, entryPx: 100, leverage: 3 })
    const followed = new FollowedTraders()
    followed.set(new Set([ANN]))
    followed.listenTo(["", "xyz"])
    // Heard before the answer is in, and after the moment it is true for.
    const later = (sz: number, ms: number) => ({ ...heard("sell", sz, 110), marketId: "xyz:GOOGL", at: Date.now() + ms })
    followed.hear(later(4, 60_000))
    followed.hear(later(6, 60_001))
    followed.load()
    await vi.waitFor(() => expect(writeTradeNoticeCount()).toBeGreaterThan(0))
    await followed.settled()
    expect(writeTradeNotice.mock.calls.map(([notice]) => notice.title)).toEqual(["0xaaaa…aaaa closed GOOGL, up 10.00%"])
  })

  it("says one open and one close, and nothing for adding or trimming", async () => {
    await database.insert(tradeTraderMarks).values({ userId: me, address: ANN, followingSince: new Date() })
    const followed = new FollowedTraders()
    followed.set(new Set([ANN]))
    followed.load()
    await vi.waitFor(() => {
      followed.hear(heard("buy", 0.0001, 100))
      if (writeTradeNoticeCount() === 0) throw new Error("not read yet")
    })
    followed.hear(heard("buy", 10, 100))
    followed.hear(heard("sell", 4, 101))
    followed.hear(heard("sell", 1_000, 104.2))
    await followed.settled()
    const titles = writeTradeNotice.mock.calls.map(([notice]) => notice.title)
    expect(titles[0]).toBe("0xaaaa…aaaa opened a SOL long")
    expect(titles[1]).toMatch(/^0xaaaa…aaaa closed SOL, up \d/)
    expect(writeTradeNotice.mock.calls[0][0]).toMatchObject({
      userId: me,
      href: `/copy-trade?view=traders&open=${ANN}&full=1`,
    })
    expect((await database.select().from(tradeTraderMoves).where(eq(tradeTraderMoves.kind, "closed")))).toHaveLength(1)
  })
})

const writeTradeNoticeCount = () => writeTradeNotice.mock.calls.length
