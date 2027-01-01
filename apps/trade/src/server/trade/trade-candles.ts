import { tradeInterval, tradeWindow, type TradeCandles, type TradeSpan } from "@/lib/copy-trade/trade-window"
import {
  CANDLE_INTERVALS,
  parseMarketKey,
  type MarketKey,
} from "@/lib/protocols/contracts"
import { intervalMs } from "@/lib/trade/chart-history"
import { getProtocol } from "@/server/protocols/registry"
import { ensureCandleCoverage, hasCandleCoverage, loadStoredCandles } from "@/server/trade/candle-store"
import { resolveHistorySource } from "@/server/trade/history-source"

/** Fewer than this draws no picture, so the next timeframe up is tried. */
const ENOUGH_BARS = 10

/**
 * The candles around one trade, through the candle store, so a coin already
 * kept costs nothing. The timeframe comes from how long the trade lasted. An
 * exchange keeps few of its fast candles, so an old trade falls back to a
 * slower one.
 *
 * Most coins are read from Binance or Dukascopy. `askVenue` wraps a read the
 * coin's own exchange has to answer: a coin neither has, and any coin whose
 * source won't answer and has too little kept. It is never called for candles
 * already kept, so a chart seen before needs no share of an exchange's limit.
 */
export async function candlesAround(
  own: MarketKey,
  span: TradeSpan,
  askVenue: (read: () => Promise<unknown>) => Promise<unknown>
): Promise<TradeCandles> {
  let key = (await resolveHistorySource(own)) ?? own
  let interval = tradeInterval(span)
  const ref = parseMarketKey(own)
  const kept = (ref && getProtocol(ref.protocol).markets.barsKept) ?? Infinity
  for (const next of CANDLE_INTERVALS.slice(CANDLE_INTERVALS.indexOf(interval))) {
    interval = next
    const { from, to } = tradeWindow(span, interval, Date.now())
    const stored = () => loadStoredCandles(key, interval, from, to)
    const fill = () => ensureCandleCoverage(key, interval, from, to)
    if (key !== own) {
      const answered = await fill().then(
        () => true,
        () => false
      )
      const bars = await stored()
      if (bars.length >= ENOUGH_BARS) return { interval, bars }
      if (answered) continue
      key = own
    }
    if (!(await hasCandleCoverage(key, interval, from, to))) {
      // Too old for candles this small: the exchange charges for saying so.
      if (span.openedAt < Date.now() - kept * intervalMs(interval)) continue
      await askVenue(fill)
    }
    const bars = await stored()
    if (bars.length >= ENOUGH_BARS) return { interval, bars }
  }
  return { interval, bars: [] }
}

/**
 * The candles around a Journal trade, on whichever exchange it was made. What
 * is already kept is drawn when that exchange won't answer, and the refusal is
 * only passed on when nothing is.
 */
export async function loadJournalTradeCandles(marketKey: MarketKey, span: TradeSpan): Promise<TradeCandles> {
  const ref = parseMarketKey(marketKey)
  if (!ref) throw new Error("Not a market key.")
  // An exchange with no candles of its own: the ones Trade recorded are all there are.
  const recorded = getProtocol(ref.protocol).markets.recordsOwnBars === true
  let refused: unknown = null
  const found = await candlesAround(marketKey, span, async (read) => {
    if (recorded || refused) return
    await read().catch((error: unknown) => {
      refused = error
    })
  })
  if (refused && found.bars.length === 0) throw refused
  return found
}
