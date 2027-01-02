import { copySettingsProblem, type CopySettings } from "@/lib/trade/copy/copy-rules"
import { loadRawMarketCatalog } from "@/server/protocols/market-catalog"

/** What a person chose, checked before it is saved, for a copy and for a set of trade rules. */

const COINS_UNREAD = "Hyperliquid's list of coins could not be read. Try again in a minute."

/** A refusal whose sentence the screen shows as it is. */
export const refuse = (sentence: string, cause?: unknown) => new Error(`COPY_INPUT:${sentence}`, { cause })

/**
 * The coins by Hyperliquid's own names, however they were typed. A mistyped
 * coin would never be copied, or never be left out, and nothing would say so.
 */
async function realNames({ coins, coinsOut }: Pick<CopySettings, "coins" | "coinsOut">) {
  const asked = [...(coins ?? []), ...(coinsOut ?? [])]
  if (asked.length === 0) return { coins: coins ?? null, coinsOut: coinsOut ?? null }
  const { rows } = await loadRawMarketCatalog("hyperliquid", "mainnet").catch((error) => {
    throw refuse(COINS_UNREAD, error)
  })
  const known = new Map(rows.map((row) => [row.marketId.toLowerCase(), row.marketId]))
  const unknown = asked.filter((coin) => !known.has(coin.toLowerCase()))
  if (unknown.length > 0) {
    throw refuse(`Hyperliquid has no coin called ${unknown.join(" or ")}. Check the spelling.`)
  }
  const named = (list: string[] | null | undefined) =>
    list ? [...new Set(list.map((coin) => known.get(coin.toLowerCase()) ?? coin))] : null
  return { coins: named(coins), coinsOut: named(coinsOut) }
}

/** The choices as they are saved, or the sentence that says what is wrong with them. */
export async function checkedChoices(input: CopySettings): Promise<Omit<Required<CopySettings>, "walletId">> {
  const problem = copySettingsProblem(input)
  if (problem) throw refuse(problem.message)
  return {
    dollarsPerTrade: input.dollarsPerTrade,
    percentPerTrade: input.percentPerTrade,
    adds: input.adds,
    partSales: input.partSales,
    sellsPaused: input.sellsPaused,
    maxOpenUsd: input.maxOpenUsd,
    maxLeverage: input.maxLeverage,
    ...(await realNames(input)),
    side: input.side ?? "both",
    minTraderUsd: input.minTraderUsd ?? null,
    priceAllowance: input.priceAllowance,
    lossLimitUsd: input.lossLimitUsd,
    tradesPerDay: input.tradesPerDay,
    practiceBell: input.practiceBell,
  }
}
