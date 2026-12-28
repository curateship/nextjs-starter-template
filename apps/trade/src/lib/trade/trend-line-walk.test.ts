import { describe, expect, it } from "vitest"

import type { Drawing } from "./drawings"
import {
  EMPTY_TREND_LINES,
  shownTrendLines,
  stepTrendLines,
  swapTrendLine,
  trendLineCandlesNeeded,
  trendLinesMeetAt,
  trendLineTrackRecord,
  type TrendLineEvent,
  type TrendLineState,
  type TrendLineWalkRules,
} from "./trend-line-walk"
import {
  drawTrendLinePartner,
  TREND_LINE_SIDES,
  trendLineKey,
  trendLinePrice,
  trendLineWindow,
  usualCandle,
  type TrendLineCandle,
} from "./trend-lines"
import fixture from "./trend-lines.fixture.json"

const all = fixture.series.map((one) =>
  one.candles.map(([open, high, low, close], index) => ({
    openTime: one.start + index * one.step,
    open,
    high,
    low,
    close,
    volume: 1,
  }))
)
const STEP = fixture.series[0].step
const btc = all[0]

const recent = {
  lookback: 150,
  turn: 4,
  through: "wicks" as const,
  ignoreCrashWicks: true,
  strongVolume: 0,
  fewestTouches: 2,
  weakDistance: 5,
  farthest: 8,
}
const RULES: TrendLineWalkRules = {
  pairs: {
    recent,
    bigger: { ...recent, lookback: 300, turn: 10, weakDistance: 8 },
  },
  show: "both",
  most: 4,
  replaceAfter: 60,
  breakBuffer: 0,
}
const ONLY_RECENT: TrendLineWalkRules = { ...RULES, pairs: { recent, bigger: null } }
const NOTHING_DRAWN = { drawings: [] as Drawing[], squeezeCandles: 10 }

function walk(
  candles: readonly TrendLineCandle[],
  rules = RULES,
  { from = 0, state = EMPTY_TREND_LINES, options = NOTHING_DRAWN } = {}
) {
  const events: TrendLineEvent[] = []
  const states: TrendLineState[] = []
  for (let index = from; index < candles.length; index += 1) {
    const next = stepTrendLines(state, candles, index, rules, options)
    state = next.state
    states.push(state)
    events.push(...next.events)
  }
  return { state, events, states }
}

/** Real candles, then one whose close is this far past a line, in percent. */
function thenClose(
  candles: readonly TrendLineCandle[],
  line: number,
  percent: number,
  wick = percent
) {
  const last = candles.at(-1)!
  const close = line * (1 + percent / 100)
  const tip = line * (1 + wick / 100)
  return [
    ...candles,
    {
      openTime: last.openTime + STEP,
      open: last.close,
      high: Math.max(last.close, close, tip),
      low: Math.min(last.close, close, tip),
      close,
      volume: 1,
    },
  ]
}

/** A stretch that ends with a recent pair standing, both lines drawn. */
const quiet = (() => {
  for (let end = 200; end < btc.length; end += 1) {
    const candles = btc.slice(0, end)
    const { state } = walk(candles, ONLY_RECENT)
    const pair = state.pairs.recent
    if (pair?.top && pair.bottom && !pair.squeezed) {
      const next = candles.at(-1)!.openTime + STEP
      return {
        candles,
        // With no break before it, so the next one starts a move.
        state: { ...state, breaks: [] } as TrendLineState,
        next,
        pair: { ...pair, top: pair.top, bottom: pair.bottom },
        top: trendLinePrice(pair.top, next),
        bottom: trendLinePrice(pair.bottom, next),
      }
    }
  }
  throw new Error("the fixture has no quiet pair")
})()

const step = (
  candles: readonly TrendLineCandle[],
  rules = ONLY_RECENT,
  options = NOTHING_DRAWN,
  state = quiet.state
) => stepTrendLines(state, candles, candles.length - 1, rules, options)

/** When a side's line broke, or was replaced on the candle that broke it. */
const endedAt = (state: TrendLineState, side: "top" | "bottom") =>
  state.pairs.recent?.broken[side] ?? state.pairs.recent?.drawnAt[side]

