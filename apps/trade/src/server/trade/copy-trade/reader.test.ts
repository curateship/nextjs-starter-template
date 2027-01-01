import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { TraderFill } from "@/lib/copy-trade/round-trips"
import { DEFAULT_TRADER_RULES } from "@/lib/copy-trade/rules"
import type { ListedWallet } from "@/server/protocols/hyperliquid/leaderboard"
import type { TraderHistory } from "@/server/protocols/hyperliquid/trader-reads"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"
import { readListingsWhenDue } from "@/server/trade/copy-trade/listings"
import {
  giveBackAllowance,
  holdReads,
  readsAreFine,
  takeAllowance,
} from "@/server/trade/copy-trade/read-allowance"
import { enoughToRank, readTrader as readTraderNow } from "@/server/trade/copy-trade/read-trader"
import {
  markRanked,
  moveFiguresToToday,
  nextToRead,
  onePass,
  traderReadLimit,
} from "@/server/trade/copy-trade/reader"
import { saveTraderRules } from "@/server/trade/copy-trade/settings"
import {
  tradeCopyTradeSettings,
  tradeTraderDays,
  tradeTraderListings,
  tradeTraderMarks,
  tradeTraderRecords,
  tradeTraderTrades,
} from "@/server/trade/schema"

const DAY = 86_400_000
const HOUR = 3_600_000
const now = Date.parse("2026-12-31T17:00:00Z")

/** Hyperliquid, as far as these tests go. */
const exchange = vi.hoisted(() => ({
  histories: new Map<string, unknown>(),
  fills: new Map<string, unknown[]>(),
  twaps: new Map<string, unknown[]>(),
  linked: new Map<string, string[]>(),
  asked: [] as string[],
  fail: null as Error | null,
  /** Runs while a question is out. */
  meanwhile: null as (() => Promise<unknown>) | null,
}))

vi.mock("@/server/protocols/hyperliquid/trader-reads", async (original) => {
  const real = await original<typeof import("@/server/protocols/hyperliquid/trader-reads")>()
  const pageOf = (rows: TraderFill[]) => ({
    fills: rows,
    rows: rows.length,
    oldest: rows.at(0)?.at ?? null,
    newest: rows.at(-1)?.at ?? null,
  })
  const answer = async <T>(what: string, value: T | (() => T)): Promise<T> => {
    exchange.asked.push(what)
    if (exchange.fail) throw exchange.fail
    await exchange.meanwhile?.()
    return value instanceof Function ? value() : value
  }
  return {
    ...real,
    readTraderHistory: (address: string) =>
      answer("history", exchange.histories.get(address)),
    readTraderFillsPage: (address: string, { from, to }: { from: number; to?: number }) => {
      const rows = ((exchange.fills.get(address) ?? []) as TraderFill[])
        .filter((fill) => fill.at >= from && (to === undefined || fill.at <= to))
        .sort((a, b) => b.at - a.at)
        .slice(0, real.FILLS_PER_PAGE)
      return answer(`fills from ${from}`, {
        fills: rows,
        rows: rows.length,
        oldest: rows.at(-1)?.at ?? null,
      })
    },
    // Oldest first from the moment asked for, which is all Hyperliquid offers.
    readTwapPage: (address: string, since: number) =>
      answer(`twaps from ${since}`, () =>
        pageOf(
          ((exchange.twaps.get(address) ?? []) as TraderFill[])
            .filter((fill) => fill.at >= since)
            .sort((a, b) => a.at - b.at)
            .slice(0, real.FILLS_PER_PAGE)
        )
      ),
    readNewestTwaps: (address: string) =>
      answer(
        "newest twaps",
        pageOf(
          [...((exchange.twaps.get(address) ?? []) as TraderFill[])]
            .sort((a, b) => a.at - b.at)
            .slice(-real.FILLS_PER_PAGE)
        )
      ),
    readTraderKind: () => answer("kind", { kind: "wallet" }),
    readLinkedWallets: (address: string) =>
      answer("linked", exchange.linked.get(address) ?? []),
  }
})

