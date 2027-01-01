import type { GridPlan } from "@/lib/trade/grid"
import type { TradeSide } from "@/lib/trade/paper"

/**
 * Finished trades, practice and real alike, built out of fills.
 *
 * **A trade is flat to flat.** It starts when a wallet goes from holding
 * nothing in a market to holding something, and it ends when it is back to
 * holding nothing. Everything in between — adding twice, taking half off,
 * being stopped out of the rest — is one trade, because that is what it was.
 *
 * This is deliberately NOT `pairTrades` from the backtest side. That one pairs
 * the oldest buy against the first sell and only ever goes long, which is
 * exactly right for a ladder and wrong here: real money can be short, and a
 * position added to twice would come back as three separate trades that each
 * claim their own entry.
 *
 * Nothing here talks to a database or a clock. It is handed rows and gives
 * back trades, so it can be checked line by line against a real account.
 */

/** Which of the two protections a waiting trigger order is. */
export type LiveTriggerKind = "stop" | "target"

/**
 * What is written down about an order once it has been looked into: one of
 * the two protections, or "none" — which is a real answer worth keeping, so
 * the exchange is never asked the same question twice.
 */
export type LiveTriggerRecord = LiveTriggerKind | "none"

/** One fill, as this app keeps it. */
export type LiveFill = {
  executionNote?: string
  fillId: string
  /** The order it came from — how a stop is later told from an ordinary sell. */
  orderId: string
  walletId: string
  marketKey: string
  side: TradeSide
  px: number
  sz: number
  /** Epoch ms, the exchange's clock. */
  at: number
  /**
   * The price its order was first placed at, for slippage (Tyler, 10 Nov
   * 2026: "aimed vs filled"). Kept from when the order went out, through
   * every re-place of a chase. Null or missing on fills from before it was
   * recorded, and on any fill whose order this app did not place.
   */
  aimedPx?: number | null
  /** What it banked, the exchange's own figure. Zero on a fill that opened. */
  closedPnl: number
  fee: number
  /** The venue's own words: "Close Long", "Open Short", "Long > Short", … */
  dir: string
  liquidation: boolean
  /**
   * Why this fill happened, where the fill itself already knows.
   *
   * The practice engine fires its own stops, so it writes down which level was
   * hit and there is nothing to look up. Real fills leave this null: the
   * exchange reports a stop as an ordinary sell, and the reason has to be
   * found through the order behind it.
   */
  ending?: LiveTradeEnding | null
  /** A real fill rather than a practice one, for the badge on the row. */
  live?: boolean
  /**
   * A grid level bought or sold this, rather than a ladder or a hand.
   *
   * It is what decides whether a sell is worth the money the EXCHANGE says it
   * made, or the money its own level made. See `gridRoundTrips`. Stamped where
   * the fills are read, because only the server knows which market had a grid
   * on it at that moment; a fill with nothing on it is treated as a ladder's,
   * which is what every fill was before grids existed.
   */
  grid?: boolean
  /** Which way the grid runs, so an open Short can pair sells with buy-backs. */
  gridDirection?: "long" | "short"
  /** The grid rung this order entered or exited, counted from one. */
  gridRung?: number
  /**
   * The grid level this order opened or closed, by its own permanent name.
   *
   * **This, not the rung, is what pairs a sale with the coins it sold.** A
   * rung is a position in the range and the range moves: a grid that has
   * followed price down seven times has called four different levels "rung
   * 4". Missing on every order placed before levels had names, and those fall
   * back to the rung.
   */
  gridLevelId?: string
  /**
   * The one event this fill belongs to, shared by a level's sale and the Pair
   * Out rescue sold alongside it. Two orders, one arrow, one notice.
   */
  gridEventId?: string
  /**
   * What the level this fill belongs to is called: "Rung 6 - level 4". The
   * rung on its own is a seat that changes every time the range moves.
   */
  gridLevelName?: string
  /**
   * This fill is the Pair Out rescue rather than the sale that paid for it.
   * It decides which half of the event's sentence this is.
   */
  gridPairOut?: boolean
  /**
   * The smart order or bot that placed this fill's order, when one did:
   * missing on a fill placed by hand. Stamped where the fills are read
   * (`stampFillOwners`), because only the server knows which smart orders
   * were working the coin at that moment.
   */
  owner?: FillOwner
}

/** The smart order, and the bot run when a bot placed it, behind one fill. */
export type FillOwner = {
  kind: "grid" | "dca" | "signal" | "watch"
  ladderId: string
  flowRunId: string | null
}

/** What ended a trade. */
export type LiveTradeEnding = "stop" | "target" | "liquidated" | "closed"

const ENDING_LABELS: Record<LiveTradeEnding, string> = {
  stop: "Stopped out",
  target: "Took profit",
  liquidated: "Liquidated",
  closed: "Closed",
}

/**
 * How a trade's ending reads, in the words that fit what actually happened.
 *
 * **A stop that fired in profit is a different animal.** One stop cut a loss;
 * the other followed the price up and banked a winner, and reading a column of
 * "Stopped out" gives you no way to tell which is which. So a stop that closed
 * above what the trade paid says "Trailing stopped out".
 *
 * That is read off the money, not off the order. The exchange has no trailing
 * stop of its own — a stop that follows a price is a stop somebody replaced at
 * a better price, and by the time this is read the earlier ones are gone. What
 * can be said for certain is that the stop fired on the winning side of the
 * entry, and that is the thing worth saying.
 */
