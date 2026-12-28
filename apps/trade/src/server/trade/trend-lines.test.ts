import { PGlite } from "@electric-sql/pglite"
import { eq, gte } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { CandleBar, MarketKey } from "@/lib/protocols/contracts"
import { MAX_DRAWINGS_PER_MARKET } from "@/lib/trade/drawings"
import { readIndicatorSettings } from "@/lib/trade/indicators/registry"
import { TREND_LINE_GONE } from "@/lib/trade/trend-line-chart"
import { trendLineKey } from "@/lib/trade/trend-lines"
import fixture from "@/lib/trade/trend-lines.fixture.json"
import { uuid } from "@/server/auth/security"
import type { CustomShellDb } from "@/server/db"
import { customShellNotifications } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { loadFinishedCandles } from "@/server/trade/alert-candles"
import {
  deleteChartDrawing,
  loadChartDrawings,
  saveChartDrawing,
} from "@/server/trade/drawings"
import {
  saveIndicators,
  saveLineAlertsPaused,
  saveTrendLineFolders,
} from "@/server/trade/prefs"
import {
  tradeCandles,
  tradeCandleSplits,
  tradeMarketFolderItems,
  tradeMarketFolders,
  tradeNoticeLinks,
  tradeTrendLines,
} from "@/server/trade/schema"
import { trendLineSource } from "@/server/trade/trend-line-candles"
import { watchTrendLines } from "@/server/trade/trend-line-watch"
import {
  forgetOldTrendLines,
  keepTrendLine,
  loadTrendLineAlertCoins,
  loadWatchedCoins,
  openTrendLines,
  swapSavedTrendLine,
} from "@/server/trade/trend-lines"

/**
 * Real candles from June 2023, served by a pretend exchange that has only
 * published the ones closed by the time the test says it is.
 */

const HOUR = 3_600_000
const FOUR_HOURS = 4 * HOUR
const BTC: MarketKey = "hyperliquid:mainnet:BTC"
const [real] = fixture.series
const candles: CandleBar[] = real.candles.map(
  ([open, high, low, close], index) => ({
    openTime: real.start + index * real.step,
    open,
    high,
    low,
    close,
    // The fixture has no volume. A big candle gets a lot of it here.
    volume: Math.abs(close - open),
  })
)
let served = candles
let asks = 0
let noSource = false

vi.mock("@/server/protocols/registry", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getProtocol: () => ({
    networks: ["mainnet"],
    markets: {
      intervalMs: () => FOUR_HOURS,
      history: async (_: string, __: string, ___: string, from: number, to: number) => {
        asks += 1
        return served.filter((bar) => bar.openTime >= from && bar.openTime < to)
      },
    },
  }),
}))
vi.mock("@/server/trade/history-source", () => ({
  resolveHistorySource: async () => (noSource ? null : "binance:mainnet:BTC"),
}))

let client: PGlite
let database: CustomShellDb
let userId: string

const row = () => ({ userId, marketKey: BTC, interval: "4h" as const })
/** Just after this many candles have closed. */
const after = (count: number) => candles[count - 1].openTime + FOUR_HOURS + 2_000

async function switchOn(params: Record<string, unknown> = {}) {
  await saveIndicators(
    userId,
    readIndicatorSettings({ trendLines: { on: true, params } })
  )
}

async function folder(isFav: boolean, keys: string[]) {
  const id = uuid()
  await database.insert(tradeMarketFolders).values({
    id,
    userId,
    protocol: "hyperliquid",
    network: "mainnet",
    name: isFav ? "Fav" : `Folder ${id.slice(0, 6)}`,
    isFav,
  })
  if (keys.length > 0) {
    await database
      .insert(tradeMarketFolderItems)
      .values(keys.map((marketKey) => ({ folderId: id, marketKey })))
  }
  return id
}

const notices = async () =>
  (await database.select().from(customShellNotifications)).map(
    (one) => one.message
  )

/** Opens the chart after one candle, then after each of the next ones. */
async function openThrough(from: number, to: number) {
  let lines = await openTrendLines(row(), { now: after(from) })
  for (let count = from + 1; count <= to; count += 1) {
    lines = await openTrendLines(row(), { now: after(count) })
  }
  return lines
}

