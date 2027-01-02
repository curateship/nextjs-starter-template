import type { ProtocolId } from "@/lib/protocols/contracts"
import { formatPrice, formatUsd, formatWholeUsd } from "@/lib/trade/format"

/**
 * Copying a trader, in the app's own words. Browser-safe: the limits, the
 * shapes, the checks on what a copier types, and the one decision every trader
 * trade goes through. The server (`@/server/trade/copy-*.ts`) reads and writes
 * the rows and places the orders.
 *
 * `workspace/docs/copy-trade/copying.md` is the plain-words version.
 */

/**
 * The exchanges real money may copy on. Tyler, 25 Sep 2026: Hyperliquid only,
 * because it tells Trade about a trade within seconds.
 */
export const REAL_MONEY_COPY_PROTOCOLS: readonly ProtocolId[] = ["hyperliquid"]

/** The price may move this far past the trader's before a copy is skipped. */
export const COPY_PRICE_ALLOWANCE_DEFAULT = 0.01
export const COPY_PRICE_ALLOWANCE_MAX = 0.05

/**
 * A market must trade at least this much a day to be copied, so a trader
 * cannot buy a thin coin, let the copiers push its price up, and sell to them.
 */
export const COPY_MIN_DAILY_VOLUME_USD = 1_000_000

/**
 * Copied orders on one market never add up to more than this share of what
 * the market traded in the last day: 1 dollar in every 100.
 */
export const COPY_MAX_SHARE_OF_DAILY_VOLUME = 0.01

/**
 * A trade heard later than this is too old to copy. Hyperliquid pushes a
 * trade within seconds; the slowest exchange Trade reads by asking is asked
 * every two minutes.
 */
export const COPY_MAX_LATE_MS = 5 * 60_000

export const COPY_DOLLARS_MIN = 10
export const COPY_DOLLARS_MAX = 100_000
export const COPY_PERCENT_MIN = 0.1
export const COPY_PERCENT_MAX = 100
export const COPY_COINS_MAX = 50

/** Which of the trader's trades are copied. */
export const COPY_SIDES = ["both", "long", "short"] as const
export type CopySide = (typeof COPY_SIDES)[number]
export const COPY_SIDE_LABELS: Record<CopySide, string> = {
  both: "Longs and shorts",
  long: "Longs only",
  short: "Shorts only",
}

/**
 * What a copy does when the trader adds to a position. Stay the same buys once,
 * as the trader opens (Tyler, 1 Jan 2027: "if a trader add more to position,
 * my position stays the same").
 */
export const COPY_ADDS = ["same", "again"] as const
export type CopyAdds = (typeof COPY_ADDS)[number]
export const COPY_ADDS_LABELS: Record<CopyAdds, string> = {
  same: "Stay the same",
  again: "Buy again",
}

/** What a copy does when the trader sells part of a position. */
export const COPY_PART_SALES = ["share", "keep"] as const
export type CopyPartSales = (typeof COPY_PART_SALES)[number]
export const COPY_PART_SALES_LABELS: Record<CopyPartSales, string> = {
  share: "Sell the same share",
  keep: "Keep all until they are out",
}

/** What one order of a copy was for: its first buy of a position, one more, or a sale. */
export type CopyOrderPart = "open" | "add" | "sell"

/** The highest limit Most trades a day takes. */
export const COPY_TRADES_PER_DAY_MAX = 500

/** The most a copy can ask a trader to have put in before it copies them. */
export const COPY_MIN_TRADER_USD_MAX = 100_000_000

