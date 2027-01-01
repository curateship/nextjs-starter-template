import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { TRADER_VIEWS_SCREEN } from "@/lib/copy-trade/scans"
import { TRADER_ERRORS, type TraderFigures } from "@/lib/copy-trade/trader"
import { traderNotesPage } from "@/lib/copy-trade/trader-notes"
import { saveSavedView } from "@/server/saved-views"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"
import { loadDownloads } from "@/server/trade/copy-trade/downloads"
import { countRanked, loadBestToday, loadTraderList } from "@/server/trade/copy-trade/list"
import {
  createTraderFolder,
  deleteTraderFolder,
  fileTraders,
  followTraders,
  hideTraders,
  markTraders,
  traderAddress,
} from "@/server/trade/copy-trade/marks"
import { markRanked } from "@/server/trade/copy-trade/reader"
import { loadTraderScans, openTraderScan } from "@/server/trade/copy-trade/scans"
import { saveTraderRules } from "@/server/trade/copy-trade/settings"
import { loadTradeOfMove, loadTrader, loadTraderTrade, loadTraderTrades, openTrader } from "@/server/trade/copy-trade/trader-page"
import { traderViewsScreen } from "@/server/trade/copy-trade/view-screen"
import {
  tradeCopies,
  tradeTraderDays,
  tradeTraderListings,
  tradeTraderRecords,
  tradeTraderTrades,
  tradeWallets,
} from "@/server/trade/schema"

const reader = vi.hoisted(() => ({ reads: [] as string[], answer: "read" as string }))
vi.mock("@/server/trade/copy-trade/read-trader", async (original) => ({
  ...(await original<object>()),
  readTrader: async (address: string) => {
    reader.reads.push(address)
    return reader.answer
  },
}))

const DAY = 86_400_000
const now = Date.now()
const address = (tail: string) => `0x${tail.padStart(40, "0")}`
const [A, B, C, D] = ["a", "b", "c", "d"].map(address)

let client: PGlite
let db: TestDatabase
let me: string

beforeEach(async () => {
  ;({ client, db } = await createTestDatabase())
  me = (await insertUser(db, { role: "admin" })).id
  reader.reads = []
  reader.answer = "read"
})
afterEach(async () => {
  await client.close()
})

const figures = (won: number, trades: number, change: Partial<TraderFigures> = {}): TraderFigures => ({
  trades,
  won,
  everyTrade: trades,
  pnl: 500,
  fees: 10,
  averageUsd: 1_000,
  averageWin: 20,
  averageLoss: 20,
  long: trades,
  addedWhileLosing: 0,
  bestTrade: 50,
  worstTrade: -20,
  typicalMinutes: 120,
  coinCount: 1,
  topCoins: [],
  bestCoin: null,
  stockTrades: 0,
  made: 12,
  worstStretch: 4,
  ...change,
})

/** A wallet that is ranked unless something is changed. */
async function trader(
  who: string,
  won: number,
  trades: number,
  change: {
    listing?: Partial<typeof tradeTraderListings.$inferInsert>
    record?: Partial<typeof tradeTraderRecords.$inferInsert>
    figures?: Partial<TraderFigures>
  } = {}
) {
  await db.insert(tradeTraderListings).values({
    address: who,
    accountValue: 50_000,
    dayPnl: 1,
    dayPercent: 1,
    monthPnl: 1,
    monthPercent: 3,
    monthVolume: 1,
    allPnl: 1,
    allPercent: 80,
    allVolume: 1,
    ...change.listing,
  })
  const one = figures(won, trades, change.figures)
  await db.insert(tradeTraderRecords).values({
    address: who,
    kind: "wallet",
    readAt: new Date(now),
    readUpTo: now,
    firstDay: now - 400 * DAY,
    figures: { "30": one, "90": one, all: one },
    ...change.record,
  })
}

const names = (list: { rows: { address: string }[] }) => list.rows.map((row) => row.address)

