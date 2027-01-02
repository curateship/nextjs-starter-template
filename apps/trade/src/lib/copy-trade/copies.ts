import {
  decideCopy,
  skipByChoice,
  type CopyLeg,
  type CopySettings,
  type CopyStatus,
} from "@/lib/trade/copy/copy-rules"
import type { TradeOrder } from "@/lib/copy-trade/round-trips"
import { TAKER_FEE_RATE } from "@/lib/trade/paper"
import { dayEnd, dayKeyOf, dayStart, type DayKey } from "@/lib/trade/pnl/periods"

/** A copy of a Hyperliquid address, as Copy trade's screens read it. */

export type CopyMoney = "practice" | "real"

/**
 * How a copy is doing, what it still holds included at the price now. Both
 * percents are of the most it may hold at once.
 */
export type CopyScore = {
  /** Markets it holds whose price can't be read now. They are in neither result. */
  unpriced: string[]
  madeUsd: number
  made: number
  /** The same trades at the prices the trader got. */
  trader: number
  copied: number
  /** How long after the trader a copy typically filled, or null before one has. */
  laterMs: number | null
  /** How much worse the price typically was, as a fraction. Better is a minus. */
  priceAway: number | null
}

export type CopyListRow = CopyScore & {
  id: string
  address: string
  name: string | null
  status: CopyStatus
  /** Why it paused, or null. */
  why: string | null
  /** Paused by Trade, such as at its loss limit, and not by Tyler. */
  pausedItself: boolean
  /** Paused, and it still sells when the trader sells. */
  stillSells: boolean
  /** Why the trader is out of Winners now, or null while they pass its rules. */
  traderLeft: string | null
  walletLabel: string
  money: CopyMoney
  settings: CopySettings
  skipped: number
  startedAt: number
  /** Made or lost since midnight in Toronto, open trades included, in percent of the same amount. */
  today: number
  /** What it banked each day, oldest first. Empty before its first finished trade. */
  days: CopyDay[]
}

export type CopiedTrade = {
  id: string
  marketId: string
  direction: "long" | "short"
  openedAt: number
  /** Null while the copy still holds it, and when it left the copy. */
  closedAt: number | null
  /** You closed it, or stopped the copy and kept it. What came after is not the copy's. */
  leftCopy: boolean
  /** Percent made on what was put in, after fees. Null when its price can't be read. */
  yours: number | null
  trader: number | null
  laterMs: number | null
  priceAway: number | null
  /** The average price it got in at, and out at once it is closed. */
  entryPx: number
  exitPx: number | null
  /** What the copy bought and sold, oldest first, beside the trader's own price and time. */
  orders: Pick<CopyFill, "side" | "px" | "sz" | "at" | "traderAt" | "traderPx">[]
}

export type SkippedTrade = { id: string; marketId: string; at: number; why: string }

/** Why a wallet cannot take a copy, or null when it can. */
export type CopyWallet = {
  id: string
  label: string
  money: CopyMoney
  refusal: string | null
}

/** One fill a copy made, with the trader's trade it answered. */
export type CopyFill = {
  fillId: string
  marketId: string
  side: "buy" | "sell"
  px: number
  sz: number
  at: number
  /** Every fee the fill cost. */
  fee: number
  /** What it banked before that fee. Zero on a fill that only bought in. */
  closedPnl: number
  traderAt: number | null
  /** Null when it answered no trade of theirs, as when a copy is stopped. */
  traderPx: number | null
}

/** How much worse a price was than the trader's: paid more, or sold for less. */
const worseBy = (fill: { side: "buy" | "sell"; px: number }, traderPx: number) =>
  (fill.side === "buy" ? fill.px / traderPx - 1 : 1 - fill.px / traderPx)

const FLAT = 1e-9

/** One side's money in a position: coins held, what they cost, what sales made. */
class Money {
  held = 0
  cost = 0
  putIn = 0
  made = 0