export function tradeEndingLabel(trade: {
  ending: LiveTradeEnding
  pnl: number
}): string {
  if (trade.ending === "stop" && trade.pnl > 0) return "Trailing stopped out"
  return ENDING_LABELS[trade.ending]
}

export type LiveTrade = {
  /** Stable across polls: the wallet, the market and the opening fill. */
  id: string
  walletId: string
  marketKey: string
  /** Real money rather than practice. */
  live: boolean
  /** Which way it was held. */
  direction: "long" | "short"
  openedAt: number
  closedAt: number
  /** How long it ran, in milliseconds. */
  heldMs: number
  /** Size-weighted average of the way in, and of the way out. */
  entryPx: number
  exitPx: number
  /** How much of the market it held at its largest. */
  sz: number
  /** Dollars put in at the entry price. */
  amountUsd: number
  /** Made or lost, the exchange's figure less what it charged. */
  pnl: number
  returnPct: number
  ending: LiveTradeEnding
  /** Where the stop was set, when a stop is what ended it. */
  stopPx: number | null
  /** Every fill it was made of, oldest first — what the chart draws. */
  fills: LiveFill[]
  /**
   * The person's own trading rules the entry went out against, by name, when
   * the chart's warning window was confirmed. Read off the Journal rows the
   * confirmed entry wrote; absent on practice trades and on every entry that
   * met its rules.
   */
  overrode?: string[]
  /**
   * The Hyperliquid name, or shortened address, of the trader when a copy
   * placed any part of this trade. Read off the record of copied fills, so it
   * survives the copy ending.
   */
  copiedFrom?: string
  /** The Hyperliquid address copied. */
  copiedAddress?: string
}

/** The fields needed to remove a finished or otherwise stale fill history. */
export type RemovableTradeHistory = Pick<
  LiveTrade,
  "id" | "walletId" | "marketKey" | "live" | "fills"
>

/**
 * Saved fills that cannot be rebuilt into a complete trade.
 *
 * Exchange history can begin after a position opened, so a later close has
 * no matching entry. These rows are still history and still affect the money
 * figures. The Journal must show them instead of treating "not pairable" as
 * "not there".
 */
export type UnmatchedTradeHistory = RemovableTradeHistory & {
  /** A position with the same wallet and market still exists on the exchange. */
  open: boolean
  position: { szi: number; entryPx: number | null } | null
  firstAt: number
  lastAt: number
}

/** Sizes below this are the exchange's rounding dust, not a position. */
const DUST = 1e-9

type Building = {
  direction: "long" | "short"
  fills: LiveFill[]
  openSz: number
  openCost: number
  closeSz: number
  closeCost: number
  pnl: number
}

/**
 * Every finished trade in the rows given, newest first.
 *
 * Trades still open are left out rather than shown with a blank ending — a
 * position you are still in is on the Positions tab, where it can be acted on.
 *
 * `triggers` maps an exchange order id to the protection it was, which is the
 * only way to know a sell was a stop: the exchange reports a stop firing as an
 * ordinary sell, and by the time anybody reads this the order itself is gone.
 */
export function buildLiveTrades(
  fills: readonly LiveFill[],
  triggers: ReadonlyMap<string, { kind: LiveTriggerKind; px: number | null }>
): LiveTrade[] {
  const byMarket = new Map<string, LiveFill[]>()
  for (const fill of fills) {
    if (fill.sz <= DUST) continue
    const key = `${fill.walletId} ${fill.marketKey}`
    const list = byMarket.get(key)
    if (list) list.push(fill)
    else byMarket.set(key, [fill])
  }

  const trades: LiveTrade[] = []
  for (const list of byMarket.values()) {
    // Oldest first, and the fill id breaks a tie so two fills stamped the same
    // millisecond come out in the same order every time this runs.
    const ordered = [...list].sort(
      (left, right) =>
        left.at - right.at || left.fillId.localeCompare(right.fillId)
    )

    let held = 0
    let building: Building | null = null

    for (const fill of ordered) {
      let signed = fill.side === "buy" ? fill.sz : -fill.sz

      // A single fill can finish one trade and start the opposite one — the
      // exchange calls that "Long > Short" and sends it as one row. It is
      // split by size so each half carries its share of the money and the fee,
      // rather than the whole lot landing on whichever trade happens to be
      // holding the row.
      while (Math.abs(signed) > DUST) {
        if (building === null) {
          // Nothing is held and this fill only closes: it belongs to a
          // position that was already running before our records start.
          // Counted as an opening trade it would come out backwards, so it is
          // left out and the Journal simply starts at the next whole trade.
          if (fill.dir.startsWith("Close")) break
          building = {
            direction: signed > 0 ? "long" : "short",
            fills: [],
            openSz: 0,
            openCost: 0,
            closeSz: 0,
            closeCost: 0,
            pnl: 0,
          }
          held = 0
        }

        const opening = building.direction === "long" ? signed > 0 : signed < 0
        // How much of this fill belongs to the trade being built: all of it,
        // unless it would take the position past flat and out the other side.
        const room = opening ? Math.abs(signed) : Math.abs(held)
        const part = Math.min(Math.abs(signed), room)
        const share = fill.sz > 0 ? part / fill.sz : 0

        const piece: LiveFill = {
          ...fill,
          sz: part,
          // The money belongs to the half that CLOSED. A flip is one row that
          // shuts a long and opens a short, and everything it banked was made
          // by the long — sharing it by size would hand the new short a profit
          // it has not made yet. A fill can only cross flat once, so the
          // closing half is never in doubt. The fee is different: the venue
          // charged it on the whole row, so it is shared by size.
          closedPnl: opening ? 0 : fill.closedPnl,
          fee: fill.fee * share,
        }
        building.fills.push(piece)
        building.pnl += piece.closedPnl - piece.fee
        if (opening) {
          building.openSz += part
          building.openCost += part * fill.px
        } else {
          building.closeSz += part
          building.closeCost += part * fill.px
        }

        held += signed > 0 ? part : -part
        signed += signed > 0 ? -part : part

        if (Math.abs(held) <= DUST) {
          trades.push(finish(building, triggers))
          building = null
        }
      }
    }
  }

  return trades.sort((left, right) => right.closedAt - left.closedAt)
}

