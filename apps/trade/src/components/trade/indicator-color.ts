import type { IndicatorSide } from "@/lib/trade/indicators/contract"

/** The color a mark is drawn in, shared by every layer that draws one. */
export function colorOf(side: IndicatorSide): string {
  // Teal rather than the candles' own green, so a level never reads as a
  // candle; red is the theme's own red, which the down candles and every
  // loss figure use.
  return side === "up"
    ? "text-teal-600 dark:text-teal-400"
    : "text-destructive"
}
