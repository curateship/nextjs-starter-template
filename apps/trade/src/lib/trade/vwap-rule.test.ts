import { describe, expect, it } from "vitest"

import { readVwapSettings } from "@/lib/trade/indicators/vwap"
import {
  checkTradingRules,
  describeRuleCard,
  newRuleCard,
  tradingRulesSchema,
  vwapRuleLines,
  type RuleCard,
  type RuleFacts,
  type TradingRule,
} from "@/lib/trade/trading-rules"
import { vwapTracks, type VwapCandles } from "@/lib/trade/vwap"
import type { VwapCard, VwapFacts } from "@/lib/trade/vwap-rule"

const QUARTER = 15 * 60_000
const HOUR = 4 * QUARTER
const DAY = 24 * HOUR
/** Monday. */
const MONDAY = Date.UTC(2026, 11, 21)
/** Thursday 14:00. */
const NOW = MONDAY + 3 * DAY + 14 * HOUR

/** 15m candles at a price that depends on the time. */
function factsOf(
  priceAt: (time: number) => number,
  extra: Partial<VwapCandles> = {},
  params = {}
): VwapFacts {
  const from = extra.loadedFrom ?? MONDAY - 30 * DAY
  const through = extra.through ?? NOW
  const volume = extra.source === "recorded" ? 0 : 10
  const candles: VwapCandles = {
    bars: Array.from({ length: (through - from) / QUARTER }, (_, index) => {
      const openTime = from + index * QUARTER
      const price = priceAt(openTime)
      return { openTime, high: price, low: price, close: price, volume }
    }),
    barMs: QUARTER,
    loadedFrom: from,
    through,
    fine: null,
    stock: false,
    source: "stored",
    ...extra,
  }
  const settings = readVwapSettings(params)
  return {
    status: "ready",
    settings,
    candles,
    tracks: vwapTracks(candles, settings.maths, ["day", "week", "month", "rolling"]),
  }
}

const card = (over: Partial<VwapCard> = {}): VwapCard => ({
  type: "vwap",
  line: "day",
  check: "above",
  percent: 1,
  ...over,
})

function check(cards: RuleCard[], vwap: VwapFacts | undefined, price: number, now = NOW) {
  const rule: TradingRule = {
    id: "rule-1",
    name: "Above VWAP",
    on: true,
    places: ["order"],
    sides: "longs",
    match: "all",
    then: "block",
    cards,
    notes: [],
  }
  const facts: RuleFacts = {
    moment: "entry",
    price,
    drawings: [],
    onChartForMs: HOUR,
    lastOrderAt: null,
    gridsOnExchange: 0,
    gridsInWallet: 0,
    gridsOnCoin: 0,
    positionsOnExchange: 0,
    candles: () => ({ status: "loading" }),
    vwap,
    now,
  }
  return checkTradingRules({ list: [rule] }, { place: "order", side: "buy" }, facts)
}

const flat = factsOf(() => 100)

describe("a VWAP rule before an entry", () => {
  it("blocks a Long 0.5% under the day's VWAP and lets one 0.5% above through", () => {
    const [under] = check([card()], flat, 99.5)
    expect(under.blocks).toBe(true)
    expect(under.cards[0].now).toContain("0.50% under VWAP")
    expect(check([card()], flat, 100.5)).toEqual([])
  })

  it("checks how close price is", () => {
    expect(check([card({ check: "within", percent: 1 })], flat, 100.9)).toEqual([])
    expect(check([card({ check: "within", percent: 1 })], flat, 98.9)[0].blocks).toBe(true)
  })

  it("reads the bands his chart is set to, on or off", () => {
    const percents = factsOf(() => 100, {}, { bandKind: "percent" })
    const settings = percents.status === "ready" ? percents.settings : null
    expect(settings?.bands.percent).toBe(true)
    const { near, far } = settings!.bands.sizes
    const between = 100 + (near + far) / 2
    expect(check([card({ check: "nearBands" })], percents, between)[0].blocks).toBe(true)
    expect(check([card({ check: "farBands" })], percents, between)).toEqual([])
    expect(check([card({ check: "farBands" })], percents, 100 + far * 1.01)[0].blocks).toBe(true)
  })

  it("tells rising from falling", () => {
    const up = factsOf((time) => 100 + (time - MONDAY) / DAY)
    for (const line of ["day", "week", "month", "rolling"] as const) {
      expect(check([card({ line, check: "rising" })], up, 100)).toEqual([])
      expect(check([card({ line, check: "falling" })], up, 100)[0].blocks).toBe(true)
    }
  })
})

describe("when a VWAP rule can't tell", () => {
  const says = (facts: VwapFacts | undefined, one = card(), now = NOW) => {
    const [result] = check([one], facts, 50, now)
    expect(result.blocks).toBe(false)
    return result.cards[0].now
  }

  it("never blocks, and says why", () => {
    expect(says(undefined)).toBe("The VWAP candles are still loading.")
    expect(says({ status: "loading" })).toBe("The VWAP candles are still loading.")
    expect(says({ status: "failed" })).toBe("The VWAP candles could not be loaded.")
    expect(says(flat, card(), NOW + 2 * HOUR)).toBe("The VWAP candles are late.")
    expect(says(factsOf(() => 100, { source: "recorded" }))).toContain("no recorded volume")
    expect(says(factsOf(() => 100, { loadedFrom: NOW - 2 * HOUR }))).toBe(
      "The start of this day isn't loaded for this market."
    )
    const midnight = MONDAY + 3 * DAY
    expect(
      says(factsOf(() => 100, { through: midnight }), card(), midnight + 60_000)
    ).toBe("The day just started again, and its first candle hasn't closed.")
    expect(
      says(
        factsOf(() => 100, { through: midnight + HOUR }),
        card({ check: "rising" }),
        midnight + HOUR
      )
    ).toBe("The day started again less than 4 hours ago.")
  })

  it("says a stock's market is shut", () => {
    const night = MONDAY + 3 * DAY + 3 * HOUR
    expect(
      says(factsOf(() => 100, { stock: true, through: night }), card(), night)
    ).toBe("The market is shut, so there is no VWAP right now.")
  })
})

describe("the condition itself", () => {
  it("saves, and asks only for the lines switched-on rules read", () => {
    const made = newRuleCard("vwap")
    expect(describeRuleCard(made)).toBe("Price is above the day's VWAP")
    const list = [
      { on: true, cards: [made, card({ line: "week" }), card()] },
      { on: false, cards: [card({ line: "month" })] },
    ].map((over, index) => ({
      id: `rule-${index}`,
      name: "VWAP",
      places: ["order" as const],
      sides: "both" as const,
      match: "all" as const,
      then: "warn" as const,
      notes: [],
      ...over,
    }))
    expect(tradingRulesSchema.safeParse({ list }).success).toBe(true)
    expect(vwapRuleLines({ list })).toEqual(["day", "week"])
  })
})