vi.mock("@/server/trade/copy-trade/stock-markets", () => ({ stockMarkets: async () => new Set(["xyz:TSLA"]) }))

const address = (tail: string) => `0x${tail.padStart(40, "0")}`
const A = address("a")
const B = address("b")

function listed(who: string, change: Partial<ListedWallet> = {}): ListedWallet {
  return {
    address: who,
    name: null,
    accountValue: 20_000,
    dayPnl: 1,
    dayPercent: 1,
    monthPnl: 100,
    monthPercent: 5,
    monthVolume: 1_000,
    allPnl: 1_000,
    allPercent: 50,
    allVolume: 10_000,
    ...change,
  }
}

function history(days: number, change: Partial<TraderHistory> = {}): TraderHistory {
  return {
    line: [
      { at: now - days * DAY, value: 10_000, made: 0 },
      { at: now - HOUR, value: 11_000, made: 1_000 },
    ],
    monthVolume: 1_000,
    allVolume: 10_000,
    accountValue: 11_000,
    allPnl: 1_000,
    monthPnl: 100,
    firstDay: now - days * DAY,
    ...change,
  }
}

let made = 0
/** `count` finished longs of $100 a coin, two a day going back from yesterday, `won` of them up $10. */
function trades(count: number, won: number, marketId = "BTC", sizeOf: (at: number) => number = () => 10): TraderFill[] {
  return Array.from({ length: count }, (_, i) => {
    const at = now - (i / 2 + 1) * DAY
    const sz = sizeOf(i)
    const piece = (side: "buy" | "sell", when: number, closedPnl: number): TraderFill => {
      made += 1
      return {
        fillId: `f${made}`,
        orderId: `o${made}`,
        marketId,
        side,
        px: 100,
        sz,
        at: when,
        closedPnl,
        fee: 0,
        dir: "",
        liquidation: false,
        heldBefore: side === "buy" ? 0 : sz,
      }
    }
    return [piece("buy", at - HOUR, 0), piece("sell", at, i < won ? 10 : -5)]
  }).flat()
}

let client: PGlite
let db: TestDatabase

beforeEach(async () => {
  ;({ client, db } = await createTestDatabase())
  exchange.histories.clear()
  exchange.fills.clear()
  exchange.twaps.clear()
  exchange.linked.clear()
  exchange.asked = []
  exchange.fail = null
  exchange.meanwhile = null
})

afterEach(async () => {
  await client.close()
})

/** One read, in a minute whose allowance nothing has touched yet. */
async function readTrader(...args: Parameters<typeof readTraderNow>) {
  await db.update(tradeCopyTradeSettings).set({ spent: 0 })
  return await readTraderNow(...args)
}

const record = async (who: string) =>
  (await db.select().from(tradeTraderRecords).where(eq(tradeTraderRecords.address, who)))[0]
const settings = async () => (await db.select().from(tradeCopyTradeSettings))[0]

describe("the hourly file", () => {
  const file =
    (wallets: ListedWallet[], complete = true) =>
    async (save: (wallets: ListedWallet[]) => Promise<void>) => {
      if (wallets.length > 0) await save(wallets)
      return { read: wallets.length, skipped: 0, complete }
    }
  const later = now + HOUR

  it("reads it once an hour, whoever asks", async () => {
    const read = file([listed(A)])
    const both = await Promise.all([
      readListingsWhenDue(now, db, read),
      readListingsWhenDue(now, db, read),
    ])
    expect(both.filter(Boolean)).toHaveLength(1)
    expect(await readListingsWhenDue(now + HOUR - 1, db, read)).toBe(false)
    expect(await readListingsWhenDue(later + 1, db, read)).toBe(true)
  })

  it("marks a wallet the file dropped, and keeps its figures", async () => {
    await readListingsWhenDue(now, db, file([listed(A, { name: "one" }), listed(B)]))
    await readListingsWhenDue(later + 1, db, file([listed(B, { accountValue: 5 })]))
    const rows = await db.select().from(tradeTraderListings).orderBy(tradeTraderListings.address)
    expect(rows.map((row) => [row.name, row.accountValue, row.listed])).toEqual([
      ["one", 20_000, false],
      [null, 5, true],
    ])
  })

  it("keeps the last list when the file fails, shrinks or is cut short", async () => {
    await readListingsWhenDue(now, db, file([A, B, address("c")].map((who) => listed(who))))
    const readAt = (await settings()).fileReadAt
    const bad = [
      async () => Promise.reject(new Error("blocked")),
      file([]),
      file([listed(A)]),
      file([listed(A), listed(B), listed(address("c"))], false),
    ]
    for (const [tries, read] of bad.entries()) {
      expect(await readListingsWhenDue(later + (tries + 1) * 11 * 60_000, db, read)).toBe(true)
      const state = await settings()
      expect(state.fileReadAt).toEqual(readAt)
      expect(state.fileError).toBeTruthy()
      const still = await db.select().from(tradeTraderListings).where(eq(tradeTraderListings.listed, true))
      expect(still).toHaveLength(3)
    }
  })
})