function finish(
  building: Building,
  triggers: ReadonlyMap<string, { kind: LiveTriggerKind; px: number | null }>
): LiveTrade {
  const first = building.fills[0]
  const last = building.fills[building.fills.length - 1]
  const entryPx = building.openSz > 0 ? building.openCost / building.openSz : 0
  const exitPx =
    building.closeSz > 0 ? building.closeCost / building.closeSz : 0
  const amountUsd = entryPx * building.openSz

  // What the LAST fill was, because that is what ended it. A trade half closed
  // by hand and then stopped out of was, in the end, stopped out.
  const trigger = triggers.get(last.orderId) ?? null
  // A fill that already knows why it happened is believed over anything else:
  // the practice engine fired its own stop and wrote it down at the time.
  const ending: LiveTradeEnding = last.liquidation
    ? "liquidated"
    : (last.ending ?? (trigger ? trigger.kind : "closed"))

  return {
    id: `${first.walletId}:${first.marketKey}:${first.fillId}`,
    walletId: first.walletId,
    marketKey: first.marketKey,
    live: first.live === true,
    direction: building.direction,
    openedAt: first.at,
    closedAt: last.at,
    heldMs: Math.max(0, last.at - first.at),
    entryPx,
    exitPx,
    sz: building.openSz,
    amountUsd,
    pnl: building.pnl,
    returnPct: amountUsd > 0 ? (building.pnl / amountUsd) * 100 : 0,
    ending,
    stopPx: ending === "stop" ? (trigger?.px ?? null) : null,
    fills: building.fills,
  }
}

/** One arrow on the chart: where it goes, and what it says when pointed at. */
export type LiveFillMark = {
  at: number
  px: number
  side: TradeSide
  sz: number
  label: string
  /**
   * The quieter lines under the headline, one per line on screen, empty when
   * there is nothing to add.
   *
   * A list rather than one sentence because a grid sale that cleared an old
   * buy alongside it has four things to say: what the level made, what the old
   * buy lost, the two together, and what is still held. Run into one line they
   * ran off the side of the chart.
   */
  detail: readonly string[]
}

/**
 * What one grid rung's own round trip made after both fees, and the price its
 * own coins were bought at (sold at, on a selling grid).
 */
export type GridRoundTrip = {
  money: number
  entryPx: number
  /** What the level that sold is called, when the engine wrote it down. */
  name?: string
  /** The seat it was in, for a sale made before levels had names. */
  rung?: number
}

/**
 * Which lot a closing grid fill is priced against.
 *
 * **The level's own name first.** A sale and the buy that paid for it carry
 * the same `levelId`, so this is an exact answer and not a search. Newest
 * first within that level, because a level recycles: it buys, sells, and buys
 * again at the same price, and the batch on top is the one being sold.
 *
 * **Then the rung, for coins bought before levels had names.** That match is
 * a guess and it is wrong often enough to matter. A rung is a position in the
 * range, and a range that follows price down hands "rung 4" to a new level
 * every move; a Pair Out rescue was stamped rung 1 whatever it sold. On
 * MARSCOIN, 3 October 2026, a rung that made $8.60 read as a $8.51 loss and
 * the rescue that lost $21.62 read as a $5.01 profit. It is kept only because
 * nothing wrote the level down for those old coins, and a guess is all there
 * is to give them.
 *
 * **Then the newest lot**, which is what a grid usually closes: the level
 * nearest the losing edge is the last to open and the first to close.
 */
function gridLotFor(
  lots: readonly { rung?: number; levelId?: string }[],
  rung: number | undefined,
  levelId: string | undefined
): number {
  if (levelId !== undefined) {
    for (let at = lots.length - 1; at >= 0; at -= 1) {
      if (lots[at].levelId === levelId) return at
    }
  }
  // A named sale never falls through to the rung. The level it names holds
  // nothing left, so this is coins of some other level — the position moved
  // under the grid, or a hand sold them — and the newest lot is the honest
  // answer. Reaching for the rung here is how the old bug priced a sale
  // against a level that never traded.
  if (levelId === undefined && rung !== undefined) {
    for (let at = lots.length - 1; at >= 0; at -= 1) {
      if (lots[at].rung === rung) return at
    }
  }
  return lots.length - 1
}

