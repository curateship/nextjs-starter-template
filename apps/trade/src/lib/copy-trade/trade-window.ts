import { CANDLE_INTERVALS, type CandleBar, type CandleInterval } from "@/lib/protocols/contracts"
import { intervalMs } from "@/lib/trade/chart-history"
import { DEFAULT_MARGIN_BOTTOM, DEFAULT_MARGIN_TOP, type ChartView } from "@/lib/trade/chart-view"

/**
 * Which candles a finished trade is drawn on, and where the chart opens.
 *
 * The finest timeframe that keeps the trade itself inside `TRADE_BARS`
 * candles, so a ten-minute trade is read on 1m and a three-week one on 1h.
 * Nothing here talks to a clock; `now` is handed in.
 */
const TRADE_BARS = 300
/** Candles read on each side of the trade, room to scroll and see it in its market. */
const ROOM_BARS = 250

export type TradeSpan = { openedAt: number; closedAt: number }
export type TradeCandles = { interval: CandleInterval; bars: CandleBar[] }

export function tradeInterval({ openedAt, closedAt }: TradeSpan): CandleInterval {
  return (
    CANDLE_INTERVALS.find((interval) => (closedAt - openedAt) / intervalMs(interval) <= TRADE_BARS) ??
    CANDLE_INTERVALS[CANDLE_INTERVALS.length - 1]
  )
}

/** The stretch of candles to read, whole candles only and none that is still open. */
export function tradeWindow(span: TradeSpan, interval: CandleInterval, now: number): { from: number; to: number } {
  const step = intervalMs(interval)
  return {
    from: Math.floor(span.openedAt / step - ROOM_BARS) * step,
    to: Math.min(Math.ceil(span.closedAt / step + ROOM_BARS), Math.floor(now / step)) * step,
  }
}

/** The chart zoomed to the trade, with room on both sides. */
export function tradeView(span: TradeSpan, interval: CandleInterval, newest: number): ChartView {
  const step = intervalMs(interval)
  const bars = Math.max(1, (span.closedAt - span.openedAt) / step)
  const room = Math.max(15, bars * 0.75)
  return {
    bars: Math.round(bars + room * 2),
    gap: Math.round((newest - span.closedAt) / step - room),
    marginTop: DEFAULT_MARGIN_TOP,
    marginBottom: DEFAULT_MARGIN_BOTTOM,
  }
}