/** What a copier chooses in the Copy window. */
export type CopySettings = {
  /** One of the copier's own Hyperliquid wallets. */
  walletId: string
  /** What one buy puts in, unless the size is a percent. */
  dollarsPerTrade: number
  /** What one buy puts in as a percent of what the wallet is worth, or null for dollars. */
  percentPerTrade: number | null
  /** When the trader adds. */
  adds: CopyAdds
  /** When the trader sells part. */
  partSales: CopyPartSales
  /** Paused, it still sells when the trader sells. It never buys then. */
  sellsPaused: boolean
  /** The most money in copied positions at once. */
  maxOpenUsd: number
  /** The highest leverage the copier accepts. */
  maxLeverage: number
  /** Market ids to copy, or null for every coin. */
  coins: string[] | null
  /** Market ids to leave out. Only one of the two lists is filled in. */
  coinsOut?: string[] | null
  /** Longs, shorts or both. Both when absent. */
  side?: CopySide
  /** The least the trader must have put in, or null for any size. */
  minTraderUsd?: number | null
  /** How far the price may move past the trader's, as a share of it. */
  priceAllowance: number
  /** Copying pauses once copied trades have lost this many dollars. */
  lossLimitUsd: number | null
  /** The most trades it opens in one Toronto day, or null for no limit. Adds and sales never count. */
  tradesPerDay: number | null
  /** With practice money, the bell rings for its trades. A real wallet always rings. */
  practiceBell: boolean
}

export type CopyStatus = "active" | "paused" | "stopped"

/** The first thing wrong with a copy's settings, or null. */
export function copySettingsProblem(
  settings: CopySettings
): { field: keyof CopySettings; message: string } | null {
  const { dollarsPerTrade, percentPerTrade, maxOpenUsd, maxLeverage } = settings
  if (!settings.walletId) {
    return { field: "walletId", message: "Pick the wallet the copies go in." }
  }
  if (
    percentPerTrade !== null &&
    !(percentPerTrade >= COPY_PERCENT_MIN && percentPerTrade <= COPY_PERCENT_MAX)
  ) {
    return {
      field: "percentPerTrade",
      message: `The percent per trade must be between ${COPY_PERCENT_MIN} and ${COPY_PERCENT_MAX}.`,
    }
  }
  if (
    !Number.isFinite(dollarsPerTrade) ||
    dollarsPerTrade < COPY_DOLLARS_MIN ||
    dollarsPerTrade > COPY_DOLLARS_MAX
  ) {
    return {
      field: "dollarsPerTrade",
      message: `Dollars per trade must be between ${formatWholeUsd(COPY_DOLLARS_MIN)} and ${formatWholeUsd(COPY_DOLLARS_MAX)}.`,
    }
  }
  // A percent comes to another number of dollars each day, so there is none to compare with.
  const oneTradeUsd = percentPerTrade === null ? dollarsPerTrade : COPY_DOLLARS_MIN
  if (!Number.isFinite(maxOpenUsd) || maxOpenUsd < oneTradeUsd) {
    return {
      field: "maxOpenUsd",
      message:
        percentPerTrade === null
          ? "The most in copied positions at once must be at least one trade's dollars."
          : `The most in copied positions at once must be at least ${formatWholeUsd(COPY_DOLLARS_MIN)}.`,
    }
  }
  if (maxOpenUsd > COPY_DOLLARS_MAX * 10) {
    return {
      field: "maxOpenUsd",
      message: `The most in copied positions at once can be up to ${formatWholeUsd(COPY_DOLLARS_MAX * 10)}.`,
    }
  }
  if (!Number.isFinite(maxLeverage) || maxLeverage < 1 || maxLeverage > 100) {
    return {
      field: "maxLeverage",
      message: "The highest leverage must be between 1x and 100x.",
    }
  }
  if (settings.coins !== null) {
    if (settings.coins.length === 0) {
      return {
        field: "coins",
        message: "Pick at least one coin, or copy every coin.",
      }
    }
    if (settings.coins.length > COPY_COINS_MAX) {
      return {
        field: "coins",
        message: `A copy can list up to ${COPY_COINS_MAX} coins.`,
      }
    }
  }
  if (settings.coinsOut) {
    if (settings.coins !== null) {
      return {
        field: "coinsOut",
        message: "List coins to copy or coins to leave out, not both.",
      }
    }
    if (settings.coinsOut.length === 0) {
      return {
        field: "coinsOut",
        message: "Pick at least one coin to leave out, or copy every coin.",
      }
    }
    if (settings.coinsOut.length > COPY_COINS_MAX) {
      return {
        field: "coinsOut",
        message: `A copy can leave out up to ${COPY_COINS_MAX} coins.`,
      }
    }
  }
  const least = settings.minTraderUsd ?? null
  if (
    least !== null &&
    (!Number.isFinite(least) || least <= 0 || least > COPY_MIN_TRADER_USD_MAX)
  ) {
    return {
      field: "minTraderUsd",
      message: `The least a trader puts in must be between $1 and ${formatWholeUsd(COPY_MIN_TRADER_USD_MAX)}, or left empty.`,
    }
  }
  if (
    !Number.isFinite(settings.priceAllowance) ||
    settings.priceAllowance <= 0 ||
    settings.priceAllowance > COPY_PRICE_ALLOWANCE_MAX
  ) {
    return {
      field: "priceAllowance",
      message: "The price allowance must be between $0.01 and $5 in every $100.",
    }
  }
  if (
    settings.lossLimitUsd !== null &&
    (!Number.isFinite(settings.lossLimitUsd) || settings.lossLimitUsd <= 0)
  ) {
    return {
      field: "lossLimitUsd",
      message: "The loss limit must be more than $0, or left empty.",
    }
  }
  const { tradesPerDay } = settings
  if (
    tradesPerDay !== null &&
    !(Number.isInteger(tradesPerDay) && tradesPerDay >= 1 && tradesPerDay <= COPY_TRADES_PER_DAY_MAX)
  ) {
    return {
      field: "tradesPerDay",
      message: `Most trades a day must be a whole number from 1 to ${COPY_TRADES_PER_DAY_MAX}, or left empty.`,
    }
  }
  return null
}