describe("the Traders table", () => {
  it("puts the best Rating first, and new weights reorder it", async () => {
    await trader(A, 700, 1_000, { record: { firstDay: now - 365 * DAY } })
    await trader(B, 100, 100, { record: { firstDay: now - 365 * DAY }, figures: { averageLoss: null } })
    const order = async () => (await loadTraderList(me, {}, db, now)).rows.map((row) => [row.address, row.rating])
    expect(await order()).toEqual([[A, 73], [B, 58]])
    await saveTraderRules({ ratingWinRate: 100, ratingTrades: 0, ratingWinLoss: 0, ratingAge: 0 }, db)
    expect(await order()).toEqual([[B, 100], [A, 70]])
    await markRanked(now, db)
    await expect(saveTraderRules({ ratingWinRate: 90 }, db)).rejects.toThrow("add up to 90")
  })

  it("lists by Rating when the win rates differ, and says why one is out", async () => {
    await trader(A, 60, 120)
    await trader(B, 90, 120)
    await trader(C, 100, 200)
    // Won 91 of 100 and lost money, so it is not ranked.
    await trader(D, 182, 200, { figures: { pnl: -5 } })
    const list = await loadTraderList(me, {}, db, now)
    expect(names(list)).toEqual([B, C, A])
    expect(list.rows[1]).toMatchObject({ won: 100, trades: 200, ageDays: 400, made: 12, whyNot: null })
    const others = await loadTraderList(me, { list: "all" }, db, now)
    expect(others.rows.map((row) => row.whyNot)).toEqual([
      "Won 91 of 100 trades and lost money overall.",
      null,
      null,
      null,
    ])
    expect(others.counts).toEqual({ winners: 3, all: 4, favorites: 0 })
  })

  it("leaves out a trader whose whole account is down in the period shown", async () => {
    await trader(A, 60, 120)
    await trader(B, 105, 120, { figures: { made: -32 } })
    await trader(C, 100, 120, { listing: { monthPercent: -2 } })
    expect(names(await loadTraderList(me, {}, db, now))).toEqual([C, A])
    expect(names(await loadTraderList(me, { period: "30" }, db, now))).toEqual([B, A])
    await markRanked(now, db)
    expect(await countRanked(db)).toBe(2)
  })

  it("shows Hyperliquid's own percent for 30 days and All, and Trade's for 90", async () => {
    await trader(A, 60, 120)
    const made = async (period?: "30" | "all") => (await loadTraderList(me, { period }, db, now)).rows[0].made
    expect([await made("30"), await made(), await made("all")]).toEqual([3, 12, 80])
  })

  it("shows as many as the rule says, and how many match", async () => {
    await saveTraderRules({ tableShows: 10 }, db)
    for (let i = 0; i < 12; i += 1) await trader(address(`e${i}`), 60 + 2 * i, 120)
    const list = await loadTraderList(me, {}, db, now)
    expect([list.rows.length, list.matches, list.counts.winners]).toEqual([10, 12, 10])
    // A heading orders the ten best and never swaps one in.
    const byTrades = await loadTraderList(me, {}, db, now, { sort: "win", dir: "asc" })
    expect(byTrades.rows.map((row) => row.won)).toEqual([64, 66, 68, 70, 72, 74, 76, 78, 80, 82])
  })

  it("turns All into pages, in the order picked, and never past the last one", async () => {
    await saveTraderRules({ tableShows: 10 }, db)
    for (let i = 0; i < 12; i += 1) await trader(address(`e${i}`), 60 + 2 * i, 120)
    const page = (at: number) => loadTraderList(me, { list: "all" }, db, now, { dir: "asc", page: at })
    expect((await page(1)).rows.map((row) => row.won)).toEqual([60, 62, 64, 66, 68, 70, 72, 74, 76, 78])
    const last = await page(2)
    expect([last.rows.map((row) => row.won), last.page, last.counts.all]).toEqual([[80, 82], 2, 12])
    expect((await page(9)).page).toBe(2)
  })

  it("keeps folders and follows to the admin who made them, and hiding for everyone", async () => {
    const other = (await insertUser(db, { role: "admin" })).id
    await trader(A, 60, 120)
    await trader(B, 70, 120)
    const { id, folders } = await createTraderFolder(me, " Swing  ", [A], db)
    expect(folders).toEqual([{ id, name: "Swing", traders: 1 }])
    await followTraders(me, [B], true, db)
    expect(names(await loadTraderList(me, { folder: id }, db, now))).toEqual([A])
    expect(names(await loadTraderList(me, { list: "favorites" }, db, now))).toEqual([B])
    expect(names(await loadTraderList(other, { list: "favorites" }, db, now))).toEqual([])
    await expect(fileTraders(other, [A], id, db)).rejects.toThrow(TRADER_ERRORS.noFolder)
    await expect(createTraderFolder(me, "swing", [], db)).rejects.toThrow(TRADER_ERRORS.folderNameTaken)

    await markRanked(now, db)
    expect(await countRanked(db)).toBe(2)
    await hideTraders(me, [A], true, db)
    expect(names(await loadTraderList(other, {}, db, now))).toEqual([B])
    expect(names(await loadTraderList(other, { show: "hidden" }, db, now))).toEqual([A])
    expect([await countRanked(db), (await loadBestToday(5, db)).length]).toEqual([1, 1])
    await hideTraders(other, [A], false, db)
    // The folder goes and its trader stays.
    await deleteTraderFolder(me, id, db)
    expect(names(await loadTraderList(me, {}, db, now))).toEqual([B, A])
  })

  it("shows an added wallet that was never read, and says why it is not ranked", async () => {
    await markTraders(me, [C], { addedAt: new Date() }, db)
    const list = await loadTraderList(me, { show: "added" }, db, now)
    expect(list.rows).toMatchObject([{ address: C, whyNot: "Trade has not read this wallet yet." }])
    expect(names(await loadTraderList(me, {}, db, now))).toEqual([])
  })

  it("says whether each trader's trades are here, on their way or not kept", async () => {
    const at = now - 60_000
    await trader(A, 60, 120, { record: { keepsTrades: true } })
    await trader(B, 60, 120)
    await trader(C, 60, 120, { record: { readAt: new Date(now - DAY), triedAt: new Date(at), progress: { fills: 4_000, backTo: 5 } } })
    await trader(D, 60, 120, { record: { triedAt: new Date(at), readError: "HTTP 500" } })
    const E = address("e")
    await markTraders(me, [E], { addedAt: new Date() }, db)
    const shown = async () =>
      Object.fromEntries((await loadTraderList(me, { list: "all" }, db, now)).rows.map((row) => [row.address, row.download]))
    expect(await shown()).toEqual({
      [A]: { state: "downloaded", at: now },
      [B]: { state: "totals", at: now },
      [C]: { state: "downloading", fills: 4_000, backTo: 5 },
      [D]: { state: "failed", why: "HTTP 500" },
      [E]: { state: "waiting" },
    })
    // Somebody opened it, so its trades are read next.
    await markTraders(me, [B], { openedAt: new Date() }, db)
    expect((await shown())[B]).toEqual({ state: "waiting" })
    // The table asks about the ones on their way, and hears of every read going on.
    expect(await loadDownloads([B, E], db, now)).toEqual({
      [B]: { state: "waiting" },
      [C]: { state: "downloading", fills: 4_000, backTo: 5 },
    })
  })

  it("finds a wallet Trade never read by the name in Hyperliquid's file", async () => {
    await trader(A, 60, 120)
    await db.insert(tradeTraderListings).values({
      address: B, name: "50%_off", accountValue: 1, dayPnl: 0, dayPercent: 0, monthPnl: 0,
      monthPercent: 0, monthVolume: 0, allPnl: 0, allPercent: 0, allVolume: 0,
    })
    expect(names(await loadTraderList(me, { q: "0%_O" }, db, now))).toEqual([B])
    expect(names(await loadTraderList(me, { q: "0x_" }, db, now))).toEqual([])
  })

  it("marks the traders you copy, and Filter, Copying lists those alone", async () => {
    await trader(A, 60, 120)
    await trader(B, 70, 120)
    const copy = (id: string, traderAddress: string, status: "active" | "paused" | "stopped", copierUserId = me) => ({
      id, copierUserId, copierWalletId: "w", traderAddress, protocol: "hyperliquid" as const,
      dollarsPerTrade: 200, maxOpenUsd: 1_000, maxLeverage: 5, priceAllowance: 0.01, status,
    })
    const other = (await insertUser(db, { role: "admin" })).id
    await db.insert(tradeWallets).values(
      [me, other].map((userId) => ({
        userId, id: "w", label: "W", kind: "paper" as const, protocol: "hyperliquid" as const, network: "mainnet" as const, startingBalance: 1,
      }))
    )
    // C was never read, and a stopped copy and somebody else's are none of yours.
    await db
      .insert(tradeCopies)
      .values([copy("1", A, "active"), copy("2", C, "paused"), copy("3", B, "stopped"), copy("4", B, "active", other)])
    const copying = await loadTraderList(me, { show: "copying" }, db, now)
    expect(copying.rows.map((row) => [row.address, row.running.length, row.whyNot])).toEqual([
      [A, 1, null],
      [C, 1, "Trade has not read this wallet yet."],
    ])
    await db.update(tradeCopies).set({ status: "stopped" })
    expect(names(await loadTraderList(me, { show: "copying" }, db, now))).toEqual([])
  })

  it("leaves a linked wallet out unless somebody marked it", async () => {
    await trader(A, 60, 120)
    await trader(B, 90, 120, { record: { masterAddress: A, kind: "linked" } })
    expect(names(await loadTraderList(me, {}, db, now))).toEqual([A])
    await followTraders(me, [B], true, db)
    const [row] = (await loadTraderList(me, { list: "favorites" }, db, now)).rows
    expect(row.whyNot).toMatch(/^Counted together with 0x0000…000a/)
  })
})

