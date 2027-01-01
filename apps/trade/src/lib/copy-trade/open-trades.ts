import type { CopyFill } from "@/lib/copy-trade/copies"

/**
 * What a copy still holds on one market, at the price now. The trading engine
 * writes it every few seconds (`server/trade/copy-trade/open-trades.ts`),
 * because only the engine hears prices, and the website adds it up.
 */
export type OpenTrade = {
  /** When the copy bought into the position. */
  openedAt: number
  /** The copy's own coins, a short with a minus. None once it sold them, or you did. */
  coins: number
  /** The last price heard, or null before any was. */
  px: number | null
  pxAt: number | null
  /** Up or down on those coins, before fees. Null before a price was heard. */
  openUsd: number | null
  /** The day in Toronto the next two are the start of. */
  day: string
  dayCoins: number
  /** Up or down on them at midnight, which Today is counted from. */
  dayUsd: number | null
}

/** The engine writes every 5 seconds, so a price older than this is not one of now. */
const PRICE_GOOD_MS = 2 * 60_000

/** Whether an open trade can be counted: it is gone, or its price is one of now. */
export const isPriced = (trade: Pick<OpenTrade, "coins" | "openUsd" | "pxAt">, now: number) =>
  trade.coins === 0 || (trade.openUsd !== null && trade.pxAt !== null && now - trade.pxAt <= PRICE_GOOD_MS)

/**
 * An open trade as the engine saves it, from what it saved before. Without a
 * new price the last one stays, with its time.
 */
export function measureOpenTrade(
  before: OpenTrade | undefined,
  seen: {
    openedAt: number
    coins: number
    /** What one coin cost, or null while the copy holds none. */
    cost: number | null
    px: number | null
    at: number
    today: string
    dayStart: number
  }
): OpenTrade {
  const { openedAt, coins, cost, at, today } = seen
  const px = seen.px ?? before?.px ?? null
  const openUsd = coins === 0 ? 0 : px === null || cost === null ? null : coins * (px - cost)
  const day =
    before?.day === today
      ? { dayCoins: before.dayCoins, dayUsd: before.dayUsd }
      : before
        ? // The last look before midnight.
          { dayCoins: before.coins, dayUsd: before.openUsd }
        : // One from before Trade measured these counts from now on.
          openedAt >= seen.dayStart
          ? { dayCoins: 0, dayUsd: 0 }
          : { dayCoins: coins, dayUsd: openUsd }
  return {
    openedAt,
    coins,
    px,
    pxAt: seen.px === null ? (before?.pxAt ?? null) : at,
    openUsd,
    day: today,
    dayCoins: day.dayCoins,
    dayUsd: day.dayUsd ?? openUsd,
  }
}

/**
 * How much one market moved for a copy since midnight, beside what its sales
 * banked. Null when its price can't be read.
 *
 * A sale banks the whole trade, yesterday's part of it too, so what the coins
 * were up at midnight comes off. Coins you sold yourself bank nothing here, so
 * their part of it is left out with them.
 */
export function movedToday(
  trade: OpenTrade,
  fills: readonly Pick<CopyFill, "side" | "sz" | "at">[],
  dayStart: number,
  today: string,
  now: number
): number | null {
  if (!isPriced(trade, now)) return null
  // Not looked at since midnight, so what it is up now is what it began the day with.
  if (trade.day !== today) return 0
  const held = Math.abs(trade.dayCoins)
  if (held === 0) return trade.openUsd
  const reopened = trade.openedAt >= dayStart
  const side = Math.sign(trade.dayCoins)
  const traded = fills
    .filter((fill) => fill.at >= dayStart && (!reopened || fill.at < trade.openedAt))
    .reduce((sum, fill) => sum + side * (fill.side === "buy" ? fill.sz : -fill.sz), 0)
  const byHand = Math.max(0, held + traded - (reopened ? 0 : Math.abs(trade.coins)))
  const share = 1 - Math.min(1, byHand / held)
  return (trade.openUsd ?? 0) - (trade.dayUsd ?? 0) * share
}