describe("the same candles give the same lines", () => {
  it("saves the same whether 300 come at once or one at a time", () => {
    for (const candles of all) {
      const atOnce = walk(candles, RULES, { from: 100 })
      let state = EMPTY_TREND_LINES
      const events: TrendLineEvent[] = []
      const needed = trendLineCandlesNeeded(RULES)
      for (let index = 100; index < candles.length; index += 1) {
        // Only the candles the server loads for one new candle.
        const loaded = candles.slice(Math.max(0, index - needed), index + 1)
        const next = stepTrendLines(
          state,
          loaded,
          loaded.length - 1,
          RULES,
          NOTHING_DRAWN
        )
        // Through JSON, because that is how the row is kept.
        state = JSON.parse(JSON.stringify(next.state))
        events.push(...next.events)
      }
      expect(state).toEqual(JSON.parse(JSON.stringify(atOnce.state)))
      expect(events).toEqual(atOnce.events)
    }
  })

  it("never moves a line", () => {
    let kept = 0
    for (const candles of all) {
      const { states } = walk(candles)
      for (let index = 1; index < states.length; index += 1) {
        for (const id of ["recent", "bigger"] as const) {
          const was = states[index - 1].pairs[id]
          const is = states[index].pairs[id]
          for (const side of TREND_LINE_SIDES) {
            if (!was?.[side] || was.drawnAt[side] !== is?.drawnAt[side]) continue
            expect(is?.[side]).toEqual(was[side])
            kept += 1
          }
        }
      }
    }
    expect(kept).toBeGreaterThan(500)
  })
})

describe("a break", () => {
  it("needs the close past the line, not the wick", () => {
    const wick = step(thenClose(quiet.candles, quiet.top, -0.1, 1))
    expect(wick.events.some((event) => event.kind === "break")).toBe(false)
    expect(wick.state.pairs.recent?.top).toEqual(quiet.pair.top)

    const close = step(thenClose(quiet.candles, quiet.top, 0.1))
    expect(close.events).toContainEqual(
      expect.objectContaining({ kind: "break", side: "top", time: quiet.next })
    )
    expect(close.state.breaks.at(-1)).toMatchObject({
      side: "top",
      time: quiet.next,
    })
  })

  it("leaves the line where it is until there is a new one", () => {
    // No candle here has strong volume, so there is nothing new to draw.
    const nothingNew = {
      ...ONLY_RECENT,
      pairs: { recent: { ...recent, strongVolume: 1.5 }, bigger: null },
    }
    const candles = thenClose(quiet.candles, quiet.top, 0.1)
    const broke = step(candles, nothingNew).state
    expect(broke.pairs.recent).toMatchObject({
      top: quiet.pair.top,
      bottom: quiet.pair.bottom,
      broken: { top: quiet.next },
    })
    expect(shownTrendLines(broke, nothingNew)).toContainEqual(
      expect.objectContaining({ side: "top", brokenAt: quiet.next })
    )
    // Broken once is broken. The next close past it is not another break.
    const more = thenClose(candles, quiet.top, 0.6)
    const later = step(more, nothingNew, NOTHING_DRAWN, broke)
    expect(later.events).toEqual([])
    expect(later.state.pairs.recent?.broken).toEqual({ top: quiet.next })

    const far = thenClose(candles, quiet.top, 30)
    const gone = step(far, nothingNew, NOTHING_DRAWN, broke).state
    expect(gone.pairs.recent?.top ?? null).toBeNull()

    const redrawn = step(more, ONLY_RECENT, NOTHING_DRAWN, broke).state
    expect(redrawn.pairs.recent?.top).not.toEqual(quiet.pair.top)
    expect(redrawn.pairs.recent?.broken).toEqual({})
  })

  it("points down when the bottom line breaks", () => {
    const { events } = step(thenClose(quiet.candles, quiet.bottom, -0.1))
    expect(events.find((event) => event.kind === "break")).toMatchObject({
      side: "bottom",
    })
  })

  it("waits for the buffer", () => {
    const rules = { ...ONLY_RECENT, breakBuffer: 1 }
    const under = step(thenClose(quiet.candles, quiet.top, 0.9), rules)
    expect(under.events.some((event) => event.kind === "break")).toBe(false)
    const over = step(thenClose(quiet.candles, quiet.top, 1.1), rules)
    expect(over.events.some((event) => event.kind === "break")).toBe(true)
  })

  it("counts once when both pairs break together", () => {
    const both = {
      ...quiet.state,
      pairs: { recent: quiet.pair, bigger: quiet.pair },
    }
    const { state, events } = step(
      thenClose(quiet.candles, quiet.top, 0.5),
      RULES,
      NOTHING_DRAWN,
      both
    )
    expect(events.filter((event) => event.kind === "break")).toHaveLength(2)
    expect(
      state.breaks.filter((one) => one.time === quiet.next)
    ).toHaveLength(1)
  })

  it("is called only when it starts a move", () => {
    const longs = step(thenClose(quiet.candles, quiet.top, 0.1)).state.breaks
    const after = (side: "top" | "bottom") =>
      step(
        thenClose(quiet.candles, quiet[side], side === "top" ? 0.1 : -0.1),
        ONLY_RECENT,
        NOTHING_DRAWN,
        {
          ...quiet.state,
          breaks: longs.map((one) => ({ ...one, time: one.time - 2 * STEP })),
        }
      )
    const again = after("top")
    expect(again.events.some((event) => event.kind === "break")).toBe(false)
    expect(again.state.breaks.at(-1)).toMatchObject({
      time: quiet.next,
      startsMove: false,
    })
    // No alert waits for a retest of it either, and the line still broke.
    expect(again.state.retests).toEqual(quiet.state.retests)
    expect(endedAt(again.state, "top")).toBe(quiet.next)

    const turned = after("bottom")
    expect(turned.events).toContainEqual(
      expect.objectContaining({ kind: "break", side: "bottom" })
    )
    expect(turned.state.breaks.at(-1)).toMatchObject({ startsMove: true })
  })

  it("is never called twice the same way in a row", () => {
    let held = 0
    for (const candles of all) {
      const { events, states } = walk(candles)
      const seen = new Map(
        states.flatMap(({ breaks }) =>
          breaks.map((one) => [`${one.time}:${one.side}`, one])
        )
      )
      const called = [...seen.values()].filter((one) => one.startsMove)
      held += seen.size - called.length
      for (let index = 1; index < called.length; index += 1) {
        expect(called[index].side).not.toBe(called[index - 1].side)
      }
      const alerts = events.flatMap((event) =>
        event.kind === "break" ? [`${event.time}:${event.side}`] : []
      )
      expect([...new Set(alerts)]).toEqual(
        called.map((one) => `${one.time}:${one.side}`)
      )
    }
    expect(held).toBeGreaterThan(20)
  })

  it("says nothing for a line Most lines left out", () => {
    const [best] = shownTrendLines(quiet.state, { show: "both", most: 1 })
    const hidden = best.side === "top" ? "bottom" : "top"
    const { state, events } = step(
      thenClose(quiet.candles, quiet[hidden], hidden === "top" ? 0.5 : -0.5),
      { ...ONLY_RECENT, most: 1 }
    )
    expect(events.some((event) => event.kind === "break")).toBe(false)
    expect(endedAt(state, hidden)).toBe(quiet.next)
  })
})