describe("trader scans", () => {
  const scan = (filters: Record<string, string | number>) =>
    saveSavedView(me, { screen: TRADER_VIEWS_SCREEN, name: "Good", filters }, db, {
      "copy-traders": traderViewsScreen,
    })

  it("counts who passed since it was last opened", async () => {
    await trader(A, 80, 120)
    await trader(B, 30, 120)
    const view = await scan({ win: 60, nonsense: "x" })
    expect(view.filters).toEqual({ win: 60 })
    expect(await loadTraderScans(me, db)).toMatchObject([{ passing: 1, fresh: 1 }])
    expect(await openTraderScan(me, view.id, db)).toEqual({ fresh: [A] })
    expect(await loadTraderScans(me, db)).toMatchObject([{ passing: 1, fresh: 0 }])
    await trader(C, 100, 120)
    expect(await loadTraderScans(me, db)).toMatchObject([{ passing: 2, fresh: 1 }])
    expect(await openTraderScan(me, view.id, db)).toEqual({ fresh: [C] })
  })

  it("belongs to one admin, and a member can't make one", async () => {
    const view = await scan({ win: 60 })
    const member = (await insertUser(db)).id
    expect(await openTraderScan(member, view.id, db)).toEqual({ fresh: [] })
    await expect(
      saveSavedView(member, { screen: TRADER_VIEWS_SCREEN, name: "x", filters: { win: 60 } }, db, {
        "copy-traders": traderViewsScreen,
      })
    ).rejects.toThrow("FORBIDDEN")
  })
})

