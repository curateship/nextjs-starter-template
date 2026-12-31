import type { WalletOrderFill } from "@/lib/protocols/contracts"

/**
 * Finished trades out of any wallet's buys and sells.
 *
 * **A trade is flat to flat**, the same rule the Journal and the wallet
 * checker count by (`buildLiveTrades`). This is a second reader of that rule
 * and not a second rule, for three reasons a list of strangers brings and an
 * account's own Journal does not:
 *
 * - **A record that starts part way.** Hyperliquid keeps about the last 10,000
 *   buys and sells of a wallet. The first row on a coin is often an add to a
 *   position whose start is gone, and counted as an opening it would hand one
 *   made-up trade the money of the real one.
 * - **The order inside one millisecond.** Pieces of one order carry one time
 *   and come back shuffled. `heldBefore`, what the wallet held as each piece
 *   filled, puts them back in order and says exactly when it held nothing.
 * - **Reading on from yesterday.** `carry` holds the trades still open, so
 *   the next read asks only for what is new.
 *
 * A row that does not start where the last one ended means Hyperliquid's
 * answer has a hole in it. The trade it falls in is left out rather than
 * guessed, and counting starts again when the wallet next holds nothing.
 *
 * Nothing here talks to a database, an exchange or a clock.
 */

/** One buy or sell, and what the wallet held of the coin just before it. */
export type TraderFill = WalletOrderFill & { heldBefore: number }

/** One order inside a trade, its pieces added together. */
export type TradeOrder = {
  orderId: string
  side: "buy" | "sell"
  px: number
  sz: number
  at: number
}

type TradeSoFar = {
  /** The first piece's own id, which names the trade for good. */
  openFillId: string
  direction: "long" | "short"
  openedAt: number
  /** Dollars paid for what is held now. */
  cost: number
  /** The most dollars it held at once. */
  mostUsd: number
  openSz: number
  openCost: number
  closeSz: number
  closeCost: number
  pnl: number
  fees: number
  buys: number
  sells: number
  addedWhileLosing: boolean
  lastOrderId: string
  liquidated: boolean
  /** Kept only for wallets whose trades are kept. */
  orders: TradeOrder[] | null
}

/** What one coin was doing when the last read ended. */
export type CoinCarry = {
  held: number
  /** Null when the trade it is in started before the record did. */
  trade: TradeSoFar | null
}

export type TradesCarry = Record<string, CoinCarry>

export type FinishedTrade = {
  /** The coin and the opening piece: the same every time it is worked out. */
  id: string
  marketId: string
  direction: "long" | "short"
  openedAt: number
  closedAt: number
  entryPx: number
  exitPx: number
  /** The dollars it held at its biggest. */
  usd: number
  /** Made or lost after fees. */
  pnl: number
  fees: number
  buys: number
  sells: number
  /** It bought more while down 1% or more on what it held. */
  addedWhileLosing: boolean
  /** Hyperliquid closed the last of it by force. */
  liquidated: boolean
  orders: TradeOrder[] | null
}

export type RoundTrips = {
  trades: FinishedTrade[]
  carry: TradesCarry
  /** Rows that did not follow on from the one before. */
  holes: number
}

/** How far down a trade must be before buying more counts as adding to a loss. */
const LOSING_ENOUGH = 0.01

/** The most orders kept for one trade: the first half and the last half. */
export const MOST_ORDERS_KEPT = 400

/** Sizes come back as decimals, so equal means equal to a ten-millionth. */
export function same(left: number, right: number): boolean {
  return (
    Math.abs(left - right) <=
    1e-7 * Math.max(1e-6, Math.abs(left), Math.abs(right))
  )
}

const signedSize = (fill: TraderFill) =>
  fill.side === "buy" ? fill.sz : -fill.sz

export const heldAfter = (fill: TraderFill) => fill.heldBefore + signedSize(fill)

/** Nothing held, measured against the piece that left it there. */
export const isFlat = (
  held: number,
  fill: Pick<TraderFill, "heldBefore" | "sz">
) =>
  Math.abs(held) <= 1e-7 * Math.max(1e-6, Math.abs(fill.heldBefore), fill.sz)

/**
 * One coin's pieces, oldest first, and in the order they filled inside a
 * millisecond: each one starts where the one before it ended.
 */
export function inOrder<Fill extends TraderFill>(
  fills: readonly Fill[],
  heldAtStart: number | null
): Fill[] {
  const byTime = new Map<number, Fill[]>()
  for (const fill of fills) {
    const group = byTime.get(fill.at)
    if (group) group.push(fill)
    else byTime.set(fill.at, [fill])
  }
  const ordered: Fill[] = []
  let held = heldAtStart
  for (const at of [...byTime.keys()].sort((a, b) => a - b)) {
    const left = byTime.get(at) as Fill[]
    while (left.length > 0) {
      let next = -1
      if (held !== null) {
        const from = held
        next = left.findIndex((fill) => same(fill.heldBefore, from))
      }
      // The first of a run is the piece no other piece leads to.
      if (next < 0) {
        next = left.findIndex(
          (fill) =>
            !left.some(
              (other) => other !== fill && same(heldAfter(other), fill.heldBefore)
            )
        )
      }
      const [fill] = left.splice(Math.max(0, next), 1)
      ordered.push(fill)
      held = heldAfter(fill)
    }
  }
  return ordered
}

function startTrade(
  fill: TraderFill,
  size: number,
  keepOrders: boolean
): TradeSoFar {
  return {
    openFillId: fill.fillId,
    direction: size > 0 ? "long" : "short",
    openedAt: fill.at,
    cost: 0,
    mostUsd: 0,
    openSz: 0,
    openCost: 0,
    closeSz: 0,
    closeCost: 0,
    pnl: 0,
    fees: 0,
    buys: 0,
    sells: 0,
    addedWhileLosing: false,
    lastOrderId: "",
    liquidated: false,
    orders: keepOrders ? [] : null,
  }
}