  /** What each coin held cost, or null with none held. */
  get paid(): number | null {
    return this.held === 0 ? null : this.cost / Math.abs(this.held)
  }

  add(signed: number, px: number): void {
    const opens = this.held === 0 || Math.sign(signed) === Math.sign(this.held)
    if (opens) {
      this.held += signed
      this.cost += Math.abs(signed) * px
      this.putIn += Math.abs(signed) * px
      return
    }
    const closing = Math.min(Math.abs(signed), Math.abs(this.held))
    const paid = this.cost / Math.abs(this.held)
    this.made += (px - paid) * closing * Math.sign(this.held)
    this.cost -= paid * closing
    this.held += Math.sign(signed) * closing
    if (Math.abs(this.held) <= FLAT) this.held = this.cost = 0
  }
}

/** One fill of a wallet on one coin, and whether the copy's order made it. */
export type WalletFill = { side: "buy" | "sell"; sz: number; at: number; byCopy: boolean }

/**
 * How many coins of a position are the copy's, by the wallet's fills since the
 * copy opened it. The copier can trade the same coin by hand meanwhile, and a
 * copy never sells what they bought.
 *
 * A sale by hand takes their own coins first and the copy's after them. So a
 * copy they closed holds nothing, also once they buy the coin again.
 *
 * A real position moves a moment before its fill is written down. Until then it
 * is not `settled`: coins that are gone without a fill are counted as the
 * copy's, so it never sells them twice, and the count can be too low.
 */
export function coinsOfCopy(
  fills: readonly WalletFill[],
  szi: number
): { coins: number; settled: boolean } {
  const net = fills.reduce((sum, fill) => sum + (fill.side === "buy" ? fill.sz : -fill.sz), 0)
  const settled = Math.abs(net - szi) <= FLAT * Math.max(1, Math.abs(szi))
  const first = fills.filter((fill) => fill.byCopy).sort((a, b) => a.at - b.at)[0]
  if (!first || Math.sign(szi) !== (first.side === "buy" ? 1 : -1)) return { coins: 0, settled }
  const signed = (fill: WalletFill) => (fill.side === first.side ? fill.sz : -fill.sz)
  let ours = 0
  let theirs = 0
  // In the same moment, what was put in comes before what was taken out.
  for (const fill of [...fills].sort((a, b) => a.at - b.at || signed(b) - signed(a))) {
    if (fill.byCopy) {
      ours = Math.max(0, ours + signed(fill))
      continue
    }
    theirs += signed(fill)
    if (theirs < 0) {
      ours = Math.max(0, ours + theirs)
      theirs = 0
    }
  }
  return { coins: Math.max(0, Math.min(ours, Math.abs(szi) - theirs)), settled }
}

/** What each coin a position still holds cost, or null when it holds none. */
export function averageCost(
  fills: readonly Pick<CopyFill, "side" | "px" | "sz" | "at">[]
): number | null {
  const money = new Money()
  for (const fill of [...fills].sort((a, b) => a.at - b.at)) {
    money.add(fill.side === "buy" ? fill.sz : -fill.sz, fill.px)
  }
  return money.paid
}

const averagePrice = (orders: readonly { px: number; sz: number }[]) =>
  orders.reduce((sum, { px, sz }) => sum + px * sz, 0) / orders.reduce((sum, { sz }) => sum + sz, 0)

type Trip = {
  trade: CopiedTrade
  mine: Money
  theirs: Money
  fees: number
  weight: number
  later: number
  away: number
  sold: boolean
  /** Up or down on what it still holds, on both sides. Null when that is not known. */
  open: { mine: number; theirs: number } | null
}

/** A position the copy is still in, as the engine last saw it. */
export type HeldTrade = {
  marketId: string
  /** When the copy bought into it. An older trade on the same market ended by hand. */
  openedAt: number
  /** The copy's own coins, a short with a minus, or null before they were counted. */
  coins: number | null
  /** The price now and the result at it, or null when it can't be read. */
  now: { px: number; openUsd: number } | null
}