/**
 * What each grid sell made on its OWN buy, rather than on the position average.
 *
 * **Why the exchange's figure is the wrong one for a grid.** A venue holds one
 * position per coin with one average cost, and it books every partial sell
 * against that average. A grid does not work that way: each level buys its own
 * coins and sells those same coins one step up, and the levels still holding
 * are the expensive ones, so they drag the average up above what the selling
 * level paid. The venue then reports a level that did exactly its job as a
 * loss. Seen on CHIP on 22 Aug 2026: a level bought 1,713 at 0.027746 and sold
 * them at 0.030268, which is $4.28 in the hand, and the chart said it lost
 * $1.15 because the average of all five levels was 0.030928.
 *
 * **Nothing is invented and nothing is double counted.** The venue put the
 * other $5.45 into the coins still held, by leaving them carried at the old
 * average instead of the higher one they would have alone. Once the last level
 * sells, both ways of counting land on the same total, which is why the row in
 * the Journal is left alone: it is the whole trade, and the whole trade is the
 * same number either way. Only the money written on one arrow changes.
 *
 * **Last in, first out, because that is the order a grid really closes in.**
 * On a buying grid the lowest level holding is always the one bought most
 * recently, since price fell through the levels on its way down, and the
 * lowest level is also the first to reach its sell. A selling grid is the
 * mirror: the highest level open is the one sold most recently, and it is the
 * first to reach its buy-back. So popping the newest lot is not an accounting
 * convention here. It is the level that actually closed.
 *
 * **Pair Out is the one exception, and it says so on the fill.** That switch
 * closes the OLDEST buy alongside the newest, so its sale is not the newest
 * lot. A grid exit names the rung it closed, and `gridLotFor` prices the sale
 * against that rung's lot when it does. An ordinary exit names the newest one
 * anyway, so the two rules agree everywhere else.
 *
 * A ladder is deliberately left out. Its exits take a share off one blended
 * position, so the average IS its story and last-in-first-out would tell a
 * different one. Only fills stamped `grid` get an answer.
 *
 * A closing fill the lots cannot cover belongs to a position older than the
 * fills on hand, so it gets no answer at all and keeps the venue's figure.
 * Half an answer would be worse than the one it replaced.
 */
export function gridRoundTrips(
  fills: readonly LiveFill[],
  /** Which way the grid ran. A selling grid opens with a sell and closes with a buy. */
  direction: "long" | "short" = "long"
): Map<string, GridRoundTrip> {
  const out = new Map<string, GridRoundTrip>()
  const stacks = new Map<
    string,
    { px: number; sz: number; fee: number; rung?: number; levelId?: string }[]
  >()
  const ordered = [...fills].sort(
    (left, right) =>
      left.at - right.at || left.fillId.localeCompare(right.fillId)
  )

  for (const fill of ordered) {
    // Per wallet as well as per market. Two wallets can hold the same coin,
    // and one's buy has never paid for the other's sell.
    const key = `${fill.walletId} ${fill.marketKey}`
    let stack = stacks.get(key)
    if (!stack) {
      stack = []
      stacks.set(key, stack)
    }

    const fillDirection = fill.gridDirection ?? direction
    const opens = fillDirection === "long" ? "buy" : "sell"
    if (fill.side === opens) {
      stack.push({
        px: fill.px,
        sz: fill.sz,
        fee: fill.fee,
        rung: fill.gridRung,
        levelId: fill.gridLevelId,
      })
      continue
    }

    // The fee on the way in counts, the same as it does on a finished trade's
    // row. A round trip that ignored it would read a penny high on every
    // level, and a penny of daylight is a reason to trust neither figure.
    let left = fill.sz
    let money = -fill.fee
    let matched = 0
    let matchedDollars = 0
    const matchedRungs = new Set<number>()
    while (left > DUST && stack.length > 0) {
      const at = gridLotFor(stack, fill.gridRung, fill.gridLevelId)
      const lot = stack[at]
      const part = Math.min(left, lot.sz)
      const share = lot.sz > 0 ? part / lot.sz : 0
      // A buying level makes the rise; a selling level makes the fall.
      const moved =
        fillDirection === "long" ? fill.px - lot.px : lot.px - fill.px
      money += part * moved - lot.fee * share
      matchedDollars += part * lot.px
      if (lot.rung !== undefined) matchedRungs.add(lot.rung)
      lot.fee -= lot.fee * share
      lot.sz -= part
      if (lot.sz <= DUST) stack.splice(at, 1)
      left -= part
      matched += part
    }

    if (!fill.grid || left > DUST || matched <= DUST) continue
    out.set(fill.fillId, {
      money,
      entryPx: matchedDollars / matched,
      name: fill.gridLevelName,
      // Only for a sale made before levels had names, and never for a rescue:
      // a rescue's `gridRung` is the engine's marker for a level that left
      // through the winning edge, which is Rung 1 either way round. That is
      // where the arrow is DRAWN and it is not a name.
      rung:
        fill.gridPairOut === true
          ? undefined
          : (fill.gridRung ??
            (matchedRungs.size === 1 ? [...matchedRungs][0] : undefined)),
    })
  }

  return out
}

/**
 * Fees paid by the grid levels that are still open.
 *
 * A grid can finish many round trips without ever taking the whole position
 * flat. Those finished levels have already put their fees into Banked, so a
 * stop on what remains must only carry the opening fees still attached to the
 * unsold lots. The grid closes newest lots first, matching `gridRoundTrips`.
 *
 * Null means the fills on hand do not add up to what the plan says it holds.
 * A partial fee history must not turn into a smaller, believable-looking
 * after-fee loss on the chart.
 */