/** "$1 in every $100", the way the window and the Journal say an allowance. */
export function allowanceWords(allowance: number): string {
  const dollars = Number((allowance * 100).toFixed(2))
  return `$${dollars} in every $100`
}

// ----- What one trader trade means for one copy -----------------------------

/** Below this many coins a position is the exchange's rounding, not a holding. */
const DUST = 1e-9

/**
 * One copy's view of one market: how much of it the trader held the last time
 * the copy acted on it. Signed coins, long positive. A leg exists only for a
 * position the trader opened while the copy was running.
 */
export type CopyLeg = {
  traderSz: number
  /**
   * The trader is in, and has not put in the copy's smallest amount yet, so
   * the copier holds nothing of it. The add that reaches it opens the copy.
   */
  waiting?: boolean
}

/** The trader's trade on one market, all its fills together. */
export type TraderMove = {
  /** Signed coins the trade moved: a buy is positive. */
  delta: number
  /** Size-weighted price of the trade. */
  px: number
  /**
   * What the trader held before the trade, signed, when the exchange's own
   * record of it says so. Absent when it has to be worked out.
   */
  heldBefore?: number
  /**
   * What the trader holds after the trade, signed, read from the exchange.
   * Null when the read failed.
   */
  heldAfter: number | null
  /** The venue's own words for the first fill: "Open Long", "Close Short". */
  dir: string
}

type CopyDecision =
  /** Open or add: the copier puts one trade's dollars in on this side. */
  | { kind: "open"; side: "buy" | "sell"; leg: CopyLeg; adding: boolean }
  /**
   * Take this share of the copier's position off. `turned` is a trader who
   * went from long to short or back in one trade: the copy closes, and the
   * new side is not copied, because a copy only opens from nothing.
   */
  | { kind: "reduce"; share: number; leg: CopyLeg | null; turned?: boolean }
  /** Nothing to copy, and the reason is worth a Journal row. */
  | { kind: "skip"; reason: "held-before" }
  /** Nothing to copy, and nothing to say: a close of a position never followed. */
  | { kind: "ignore" }

function sign(value: number): number {
  return Math.abs(value) <= DUST ? 0 : value > 0 ? 1 : -1
}