/** The middle one of a list, or null of an empty one. */
export const middle = (values: readonly number[]): number | null => {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const half = sorted.length >> 1
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2
}

/** When a trade ended, for an order with what is still held first. */
export const endOf = (trade: Pick<CopiedTrade, "closedAt" | "leftCopy" | "orders">): number =>
  trade.closedAt ?? (trade.leftCopy ? trade.orders[trade.orders.length - 1].at : Infinity)

/**
 * Turns a copy's fills into trades, from nothing held to nothing held, and
 * counts each one twice: at the prices the copy got and at the trader's.
 *
 * Both sides carry the same fees, so the distance between them is the price
 * and nothing else. A fill that answered no trade of the trader's has only
 * its own price, and counts the same on both.
 *
 * What the copy still holds counts at the price now, by `held`. The fills
 * alone can't say what that is: a position you closed yourself leaves no fill
 * here. So a trade that looks open and is not in `held` has left the copy.
 */
export function scoreCopy(
  fills: readonly CopyFill[],
  maxOpenUsd: number,
  held: readonly HeldTrade[] = []
): CopyScore & { trades: CopiedTrade[] } {
  const open = new Map<string, Trip>()
  const trips: Trip[] = []
  const holding = new Map(held.map((one) => [one.marketId, one]))
  for (const fill of [...fills].sort((a, b) => a.at - b.at)) {
    let trip = open.get(fill.marketId)
    const since = holding.get(fill.marketId)?.openedAt ?? 0
    if (trip && trip.trade.openedAt < since && fill.at >= since) {
      trip.trade.leftCopy = true
      trip = undefined
    }
    if (!trip) {
      trip = {
        trade: {
          id: fill.fillId,
          marketId: fill.marketId,
          direction: fill.side === "buy" ? "long" : "short",
          openedAt: fill.at,
          closedAt: null,
          leftCopy: false,
          yours: null,
          trader: null,
          laterMs: null,
          priceAway: null,
          entryPx: 0,
          exitPx: null,
          orders: [],
        },
        mine: new Money(),
        theirs: new Money(),
        fees: 0,
        weight: 0,
        later: 0,
        away: 0,
        sold: false,
        open: null,
      }
      open.set(fill.marketId, trip)
      trips.push(trip)
    }
    const signed = fill.side === "buy" ? fill.sz : -fill.sz
    trip.sold ||= trip.mine.held !== 0 && Math.sign(signed) !== Math.sign(trip.mine.held)
    trip.mine.add(signed, fill.px)
    trip.theirs.add(signed, fill.traderPx ?? fill.px)
    trip.fees += fill.fee
    if (fill.traderAt !== null && fill.traderPx !== null) {
      trip.weight += fill.sz
      trip.later += Math.max(0, fill.at - fill.traderAt) * fill.sz
      trip.away += worseBy(fill, fill.traderPx) * fill.sz
    }
    const { side, px, sz, at, traderAt, traderPx } = fill
    trip.trade.orders.push({ side, px, sz, at, traderAt, traderPx })
    if (trip.mine.held === 0) {
      trip.trade.closedAt = fill.at
      open.delete(fill.marketId)
    }
  }

  const unpriced: string[] = []
  for (const [marketId, trip] of open) {
    const position = holding.get(marketId)
    const paid = trip.theirs.paid
    if (!position || position.coins === 0) trip.trade.leftCopy = true
    else if (position.coins === null || !position.now || paid === null) unpriced.push(marketId)
    else {
      trip.open = {
        mine: position.now.openUsd,
        theirs: position.coins * (position.now.px - paid),
      }
    }
  }

  let madeUsd = 0
  let traderUsd = 0
  for (const { trade, mine, theirs, fees, weight, later, away, sold, open: still } of trips) {
    const yours = mine.made + (still?.mine ?? 0) - fees
    const traders = theirs.made + (still?.theirs ?? 0) - fees
    madeUsd += yours
    traderUsd += traders
    if (still || (sold && (trade.closedAt !== null || trade.leftCopy))) {
      trade.yours = mine.putIn > 0 ? (yours / mine.putIn) * 100 : null
      trade.trader = theirs.putIn > 0 ? (traders / theirs.putIn) * 100 : null
    }
    const opens = trade.direction === "long" ? "buy" : "sell"
    trade.entryPx = averagePrice(trade.orders.filter((order) => order.side === opens))
    if (trade.closedAt !== null) trade.exitPx = averagePrice(trade.orders.filter((order) => order.side !== opens))
    if (weight > 0) {
      trade.laterMs = later / weight
      trade.priceAway = away / weight
    }
  }
  const trades = trips.map((trip) => trip.trade)
  return {
    unpriced,
    madeUsd,
    made: (madeUsd / maxOpenUsd) * 100,
    trader: (traderUsd / maxOpenUsd) * 100,
    copied: trades.length,
    laterMs: middle(trades.flatMap((trade) => trade.laterMs ?? [])),
    priceAway: middle(trades.flatMap((trade) => trade.priceAway ?? [])),
    // What is still held comes first, then the newest.
    trades: trades.sort((a, b) => endOf(b) - endOf(a) || b.openedAt - a.openedAt),
  }
}

