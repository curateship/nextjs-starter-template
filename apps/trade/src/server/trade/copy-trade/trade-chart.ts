import type { TradeCandles } from "@/lib/copy-trade/trade-window"
import { isTraderReadRefused, READ_COST, traderMarketKey } from "@/server/protocols/hyperliquid/trader-reads"
import { askHyperliquid } from "@/server/trade/copy-trade/read-allowance"
import { candlesAround } from "@/server/trade/trade-candles"

/**
 * The candles around a trader's or a copy's trade. A coin only Hyperliquid has
 * is asked for inside Copy trade's own allowance.
 */
export function loadTradeCandles(trade: {
  marketId: string
  openedAt: number
  closedAt: number
}): Promise<TradeCandles> {
  return candlesAround(traderMarketKey(trade.marketId), trade, (read) =>
    askHyperliquid(read, {
      cost: READ_COST.candles,
      who: "person",
      waitMs: 20_000,
      isRefused: isTraderReadRefused,
    })
  )
}