/** When each break that starts a move closed, on the saved chart. */
async function calledBreaks() {
  const [saved] = await database.select().from(tradeTrendLines)
  return (saved?.state?.breaks ?? [])
    .filter((one) => one.startsMove)
    .map((one) => one.time)
}

/** The first candle count at which a break is called on this chart. */
async function firstBreak(from: number) {
  await openTrendLines(row(), { now: after(from) })
  for (let count = from + 1; count <= candles.length; count += 1) {
    await openTrendLines(row(), { now: after(count) })
    const called = await calledBreaks()
    if (called.at(-1) === candles[count - 1].openTime) return count
  }
  throw new Error("no break")
}

beforeEach(async () => {
  ;({ client, db: database } = await createTestDatabase())
  userId = (await insertUser(database)).id
  served = candles
  asks = 0
  noSource = false
})

afterEach(async () => {
  vi.useRealTimers()
  await client.close()
})

describe("a chart's lines", () => {
  it("come back only when switched on, for this timeframe", async () => {
    expect(await openTrendLines(row(), { now: after(300) })).toBeNull()
    await switchOn({ on4h: false })
    expect(await openTrendLines(row(), { now: after(300) })).toBeNull()
    await switchOn()
    const lines = await openTrendLines(row(), { now: after(300) })
    expect(lines?.lines.length).toBeGreaterThan(0)
    expect(lines?.through).toBe(candles[299].openTime)
  })

  it("save the same whether 100 candles arrive at once or one at a time", async () => {
    await switchOn()
    const oneByOne = await openThrough(300, 400)
    const [saved] = await database.select().from(tradeTrendLines)
    await database.delete(tradeTrendLines)
    await openTrendLines(row(), { now: after(300) })
    const atOnce = await openTrendLines(row(), { now: after(400) })
    const [again] = await database.select().from(tradeTrendLines)
    expect(atOnce).toEqual(oneByOne)
    expect(again.state).toEqual(saved.state)
  })

  it("ask the exchange for nothing when no candle has closed", async () => {
    await switchOn()
    const first = await openTrendLines(row(), { now: after(300) })
    const asked = asks
    expect(await openTrendLines(row(), { now: after(300) + HOUR })).toEqual(first)
    expect(asks).toBe(asked)
  })

  it("start again when a setting moves them, and send nothing", async () => {
    await folder(true, [BTC])
    await switchOn()
    await openThrough(300, 310)
    const sent = (await notices()).length
    await switchOn({ recentBack: 100, topColor: "#123456" })
    const again = await openTrendLines(row(), { now: after(310) })
    const [saved] = await database.select().from(tradeTrendLines)
    expect(saved.basis).toContain('"lookback":100')
    expect(again?.lines.length).toBeGreaterThan(0)
    expect(await notices()).toHaveLength(sent)
  })

  it("start again when a stock split changed the prices", async () => {
    await switchOn()
    await openTrendLines(row(), { now: after(300) })
    const half = (one: CandleBar) => ({
      ...one,
      open: one.open / 2,
      high: one.high / 2,
      low: one.low / 2,
      close: one.close / 2,
    })
    for (const bar of candles.slice(0, 300)) {
      await database
        .update(tradeCandles)
        .set(half(bar))
        .where(eq(tradeCandles.openTime, bar.openTime))
    }
    served = candles.map(half)
    await database.insert(tradeCandleSplits).values({
      marketKey: "binance:mainnet:BTC",
      at: candles[300].openTime,
      ratio: 2,
    })
    const lines = await openTrendLines(row(), { now: after(301) })
    for (const { line } of lines!.lines) {
      expect(line.from.price).toBeLessThan(20_000)
    }
    expect(await notices()).toEqual([])
  })

  it("say why there are none", async () => {
    await switchOn({ bigger: true })
    const note = async (count: number) =>
      (await loadTrendLineAlertCoins(row(), after(count))).notes.join(" ")
    await openTrendLines(row(), { now: after(100) })
    expect(await note(100)).toBe(
      "Too few closed candles on 4h. The recent lines need 150 and there are 100."
    )
    await openTrendLines(row(), { now: after(200) })
    expect(await note(200)).toContain("No bigger-picture lines on 4h yet")
    noSource = true
    expect(await note(200)).toContain("There are no saved candles")
    expect(await openTrendLines(row(), { now: after(200) })).toBeNull()
  })
})

