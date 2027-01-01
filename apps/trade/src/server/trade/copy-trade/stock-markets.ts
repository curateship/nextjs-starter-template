import { loadRawMarketCatalog } from "@/server/protocols/market-catalog"

/** New stocks are listed now and then, and one counted a day late changes no label. */
const KEPT_MS = 86_400_000
/** After a failure, so a wallet read a second does not ask each time. */
const TRY_AGAIN_MS = 10 * 60_000

let markets: ReadonlySet<string> | null = null
let askAgainAt = 0

/**
 * Every stock and stock index market on Hyperliquid, by the market list's own
 * kinds, for the Trades stocks label. Asked at most once a day. When it can't
 * be read the last answer stands, and with none the answer is null, which is
 * never the same as no stocks.
 */
export async function stockMarkets(now = Date.now()): Promise<ReadonlySet<string> | null> {
  if (now < askAgainAt) return markets
  askAgainAt = now + TRY_AGAIN_MS
  try {
    const { rows } = await loadRawMarketCatalog("hyperliquid", "mainnet")
    const found = rows.filter(({ category }) => category === "stocks" || category === "indices")
    // The kinds are a question of their own, and without its answer nothing is a stock.
    if (found.length > 0) {
      markets = new Set(found.map((row) => row.marketId))
      askAgainAt = now + KEPT_MS
    }
  } catch (error) {
    console.warn("[copy-trade] which markets are stocks could not be read", error)
  }
  return markets
}