export function gridHoldingFees(
  fills: readonly LiveFill[],
  grid: {
    walletId: string
    marketKey: string
    createdAt: number
    plan: {
      direction: GridPlan["direction"]
      levels: readonly Pick<GridPlan["levels"][number], "status" | "heldSz">[]
      carriedLevels: readonly Pick<
        GridPlan["carriedLevels"][number],
        "status" | "heldSz"
      >[]
    }
  }
): number | null {
  const heldSz = [...grid.plan.levels, ...grid.plan.carriedLevels].reduce(
    (sum, level) => (level.status === "holding" ? sum + level.heldSz : sum),
    0
  )
  if (heldSz <= DUST) return 0

  const mine = fills
    .filter(
      (fill) =>
        fill.grid === true &&
        fill.walletId === grid.walletId &&
        fill.marketKey === grid.marketKey &&
        fill.at >= grid.createdAt &&
        fill.sz > DUST
    )
    .sort(
      (left, right) =>
        left.at - right.at || left.fillId.localeCompare(right.fillId)
    )
  if (mine.length === 0) return null

  const opens = grid.plan.direction === "long" ? "buy" : "sell"
  const lots: {
    sz: number
    fee: number
    rung?: number
    levelId?: string
  }[] = []
  for (const fill of mine) {
    if (fill.side === opens) {
      lots.push({
        sz: fill.sz,
        fee: fill.fee,
        rung: fill.gridRung,
        levelId: fill.gridLevelId,
      })
      continue
    }

    let left = fill.sz
    while (left > DUST && lots.length > 0) {
      // The same lot `gridRoundTrips` would price this sale against, so the
      // fees still attached to what is held and the money on the arrows are
      // always talking about the same coins.
      const at = gridLotFor(lots, fill.gridRung, fill.gridLevelId)
      const lot = lots[at]
      const part = Math.min(left, lot.sz)
      const share = part / lot.sz
      lot.fee -= lot.fee * share
      lot.sz -= part
      left -= part
      if (lot.sz <= DUST) lots.splice(at, 1)
    }
  }

  const openSz = lots.reduce((sum, lot) => sum + lot.sz, 0)
  const tolerance = Math.max(DUST, heldSz * 1e-6)
  if (Math.abs(openSz - heldSz) > tolerance) return null
  return lots.reduce((sum, lot) => sum + lot.fee, 0)
}

/**
 * What one grid level is called, out loud: "Rung 6 - level 4".
 *
 * The engine writes the name down when the level is born, so this only has to
 * choose between what it was given and what can be said without it. A sale
 * made before levels had names falls back to the seat it was in, which is the
 * old behaviour and is wrong as soon as the range moves. A rescue of a level
 * nobody named has nothing honest left to say and says so.
 *
 * Tyler's rule, 3 October 2026, after being offered the buy price instead:
 * "the price number would mean nothing to me".
 */
export function gridLevelName(
  name: string | undefined,
  rung: number | undefined
): string {
  if (name) return name
  return rung === undefined ? "an old level" : `Rung ${rung}`
}

/**
 * A name as it starts a sentence.
 *
 * "Rung 6 - level 4" already begins with a capital and comes through
 * untouched; the fallback for a level nobody named is "an old level", which
 * has to be lifted when it leads.
 */