describe("break alerts", () => {
  it("send one notice for one break", async () => {
    await folder(true, [BTC])
    await switchOn({ newLines: false, squeeze: false })
    const at = await firstBreak(300)
    const [notice, ...more] = await notices()
    expect(more).toEqual([])
    expect(notice).toMatch(
      /^BTC 4h: (long, closed above the top|short, closed below the bottom) trend line$/
    )
    const [link] = await database.select().from(tradeNoticeLinks)
    expect(link.soundKind).toBe("alert")
    expect(link.href).toContain("BTC")

    await openTrendLines(row(), { now: after(at) + HOUR })
    await watchTrendLines(database, after(at) + HOUR)
    expect(await notices()).toHaveLength(1)
  })

  it("send nothing for a coin that is not watched", async () => {
    await switchOn({ newLines: false, squeeze: false })
    await firstBreak(300)
    expect(await notices()).toEqual([])
  })

  it("send nothing while line alerts are paused, or later", async () => {
    await folder(true, [BTC])
    await switchOn({ newLines: false, squeeze: false })
    await saveLineAlertsPaused(userId, true)
    const at = await firstBreak(300)
    await saveLineAlertsPaused(userId, false)
    await openTrendLines(row(), { now: after(at) + HOUR })
    expect(await notices()).toEqual([])
  })

  it("send nothing for a candle that closed long ago", async () => {
    await folder(true, [BTC])
    await switchOn({ newLines: false, squeeze: false })
    const at = await firstBreak(300)
    await database.delete(customShellNotifications)
    await database.delete(tradeTrendLines)
    await openTrendLines(row(), { now: after(at - 1) })
    // The exchange was down since, so the break is the newest candle it has.
    served = candles.slice(0, at)
    await database.delete(tradeCandles).where(
      gte(tradeCandles.openTime, candles[at].openTime)
    )
    await client.exec("delete from trade_candle_coverage")
    await openTrendLines(row(), { now: after(at) + 3 * FOUR_HOURS })
    expect(await calledBreaks()).toContain(candles[at - 1].openTime)
    expect(await notices()).toEqual([])
  })

  it("leave it to the person's own alert on the same line", async () => {
    await folder(true, [BTC])
    await switchOn({ newLines: false, squeeze: false })
    const at = await firstBreak(300)
    const [notice] = await notices()
    const side = notice!.includes("long") ? "top" : "bottom"
    await database.delete(customShellNotifications)
    await database.delete(tradeTrendLines)

    const before = await openTrendLines(row(), { now: after(at - 1) })
    const mine = before!.lines.filter((one) => one.side === side)
    for (const one of mine) {
      await keepTrendLine(
        row(),
        { ...one, key: trendLineKey(one.side, one.line) },
        { now: after(at - 1) }
      )
    }
    await openTrendLines(row(), { now: after(at) })
    expect((await calledBreaks()).at(-1)).toBe(candles[at - 1].openTime)
    expect(await notices()).toEqual([])
  })

  it("wait for the retest when asked", async () => {
    await folder(true, [BTC])
    await switchOn({ newLines: false, squeeze: false, retest: true })
    await openThrough(300, 400)
    const said = await notices()
    expect(said.length).toBeGreaterThan(0)
    for (const message of said) expect(message).toContain("came back to")
  })

  it("tell about new lines with no sound", async () => {
    await folder(true, [BTC])
    await switchOn({ breakAlert: false, squeeze: false })
    await openThrough(300, 360)
    expect(new Set(await notices())).toEqual(new Set(["BTC 4h: new trend line"]))
    const links = await database.select().from(tradeNoticeLinks)
    expect(links.every((link) => link.soundKind === null)).toBe(true)
  })
})