// ----- What each day made -----------------------------------------------------

/** The Toronto day of moments given oldest first, worked out once for each day. */
function daysInOrder(): (at: number) => DayKey {
  let day: DayKey = ""
  let ends = -Infinity
  return (at) => {
    if (at >= ends) {
      day = dayKeyOf(at)
      ends = dayEnd(day)
    }
    return day
  }
}

/** One day of a copy's calendar: a percent of the most it may hold at once, and its trades. */
export type CopyDay = { day: DayKey; made: number; trades: number }

/**
 * What a copy banked each day after fees, oldest first: a sale on the day it
 * sold, a fee on the day it was paid. None before its first finished trade.
 */
export function copyDays(
  fills: readonly Pick<CopyFill, "at" | "fee" | "closedPnl">[],
  trades: readonly Pick<CopiedTrade, "closedAt" | "orders">[],
  maxOpenUsd: number
): CopyDay[] {
  if (!trades.some((trade) => trade.closedAt !== null)) return []
  const days = new Map<DayKey, CopyDay>()
  const dayOf = daysInOrder()
  for (const fill of [...fills].sort((a, b) => a.at - b.at)) {
    const key = dayOf(fill.at)
    const day = days.get(key) ?? { day: key, made: 0, trades: 0 }
    day.made += ((fill.closedPnl - fill.fee) / maxOpenUsd) * 100
    days.set(key, day)
  }
  for (const { orders } of trades) {
    const its = daysInOrder()
    for (const key of new Set(orders.map((order) => its(order.at)))) {
      const day = days.get(key)
      if (day) day.trades += 1
    }
  }
  return [...days.values()]
}

/** The trades behind one day of the calendar: the ones that bought or sold on it. */
export function tradesOnDay<Trade extends Pick<CopiedTrade, "orders">>(
  trades: readonly Trade[],
  day: DayKey
): Trade[] {
  const from = dayStart(day)
  const to = dayEnd(day)
  return trades.filter(({ orders }) => orders.some(({ at }) => at >= from && at < to))
}

// ----- "If you had copied" ----------------------------------------------------

/** The smallest order Hyperliquid takes. */
const SMALLEST_ORDER_USD = 10

export type PastTrade = {
  marketId: string
  direction: "long" | "short"
  closedAt: number
  orders: TradeOrder[]
}

export type HadYouCopied = {
  madeUsd: number
  made: number
  maxOpenUsd: number
  copied: number
  skipped: number
  /** The measured price difference it used, or null when none is measured. */
  priceAway: number | null
}

/**
 * What copying a trader's finished trades would have made. The same rules as
 * the engine decide what is opened, added and sold.
 *
 * Three things the record does not hold, so nothing here can skip for them:
 * how much leverage the trader used, how far the price had moved by the time
 * a copy filled, and how busy the coin was that day.
 */