/**
 * What the copy does about the trader's trade on one market.
 *
 * **The trader's own position is the count.** What they held before the trade
 * is what they hold now less what the trade moved, read from the exchange
 * after the trade. That makes "closed half" exact whatever happened before
 * the copy began. When the read failed, the leg's own memory stands in, and
 * with no leg either, the venue's own "Open" or "Close" decides.
 *
 * **A position held before the copy began is not followed.** Its adds are
 * skipped with a reason, and its closes are ignored, because the copier never
 * had the piece they would be closing.
 */
export function decideCopy(
  leg: CopyLeg | null,
  move: TraderMove
): CopyDecision {
  if (Math.abs(move.delta) <= DUST) return { kind: "ignore" }
  const before =
    move.heldBefore !== undefined
      ? move.heldBefore
      : move.heldAfter !== null
      ? move.heldAfter - move.delta
      : leg !== null
        ? leg.traderSz
        : move.dir.startsWith("Open")
          ? 0
          : null
  if (before === null) return { kind: "ignore" }
  const after = move.heldAfter ?? before + move.delta
  const side = move.delta > 0 ? "buy" : "sell"

  if (leg === null) {
    // Opened from nothing while the copy runs: a new position to follow.
    if (sign(before) === 0) {
      if (sign(after) === 0) return { kind: "ignore" }
      return { kind: "open", side, leg: { traderSz: after }, adding: false }
    }
    // Held before the copy began. Adding to it is a trade the copier cannot
    // mirror without the first part; taking from it is nothing of theirs.
    if (sign(after) === sign(before) && Math.abs(after) > Math.abs(before)) {
      return { kind: "skip", reason: "held-before" }
    }
    return { kind: "ignore" }
  }

  // Followed, but the trader was flat or on the other side before this trade:
  // the copy missed the close. What the copier holds of it goes.
  if (sign(before) === 0 || sign(before) !== sign(leg.traderSz)) {
    return { kind: "reduce", share: 1, leg: null }
  }
  // The same side and bigger is an add.
  if (sign(after) === sign(before) && Math.abs(after) > Math.abs(before)) {
    return { kind: "open", side, leg: { traderSz: after }, adding: !leg.waiting }
  }
  if (sign(after) === 0) return { kind: "reduce", share: 1, leg: null }
  if (sign(after) !== sign(before)) {
    return { kind: "reduce", share: 1, leg: null, turned: true }
  }
  const share = (Math.abs(before) - Math.abs(after)) / Math.abs(before)
  return {
    kind: "reduce",
    share: Math.min(1, Math.max(0, share)),
    leg: { traderSz: after },
  }
}

// ----- What the copier's own choices rule out ---------------------------------

/** One of the trader's trades, as far as the copier's choices look at it. */
type TradeToCopy = {
  marketId: string
  /** The side of the position, whichever way this piece of it traded. */
  direction: "long" | "short"
  /** Dollars the trader has in the position after this trade. */
  traderUsd: number
}

const listed = (list: readonly string[], marketId: string) =>
  list.some((coin) => coin.toLowerCase() === marketId.toLowerCase())

/** "$200", or "2% of the wallet", as a copy's facts and a set's row say it. */
export const copySizeWords = (
  choices: Pick<CopySettings, "dollarsPerTrade" | "percentPerTrade">
): string =>
  choices.percentPerTrade === null
    ? formatWholeUsd(choices.dollarsPerTrade)
    : `${choices.percentPerTrade}% of the wallet`

/**
 * Why the copier's own choices leave this trade out, or null. The engine asks
 * it before every copy, and "If you had copied" asks it of the past, so both
 * answer the same.
 */
export function skipByChoice(
  choices: Pick<CopySettings, "coins" | "coinsOut" | "side" | "minTraderUsd">,
  trade: TradeToCopy
): CopySkip | null {
  if (choices.coins !== null && !listed(choices.coins, trade.marketId)) {
    return { kind: "not-on-list" }
  }
  if (choices.coinsOut && listed(choices.coinsOut, trade.marketId)) {
    return { kind: "left-out" }
  }
  const side = choices.side ?? "both"
  if (side !== "both" && side !== trade.direction) {
    return { kind: "side", direction: trade.direction }
  }
  const least = choices.minTraderUsd ?? null
  if (least !== null && trade.traderUsd < least) {
    return { kind: "small-trade", traderUsd: trade.traderUsd, minTraderUsd: least }
  }
  return null
}