describe("the end of a pair", () => {
  it("drops only the line that price left behind, unless it was kept", () => {
    const { top, bottom } = quiet.pair
    const far = {
      ...bottom,
      from: { ...bottom.from, price: bottom.from.price * 0.5 },
      to: { ...bottom.to, price: bottom.to.price * 0.5 },
    }
    const middle = (quiet.top + quiet.bottom) / 2
    const after = (kept: object) =>
      step(
        thenClose(quiet.candles, middle, 0),
        { ...ONLY_RECENT, replaceAfter: 300 },
        NOTHING_DRAWN,
        {
          ...quiet.state,
          pairs: { bigger: null, recent: { ...quiet.pair, bottom: far, kept } },
        }
      ).state.pairs.recent
    expect(after({})?.top).toEqual(top)
    expect(after({})?.bottom).not.toEqual(far)
    expect(after({ bottom: "mine" })?.bottom).toEqual(far)
  })

  it("keeps a farther line only while its side has nothing nearer", () => {
    let far = 0
    for (const candles of all.slice(0, 10)) {
      walk(candles, ONLY_RECENT).states.forEach(({ pairs }, index) => {
        const pair = pairs.recent
        if (!pair) return
        const { openTime, close } = candles[index]
        const away = (side: "top" | "bottom") => {
          const line = pair[side]
          if (!line || pair.broken[side] !== undefined) return null
          const gap = Math.abs(trendLinePrice(line, openTime) - close)
          return gap / usualCandle(candles, index)
        }
        for (const side of TREND_LINE_SIDES) {
          const now = away(side)
          if (now === null || now <= recent.weakDistance) continue
          far += 1
          expect(now).toBeLessThanOrEqual(recent.farthest)
          const other = side === "top" ? "bottom" : "top"
          const beside = away(other)
          const window = trendLineWindow(candles, index, recent)
          const nearer =
            window &&
            drawTrendLinePartner(
              window,
              side,
              beside !== null && beside <= recent.weakDistance
                ? pair[other]
                : null
            )
          expect(nearer).toBeNull()
        }
      })
    }
    expect(far).toBeGreaterThan(0)
  })

  it("replaces a line that got too old", () => {
    const age = quiet.candles.filter(
      (candle) => candle.openTime > quiet.pair.drawnAt.top!
    ).length
    const middle = (quiet.top + quiet.bottom) / 2
    const candles = thenClose(quiet.candles, middle, 0)
    const still = step(candles, { ...ONLY_RECENT, replaceAfter: age + 2 })
    expect(still.state.pairs.recent?.top).toEqual(quiet.pair.top)
    expect(still.state.pairs.recent?.drawnAt.top).toBe(quiet.pair.drawnAt.top)
    const old = step(candles, { ...ONLY_RECENT, replaceAfter: age + 1 })
    expect(old.state.pairs.recent?.drawnAt.top).not.toBe(
      quiet.pair.drawnAt.top
    )
    expect(old.events.some((event) => event.kind === "break")).toBe(false)
  })

  it("ends without a break when crossed lines are both closed past", () => {
    const crossed = {
      ...quiet.state,
      pairs: {
        bigger: null,
        recent: { ...quiet.pair, top: quiet.pair.bottom, bottom: quiet.pair.top },
      },
    }
    const middle = (quiet.top + quiet.bottom) / 2
    const { state, events } = step(
      thenClose(quiet.candles, middle, 0),
      ONLY_RECENT,
      NOTHING_DRAWN,
      crossed
    )
    expect(events.some((event) => event.kind === "break")).toBe(false)
    expect(state.pairs.recent?.top).not.toEqual(quiet.pair.bottom)
  })
})