export function hadYouCopied(
  trades: readonly PastTrade[],
  choices: Omit<CopySettings, "walletId">,
  priceAway: number | null
): HadYouCopied {
  type Held = { leg: CopyLeg | null; trader: number; money: Money; trade: PastTrade }
  const held = new Map<string, Held>()
  const copied = new Set<PastTrade>()
  const openedOn = new Map<DayKey, number>()
  const dayOf = daysInOrder()
  let fees = 0
  let made = 0
  const events = trades
    .flatMap((trade) => trade.orders.map((order) => ({ trade, order })))
    .sort((a, b) => a.order.at - b.order.at)

  for (const { trade, order } of events) {
    let position = held.get(trade.marketId)
    if (!position || position.trade !== trade) {
      position = { leg: null, trader: 0, money: new Money(), trade }
      held.set(trade.marketId, position)
    }
    const { money } = position
    const delta = order.side === "buy" ? order.sz : -order.sz
    const before = position.trader
    const last = order === trade.orders.at(-1)
    const after = last ? 0 : before + delta
    position.trader = after
    const decision = decideCopy(position.leg, {
      delta: after - before,
      heldBefore: before,
      heldAfter: after,
      px: order.px,
      dir: "",
    })
    const px =
      order.px * (1 + (order.side === "buy" ? 1 : -1) * (priceAway ?? 0))
    // The copy's own rules for a part sale and an add: nothing is traded, and
    // what the trader holds is still followed.
    if (
      (decision.kind === "reduce" && decision.leg && choices.partSales === "keep") ||
      (decision.kind === "open" && decision.adding && choices.adds === "same")
    ) {
      position.leg = decision.leg
      continue
    }
    if (decision.kind === "reduce") {
      const sz = Math.abs(money.held) * decision.share
      const madeBefore = money.made
      if (sz > 0) money.add(-Math.sign(money.held) * sz, px)
      made += money.made - madeBefore
      fees += sz * px * TAKER_FEE_RATE
      position.leg = decision.leg
      continue
    }
    if (decision.kind !== "open") continue
    const choice = skipByChoice(choices, {
      marketId: trade.marketId,
      direction: trade.direction,
      traderUsd: Math.abs(after) * order.px,
    })
    const day = dayOf(order.at)
    const opened = openedOn.get(day) ?? 0
    const dayFull =
      !decision.adding && choices.tradesPerDay !== null && opened >= choices.tradesPerDay
    const holding = [...held.values()].reduce((sum, one) => sum + one.money.cost, 0)
    const stopped =
      choices.lossLimitUsd !== null && made - fees <= -choices.lossLimitUsd
    const buys =
      !stopped &&
      !dayFull &&
      (!choice || (choice.kind === "small-trade" && decision.adding)) &&
      choices.dollarsPerTrade >= SMALLEST_ORDER_USD &&
      holding + choices.dollarsPerTrade <= choices.maxOpenUsd + 1e-9
    if (buys) {
      money.add((Math.sign(delta) * choices.dollarsPerTrade) / px, px)
      fees += choices.dollarsPerTrade * TAKER_FEE_RATE
      copied.add(trade)
      if (!decision.adding) openedOn.set(day, opened + 1)
      position.leg = decision.leg
    } else if (decision.adding) {
      position.leg = decision.leg
    } else {
      // Opened after the day's limit, it is never followed, also not tomorrow.
      // One that waited already goes on waiting.
      const waits = choice?.kind === "small-trade" && (!dayFull || position.leg?.waiting)
      position.leg = waits ? { ...decision.leg, waiting: true } : null
    }
  }
  const madeUsd = made - fees
  return {
    madeUsd,
    made: (madeUsd / choices.maxOpenUsd) * 100,
    maxOpenUsd: choices.maxOpenUsd,
    copied: copied.size,
    skipped: trades.length - copied.size,
    priceAway,
  }
}
