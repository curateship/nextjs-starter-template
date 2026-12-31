import {
  heldAfter,
  inOrder,
  isFlat,
  same,
  type TraderFill,
} from "@/lib/copy-trade/round-trips"
import { marketSymbolOf } from "@/lib/copy-trade/trader-names"
import type { TraderMove } from "@/lib/trade/copy/copy-rules"
import { formatChange } from "@/lib/trade/format"

/**
 * A copied trader's buys and sells, turned into the moves a copy acts on.
 * Nothing here talks to a database, an exchange or a clock.
 */

/** One piece, with the order it was part of. */
export type HeardFill = TraderFill & {
  /** The order's id, or the TWAP's when it was one slice of a TWAP. */
  orderKey: string
  /** On a market another group hosts, which is never copied. */
  hosted: boolean
}

export type MoveOnMarket = TraderMove & {
  marketId: string
  hosted: boolean
  heldBefore: number
  heldAfter: number
  /** When its first piece filled, and its last. */
  from: number
  at: number
  orderKeys: string[]
}

/**
 * Pieces that fill together, one way, are one move at their average price.
 *
 * **A move ends where the position does.** A trader who sells everything and
 * buys again a second later made two moves, and folded into one they would
 * read as a small sale. The one exception is a single order that sells a long
 * and carries on into a short: that is the trader turning round, and a copy
 * closes without following the new side.
 *
 * A piece that does not start where the last one ended means Hyperliquid's
 * answer has a hole in it, so a new move starts there with its own "held
 * before".
 */
export function movesFromFills(fills: readonly HeardFill[]): MoveOnMarket[] {
  const byMarket = new Map<string, HeardFill[]>()
  for (const fill of fills) {
    if (!(fill.sz > 0)) continue
    const list = byMarket.get(fill.marketId)
    if (list) list.push(fill)
    else byMarket.set(fill.marketId, [fill])
  }
  const moves: MoveOnMarket[] = []
  for (const list of byMarket.values()) {
    let run: HeardFill[] = []
    for (const fill of inOrder(list, null)) {
      const last = run.at(-1)
      if (last && !carriesOn(last, fill)) {
        moves.push(moveOf(run))
        run = []
      }
      run.push(fill)
    }
    if (run.length > 0) moves.push(moveOf(run))
  }
  return moves.sort((left, right) => left.at - right.at)
}

function carriesOn(last: HeardFill, next: HeardFill): boolean {
  const held = heldAfter(last)
  if (last.side !== next.side || !same(held, next.heldBefore)) return false
  const over = isFlat(held, last) || Math.sign(held) !== Math.sign(last.heldBefore)
  // From nothing, the first piece's "held before" has no side to have left.
  const opening = isFlat(last.heldBefore, last)
  return !over || opening || last.orderKey === next.orderKey
}

function moveOf(run: readonly HeardFill[]): MoveOnMarket {
  const [first] = run
  const last = run[run.length - 1]
  let delta = 0
  let sz = 0
  let cost = 0
  for (const fill of run) {
    delta += fill.side === "buy" ? fill.sz : -fill.sz
    sz += fill.sz
    cost += fill.sz * fill.px
  }
  // Sizes are decimals added up, so nothing is said to be exactly nothing.
  const before = isFlat(first.heldBefore, first) ? 0 : first.heldBefore
  const after = heldAfter(last)
  return {
    marketId: first.marketId,
    hosted: first.hosted,
    delta,
    px: cost / sz,
    heldBefore: before,
    heldAfter: isFlat(after, last) ? 0 : after,
    dir: first.dir,
    from: first.at,
    at: last.at,
    orderKeys: [...new Set(run.map((fill) => fill.orderKey))],
  }
}

// ----- Followed traders ------------------------------------------------------

/** One piece off the public feed. It names no order and no position. */
export type HeardPiece = {
  address: string
  marketId: string
  side: "buy" | "sell"
  px: number
  sz: number
  at: number
  fillId: string
}

/** What a followed trader holds of a coin, kept up by adding each piece. */
export type WatchedPosition = {
  szi: number
  entryPx: number
  /** Dollars made on what was sold so far, and what those coins had cost. */
  made: number
  sold: number
}

export type OpenOrClose = {
  kind: "opened" | "closed"
  direction: "long" | "short"
  /** Up or down from where they got in, in percent. Null on an open. */
  percent: number | null
}

/**
 * Adds one piece to what the trader holds, and says whether it opened the
 * position from nothing or closed it. Adding and trimming say nothing.
 */
export function followPiece(
  held: Map<string, WatchedPosition>,
  piece: Pick<HeardPiece, "marketId" | "side" | "px" | "sz">
): OpenOrClose[] {
  const now = held.get(piece.marketId)
  const before = now?.szi ?? 0
  const signed = piece.side === "buy" ? piece.sz : -piece.sz
  const sum = before + signed
  const after = isFlat(sum, { heldBefore: before, sz: piece.sz }) ? 0 : sum
  const said: OpenOrClose[] = []

  const adds = before === 0 || Math.sign(signed) === Math.sign(before)
  if (now && !adds) {
    const closing = Math.min(Math.abs(signed), Math.abs(before))
    now.made += (piece.px - now.entryPx) * closing * Math.sign(before)
    now.sold += now.entryPx * closing
    if (after === 0 || Math.sign(after) !== Math.sign(before)) {
      said.push({
        kind: "closed",
        direction: before > 0 ? "long" : "short",
        percent: now.sold > 0 ? (now.made / now.sold) * 100 : null,
      })
      held.delete(piece.marketId)
    } else {
      now.szi = after
      return said
    }
  }
  if (after === 0) return said
  if (now && adds) {
    now.entryPx =
      (now.entryPx * Math.abs(before) + piece.px * piece.sz) / Math.abs(after)
    now.szi = after
    return said
  }
  held.set(piece.marketId, { szi: after, entryPx: piece.px, made: 0, sold: 0 })
  said.push({
    kind: "opened",
    direction: after > 0 ? "long" : "short",
    percent: null,
  })
  return said
}

/** "0x85ec…2052 opened a SOL long", "0x85ec…2052 closed SOL, up 4.2%". */
export function moveWords(name: string, move: OpenOrClose & { marketId: string }): string {
  const coin = marketSymbolOf(move.marketId)
  if (move.kind === "opened") {
    return `${name} opened ${/^[AEIO]/.test(coin) ? "an" : "a"} ${coin} ${move.direction}`
  }
  if (move.percent === null) return `${name} closed ${coin}`
  const change = formatChange(move.percent / 100)
  const size = change.replace(/^[+-]/, "")
  return Number.parseFloat(size) === 0
    ? `${name} closed ${coin}, level`
    : `${name} closed ${coin}, ${move.percent > 0 ? "up" : "down"} ${size}`
}

/** One open or close of a followed trader, as Latest trades lists it. */
export type LatestMove = {
  address: string
  name: string | null
  marketId: string
  at: number
  kind: "opened" | "closed"
  direction: "long" | "short"
  percent: number | null
}