describe("the other calls", () => {
  it("calls each squeeze once", () => {
    let calls = 0
    for (const candles of all) {
      const { events, states } = walk(candles)
      const squeezes = events.filter((event) => event.kind === "squeeze")
      calls += squeezes.length
      const drawn = new Set(
        squeezes.map((event) => {
          const at = states.find((one) => one.through === event.time)!
          return `${event.pair}:${JSON.stringify(at.pairs[event.pair]!.drawnAt)}`
        })
      )
      expect(drawn.size).toBe(squeezes.length)
      for (const event of squeezes) {
        expect(event.candles).toBeLessThanOrEqual(10)
      }
    }
    expect(calls).toBeGreaterThan(0)
  })

  it("calls a retest when price comes back and still closes past the line", () => {
    const broke = thenClose(quiet.candles, quiet.top, 2)
    const { state } = step(broke)
    const line = trendLinePrice(quiet.pair.top, quiet.next + STEP)
    const back = step(
      thenClose(broke, line, 0.5, -0.1),
      ONLY_RECENT,
      NOTHING_DRAWN,
      state
    )
    expect(back.events).toContainEqual(
      expect.objectContaining({ kind: "retest", side: "top" })
    )
    const failed = step(
      thenClose(broke, line, -0.5),
      ONLY_RECENT,
      NOTHING_DRAWN,
      state
    )
    expect(failed.events.some((event) => event.kind === "retest")).toBe(false)
    expect(
      failed.state.retests.filter((one) => one.brokenAt === quiet.next)
    ).toEqual([])
  })

  it("does not call the same line new twice", () => {
    const at = quiet.candles.findIndex(
      (candle) => candle.openTime === quiet.pair.drawnAt.top
    )
    const redraw = (recent: string[]) =>
      stepTrendLines(
        { ...EMPTY_TREND_LINES, before: { recent, bigger: [] } },
        quiet.candles,
        at,
        ONLY_RECENT,
        NOTHING_DRAWN
      )
    const first = redraw([])
    expect(first.events.some((event) => event.kind === "new")).toBe(true)
    const pair = first.state.pairs.recent!
    const same = redraw(
      TREND_LINE_SIDES.flatMap((side) => {
        const line = pair[side]
        return line ? [trendLineKey(side, line)] : []
      })
    )
    expect(same.state.pairs.recent?.top).toEqual(pair.top)
    expect(same.events.some((event) => event.kind === "new")).toBe(false)
  })

  it("counts how many breaks kept going", () => {
    const { state } = walk(btc)
    const { count, keptGoing } = trendLineTrackRecord(state.breaks)
    expect(count).toBeGreaterThan(5)
    expect(count).toBeLessThanOrEqual(20)
    expect(keptGoing).toBeLessThanOrEqual(count)
  })

  it("does not count a break that reached the target and closed back at once", () => {
    const broke = step(thenClose(quiet.candles, quiet.top, 0.1)).state
    const line = trendLinePrice(quiet.pair.top, quiet.next + STEP)
    const far = ((quiet.top - quiet.bottom) / quiet.top) * 100 + 1
    const candles = thenClose(quiet.candles, quiet.top, 0.1)
    const both = step(
      thenClose(candles, line, -0.5, far),
      ONLY_RECENT,
      NOTHING_DRAWN,
      broke
    )
    const reached = step(
      thenClose(candles, line, far),
      ONLY_RECENT,
      NOTHING_DRAWN,
      broke
    )
    const outcome = (state: TrendLineState) =>
      state.breaks.find((one) => one.time === quiet.next)?.keptGoing
    expect(outcome(both.state)).toBe(false)
    expect(outcome(reached.state)).toBe(true)
  })
})