describe("the allowance", () => {
  it("leaves room for a person after the background has had its share", async () => {
    expect(await takeAllowance(240, "background", now, db)).toBe(true)
    expect(await takeAllowance(1, "background", now, db)).toBe(false)
    expect(await takeAllowance(60, "person", now, db)).toBe(true)
    expect(await takeAllowance(1, "person", now, db)).toBe(false)
    expect(await takeAllowance(1, "background", now + 60_000, db)).toBe(true)
  })

  it("gives back what a page did not cost, in the same minute only", async () => {
    await takeAllowance(200, "background", now, db)
    await giveBackAllowance(150, now, db)
    expect(await takeAllowance(190, "background", now, db)).toBe(true)
    await giveBackAllowance(200, now + 60_000, db)
    expect(await takeAllowance(1, "background", now, db)).toBe(false)
  })

  it("stops everything after a refusal, and waits longer each time", async () => {
    await holdReads(now, db)
    expect(await takeAllowance(1, "person", now + 59_000, db)).toBe(false)
    expect(await takeAllowance(1, "person", now + 60_000, db)).toBe(true)
    await holdReads(now, db)
    expect((await settings()).holdUntil).toBe(now + 2 * 60_000)
    for (let i = 0; i < 20; i += 1) await holdReads(now, db)
    expect((await settings()).holdUntil).toBe(now + 16 * 60_000)
    await readsAreFine(db)
    await holdReads(now, db)
    expect((await settings()).holdUntil).toBe(now + 60_000)
  })
})

