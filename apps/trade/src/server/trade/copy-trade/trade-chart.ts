import { tradeInterval, tradeWindow } from "@/lib/copy-trade/trade-window"
import { CANDLE_INTERVALS, type CandleBar, type CandleInterval } from "@/lib/protocols/contracts"
import { isTraderReadRefused, READ_COST, traderMarketKey } from "@/server/protocols/hyperliquid/trader-reads"
import { ensureCandleCoverage, loadStoredCandles } from "@/server/trade/candle-store"
import { askHyperliquid } from "@/server/trade/copy-trade/read-allowance"
import { resolveHistorySource } from "@/server/trade/history-source"

export type TradeCandles = { interval: CandleInterval; bars: CandleBar[] }

/** Fewer than this draws no picture, so the next timeframe up is tried. */
const ENOUGH_BARS = 10

/**
 * The candles around one finished trade, through the candle store, so a coin
 * already kept costs nothing.
 *
 * Most coins are read from Binance or Dukascopy, which cost Hyperliquid
 * nothing. A coin only Hyperliquid has is asked for inside Copy trade's own
 * allowance. Hyperliquid keeps few of its fast candles, so an old trade there
 * falls back to a slower timeframe.
 */
export async function loadTradeCandles(trade: {
  marketId: string
  openedAt: number
  closedAt: number
}): Promise<TradeCandles> {
  const own = traderMarketKey(trade.marketId)
  const source = await resolveHistorySource(own)
  const key = source ?? own
  const first = CANDLE_INTERVALS.indexOf(tradeInterval(trade))
  let interval: CandleInterval = CANDLE_INTERVALS[first]
  for (const next of CANDLE_INTERVALS.slice(first)) {
    interval = next
    const { from, to } = tradeWindow(trade, interval, Date.now())
    const fill = () => ensureCandleCoverage(key, interval, from, to)
    if (source) await fill()
    else {
      await askHyperliquid(fill, {
        cost: READ_COST.candles,
        who: "person",
        waitMs: 20_000,
        isRefused: isTraderReadRefused,
      })
    }
    const bars = await loadStoredCandles(key, interval, from, to)
    if (bars.length >= ENOUGH_BARS) return { interval, bars }
  }
  return { interval, bars: [] }
}