function upperFirst(words: string): string {
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/**
 * "Rung 6 - level 4 bought $253.58" — a level opening, in the same words it
 * will close in.
 *
 * The name is the level's, not the seat's, so the three arrows one level makes
 * over a buy, a sell and a buy again all read as the same level. Before this
 * a buy said "Enter rung 6" and the next buy by that same level, after a
 * downward move had renumbered it, said "Enter rung 5". PONS, 3 October 2026.
 */
function gridEntryWords(
  name: string,
  direction: "long" | "short",
  amount: string
): string {
  const did = direction === "long" ? "bought" : "sold short"
  return `${upperFirst(name)} ${did} ${amount}`
}

/** "made $8.60" / "lost $21.62", which is how both screens say money. */
function madeOrLost(money: number): string {
  return `${money >= 0 ? "made" : "lost"} ${money$(Math.abs(money))}`
}

/**
 * The two halves of one grid sale, when Pair Out sold an old buy beside the
 * level that reached its exit.
 *
 * **Two orders are one thing that happened.** The level's own sale pays for
 * the rescue, they go out on the same pass at the same price, and the chart
 * used to draw them as two arrows on one spot where only the upper one could
 * be pointed at. Whichever of them landed on top was the whole story the
 * screen told. Tyler, 3 October 2026: "It shouldnt show 2 orders. Its 2
 * orders but it should show only one".
 *
 * The rescue is the half whose coins came from outside the live range, or,
 * when neither says so, the half that lost money — a rescue is a buy being
 * cut out of a loss, and the sale that paid for it had to be in profit to
 * earn it.
 */
type GridSaleHalf = {
  /** "Rung 4", or "Rung 6 - level 2" for the second level born at the bottom. */
  name: string
  /** What this half made or lost on its own coins, after both fees. */
  money: number
}

/**
 * The headline and the lines under it for one grid sale, whether or not Pair
 * Out sold an old buy beside it.
 *
 * The first half is always the level that reached its exit and paid for the
 * rest. The money is each half's own, and the total is the only figure that
 * describes the event.
 */
function gridPairedSaleWords(
  halves: readonly GridSaleHalf[],
  /** A buying grid's level sells; a selling grid's buys back. */
  direction: "long" | "short"
): { label: string; lines: string[]; money: number } {
  const money = halves.reduce((sum, half) => sum + half.money, 0)
  const verb = direction === "long" ? "sold" : "bought back"
  const [sold, ...cleared] = halves
  if (cleared.length === 0) {
    return {
      label: `${upperFirst(sold.name)} ${verb} - ${madeOrLost(sold.money)}`,
      lines: [],
      money,
    }
  }
  return {
    label: `${upperFirst(sold.name)} ${verb}, and cleared ${cleared
      .map((half) => half.name)
      .join(", ")}`,
    lines: [
      halves
        .map((half) => `${upperFirst(half.name)} ${madeOrLost(half.money)}.`)
        .join(" "),
      `Together: ${madeOrLost(money)}`,
    ],
    money,
  }
}


/**
 * A grid sale and the Pair Out rescue sold beside it, folded into one arrow.
 *
 * **Two orders are one thing that happened.** They go out on the same pass at
 * the same price, so the chart drew them at one spot — `xOfContainingBar`
 * snaps both to the same candle — with one arrow exactly on top of the other.
 * Only the upper one could be pointed at, so whichever landed on top was the
 * whole story the screen told, and the other sale was invisible. Tyler,
 * 3 October 2026: "It shouldnt show 2 orders. Its 2 orders but it should show
 * only one".
 *
 * The arrow keeps the LAST piece's time and price, because that is when the
 * event finished and what is held afterwards is measured there. A draft with
 * no event id is its own arrow and passes straight through.
 */
function mergeGridSaleEvents(
  drafts: readonly {
    mark: LiveFillMark
    event: { id: string; half: GridSaleHalf; rescue: boolean } | null
    direction: "long" | "short"
    /** The line about what is left, appended after the money lines. */
    holding: string | null
  }[]
): LiveFillMark[] {
  type Draft = (typeof drafts)[number]
  type Event = { id: string; half: GridSaleHalf; rescue: boolean }
  const out: (LiveFillMark | null)[] = []
  const events = new Map<
    string,
    { index: number; pieces: { draft: Draft; event: Event }[] }
  >()
  for (const draft of drafts) {
    const event = draft.event
    if (!event) {
      out.push(draft.mark)
      continue
    }
    const found = events.get(event.id)
    if (found) {
      found.pieces.push({ draft, event })
      // Its arrow is folded into the one already placed, so it leaves none.
      out.push(null)
      continue
    }
    events.set(event.id, {
      index: out.length,
      pieces: [{ draft, event }],
    })
    out.push(draft.mark)
  }

  for (const { index, pieces } of events.values()) {
    if (pieces.length < 2) continue
    // The level's own sale first, then what its profit paid to clear. A
    // rescue never speaks first: it is the thing that was bought out of a
    // loss, and the sentence only makes sense in that order.
    const ordered = [...pieces].sort(
      (left, right) => Number(left.event.rescue) - Number(right.event.rescue)
    )
    const last = pieces[pieces.length - 1].draft
    const said = gridPairedSaleWords(
      ordered.map((piece) => piece.event.half),
      last.direction
    )
    out[index] = {
      at: last.mark.at,
      px: last.mark.px,
      side: last.mark.side,
      sz: pieces.reduce((sum, piece) => sum + piece.draft.mark.sz, 0),
      label: said.label,
      detail: last.holding ? [...said.lines, last.holding] : said.lines,
    }
  }

  return out.filter((mark): mark is LiveFillMark => mark !== null)
}

/**
 * A trade's fills as arrows, with their words already worked out.
 *
 * The words belong here rather than in the chart layer for the same reason the
 * backtest's do: the chart's job is "where does this time and this price
 * land?", and it has never heard of a stop. Building the sentence here also
 * means it can be checked without rendering anything.
 *
 * **In dollars, never in coins.** "Size 6.89" is an amount of something whose
 * price is on the same line and has to be multiplied out in your head, and it
 * cannot be compared with the arrow above it on another coin. What the fill
 * put in — or took out — is the figure being looked for.
 *
 * **One order is one arrow**, even when the exchange filled it in pieces. An
 * order for 0.69 that eats two prices off the book comes back as a fill of
 * 0.05 and a fill of 0.64, a hundredth of a cent apart and at the same
 * millisecond. Drawn as two arrows they sit on top of each other, and pointing
 * at the stack picks whichever landed on top — so a sell that made $6.84 could
 * read "$0.50" purely by where the pointer was. There is one sell here as far
 * as anybody is concerned, so there is one arrow.
 */
export function tradeFillMarks(trade: LiveTrade): LiveFillMark[] {
  const grouped = groupFills(trade.fills)
  const last = grouped[grouped.length - 1]
  const levels = gridRoundTrips(grouped, trade.direction)
  let held = 0
  return mergeGridSaleEvents(grouped.map((fill) => {
    const opening =
      trade.direction === "long" ? fill.side === "buy" : fill.side === "sell"
    held = Math.max(0, held + (opening ? fill.sz : -fill.sz))
    // The arrow that ends the trade says what the WHOLE trade made — the same
    // figure as its row in the table, fee on the way in included. Anything
    // else and the two disagree by the entry fee, and a penny of daylight
    // between the row and the chart is a reason to trust neither. An earlier
    // part-close still speaks only for itself, which is all it can say.
    //
    // A grid exit in the MIDDLE of a run says what that rung made. The last
    // one says the whole run, because it is the same arrow as the Journal
    // row's ending and the bell's "grid run ended" notice, and those two
    // already say the run. Tyler's rule, 29 September 2026: a USELESS grid
    // whose run lost $17.80 had its closing arrow reading a $50.08 loss, the
    // dearest rungs it was still holding, and no screen agreed with another.
    const matchedLevel = levels.get(fill.fillId)
    const level = fill === last ? undefined : matchedLevel
    const money =
      !opening && fill === last
        ? trade.pnl
        : !opening && matchedLevel
          ? matchedLevel.money
          : (level?.money ?? fill.closedPnl - fill.fee)
    const amount = money$(fill.px * fill.sz)
    const gridRung = opening ? fill.gridRung : matchedLevel?.rung
    const sale = gridPairedSaleWords(
      [
        {
          name: gridLevelName(matchedLevel?.name, gridRung),
          money,
        },
      ],
      trade.direction
    )
    const label =
      fill.grid && !opening && fill === last
        ? `Grid run ended - ${
            money >= 0 ? "profit" : "loss"
          } ${money$(Math.abs(money))}`
        : fill.grid && gridRung !== undefined
        ? opening
          ? gridEntryWords(
              gridLevelName(fill.gridLevelName, gridRung),
              trade.direction,
              amount
            )
          : sale.label
        : opening
          ? `${fill.side === "buy" ? "Bought" : "Sold short"} ${amount}`
          : `${fill.side === "buy" ? "Bought back" : "Sold"} ${amount} · ${
              money >= 0 ? "made" : "lost"
            } ${money$(Math.abs(money))}`
    const holding = opening
      ? null
      : fill === last
        ? tradeEndingLabel(trade)
        : level
          ? `Still holding ${money$(held * fill.px)}`
          : `Part closed · ${money$(held * fill.px)} left`
    return {
      mark: {
        at: fill.at,
        px: fill.px,
        side: fill.side,
        sz: fill.sz,
        label,
        detail: holding ? [holding] : [],
      },
      // The last fill of a finished trade says what the WHOLE run made, which
      // is a different sentence from "this level sold", so it is never folded
      // into a pair. Tyler's rule, 29 September 2026.
      event:
        fill.grid && !opening && fill !== last && fill.gridEventId
          ? {
              id: fill.gridEventId,
              half: {
                name: gridLevelName(matchedLevel?.name, gridRung),
                money,
              },
              rescue: fill.gridPairOut === true,
            }
          : null,
      direction: trade.direction,
      holding,
    }
  }))
}

/**
 * Fills that have not made a finished trade yet, as plain chart arrows.
 *
 * They cannot say what the WHOLE trade made, because it is still running. What
 * a closing fill can say is what that sell itself banked, and it must: a grid
 * recycles a level a dozen times without the position ever going flat, so its
 * round trip never finishes and every one of those sells was reading "Sold
 * $59.97, size 6.89" with no money on it at all.
 *
 * **A grid sell is worth what its own level made**, not what the exchange
 * books it at. This is where that matters most, because a running grid is
 * nothing but part-closes: while it is working, the levels still holding are
 * the expensive ones, so the position average sits above the price the selling
 * level paid and every winning sell reads as a loss. `gridRoundTrips` has the
 * arithmetic and the CHIP case it was found on. Anything else — a ladder's
 * part-close, a hand-sold slice — keeps the exchange's own `closedPnl` less
 * the fee on that fill, because a share of one blended position is exactly
 * what those are.
 *
 * A fill that opened or added carries no money and says so by leaving it out,
 * rather than printing a zero that reads as "made nothing".
 */
export function openFillMarks(fills: readonly LiveFill[]): LiveFillMark[] {
  const grouped = groupFills(
    [...fills].sort(
      (left, right) =>
        left.at - right.at || left.fillId.localeCompare(right.fillId)
    )
  )
  const levels = gridRoundTrips(grouped)
  const heldByPosition = new Map<string, { amount: number; known: boolean }>()
  return mergeGridSaleEvents(grouped.map((fill) => {
    const level = levels.get(fill.fillId)
    const money = level?.money ?? fill.closedPnl - fill.fee
    const key = `${fill.walletId} ${fill.marketKey}`
    const previous = heldByPosition.get(key)
    const heldBefore = previous?.amount ?? 0
    const closedHolding =
      (fill.side === "buy" && heldBefore < -DUST) ||
      (fill.side === "sell" && heldBefore > DUST)
    const closed =
      level !== undefined ||
      fill.closedPnl !== 0 ||
      fill.dir.startsWith("Close") ||
      closedHolding
    const moneyKnown = level !== undefined || fill.closedPnl !== 0
    const held =
      heldBefore + (fill.side === "buy" ? fill.sz : -fill.sz)
    const holdingKnown = previous?.known === true || !closed
    heldByPosition.set(key, { amount: held, known: holdingKnown })
    const amount = money$(fill.px * fill.sz)
    const holding = money$(Math.abs(held) * fill.px)
    const gridRung = closed ? level?.rung : fill.gridRung
    const direction = fill.gridDirection ?? "long"
    const name = gridLevelName(level?.name, gridRung)
    // Said out loud, because the trade behind it is still open: this is what
    // one sell banked, not what the position has made. The line under it says
    // how much remains, which is the missing half of a part-sale.
    const remaining = level
      ? `Still holding ${holding}`
      : closed
        ? holdingKnown
          ? `Part closed · ${holding} left`
          : "Part closed"
        : null
    return {
      mark: {
        at: fill.at,
        px: fill.px,
        side: fill.side,
        sz: fill.sz,
        label:
          fill.grid && gridRung !== undefined
            ? closed
              ? gridPairedSaleWords([{ name, money }], direction).label
              : gridEntryWords(
                  gridLevelName(fill.gridLevelName, gridRung),
                  direction,
                  amount
                )
            : closed
              ? `${fill.side === "buy" ? "Bought back" : "Sold"} ${amount}${
                  moneyKnown
                    ? ` · ${money >= 0 ? "made" : "lost"} ${money$(Math.abs(money))}`
                    : ""
                }`
              : `${fill.side === "buy" ? "Bought" : "Sold short"} ${amount}`,
        detail: remaining ? [remaining] : [],
      },
      event:
        fill.grid && closed && fill.gridEventId
          ? {
              id: fill.gridEventId,
              half: { name, money },
              rescue: fill.gridPairOut === true,
            }
          : null,
      direction,
      holding: remaining,
    }
  }))
}

/** Fills not already carried by a finished trade, normally the open position. */
export function fillsOutsideTrades(
  fills: readonly LiveFill[],
  trades: readonly LiveTrade[]
): LiveFill[] {
  const finished = new Set(
    trades.flatMap((trade) => trade.fills.map((fill) => fill.fillId))
  )
  return fills.filter((fill) => !finished.has(fill.fillId))
}

/**
 * Groups every fill that sits outside a complete trade into a Journal row.
 *
 * Wallet and market both identify the position. A position in another wallet
 * never makes old history look current. Fills stay oldest first so the row id
 * and its dates remain stable when a newer fill arrives.
 */
export function unmatchedTradeHistories(
  fills: readonly LiveFill[],
  positions: readonly {
    walletId: string
    marketKey: string
    szi: number
    entryPx?: number
  }[]
): UnmatchedTradeHistory[] {
  const positionsByKey = new Map(
    positions
      .filter((position) => Math.abs(position.szi) > DUST)
      .map((position) => [
        `${position.walletId}:${position.marketKey}`,
        {
          szi: position.szi,
          entryPx: position.entryPx ?? null,
        },
      ])
  )
  const byPosition = new Map<string, LiveFill[]>()
  for (const fill of fills) {
    const key = `${fill.walletId}:${fill.marketKey}`
    const grouped = byPosition.get(key)
    if (grouped) grouped.push(fill)
    else byPosition.set(key, [fill])
  }

  return [...byPosition.entries()]
    .map(([key, grouped]): UnmatchedTradeHistory => {
      const ordered = [...grouped].sort(
        (left, right) =>
          left.at - right.at || left.fillId.localeCompare(right.fillId)
      )
      const first = ordered[0]
      const last = ordered[ordered.length - 1]
      const position = positionsByKey.get(key) ?? null
      return {
        id: `unpaired:${first.walletId}:${first.marketKey}:${first.fillId}`,
        walletId: first.walletId,
        marketKey: first.marketKey,
        live: first.live === true,
        fills: ordered,
        open: position !== null,
        position,
        firstAt: first.at,
        lastAt: last.at,
      }
    })
    .sort((left, right) => right.lastAt - left.lastAt)
}

/**
 * The time cursor for the next Journal page.
 *
 * A page can start halfway through an older trade. `buildLiveTrades` correctly
 * leaves that fragment out, but the next page must include its newest closing
 * fill again or the older opening fills can never rebuild the whole trade.
 */
export function journalPageCursor(
  fills: readonly LiveFill[],
  trades: readonly LiveTrade[]
): number | null {
  if (fills.length === 0) return null
  const oldestAt = Math.min(...fills.map((fill) => fill.at))
  const fillKey = (fill: LiveFill) =>
    `${fill.walletId} ${fill.marketKey} ${fill.fillId}`
  const finished = new Set(trades.flatMap((trade) => trade.fills.map(fillKey)))
  const cutKeys = new Set(
    fills
      .filter(
        (fill) =>
          fill.at === oldestAt &&
          !finished.has(fillKey(fill)) &&
          (fill.dir.startsWith("Close") || fill.closedPnl !== 0)
      )
      .map((fill) => `${fill.walletId} ${fill.marketKey}`)
  )
  // The bound is strict, so add one millisecond and let the client remove
  // duplicates. That keeps another fill with the same timestamp from falling
  // through the join between pages.
  if (cutKeys.size === 0) return oldestAt + 1

  const newestCutFill = Math.max(
    ...fills
      .filter(
        (fill) =>
          !finished.has(fillKey(fill)) &&
          cutKeys.has(`${fill.walletId} ${fill.marketKey}`)
      )
      .map((fill) => fill.at)
  )
  return newestCutFill + 1
}

/** The next page starts at the oldest fill carried by the trades returned. */
export function journalTradePageCursor(
  trades: readonly LiveTrade[]
): number | null {
  if (trades.length === 0) return null
  return (
    Math.min(...trades.flatMap((trade) => trade.fills.map((fill) => fill.at))) +
    1
  )
}

/**
 * One order's pieces added back into one fill, at the price it averaged.
 *
 * Grouped on the order rather than the moment, because that is what "one
 * thing somebody did" means — and a resting order filled in two goes an hour
 * apart is genuinely two things, so the two must also be within a second of
 * each other.
 */
function groupFills(fills: readonly LiveFill[]): LiveFill[] {
  const out: LiveFill[] = []
  for (const fill of fills) {
    const open = out[out.length - 1]
    if (
      open &&
      open.walletId === fill.walletId &&
      open.marketKey === fill.marketKey &&
      open.orderId === fill.orderId &&
      open.side === fill.side &&
      Math.abs(open.at - fill.at) <= 1000
    ) {
      const sz = open.sz + fill.sz
      out[out.length - 1] = {
        ...open,
        // The average of the prices it actually got, weighted by size — the
        // one price a person would say the order filled at.
        px: sz > 0 ? (open.px * open.sz + fill.px * fill.sz) / sz : open.px,
        sz,
        closedPnl: open.closedPnl + fill.closedPnl,
        fee: open.fee + fill.fee,
        liquidation: open.liquidation || fill.liquidation,
      }
      continue
    }
    out.push({ ...fill })
  }
  return out
}

/**
 * Money made or lost, to the cent and no further. A price on a cheap coin
 * needs six places; dollars in your pocket never do, and "$0.495444" reads as
 * a broken number rather than a small one.
 */
function money$(value: number): string {
  return `$${value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}