describe("a line that was kept", () => {
  const own = (by: number): Drawing => ({
    id: "mine",
    alert: null,
    shape: {
      kind: "trendline",
      from: {
        ...quiet.pair.top.from,
        price: quiet.pair.top.from.price * (1 + by),
      },
      to: { ...quiet.pair.top.to, price: quiet.pair.top.to.price * (1 + by) },
    },
  })
  const kept = {
    ...quiet.state,
    pairs: { bigger: null, recent: { ...quiet.pair, kept: { top: "mine" } } },
  }
  const broken = (drawings: Drawing[]) =>
    step(
      thenClose(quiet.candles, quiet.top, 0.5),
      ONLY_RECENT,
      { ...NOTHING_DRAWN, drawings },
      kept
    )

  it("still breaks where it was kept", () => {
    expect(broken([own(0)]).events.some((e) => e.kind === "break")).toBe(true)
  })

  it("says nothing once it was dragged away", () => {
    const moved = broken([own(0.2)])
    expect(moved.events.some((e) => e.kind === "break")).toBe(false)
    expect(moved.state.breaks).toEqual(quiet.state.breaks)
  })

  it("goes back to the code when it is deleted", () => {
    expect(broken([]).events.some((e) => e.kind === "break")).toBe(true)
  })
})

describe("swapping a line", () => {
  it("draws another line, leaves the other side, and runs out", () => {
    let state: TrendLineState | null = quiet.state
    const seen = new Set<string>()
    for (;;) {
      const line = state.pairs.recent!.top!
      const key = `${line.from.time}:${line.to.time}`
      expect(seen.has(key)).toBe(false)
      seen.add(key)
      expect(state.pairs.recent!.bottom).toEqual(quiet.pair.bottom)
      const next = swapTrendLine(
        state,
        quiet.candles,
        ONLY_RECENT,
        "recent",
        "top"
      )
      if (!next) break
      state = next
    }
    expect(seen.size).toBeGreaterThan(1)
  })

  it("forgets a side's swaps once the line they led to breaks", () => {
    let state = quiet.state
    for (const side of TREND_LINE_SIDES) {
      state =
        swapTrendLine(state, quiet.candles, ONLY_RECENT, "recent", side) ?? state
    }
    const { top, bottom, swapped } = state.pairs.recent!
    expect(swapped).toHaveLength(2)

    const middle = (quiet.top + quiet.bottom) / 2
    const calm = step(
      thenClose(quiet.candles, middle, 0),
      ONLY_RECENT,
      NOTHING_DRAWN,
      state
    )
    expect(calm.state.pairs.recent?.swapped).toEqual(swapped)

    const broke = step(
      thenClose(quiet.candles, trendLinePrice(top!, quiet.next), 0.1),
      ONLY_RECENT,
      NOTHING_DRAWN,
      state
    )
    expect(broke.state.pairs.recent?.swapped).toEqual([
      trendLineKey("bottom", quiet.pair.bottom),
    ])
    expect(bottom).not.toEqual(quiet.pair.bottom)
  })
})

describe("where two lines meet", () => {
  const line = (from: number, to: number) => ({
    from: { time: 0, price: from },
    to: { time: 100, price: to },
  })
  it("reads the crossing, and none for lines that spread", () => {
    expect(trendLinesMeetAt(line(20, 15), line(0, 5), 100)).toBeCloseTo(200)
    expect(trendLinesMeetAt(line(20, 25), line(0, 5), 100)).toBeNull()
  })
})
