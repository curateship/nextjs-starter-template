/** How a trader and a coin read on screen. Browser-safe. */

/** "0x85ec…2052". */
export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}

/** The name set on Hyperliquid's leaderboard, or the shortened address. */
export function traderName(trader: {
  address: string
  name: string | null
}): string {
  return trader.name || shortAddress(trader.address)
}

/** "SILVER" for `xyz:SILVER`, a market another group hosts; else the coin. */
export function marketSymbolOf(marketId: string): string {
  return marketId.slice(marketId.indexOf(":") + 1)
}