describe("reading a wallet", () => {
  it("leaves a young account after the one cheap question", async () => {
    exchange.histories.set(A, history(40))
    expect(await readTrader(A, { who: "background", keepTrades: false, now }, db)).toBe("young")
    expect(exchange.asked).toEqual(["history"])
    expect((await record(A)).readAt).toEqual(new Date(now))
  })

  it("works out the figures and asks what kind of wallet only for one worth showing", async () => {
    await db.insert(tradeTraderListings).values([listed(A), listed(B)])
    exchange.histories.set(A, history(400))
    exchange.fills.set(A, trades(120, 90))
    expect(await readTrader(A, { who: "background", keepTrades: false, now }, db)).toBe("read")
    expect(exchange.asked).toEqual(["history", "fills from 0", "twaps from 0", "kind"])
    const read = await record(A)
    expect(read.figures.all).toMatchObject({ trades: 120, won: 90 })
    expect(read).toMatchObject({ kind: "wallet", recordStart: null })
    expect(await db.select().from(tradeTraderTrades)).toHaveLength(0)

    exchange.asked = []
    exchange.histories.set(B, history(400))
    exchange.fills.set(B, trades(5, 5))
    await readTrader(B, { who: "background", keepTrades: false, now }, db)
    expect(exchange.asked).toEqual(["history", "fills from 0", "twaps from 0"])
  })

  it("asks only for what is new the next time", async () => {
    exchange.histories.set(A, history(400))
    exchange.fills.set(A, trades(100, 60))
    await readTrader(A, { who: "background", keepTrades: false, now }, db)
    const { readUpTo } = await record(A)
    const newer = trades(1, 1).map((fill) => ({ ...fill, at: fill.at + DAY }))
    exchange.fills.set(A, [...(exchange.fills.get(A) as TraderFill[]), ...newer])
    exchange.asked = []
    await readTrader(A, { who: "background", keepTrades: false, now: now + DAY }, db)
    expect(exchange.asked).toContain(`fills from ${readUpTo + 1}`)
    expect((await record(A)).figures.all).toMatchObject({ trades: 101, won: 61 })
  })

  it("keeps the trades and the days once somebody touches it, and counts none twice", async () => {
    exchange.histories.set(A, history(400))
    exchange.fills.set(A, trades(100, 60))
    await readTrader(A, { who: "background", keepTrades: false, now }, db)
    await readTrader(A, { who: "person", keepTrades: true, now: now + 1 }, db)
    await readTrader(A, { who: "person", keepTrades: true, now: now + 2 }, db)
    expect((await record(A)).figures.all).toMatchObject({ trades: 100, won: 60 })
    const rows = await db.select().from(tradeTraderTrades)
    expect(rows).toHaveLength(100)
    expect(rows[0].orders).toHaveLength(2)
    const days = await db.select().from(tradeTraderDays)
    expect(days.reduce((sum, day) => sum + day.trades, 0)).toBe(100)
  })

  it("writes down how far it has come after every page, and nothing once it ends", async () => {
    exchange.histories.set(A, history(400))
    exchange.fills.set(A, trades(100, 60))
    const seen: unknown[] = []
    exchange.meanwhile = async () => seen.push((await record(A)).progress)
    await readTrader(A, { who: "person", keepTrades: true, now }, db)
    const fills = exchange.fills.get(A) as TraderFill[]
    const come = { fills: fills.length, backTo: Math.min(...fills.map((fill) => fill.at)) }
    // Asked in this order: its history, its orders, its TWAPs, its linked wallets, its kind.
    expect(seen).toEqual([null, null, come, come, come])
    expect((await record(A)).progress).toBeNull()
  })

  it("stops reading back once ranking has what it needs", () => {
    const rules = { tradesNeeded: 100, smallestTradeUsd: 100 }
    const soFar = (days: number, rows: number, finished: number) => ({
      fills: trades(finished, finished),
      rows,
      oldest: now - days * DAY,
    })
    // 95 days covered, with the 100 trades and without them.
    expect(enoughToRank(soFar(95, 2_000, 100), rules, now)).toBe(true)
    expect(enoughToRank(soFar(95, 2_000, 99), rules, now)).toBe(false)
    // Only trades that count are trades: these held $1,000 each.
    expect(enoughToRank(soFar(95, 2_000, 100), { ...rules, smallestTradeUsd: 2_500 }, now)).toBe(true)
    expect(enoughToRank({ ...soFar(95, 500, 100) }, { ...rules, smallestTradeUsd: 2_500 }, now)).toBe(true)
    // Six trades in 2,000 orders never gets to 100 either.
    expect(enoughToRank(soFar(95, 2_000, 6), rules, now)).toBe(true)
    // Two days in 2,000 orders never gets to 30 days inside 10,000.
    expect(enoughToRank(soFar(2, 2_000, 100), rules, now)).toBe(true)
    expect(enoughToRank(soFar(5, 2_000, 100), rules, now)).toBe(false)
    // 30 days are covered and 90 are out of reach.
    expect(enoughToRank(soFar(31, 6_000, 100), rules, now)).toBe(true)
    expect(enoughToRank(soFar(40, 6_000, 100), rules, now)).toBe(false)
  })

  it("counts a wallet from further back once somebody opens it", async () => {
    // Two buys and sells a day for 1,300 days: more than one page.
    const all = trades(2_600, 2_600)
    exchange.histories.set(A, history(1_400))
    exchange.fills.set(A, all)
    // The pages cost more than a minute has, and waiting for the next one is not this test's.
    exchange.meanwhile = () => db.update(tradeCopyTradeSettings).set({ spent: 0 })
    await readTrader(A, { who: "background", keepTrades: false, now }, db)
    const first = await record(A)
    expect(first.recordStart).toBeGreaterThan(all.at(-1)?.at ?? 0)
    expect(first.figures.all?.trades).toBeLessThan(1_100)
    await readTrader(A, { who: "person", keepTrades: true, now: now + 1 }, db)
    expect(await record(A)).toMatchObject({ recordStart: null, figures: { all: { trades: 2_600 } } })
    // Read again from what is new, it stays counted.
    await readTrader(A, { who: "background", keepTrades: true, now: now + DAY }, db)
    expect(await record(A)).toMatchObject({ recordStart: null, figures: { all: { trades: 2_600 } } })
  }, 20_000)

  it("counts what a TWAP bought with what an ordinary order sold", async () => {
    // Bought by TWAPs and sold by ordinary orders, so neither list has a whole trade.
    const all = trades(120, 90)
    exchange.histories.set(A, history(400))
    exchange.fills.set(A, all.filter((fill) => fill.side === "sell"))
    exchange.twaps.set(A, all.filter((fill) => fill.side === "buy"))
    await readTrader(A, { who: "background", keepTrades: false, now }, db)
    const { figures, readUpTo } = await record(A)
    expect(figures.all).toMatchObject({ trades: 120, won: 90 })
    exchange.asked = []
    await readTrader(A, { who: "background", keepTrades: false, now: now + DAY }, db)
    expect(exchange.asked).toContain(`twaps from ${readUpTo + 1}`)
    expect((await record(A)).figures.all).toMatchObject({ trades: 120, won: 90 })
  })

  it("reads later what lands between asking the two lists", async () => {
    const [buy, sell] = trades(1, 1)
    exchange.histories.set(A, history(400))
    exchange.fills.set(A, trades(100, 60))
    // Bought and sold by ordinary orders once those were asked, then a TWAP piece.
    exchange.meanwhile = async () => {
      if (!exchange.asked.at(-1)?.startsWith("twaps")) return
      exchange.meanwhile = null
      exchange.fills.set(A, [
        ...(exchange.fills.get(A) as TraderFill[]),
        { ...buy, at: now + 1_000 },
        { ...sell, at: now + 2_000 },
      ])
      exchange.twaps.set(A, [{ ...buy, fillId: "twap", marketId: "ETH", at: now + 3_000 }])
    }
    await readTrader(A, { who: "background", keepTrades: false, now }, db)
    await readTrader(A, { who: "background", keepTrades: false, now: now + DAY }, db)
    expect((await record(A)).figures.all).toMatchObject({ trades: 101, won: 61 })
  })

  it("starts the record where both lists do when there are too many TWAP pieces", async () => {
    const orders = trades(300, 300)
    // Eight pages from the start and eight from 100 days back both run out.
    const pieces = Array.from({ length: 36_000 }, (_, i) => ({
      ...orders[0],
      marketId: "ETH",
      fillId: `t${i}`,
      sz: 0.001,
      heldBefore: 1 + i * 0.001,
      at: now - 99 * DAY + i * 3 * 60_000,
    })).filter((fill) => fill.at < now)
    exchange.histories.set(A, history(400))
    exchange.fills.set(A, orders)
    exchange.twaps.set(A, pieces)
    exchange.meanwhile = () => db.update(tradeCopyTradeSettings).set({ spent: 0 })
    await readTrader(A, { who: "background", keepTrades: false, now }, db)
    expect(exchange.asked).toContain("newest twaps")
    const read = await record(A)
    expect(read.recordStart).toBe(pieces.at(-2_000)?.at)
    expect(read.figures.all?.trades).toBe(
      orders.filter((fill) => fill.side === "buy" && fill.at >= (read.recordStart ?? 0)).length
    )
  }, 20_000)

  it("counts linked wallets together when the file does", async () => {
    await db.insert(tradeTraderListings).values(listed(A, { monthVolume: 50_000 }))
    exchange.histories.set(A, history(400))
    exchange.histories.set(B, history(100))
    exchange.fills.set(A, trades(60, 30))
    exchange.fills.set(B, trades(60, 60, "ETH"))
    exchange.linked.set(A, [B])
    // Two wallets' questions come to more than one minute has.
    exchange.meanwhile = () => db.update(tradeCopyTradeSettings).set({ spent: 0 })
    await readTrader(A, { who: "background", keepTrades: false, now }, db)
    expect((await record(A)).figures.all).toMatchObject({ trades: 120, won: 90, coinCount: 2 })
    expect(await record(B)).toMatchObject({ masterAddress: A, kind: "linked" })
    // Worked out again tomorrow, from both.
    await moveFiguresToToday(now + DAY, db)
    expect((await record(A)).figures.all?.trades).toBe(120)
  })

  it("does not read one wallet twice at once", async () => {
    exchange.histories.set(A, history(40))
    const both = await Promise.all([
      readTrader(A, { who: "background", keepTrades: false, now }, db),
      readTrader(A, { who: "person", keepTrades: false, now }, db),
    ])
    expect(both.sort()).toEqual(["busy", "young"])
  })

  it("does not read a wallet twice at once after a failure either", async () => {
    exchange.histories.set(A, history(40))
    await db.insert(tradeTraderRecords).values({ address: A, triedAt: new Date(now - HOUR), readError: "bad", failures: 1 })
    const both = await Promise.all([
      readTrader(A, { who: "background", keepTrades: false, now }, db),
      readTrader(A, { who: "person", keepTrades: false, now }, db),
    ])
    expect(both.sort()).toEqual(["busy", "young"])
  })

  it("blames the wait, not the wallet, when Hyperliquid refuses", async () => {
    exchange.fail = new Error("429 Too Many Requests")
    expect(await readTrader(A, { who: "background", keepTrades: false }, db)).toBe("no-room")
    expect(await record(A)).toMatchObject({ failures: 0, triedAt: null, readError: null })
    expect((await settings()).holdUntil).toBeGreaterThan(Date.now())
  })

  it("writes down a real failure", async () => {
    exchange.fail = new Error("bad answer")
    expect(await readTrader(A, { who: "background", keepTrades: false }, db)).toBe("failed")
    expect(await record(A)).toMatchObject({ failures: 1, readError: "bad answer" })
  })
})

