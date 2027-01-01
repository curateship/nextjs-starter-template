import type { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import type { CustomShellDb } from "@/server/db"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { clearMarketRulesCache } from "@/server/trade/market-rules"
import { resetWatchChaseGate } from "@/server/trade/smart-watch"
import {
  tradeCopies,
  tradeCopyFills,
  tradeCopyLegs,
  tradeSmartLadders,
  tradeWallets,
} from "@/server/trade/schema"

/**
 * A copy from the trader's first trade to the last coin sold, with nothing
 * between them replaced: the engine's own orders, the practice wallet's own
 * fills, and the record that says which coins were the copy's. Only the
 * exchange's prices are made up.
 */

let mark = 100

vi.mock("@/server/protocols/registry", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getProtocol: () => ({
    id: "hyperliquid",
    label: "Hyperliquid",
    capabilities: {},
    markets: {
      fetch: async () => ({
        protocol: "hyperliquid",
        protocolLabel: "Hyperliquid",
        network: "mainnet",
        networkLabel: "Mainnet",
        rows: [
          {
            key: "hyperliquid:mainnet:SOL",
            marketId: "SOL",
            symbol: "SOL",
            subExchange: null,
            category: "crypto",
            sizeDecimals: 2,
            maxLeverage: 20,
            isolatedOnly: false,
            iconUrl: null,
            price: mark,
            change24h: null,
            volume24hUsd: 500_000_000,
            fundingHourly: null,
            openInterestUsd: null,
          },
        ],
      }),
      prices: async (_network: string, ids: readonly string[]) => new Map(ids.map((id) => [id, mark])),
      candles: async () => [],
      roundPx: (px: number) => Math.round(px * 1000) / 1000,
    },
    account: { fetch: async () => null },
  }),
}))

const { actOnMove, finishLeaving } = await import("@/server/trade/copy-engine")
const { loadPaperPortfolio, placePaperOrder } = await import("@/server/trade/paper")
const { listWallets } = await import("@/server/trade/wallets")

const SOL = "hyperliquid:mainnet:SOL"
const ANN = `0x${"a".repeat(40)}`

let client: PGlite
let database: CustomShellDb
let me: string

const wallet = async () => (await listWallets(me))[0]
/** The price goes somewhere, and the engine makes a pass. */
async function priceGoes(px: number) {
  mark = px
  vi.setSystemTime(Date.now() + 15_000)
  await loadPaperPortfolio(me, [await wallet()])
}
const held = async () => {
  const { positions } = await loadPaperPortfolio(me, [await wallet()])
  return positions.find((one) => one.marketKey === SOL)?.szi ?? 0
}
async function annGoes(from: number, to: number) {
  const [copy] = await database.select().from(tradeCopies)
  const at = Date.now()
  await actOnMove(
    copy,
    "Ann",
    SOL,
    { delta: to - from, px: mark, heldBefore: from, heldAfter: to, dir: "", from: at, at, orderKeys: [`o${at}`] },
    to > from ? 3 : null
  )
}

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  mark = 100
  clearMarketRulesCache()
  resetWatchChaseGate()
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(new Date("2026-12-31T12:00:00Z"))
  me = (await insertUser(database, { role: "admin" })).id
  await database.insert(tradeWallets).values({
    userId: me,
    id: "mine",
    label: "Practice",
    kind: "paper",
    status: "active",
    protocol: "hyperliquid",
    network: "mainnet",
    startingBalance: 10_000,
  })
  await database.insert(tradeCopies).values({
    id: "one",
    copierUserId: me,
    copierWalletId: "mine",
    traderAddress: ANN,
    protocol: "hyperliquid",
    dollarsPerTrade: 200,
    maxOpenUsd: 1_000,
    maxLeverage: 5,
    priceAllowance: 0.01,
    status: "active",
  })
})
afterEach(async () => {
  vi.useRealTimers()
  await client.close()
})

it("buys, sells half and then the rest with the trader, and leaves the copier's own coins", async () => {
  const opened = Date.now()
  await annGoes(0, 10)
  await priceGoes(100)
  await priceGoes(99.5)
  expect(await held()).toBeCloseTo(2)
  // Which coins are the copy's is counted from here.
  expect((await database.select().from(tradeCopyLegs))[0].openedAt).toBe(opened)

  // The copier buys three more by hand.
  await placePaperOrder(me, await wallet(), {
    marketKey: SOL,
    side: "buy",
    px: 99.5,
    sz: 3,
    leverage: 3,
    reduceOnly: false,
    tpPx: null,
    slPx: null,
    marketOnly: true,
  })
  expect(await held()).toBeCloseTo(5)

  await annGoes(10, 5)
  await priceGoes(99.5)
  await priceGoes(100.5)
  expect(await held()).toBeCloseTo(4)

  await annGoes(5, 0)
  await priceGoes(100.5)
  await priceGoes(101.5)
  await finishLeaving()
  expect(await held()).toBeCloseTo(3)
  // A fill of its own could still be written down late, so it waits a while.
  await finishLeaving(Date.now() + 6 * 60_000)
  expect(await database.select().from(tradeCopyLegs)).toEqual([])
  expect(await database.select().from(tradeSmartLadders)).toEqual([])
  const fills = await database.select().from(tradeCopyFills)
  expect(fills.map((fill) => [fill.side, fill.sz])).toEqual([
    ["buy", 2],
    ["sell", 1],
    ["sell", 1],
  ])
})

it("sells nothing the copier bought after closing the copy by hand", async () => {
  await annGoes(0, 10)
  await priceGoes(100)
  await priceGoes(99.5)
  const byHand = async (side: "buy" | "sell", sz: number) => {
    vi.setSystemTime(Date.now() + 1_000)
    await placePaperOrder(me, await wallet(), {
      marketKey: SOL, side, px: mark, sz, leverage: 3, reduceOnly: side === "sell", tpPx: null, slPx: null, marketOnly: true,
    })
  }
  await byHand("sell", 2)
  expect(await held()).toBe(0)
  await byHand("buy", 7)
  await annGoes(10, 0)
  await priceGoes(100.5)
  await finishLeaving()
  await priceGoes(101.5)
  expect(await held()).toBeCloseTo(7)
})