describe("the background job", () => {
  it("fills a coin nobody opened, then sends its next break", async () => {
    await folder(true, [BTC])
    await switchOn({ newLines: false, squeeze: false, on1h: false, on1d: false })
    const at = await firstBreak(300)
    const [expected] = await notices()
    await database.delete(customShellNotifications)
    await database.delete(tradeTrendLines)
    await database.delete(tradeCandles)
    await client.exec("delete from trade_candle_coverage")

    await watchTrendLines(database, after(at - 1))
    expect(await notices()).toEqual([])
    expect(await database.select().from(tradeTrendLines)).toHaveLength(1)

    // The candle is not saved yet, so there is nothing to work in.
    await watchTrendLines(database, after(at))
    expect(await notices()).toEqual([])
    const { ensureCandleCoverage } = await import("@/server/trade/candle-store")
    await ensureCandleCoverage(
      "binance:mainnet:BTC",
      "4h",
      candles[at - 1].openTime,
      candles[at - 1].openTime + FOUR_HOURS
    )
    await watchTrendLines(database, after(at) + 1_000)
    await watchTrendLines(database, after(at) + 2_000)
    expect(await notices()).toEqual([expected])
  })

  it("leaves accounts with Trend lines off alone", async () => {
    await folder(true, [BTC])
    await watchTrendLines(database, after(300))
    expect(asks).toBe(0)
    expect(await database.select().from(tradeTrendLines)).toEqual([])
  })
})

describe("a Hyperliquid stock", () => {
  const NVDA: MarketKey = "hyperliquid:mainnet:xyz:NVDA"
  const stock = (interval: "4h" | "1w" = "4h") => ({
    userId,
    marketKey: NVDA,
    interval,
  })
  const keysRead = async () =>
    (
      await database
        .selectDistinct({ key: tradeCandles.marketKey })
        .from(tradeCandles)
    ).map((one) => one.key)

  it("reads Hyperliquid's own candles, except for weeks and months", async () => {
    await switchOn({ on1w: true })
    const lines = await openTrendLines(stock(), { now: after(300) })
    expect(lines?.lines.length).toBeGreaterThan(0)
    expect(await keysRead()).toEqual([NVDA])

    expect(await trendLineSource(NVDA, "1w")).toMatchObject({
      key: "binance:mainnet:BTC",
    })
    noSource = true
    expect(await trendLineSource(NVDA, "1w")).toMatchObject({ key: NVDA })
    expect(await trendLineSource(NVDA, "1d")).toMatchObject({ key: NVDA })
    expect(await trendLineSource(BTC, "1d")).toBeNull()
  })

  it("sends its next break without waiting for the shared top-up", async () => {
    await folder(true, [BTC])
    await switchOn({ newLines: false, squeeze: false, on1h: false, on1d: false })
    const at = await firstBreak(300)
    const [expected] = await notices()
    await database.delete(customShellNotifications)
    await database.delete(tradeMarketFolders)
    await folder(true, [NVDA])

    await watchTrendLines(database, after(at - 1))
    expect(await notices()).toEqual([])
    await watchTrendLines(database, after(at))
    const [sent, ...more] = await notices()
    expect(more).toEqual([])
    expect(sent?.split(": ")[1]).toBe(expected?.split(": ")[1])
  })

  it("is filled two charts a pass, so orders keep their share", async () => {
    await folder(
      true,
      ["NVDA", "INTC", "DELL"].map((name) => `hyperliquid:mainnet:xyz:${name}`)
    )
    await switchOn({ on1h: false, on1d: false })
    const walked = async () =>
      (await database.select().from(tradeTrendLines)).length
    await watchTrendLines(database, after(300))
    expect(await walked()).toBe(2)
    await watchTrendLines(database, after(300) + 15_000)
    expect(await walked()).toBe(3)
  })

  it("has its drawn line judged on whichever candles are newer", async () => {
    const save = (marketKey: MarketKey, from: number, to: number) =>
      database.insert(tradeCandles).values(
        candles
          .slice(from, to)
          .map((bar) => ({ ...bar, marketKey, interval: "4h" as const }))
      )
    const newest = async (marketKey: MarketKey) =>
      (
        await loadFinishedCandles({
          marketKey,
          interval: "4h",
          count: 5,
          now: after(100),
          database,
        })
      ).at(-1)?.openTime
    await save("binance:mainnet:BTC", 80, 94)
    await save(NVDA, 80, 90)
    // Trend lines is off, so nothing keeps Hyperliquid's own current.
    expect(await newest(NVDA)).toBe(candles[93].openTime)
    await save(NVDA, 90, 100)
    expect(await newest(NVDA)).toBe(candles[99].openTime)
    expect(await newest(BTC)).toBe(candles[93].openTime)
  })
})