// ----- Why a copy was skipped, in plain words ---------------------------------

export type CopySkip =
  | { kind: "held-before" }
  | { kind: "turned" }
  | { kind: "late"; minutes: number }
  | { kind: "not-on-list" }
  | { kind: "left-out" }
  | { kind: "side"; direction: "long" | "short" }
  | { kind: "small-trade"; traderUsd: number; minTraderUsd: number }
  | { kind: "day-limit"; tradesPerDay: number }
  | { kind: "thin-market"; volumeUsd: number }
  | { kind: "market-share"; copiedUsd: number; volumeUsd: number }
  | { kind: "leverage"; traderLeverage: number; maxLeverage: number }
  | { kind: "leverage-unknown" }
  | { kind: "trader-out" }
  | { kind: "price-moved"; traderPx: number; nowPx: number; allowance: number }
  | { kind: "cap"; wouldBeUsd: number; maxOpenUsd: number }
  | { kind: "budget"; wouldBeUsd: number; budgetUsd: number }
  | { kind: "own-position" }
  | { kind: "other-copy"; otherTrader: string }
  | { kind: "still-opening" }
  | { kind: "still-closing" }
  | { kind: "still-selling" }
  | { kind: "copier-closed" }
  | { kind: "too-small"; detail: string }
  | { kind: "small-percent"; percent: number; usd: number; minUsd: number }
  | { kind: "worth-unknown" }
  | { kind: "no-price" }
  | { kind: "failed"; detail: string }

/**
 * The Journal's sentence for a skipped copy. The trader and the coin are named
 * by the row around it, so the sentence starts with what happened.
 */
export function copySkipWords(
  skip: CopySkip,
  trader: string,
  coin: string
): string {
  switch (skip.kind) {
    case "held-before":
      return `${trader}'s ${coin} position began before your copy followed it, so adding to it is not copied.`
    case "turned":
      return `${trader} turned ${coin} round to the other side. Your copy closed, and the new side is not copied, because a copy only opens from nothing.`
    case "late":
      return `Trade heard about ${trader}'s ${coin} trade ${skip.minutes} minutes after it happened, too late to copy.`
    case "not-on-list":
      return `${coin} is not on your list of coins to copy.`
    case "left-out":
      return `${coin} is on your list of coins to leave out.`
    case "side":
      return `This was a ${skip.direction}, and you copy ${skip.direction === "long" ? "shorts" : "longs"} only.`
    case "small-trade":
      return `${trader} had put ${formatWholeUsd(skip.traderUsd)} into ${coin}. You copy trades of ${formatWholeUsd(skip.minTraderUsd)} or more, so the copy starts if they add enough.`
    case "day-limit":
      return `Your copy already opened ${skip.tradesPerDay} ${skip.tradesPerDay === 1 ? "trade" : "trades"} today. It opens new ones again after midnight.`
    case "thin-market":
      return `${coin} traded ${formatWholeUsd(skip.volumeUsd)} in the last day. Copying needs a market that trades at least ${formatWholeUsd(COPY_MIN_DAILY_VOLUME_USD)} a day.`
    case "market-share":
      return `Copies of ${coin} already came to ${formatWholeUsd(skip.copiedUsd)} today. Copies may be at most $1 in every $100 ${coin} trades, which is ${formatWholeUsd(skip.volumeUsd * COPY_MAX_SHARE_OF_DAILY_VOLUME)}.`
    case "leverage":
      return `${trader} used ${skip.traderLeverage}x, above the ${skip.maxLeverage}x you accept.`
    case "leverage-unknown":
      return `Trade could not read how much leverage ${trader} used on ${coin}, so the copy did not start.`
    case "trader-out":
      return `${trader} had already closed ${coin} by the time Trade looked, so there was nothing left to copy.`
    case "price-moved":
      return `${coin} moved from ${formatPrice(skip.traderPx)} to ${formatPrice(skip.nowPx)} before the copy could start, more than the ${allowanceWords(skip.allowance)} you allow.`
    case "cap":
      return `This copy would bring your copied positions to ${formatWholeUsd(skip.wouldBeUsd)}, above your ${formatWholeUsd(skip.maxOpenUsd)} limit.`
    case "budget":
      return `This copy would bring the money in all your copies to ${formatWholeUsd(skip.wouldBeUsd)}, above the ${formatWholeUsd(skip.budgetUsd)} you allow.`
    case "other-copy":
      return `Your copy of ${skip.otherTrader} already has ${coin}, and the first trader keeps the coin.`
    case "still-opening":
      return `Your copy of this ${coin} position is still buying, so ${trader}'s add is not copied.`
    case "still-closing":
      return `Your copy of the last ${coin} trade was still closing, so ${trader}'s new one is not copied.`
    case "still-selling":
      return `Your copy was still selling part of its ${coin}, so ${trader}'s add is not copied.`
    case "own-position":
      return `Your wallet already holds ${coin} or has an order working on it, and a copy never mixes with your own trades.`
    case "copier-closed":
      return `Your copy holds none of this ${coin} position any more, so ${trader}'s add is not copied.`
    case "too-small":
      return skip.detail
    case "small-percent":
      return `${skip.percent}% of your wallet is ${formatUsd(skip.usd)}, and the smallest order here is ${formatUsd(skip.minUsd)}.`
    case "worth-unknown":
      return `Trade could not read what your wallet is worth, so it could not work out the size of the ${coin} copy.`
    case "no-price":
      return `Trade could not read ${coin}'s price, so the copy did not start.`
    case "failed":
      return `The copy could not be placed: ${skip.detail}`
  }
}