describe("the smallest trade that counts", () => {
  const all = async (who = A) => (await record(who)).figures.all
  const daysKept = () => db.select().from(tradeTraderDays).orderBy(tradeTraderDays.day)
  /** As a wallet was saved before sizes were kept. */
  async function saveAsBefore(who = A) {
    const { days } = await record(who)
    await db
      .update(tradeTraderRecords)
      .set({ days: days.map(({ small: _, ...day }) => day), sizesCounted: false, figuresSmallestUsd: null })
      .where(eq(tradeTraderRecords.address, who))
  }
  const next = (at = now, rules = DEFAULT_TRADER_RULES) => nextToRead(rules, at, db, null)

  beforeEach(() => {
    exchange.histories.set(A, history(1_400))
    // 100 trades of $1,000, and four of $15 that each lost $5.
    exchange.fills.set(A, [...trades(100, 60), ...trades(4, 0, "ETH", () => 0.15)])
  })

  it("leaves a $15 trade out of the win rate and in the money, and another setting asks nothing", async () => {
    await readTrader(A, { who: "person", keepTrades: true, now }, db)
    expect(await all()).toMatchObject({ trades: 100, won: 60, everyTrade: 104, pnl: 380 })
    expect((await daysKept()).reduce((sum, day) => sum + day.trades, 0)).toBe(104)
    exchange.asked = []
    await saveTraderRules({ smallestTradeUsd: 0 }, db)
    await moveFiguresToToday(now, db)
    expect(await all()).toMatchObject({ trades: 104, won: 60, pnl: 380 })
    await saveTraderRules({ smallestTradeUsd: 2_500 }, db)
    await moveFiguresToToday(now, db)
    expect(await all()).toMatchObject({ trades: 0, won: 0, everyTrade: 104, pnl: 380 })
    expect(exchange.asked).toEqual([])
  })

  it("reads a wallet in the table once more, and changes no day kept for good", async () => {
    await db.insert(tradeTraderListings).values(listed(A))
    await readTrader(A, { who: "background", keepTrades: false, now }, db)
    await db.update(tradeTraderRecords).set({ ranked: true })
    await readTrader(A, { who: "background", keepTrades: false, now }, db)
    await saveAsBefore()
    await moveFiguresToToday(now, db)
    // Its old figures stand until then.
    expect(await all()).toMatchObject({ trades: 104, everyTrade: 104 })
    const kept = await daysKept()
    expect(kept.length).toBeGreaterThan(0)

    expect(await next()).toEqual({ address: A, keepTrades: false })
    exchange.asked = []
    await readTrader(A, { who: "background", keepTrades: false, now }, db)
    expect(exchange.asked).toContain("fills from 0")
    expect(await all()).toMatchObject({ trades: 100, everyTrade: 104, pnl: 380 })
    expect(await daysKept()).toEqual(kept)
    expect(await next()).toBeNull()
  })

  it("sizes a touched wallet from the trades kept, without reading them again", async () => {
    await readTrader(A, { who: "person", keepTrades: true, now }, db)
    await saveAsBefore()
    const kept = await daysKept()
    exchange.asked = []
    await readTrader(A, { who: "background", keepTrades: true, now }, db)
    expect(exchange.asked).not.toContain("fills from 0")
    expect(await all()).toMatchObject({ trades: 100, won: 60, everyTrade: 104, pnl: 380 })
    expect(await daysKept()).toEqual(kept)
  })

  it("reads further back for trades that count, and adds only the days before", async () => {
    // Two a day for 1,300 days, one in twelve of $1,000 and the rest of $15.
    const many = trades(2_600, 2_600, "BTC", (i) => (i % 12 === 0 ? 10 : 0.15))
    exchange.fills.set(A, many)
    exchange.meanwhile = () => db.update(tradeCopyTradeSettings).set({ spent: 0 })
    await saveTraderRules({ smallestTradeUsd: 0 }, db)
    await readTrader(A, { who: "background", keepTrades: false, now }, db)
    const before = await record(A)
    await saveTraderRules({ smallestTradeUsd: 100 }, db)
    await saveAsBefore()
    await readTrader(A, { who: "background", keepTrades: false, now }, db)
    const after = await record(A)
    expect(after.recordStart).toBeLessThan(before.recordStart ?? 0)
    expect(after.figures.all?.trades).toBeGreaterThanOrEqual(100)
    expect(after.days.filter((day) => day.day !== "older").map((day) => [day.day, day.trades, day.pnl])).toEqual(
      before.days.filter((day) => day.day !== "older").map((day) => [day.day, day.trades, day.pnl])
    )
    // Each trade once: at most the one over the old start is missing.
    const since = many.filter((fill) => fill.side === "buy" && fill.at >= (after.recordStart ?? 0)).length
    expect(since - (after.figures.all?.everyTrade ?? 0)).toBeGreaterThanOrEqual(0)
    expect(since - (after.figures.all?.everyTrade ?? 0)).toBeLessThanOrEqual(2)
  }, 20_000)

  it("does not ask for ever about one that is too young by now", async () => {
    await db.insert(tradeTraderListings).values(listed(A))
    await readTrader(A, { who: "background", keepTrades: false, now }, db)
    await saveAsBefore()
    await db.update(tradeTraderRecords).set({ ranked: true })
    expect(await next(now, { ...DEFAULT_TRADER_RULES, daysOldNeeded: 2_000 })).toBeNull()
    expect(await next()).toEqual({ address: A, keepTrades: false })
  })
})