describe("the coins that are watched", () => {
  const key = (coin: string) => `hyperliquid:mainnet:${coin}`

  it("are Fav, then picked folders, then coins opened lately", async () => {
    await folder(true, [key("BTC"), key("ETH")])
    const picked = await folder(false, [key("SOL"), key("BTC")])
    await folder(false, [key("DOGE")])
    await saveTrendLineFolders(userId, [picked, "a-deleted-folder"])
    await switchOn()
    const now = after(300)
    await openTrendLines({ ...row(), marketKey: "hyperliquid:mainnet:LINK" }, { now })
    await openTrendLines(
      { ...row(), marketKey: "hyperliquid:mainnet:OP" },
      { now: now - 8 * 24 * HOUR }
    )
    expect((await loadWatchedCoins(userId, true, { now })).coins).toEqual(
      ["BTC", "ETH", "SOL"].map(key)
    )
    expect((await loadWatchedCoins(userId, false, { now })).coins).toEqual(
      ["BTC", "ETH", "SOL", "LINK"].map(key)
    )
  })

  it("stop at a hundred and say how many there are", async () => {
    await folder(
      true,
      Array.from({ length: 140 }, (_, index) => key(`C${index}`))
    )
    const watched = await loadWatchedCoins(userId, true)
    expect(watched.coins).toHaveLength(100)
    expect(watched.wanted).toBe(140)
  })
})

describe("Keep and Swap", () => {
  const refOf = (one: NonNullable<Awaited<ReturnType<typeof openTrendLines>>>["lines"][number]) => ({
    pair: one.pair,
    side: one.side,
    key: trendLineKey(one.side, one.line),
  })
  const now = after(300)

  it("turns a line into a drawing, with an alert on a watched coin", async () => {
    await folder(true, [BTC])
    await switchOn({ breakBuffer: "0.5" })
    const [one] = (await openTrendLines(row(), { now }))!.lines
    const { drawing, lines } = await keepTrendLine(row(), refOf(one), { now })
    expect(drawing.shape).toMatchObject({
      kind: "trendline",
      from: one.line.from,
      extendRight: true,
    })
    expect(drawing.alert).toMatchObject({
      direction: one.side === "top" ? "above" : "below",
      closeInterval: "4h",
      buffer: 0.5,
      firedAt: null,
    })
    expect(await loadChartDrawings(userId, BTC)).toEqual([drawing])
    expect(lines?.lines.find((line) => line.keptAs === drawing.id)).toBeDefined()
  })

  it("waits for price to come back across a line that already broke", async () => {
    await folder(true, [BTC])
    await switchOn()
    for (let count = 300; count <= candles.length; count += 1) {
      const lines = await openTrendLines(row(), { now: after(count) })
      const broken = lines?.lines.find((one) => one.brokenAt !== null)
      if (!broken) continue
      const { drawing } = await keepTrendLine(row(), refOf(broken), {
        now: after(count),
      })
      expect(drawing.alert).toMatchObject({
        direction: broken.side === "top" ? "below" : "above",
      })
      return
    }
    throw new Error("no broken line stayed")
  })

  it("keeps the retest choice, which has no close timeframe", async () => {
    await folder(true, [BTC])
    await switchOn({ retest: true })
    const [one] = (await openTrendLines(row(), { now }))!.lines
    await keepTrendLine(row(), refOf(one), { now })
    // Read back, because an alert with both rules reads as no alert at all.
    const [drawing] = await loadChartDrawings(userId, BTC)
    expect(drawing.alert?.retest).toBe("waiting-break")
    expect(drawing.alert?.closeInterval).toBeUndefined()
  })

  it("starts without an alert on a coin that is not watched", async () => {
    await switchOn()
    const [one] = (await openTrendLines(row(), { now }))!.lines
    const { drawing } = await keepTrendLine(row(), refOf(one), { now })
    expect(drawing.alert).toBeNull()
  })

  it("remembers the side was kept until the drawing is gone", async () => {
    await switchOn()
    const [one] = (await openTrendLines(row(), { now }))!.lines
    const { drawing } = await keepTrendLine(row(), refOf(one), { now })
    const again = await openTrendLines(row(), { now: now + HOUR })
    expect(
      again?.lines.find((line) => line.keptAs === drawing.id)?.line
    ).toEqual(one.line)
    expect(await deleteChartDrawing(userId, drawing.id)).toBe(true)
  })

  it("keeps the line in both pairs when both drew it", async () => {
    await switchOn({ bigger: true, turn: "big", biggerBack: 300 })
    let count = 310
    let lines = await openTrendLines(row(), { now: after(count) })
    const twice = () =>
      lines?.lines.filter((one, _, all) =>
        all.some(
          (other) =>
            other.pair !== one.pair && refOf(other).key === refOf(one).key
        )
      ) ?? []
    while (twice().length === 0 && count < candles.length) {
      count += 1
      lines = await openTrendLines(row(), { now: after(count) })
    }
    const [one] = twice()
    const kept = await keepTrendLine(row(), refOf(one), { now: after(count) })
    // Dragged away, neither pair's copy may come back.
    expect(
      kept.lines?.lines.filter((line) => line.keptAs === kept.drawing.id)
    ).toHaveLength(2)
  })

  it("keeps the code's line when the chart is full", async () => {
    await switchOn()
    const [one] = (await openTrendLines(row(), { now }))!.lines
    for (let index = 0; index < MAX_DRAWINGS_PER_MARKET; index += 1) {
      await saveChartDrawing(userId, BTC, {
        id: `line-${index}`,
        shape: { kind: "level", price: index + 1 },
      })
    }
    await expect(keepTrendLine(row(), refOf(one), { now })).rejects.toThrow(
      "DRAWINGS_FULL"
    )
    const still = await openTrendLines(row(), { now })
    expect(still?.lines[0]).toMatchObject({ line: one.line, keptAs: null })
  })

  it("swaps twice, stays swapped, and leaves the other line", async () => {
    await switchOn()
    const first = (await openTrendLines(row(), { now }))!
    const one = first.lines.find((line) => line.canSwap)!
    const seen = [one.line]
    let lines: typeof first | null = first
    for (let swaps = 0; swaps < 2; swaps += 1) {
      const current = lines!.lines.find(
        (line) => line.pair === one.pair && line.side === one.side
      )!
      if (!current.canSwap) break
      lines = await swapSavedTrendLine(row(), refOf(current), { now })
      const next = lines!.lines.find(
        (line) => line.pair === one.pair && line.side === one.side
      )!
      expect(seen).not.toContainEqual(next.line)
      seen.push(next.line)
    }
    expect(seen.length).toBeGreaterThan(1)
    expect(await openTrendLines(row(), { now: now + HOUR })).toEqual(lines)
    const others = (from: typeof first) =>
      from.lines.filter((line) => line.pair === one.pair && line.side !== one.side)
    expect(others(lines!).map((line) => line.line)).toEqual(
      others(first).map((line) => line.line)
    )
    expect(await notices()).toEqual([])
  })

  it("refuses a line that is not there any more", async () => {
    await switchOn()
    const [one] = (await openTrendLines(row(), { now }))!.lines
    const gone = { ...refOf(one), key: `${one.side}:1:2` }
    await expect(keepTrendLine(row(), gone, { now })).rejects.toThrow(
      TREND_LINE_GONE
    )
    await expect(swapSavedTrendLine(row(), gone, { now })).rejects.toThrow(
      TREND_LINE_GONE
    )
  })
})

