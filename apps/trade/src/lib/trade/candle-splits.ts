import type { CandleBar } from "@/lib/protocols/contracts"

/**
 * The arithmetic of a stock split, shared by the candle store (Dukascopy's
 * history, `server/trade/candle-store.ts`) and Hyperliquid's own stock bars
 * (`server/protocols/hyperliquid/stock-splits.ts`). Pure, so both can use it
 * without importing each other.
 */

/** When a split takes effect, and old units per new unit: 8 for eight-for-one. */
export type CandleSplit = { at: number; ratio: number }

/**
 * How far a step may sit from a whole number and still be a split. Tesla's
 * three-for-one on 25 Aug 2022 read as 2.94, because the stock also fell two
 * percent overnight.
 */
const SPLIT_TOLERANCE = 0.03
const SPLIT_MOST = 100

/**
 * The split a step from one price to the next would be, or null: a whole
 * number of two or more (or its reverse), within the tolerance above. Says
 * nothing about whether the two prices sit next to each other; the caller
 * decides that.
 *
 * The answer is old units per new unit: 5 for five-for-one, 0.1 for
 * one-for-ten.
 */
export function wholeNumberStep(before: number, after: number): number | null {
  if (!(before > 0 && after > 0)) return null
  const down = before / after
  for (const [candidate, reverse] of [
    [down, false],
    [1 / down, true],
  ] as const) {
    const whole = Math.round(candidate)
    if (
      whole >= 2 &&
      whole <= SPLIT_MOST &&
      Math.abs(candidate - whole) <= SPLIT_TOLERANCE * whole
    ) {
      return reverse ? 1 / whole : whole
    }
  }
  return null
}

/** A bar in the new units: prices divided by the ratio, volume multiplied. */
export function scaledBar(bar: CandleBar, ratio: number): CandleBar {
  return {
    openTime: bar.openTime,
    open: bar.open / ratio,
    high: bar.high / ratio,
    low: bar.low / ratio,
    close: bar.close / ratio,
    volume: bar.volume * ratio,
  }
}