/** Counts a piece's order once, however many pieces it filled in. */
function noteOrder(trade: TradeSoFar, fill: TraderFill, size: number): void {
  const sz = Math.abs(size)
  if (trade.lastOrderId !== fill.orderId) {
    trade.lastOrderId = fill.orderId
    if (fill.side === "buy") trade.buys += 1
    else trade.sells += 1
    if (!trade.orders) return
    trade.orders.push({
      orderId: fill.orderId,
      side: fill.side,
      px: fill.px,
      sz,
      at: fill.at,
    })
    if (trade.orders.length > MOST_ORDERS_KEPT) {
      trade.orders.splice(MOST_ORDERS_KEPT / 2, 1)
    }
    return
  }
  const order = trade.orders?.at(-1)
  if (!order) return
  const total = order.sz + sz
  order.px = (order.px * order.sz + fill.px * sz) / total
  order.sz = total
}

function addTo(
  trade: TradeSoFar,
  fill: TraderFill,
  size: number,
  held: number
): void {
  const sz = Math.abs(size)
  const heldSz = Math.abs(held)
  if (heldSz > 0 && trade.cost > 0) {
    const paid = trade.cost / heldSz
    const down =
      trade.direction === "long" ? 1 - fill.px / paid : fill.px / paid - 1
    if (down >= LOSING_ENOUGH) trade.addedWhileLosing = true
  }
  trade.openSz += sz
  trade.openCost += sz * fill.px
  trade.cost += sz * fill.px
  trade.mostUsd = Math.max(trade.mostUsd, trade.cost)
  noteOrder(trade, fill, size)
}

function takeOff(
  trade: TradeSoFar,
  fill: TraderFill,
  size: number,
  held: number
): void {
  const sz = Math.abs(size)
  const heldSz = Math.abs(held)
  trade.closeSz += sz
  trade.closeCost += sz * fill.px
  if (heldSz > 0) trade.cost *= Math.max(0, 1 - sz / heldSz)
  trade.liquidated = fill.liquidation
  noteOrder(trade, fill, size)
}

function finish(
  marketId: string,
  trade: TradeSoFar,
  closedAt: number
): FinishedTrade {
  return {
    id: `${marketId}:${trade.openFillId}`,
    marketId,
    direction: trade.direction,
    openedAt: trade.openedAt,
    closedAt,
    entryPx: trade.openSz > 0 ? trade.openCost / trade.openSz : 0,
    exitPx: trade.closeSz > 0 ? trade.closeCost / trade.closeSz : 0,
    usd: trade.mostUsd,
    pnl: trade.pnl - trade.fees,
    fees: trade.fees,
    buys: trade.buys,
    sells: trade.sells,
    addedWhileLosing: trade.addedWhileLosing,
    liquidated: trade.liquidated,
    orders: trade.orders,
  }
}

/**
 * Works a batch of buys and sells into finished trades, carrying on from
 * where the last batch ended. Newest trade first.
 */
export function buildRoundTrips(
  fills: readonly TraderFill[],
  before: TradesCarry = {},
  options: { keepOrders?: boolean } = {}
): RoundTrips {
  const keepOrders = options.keepOrders === true
  const byMarket = new Map<string, TraderFill[]>()
  for (const fill of fills) {
    if (!(fill.sz > 0)) continue
    const list = byMarket.get(fill.marketId)
    if (list) list.push(fill)
    else byMarket.set(fill.marketId, [fill])
  }

  const trades: FinishedTrade[] = []
  const carry: TradesCarry = structuredClone(before)
  let holes = 0

  for (const [marketId, list] of byMarket) {
    const was = carry[marketId]
    let held = was ? was.held : null
    let trade = was?.trade ?? null

    for (const fill of inOrder(list, held)) {
      if (held !== null && !same(held, fill.heldBefore)) {
        holes += 1
        trade = null
      }
      const start = fill.heldBefore
      const size = signedSize(fill)
      const after = heldAfter(fill)
      const startsFlat = isFlat(start, fill)
      const endsFlat = isFlat(after, fill)
      if (startsFlat) trade = startTrade(fill, size, keepOrders)

      const opening = startsFlat || Math.sign(size) === Math.sign(start)
      if (opening) {
        if (trade) {
          addTo(trade, fill, size, startsFlat ? 0 : start)
          trade.pnl += fill.closedPnl
          trade.fees += fill.fee
        }
      } else {
        // One row can shut a long and open a short. The money belongs to the
        // half that closed; the fee was charged on the whole row, so it is
        // shared by size.
        const flipped = !endsFlat && Math.sign(after) !== Math.sign(start)
        const closing = flipped ? -start : size
        if (trade) {
          takeOff(trade, fill, closing, start)
          trade.pnl += fill.closedPnl
          trade.fees += fill.fee * (Math.abs(closing) / fill.sz)
          if (endsFlat || flipped) trades.push(finish(marketId, trade, fill.at))
        }
        if (endsFlat || flipped) trade = null
        if (flipped) {
          trade = startTrade(fill, after, keepOrders)
          addTo(trade, fill, after, 0)
          trade.fees += fill.fee * (Math.abs(after) / fill.sz)
        }
      }
      held = endsFlat ? 0 : after
    }

    if (held) carry[marketId] = { held, trade }
    else delete carry[marketId]
  }

  trades.sort((left, right) => right.closedAt - left.closedAt)
  return { trades, carry, holes }
}