it("calls no break where a kept line was dragged away", async () => {
  await switchOn()
  const at = await firstBreak(300)
  await database.delete(tradeTrendLines)
  const before = (await openTrendLines(row(), { now: after(at - 1) }))!
  for (const one of before.lines) {
    const { drawing } = await keepTrendLine(
      row(),
      { ...one, key: trendLineKey(one.side, one.line) },
      { now: after(at - 1) }
    )
    const away = (point: { time: number; price: number }) => ({
      ...point,
      price: point.price * 1.5,
    })
    await saveChartDrawing(userId, BTC, {
      id: drawing.id,
      shape: {
        kind: "trendline",
        from: away(one.line.from),
        to: away(one.line.to),
      },
    })
  }
  await openTrendLines(row(), { now: after(at) })
  expect(await calledBreaks()).not.toContain(candles[at - 1].openTime)
})

it("forgets lines nobody opened or watched for thirty days", async () => {
  await switchOn()
  const now = after(300)
  await openTrendLines(row(), { now })
  await forgetOldTrendLines(now + 29 * 24 * HOUR, database)
  expect(await database.select().from(tradeTrendLines)).toHaveLength(1)
  await forgetOldTrendLines(now + 31 * 24 * HOUR, database)
  expect(await database.select().from(tradeTrendLines)).toEqual([])
})