describe("who is read next", () => {
  const rules = DEFAULT_TRADER_RULES
  const next = (at = now, limit: number | null = null) => nextToRead(rules, at, db, limit)

  it("takes a touched wallet first, then new ones that pass the first cut", async () => {
    const user = await insertUser(db)
    await db.insert(tradeTraderListings).values([
      listed(A),
      listed(address("small"), { accountValue: 9_999 }),
      listed(address("lost"), { allPnl: -1 }),
      listed(address("idle"), { monthVolume: 0 }),
    ])
    expect(await next()).toEqual({ address: A, keepTrades: false })
    expect(await next(now, 0)).toBeNull()
    await db.insert(tradeTraderMarks).values({ userId: user.id, address: B, openedAt: new Date(now) })
    expect(await next()).toEqual({ address: B, keepTrades: true })
    // The Mac's limit is on new wallets, never on one somebody opened.
    expect(await next(now, 0)).toEqual({ address: B, keepTrades: true })
  })

  it("reads a wallet again only when the file shows it traded, and once a day", async () => {
    await db.insert(tradeTraderListings).values(listed(A))
    exchange.histories.set(A, history(400))
    exchange.fills.set(A, trades(5, 5))
    await readTrader(A, { who: "background", keepTrades: false, now }, db)
    expect(await next(now + 2 * DAY)).toBeNull()
    await db.update(tradeTraderListings).set({ allVolume: 10_001 })
    expect(await next(now + DAY - 1)).toBeNull()
    expect(await next(now + DAY + 1)).toEqual({ address: A, keepTrades: false })
  })

  it("reads the wallets in the table every night, traded or not", async () => {
    await db.insert(tradeTraderListings).values(listed(A))
    exchange.histories.set(A, history(400))
    exchange.fills.set(A, trades(120, 90))
    await readTrader(A, { who: "background", keepTrades: false, now }, db)
    await markRanked(now, db)
    expect((await record(A)).ranked).toBe(true)
    // 11pm in Toronto, then past midnight.
    expect(await next(Date.parse("2027-01-01T04:00:00Z"))).toBeNull()
    expect(await next(Date.parse("2027-01-01T05:01:00Z"))).toEqual({ address: A, keepTrades: false })
  })

  it("puts a wallet in the table on the day it is first read", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now })
    try {
      await db.update(tradeCopyTradeSettings).set({ fileReadAt: new Date(now) })
      await db.insert(tradeTraderListings).values(listed(A))
      exchange.histories.set(A, history(400))
      exchange.fills.set(A, trades(120, 90))
      await onePass(db)
      expect((await record(A)).ranked).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it("passes over a wallet somebody else is reading", async () => {
    const user = await insertUser(db)
    await db.insert(tradeTraderListings).values(listed(A))
    await db.insert(tradeTraderMarks).values({ userId: user.id, address: B, openedAt: new Date(now) })
    exchange.histories.set(B, history(400))
    let picked: unknown
    exchange.meanwhile = async () => {
      exchange.meanwhile = null
      picked = await next()
    }
    await readTrader(B, { who: "person", keepTrades: true, now }, db)
    expect(picked).toEqual({ address: A, keepTrades: false })
    // A read that died with its server is started again after 20 minutes.
    await db.update(tradeTraderRecords).set({ readAt: null, triedAt: new Date(now) })
    expect(await next(now + 19 * 60_000)).toEqual({ address: A, keepTrades: false })
    expect(await next(now + 21 * 60_000)).toEqual({ address: B, keepTrades: true })
  })

  it("lets a wallet that keeps failing wait", async () => {
    await db.insert(tradeTraderListings).values(listed(A))
    await db.insert(tradeTraderRecords).values({
      address: A,
      triedAt: new Date(now),
      readError: "bad",
      failures: 2,
    })
    expect(await next(now + 19 * 60_000)).toBeNull()
    expect(await next(now + 21 * 60_000)).toEqual({ address: A, keepTrades: false })
  })

  it("stops at 50 on a Mac and nowhere on the server", () => {
    expect(traderReadLimit({ NODE_ENV: "development" })).toBe(50)
    expect(traderReadLimit({ NODE_ENV: "production" })).toBeNull()
    expect(traderReadLimit({ NODE_ENV: "development", TRADE_TRADER_READ_LIMIT: "5" })).toBe(5)
  })
})