describe("one trader", () => {
  it("reads an address however it was typed, and refuses the rest", () => {
    expect(traderAddress(` 0x${"A".repeat(40)} `)).toBe(`0x${"a".repeat(40)}`)
    expect(() => traderAddress("0x12")).toThrow("That is not a wallet address.")
  })

  it("joins the figures, the marks and the days kept for good", async () => {
    await trader(A, 60, 120, { listing: { name: "ann" } })
    await markTraders(me, [A], { notes: "mine" }, db)
    await db.insert(tradeTraderDays).values({ address: A, day: "2026-01-02", pnl: 5, percent: 1, trades: 2, won: 1 })
    const detail = await loadTrader(me, A, db, now)
    expect(detail).toMatchObject({
      name: "ann", notes: "mine", accountValue: 50_000, hasTrades: false, reading: false,
      whyNot: { "30": null, "90": null, all: null },
      days: [{ day: "2026-01-02", pnl: 5 }],
    })
    expect(detail.figures["30"]?.made).toBe(3)
    expect(detail.styles).toEqual(["hours", "long", "one-coin"])
  })

  it("gives the notes back as they were typed", async () => {
    await trader(A, 60, 120)
    const typed = JSON.stringify({
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Plan" }] },
        { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", marks: [{ type: "bold" }], text: "Good on SOL" }] }] }] },
      ],
    })
    await markTraders(me, [A], { notes: traderNotesPage(typed) }, db)
    const back = JSON.parse(traderNotesPage((await loadTrader(me, A, db, now)).notes))
    expect(back).toMatchObject(JSON.parse(typed))
  })

  it("answers for a wallet nobody has read", async () => {
    expect(await loadTrader(me, B, db, now)).toMatchObject({ readAt: null, figures: {}, days: [] })
  })

  it("lists its own and its linked wallets' trades, and opens one", async () => {
    await trader(A, 60, 120, { record: { linked: [B] } })
    const trade = (who: string, id: string, closedAt: number, pnl: number) => ({
      address: who, id, marketId: "BTC", direction: "long" as const, openedAt: closedAt - 1_000, closedAt,
      entryPx: 1, exitPx: 1, usd: 100, pnl, fees: 0, buys: 1, sells: 1,
      orders: [{ orderId: "1", side: "buy" as const, px: 1, sz: 1, at: closedAt }],
    })
    await db.insert(tradeTraderTrades).values([trade(A, "1", 100, 5), trade(B, "2", 200, -5), trade(A, "3", 200, 9)])
    const ids = async (sort: "closed" | "made", dir: "asc" | "desc") =>
      (await loadTraderTrades(A, { sort, dir, page: 1, pageSize: 50 }, db)).trades.map((one) => one.id)
    expect(await ids("closed", "desc")).toEqual(["2", "3", "1"])
    expect(await ids("made", "asc")).toEqual(["2", "1", "3"])
    const page = (asked: number) => loadTraderTrades(A, { sort: "closed", dir: "desc", page: asked, pageSize: 2 }, db)
    expect(await page(1)).toMatchObject({ trades: [{ id: "2" }, { id: "3" }], total: 3, page: 1 })
    expect(await page(2)).toMatchObject({ trades: [{ id: "1" }], page: 2 })
    // A page past the last one answers the last.
    expect(await page(9)).toMatchObject({ trades: [{ id: "1" }], page: 2 })
    expect(await loadTraderTrade(A, "2", db)).toMatchObject({ id: "2", orders: [{ px: 1 }] })
    expect(await loadTraderTrade(B, "3", db)).toBeNull()
  })

  it("goes back past 100 days from the trades kept, and lists the same ones a day counts", async () => {
    await trader(A, 60, 120, { record: { linked: [B], keepsTrades: true } })
    // 1 November 2026 has 25 hours in Toronto, and 2024 is long before the 100 days kept apart.
    const at = { longAgo: "2024-02-23T17:00:00Z", first: "2024-11-03T04:00:00Z", last: "2024-11-04T04:59:59Z", next: "2024-11-04T05:00:00Z" }
    const trade = (who: string, id: string, closed: string, pnl: number) => ({
      address: who, id, marketId: "BTC", direction: "long" as const, openedAt: 1, closedAt: Date.parse(closed),
      entryPx: 1, exitPx: 1, usd: 100, pnl, fees: 0, buys: 1, sells: 1,
    })
    await db.insert(tradeTraderTrades).values([
      trade(A, "1", at.longAgo, 5), trade(A, "2", at.first, 7), trade(B, "3", at.last, -3), trade(A, "4", at.next, 1),
    ])
    // A day saved for good wins over the trades kept of it.
    await db.insert(tradeTraderDays).values({ address: A, day: "2024-11-04", pnl: 9, percent: 1, trades: 6, won: 6 })
    const { days } = await loadTrader(me, A, db, now)
    expect(days.map(({ day, pnl, trades, won }) => [day, pnl, trades, won])).toEqual([
      ["2024-02-23", 5, 1, 1],
      ["2024-11-03", 4, 2, 1],
      ["2024-11-04", 9, 6, 6],
    ])
    const listed = await loadTraderTrades(A, { sort: "closed", dir: "asc", page: 1, pageSize: 50, day: "2024-11-03" }, db)
    expect(listed).toMatchObject({ trades: [{ id: "2" }, { id: "3" }], total: 2 })
  })

  it("finds the trade a line of Latest trades was part of, finished or still held", async () => {
    const at = 1_000_000_000
    const order = { orderId: "1", side: "buy" as const, px: 2, sz: 3, at }
    await trader(A, 60, 120, {
      record: {
        openTrades: {
          SOL: {
            held: 3,
            trade: {
              openFillId: "9", direction: "long", openedAt: at, cost: 6, mostUsd: 6, openSz: 3, openCost: 6, closeSz: 0,
              closeCost: 0, pnl: 0, fees: 0, buys: 1, sells: 0, addedWhileLosing: false, lastOrderId: "1",
              liquidated: false, orders: [order],
            },
          },
        },
      },
    })
    await db.insert(tradeTraderTrades).values({
      address: A, id: "1", marketId: "BTC", direction: "long", openedAt: at, closedAt: at * 2,
      entryPx: 1, exitPx: 1, usd: 100, pnl: 5, fees: 0, buys: 1, sells: 1, orders: [order],
    })
    const move = (over: object) =>
      loadTradeOfMove({ address: A, marketId: "BTC", at: at * 2, kind: "closed", direction: "long", ...over }, db)
    expect(await move({})).toMatchObject({ id: "1", closedAt: at * 2 })
    expect(await move({ kind: "opened", at: at + 5_000 })).toMatchObject({ id: "1" })
    expect(await move({ direction: "short" })).toBeNull()
    expect(await move({ at: at * 3 })).toBeNull()
    expect(await move({ marketId: "SOL", kind: "opened", at })).toMatchObject({
      closedAt: null, entryPx: 2, exitPx: null, orders: [order],
    })
    expect(await move({ marketId: "SOL", kind: "opened", at: at * 2 })).toBeNull()
  })

  it("reads a wallet on opening, unless that was done minutes ago", async () => {
    await trader(A, 60, 120, { record: { keepsTrades: true } })
    expect(await openTrader(me, A, db)).toBe("read")
    expect(reader.reads).toEqual([])
    await db.update(tradeTraderRecords).set({ readAt: new Date(now - DAY) }).where(eq(tradeTraderRecords.address, A))
    expect(await openTrader(me, A, db)).toBe("read")
    reader.answer = "failed"
    expect(await openTrader(me, B, db)).toBe("failed")
    expect(reader.reads).toEqual([A, B])
  })
})