// ----- Pauses ---------------------------------------------------------------

export type CopyPauseReason =
  | "trader-private"
  | "trader-stopped-copying"
  | "admin-stopped"
  | "key-not-working"
  | "loss-limit"
  | "real-money-off"
  | "wallet-gone"
  | "you-paused"

/** The pauses a copy can go on selling through. In any other, its wallet can't trade. */
export const COPY_SELLING_PAUSES: readonly CopyPauseReason[] = ["you-paused", "loss-limit"]

/** Whether a copy paused for this reason goes on selling when its trader does. */
export const sellsInPause = (reason: CopyPauseReason | null, sellsPaused: boolean) =>
  sellsPaused && reason !== null && COPY_SELLING_PAUSES.includes(reason)

/** What happens to a paused copy's positions, as its notice and its record say it. */
export const pausedPositionsWords = (stillSells: boolean) =>
  stillSells
    ? "It still sells when the trader sells, and buys nothing."
    : "Your copied positions stay open until you close them."

/**
 * Why a copy paused, as the notice and Copying say it. Nothing pauses for the
 * first three any more: they were about a member copied, and old rows still
 * carry them.
 */
export function copyPauseWords(reason: CopyPauseReason, trader: string): string {
  switch (reason) {
    case "trader-private":
      return `${trader}'s profile is no longer public.`
    case "trader-stopped-copying":
      return `${trader} switched copying off.`
    case "admin-stopped":
      return `Trade stopped new copies of ${trader}.`
    case "key-not-working":
      return "Your wallet's key stopped working. Save a new key to copy again."
    case "loss-limit":
      return "Your copied trades lost more than the limit you set."
    case "real-money-off":
      return "Copying with real money is switched off. Practice wallets can still copy."
    case "wallet-gone":
      return "The wallet the copies went in was removed or switched off."
    case "you-paused":
      return "You paused it."
  }
}

// ----- What the screens show ------------------------------------------------

/** A copy that did not happen, as the copier's Journal lists it. */
export type CopyNote = {
  id: string
  walletId: string
  marketKey: string
  traderHandle: string
  /** The Hyperliquid address copied, or null once the copy is gone. */
  traderAddress: string | null
  note: string
  at: number
}
