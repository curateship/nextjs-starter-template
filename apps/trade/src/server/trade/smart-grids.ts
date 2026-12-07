import { floorSize } from "@/lib/trade/dca"
import {
  entrySide,
  exitSide,
  gridHeldSz,
  gridLevels,
  gridLevelSize,
  gridManualPcts,
  gridRungNumber,
  gridRungPctsSum,
  gridShares,
  gridShiftAway,
  gridShiftInto,
  gridStepPct,
  gridStopBeyond,
  gridStopPx,
  gridStopSetByHand,
  gridTakeProfitPx,
  heldWrongWay,
  holdsEntry,
  gridCarriedName,
  gridLevelNameOf,
  lossEdge,
  nameGridLevels,
  reachedEntry,
  reachedExit,
  readyWhen,
  winEdge,
  winningSide,
  GRID_REBUY_CLEARANCE_PCT,
  GRID_STEP_FEE_MULTIPLE,
  underWater,
  type GridLevelState,
  type GridPlan,
} from "@/lib/trade/grid"
import { slippedPx } from "@/lib/trade/paper"
import { getProtocol } from "@/server/protocols/registry"
import type { WalletBook } from "@/server/trade/paper"
import {
  aimStop,
  handProtectionSettling,
  ladderBarsKey,
  near,
  readBaseWatch,
  type LadderAdvanceInput,
  type LadderEngineDeps,
} from "./smart-engine"

/**
 * What a placed grid does as price moves, whichever way round it runs.
 *
 * **One engine, not two.** A selling grid is this same file with every price
 * comparison mirrored, and the mirroring is done by the direction helpers in
 * `grid.ts` — `reachedEntry`, `reachedExit`, `readyWhen`, `entrySide`,
 * `exitSide`, `winningSide`, `lossEdge`, `winEdge`. Nothing here compares two
 * prices by hand. A second copy of this file would mean every future fix
 * landing in one of them and being missed in the other, and the rules here
 * were each learned the hard way.
 *
 * **A grid's levels are triggers, not orders.** Nothing rests on the book and
 * no cash is set aside: a level is a price the grid is watching, and when price
 * reaches it the grid opens there and then. When price comes back to that
 * level's exit price it closes, and the level goes back to watching for the
 * same entry. That loop is the whole feature.
 *
 * Triggers rather than resting orders for three reasons, and all three were
 * problems the first version had:
 *
 * - **No money is tied up.** A grid with twelve resting buys reserves the whole
 *   pot the moment it is placed, so the rest of the account cannot use it —
 *   even though eleven of those levels may never trade all week.
 * - **No order slots are used.** Twelve resting orders is most of a wallet's
 *   cap, for a plan that is mostly waiting.
 * - **Nothing is drawn twice.** A resting order is a row, and the chart draws
 *   every row; the grid then drew its own line on top of it. With triggers
 *   there are no rows, so the only thing on the chart is the grid.
 *
 * `advanceGrid` is driven through the same injected `deps` as the ladder, so
 * one piece of code serves the practice wallet, real money and a replay.
 *
 * **The order of the pass below is load-bearing.** Each step says what breaks
 * if it moves.
 */

/**
 * The one sentence three refusal paths share. Written once so the panel says
 * the same thing whichever of them stopped the move.
 */
const NEXT_LEVEL_OFF_TICK =
  "The next grid level does not fit this market's price step. The grid paused before placing it."

/**
 * The stop the engine places. `gridStopPx` answers null for a frozen stop
 * whose price was lost, and a grid with a stop setting must never be placed
 * with none, so that case falls back to the percent the setting names.
 */
function gridWantedStopPx(plan: GridPlan): number | null {
  if (plan.lineStop) return null
  const wanted = gridStopPx(plan)
  if (wanted !== null || !plan.stopLoss) return wanted
  return gridStopBeyond(plan.direction, plan, plan.stopLoss.underPct)
}

/**
 * Whether two prices are the same level. Markets with numeric ticks allow one
 * tick of historical rounding. Markets that use a rounding rule instead allow
 * the small drift a complete range can accumulate under that rule.
 */
function roundedPriceStep(
  px: number,
  roundPx: (px: number) => number
): number {
  const rounded = roundPx(px)
  // A venue that leaves prices unchanged answers a step close to floating-point
  // noise. Hyperliquid's five-significant-figure rule answers its real smallest
  // accepted price change at this price instead.
  for (
    let probe = Math.max(Math.abs(px) * 1e-12, Number.EPSILON);
    probe <= Math.abs(px);
    probe *= 10
  ) {
    const next = roundPx(px + probe)
    if (!near(rounded, next)) return Math.abs(next - rounded)
  }
  return 0
}

function sameGridLevel(
  a: number,
  b: number,
  tick: number | null,
  roundPx: (px: number) => number,
  roundingSteps: number
): boolean {
  if (near(a, b)) return true
  if (tick !== null && tick > 0) {
    return Math.abs(a - b) <= tick * (1 + 1e-6)
  }
  // Hyperliquid has no numeric tick. Rounding its two range edges can move an
  // overlapping level by one accepted price per rung, even though the old
  // level stays untouched below. Keep that harmless accumulated rounding from
  // pausing the move, while a larger gap still protects an old traded level.
  const step = Math.max(roundedPriceStep(a, roundPx), roundedPriceStep(b, roundPx))
  return (
    Math.abs(roundPx(a) - roundPx(b)) <=
    step * roundingSteps * (1 + 1e-6)
  )
}

/**
 * How long a holding grid's position must be missing from the wallet read
 * before the absence is believed to mean the position is gone.
 *
 * Longer than the four seconds one portfolio read stands for, on purpose: a
 * blind read served from cache must not be counted twice. The grid freezes
 * while it waits, so the delay costs nothing but the "done" row arriving a
 * few seconds after a real stop-out. See the note at "Is the grid over?".
 */
const POSITION_GONE_CONFIRM_MS = 15_000

/** When each grid's position first went missing from a read, by row id. */
const positionGoneSince = new Map<string, number>()

/**
 * When each grid's levels first claimed more coins than the position had, by
 * row id. Same clock as above and for the same reason: a read that is behind
 * the venue looks exactly like coins that were never bought.
 */
const heldTooMuchSince = new Map<string, number>()

/**
 * The rungs each grid is skipping right now because the wallet's free money
 * cannot pay for them, by row id. Kept so a rung is announced once when it
 * starts being skipped, not every minute it stays skipped. A restart forgets
 * it, which at worst repeats one notice.
 */
const cashSkipping = new Map<string, Set<string>>()

/** Test support: forgets what every grid has been told about its position. */
export function resetGridPositionGoneMemory(): void {
  positionGoneSince.clear()
  heldTooMuchSince.clear()
  cashSkipping.clear()
}

export type GridRow = {
  id: string
  marketKey: string
  plan: GridPlan
  /**
   * A DCA ladder shares this coin. The position's one stop then belongs to
   * the ladder: this grid must not aim it, and its own protection is the
   * fixed-size stop order the live pass reconciles from `plan.pairedStop`.
   * Only the live pass ever sets this — a practice wallet refuses the
   * pairing at placement.
   */
  paired?: boolean
  /** The exchange reports a fixed stop size that no longer matches the position. */
  stopNeedsResize?: boolean
  lineStopState?: "watching" | "pending"
}

/**
 * The buy Pair Out closes alongside a level that has just sold, or null when
 * the grid has nothing left worth rescuing.
 *
 * **Carried buys first.** A carried buy is the worst thing the grid holds:
 * the range followed price away from it and left it behind, so its own sell
 * sits where price may never return. After those, the buy furthest into the
 * loss that is still inside the range.
 *
 * A buy already worth more than the price being sold at is left alone. It is
 * in profit and its own sell is one step away, so it does not need rescuing —
 * and this is also what ends the unwinding, at the middle of the range, once
 * the pairs have met. A level's sell price is the next level's buy price, so
 * the two levels either side of the middle never pair and six levels make two
 * pairs rather than three. `gridPairOutWorstUsd` counts them the same way, so
 * the window promises exactly the pairs this makes.
 */
function pairOutPartner(
  plan: GridPlan,
  candidates: readonly {
    level: GridLevelState
    carried: boolean
    rung: number
  }[],
  closing: GridLevelState,
  mark: number
): { level: GridLevelState; carried: boolean; rung: number } | null {
  const rescuable = candidates.filter(
    ({ level }) =>
      level !== closing &&
      level.status === "holding" &&
      level.heldSz > 0 &&
      underWater(plan.direction, level.buyPx, mark)
  )
  if (rescuable.length === 0) return null
  rescuable.sort((left, right) => {
    if (left.carried !== right.carried) return left.carried ? -1 : 1
    return plan.direction === "long"
      ? right.level.buyPx - left.level.buyPx
      : left.level.buyPx - right.level.buyPx
  })
  return rescuable[0]
}

/**
 * Closes the buy Pair Out has chosen, and retires it.
 *
 * Answers the level it closed when that level was a carried one, so the caller
 * can drop it from `carriedLevels`, and null when nothing was paired.
 *
 * ONE buy per sale, deliberately. A level that closes has earned one step of
 * profit and can carry one old buy; taking two would close the second out of a
 * win that was never made.
 */
function pairOutOneBuy(input: {
  plan: GridPlan
  candidates: readonly {
    level: GridLevelState
    carried: boolean
    rung: number
  }[]
  closing: GridLevelState
  mark: number
  marketKey: string
  book: WalletBook
  deps: LadderEngineDeps
  now: number
  /** The sale that paid for this rescue. Both are one event on both screens. */
  gridEventId: string
}): GridLevelState | null {
  const { plan, book, deps, mark } = input
  const partner = pairOutPartner(plan, input.candidates, input.closing, mark)
  if (!partner) return null

  // **Read the position again, rather than reusing the pass's snapshot.**
  // `fill` replaces the book's entry instead of editing it, so the size the
  // pass started with has already been spent by the sale that paid for this
  // one. Capping against the stale figure would sell coins that have gone.
  const remaining = book.positions.get(input.marketKey) ?? null
  const sz = Math.min(
    floorSize(partner.level.heldSz, plan.sizeDecimals),
    remaining ? floorSize(Math.abs(remaining.szi), plan.sizeDecimals) : 0
  )
  if (sz > 0) {
    deps.fill(book, {
      marketKey: input.marketKey,
      side: exitSide(plan.direction),
      px: slippedPx(mark, exitSide(plan.direction), book.costs.slippageRate),
      sz,
      feeRate: book.costs.takerFeeRate,
      leverage: remaining?.leverage ?? 1,
      maxLeverage: plan.maxLeverage,
      reduceOnly: true,
      reason: "order",
      at: input.now,
      // Its OWN rung, not the rung of the level that paid for it, so the
      // chart draws the arrow on the line the coins were bought at.
      rung: partner.rung,
      // The coins really being sold, which is the whole point of a rescue:
      // they belong to the partner, never to the level that paid for them.
      closesLevelId: partner.level.id,
      closesName: partner.level.name,
      gridEventId: input.gridEventId,
      pairOut: true,
    })
  }
  // **Retired for the rest of the run, whether or not there were coins left
  // to sell.** A paired-out buy does not go back to waiting and never buys
  // again: its rescue has been paid for, and leaving it holding would block
  // every later pair behind it. Too little left to sell means dust or a
  // position that has already gone, and both of those are finished too.
  partner.level.status = "cancelled"
  partner.level.heldSz = 0
  partner.level.armed = false
  delete partner.level.rebuyAbove
  return partner.carried ? partner.level : null
}

/**
 * A closing trade and a nearby waiting level cannot take the same small price
 * wobble. That level must first see price at least one percent past its own
 * line, on the winning side, and then return.
 *
 * Buying grid: a waiting buy near a sale waits for a one percent rise. Selling
 * grid: a waiting sell near a buy-back waits for a one percent fall. Same
 * clearance, mirrored.
 */
function holdNearbyEntriesAfterExit(plan: GridPlan, sellPx: number): void {
  const clearance = GRID_REBUY_CLEARANCE_PCT / 100
  const nearbyDistance = sellPx * clearance

  for (const level of plan.levels) {
    if (level.status !== "waiting") continue
    if (Math.abs(level.buyPx - sellPx) > nearbyDistance) continue

    level.armed = false
    const wanted =
      plan.direction === "long"
        ? level.buyPx * (1 + clearance)
        : level.buyPx * (1 - clearance)
    level.rebuyAbove =
      level.rebuyAbove === undefined
        ? wanted
        : winningSide(plan.direction, level.rebuyAbove, wanted)
  }
}

export async function advanceGrid(
  input: LadderAdvanceInput,
  deps: LadderEngineDeps,
  row: GridRow
): Promise<void> {
  const { book, now } = input
  const plan = row.plan
  if (plan.lineStop) {
    if (!row.lineStopState) throw new Error("SMART_GRID_LINE_STOP_UNAVAILABLE")
    if (row.lineStopState === "pending") {
      const mark = input.marks.get(row.marketKey)
      const held = book.positions.get(row.marketKey) ?? null
      if (held && mark === undefined) return
      closeEverything(plan, book, deps, row.marketKey, held, mark ?? 0, now)
      for (const level of plan.levels) {
        if (level.status === "waiting") level.status = "cancelled"
      }
      plan.closedReason = "stop"
      await deps.saveLadder(row, "done", now)
      return
    }
  }
  if (plan.paused) return
  // Before anything trades. A level that buys without a name leaves coins
  // nothing can later match a sale to, and the grid falls back to guessing by
  // rung for the rest of that level's life.
  let changed = nameGridLevels(plan)
  const protocol = getProtocol(book.wallet.protocol)
  const roundPx = (px: number) =>
    protocol.markets.roundPx(px, plan.sizeDecimals, plan.priceTick)
  const mark = input.marks.get(row.marketKey) ?? null
  const direction = plan.direction
  let shiftedAwayThisPass = false

  // ----- 1. The 4h base the stop rides ------------------------------------

  if (!plan.lineStop && plan.stopLoss?.base) {
    const read = readBaseWatch(
      input.ladderBars.get(ladderBarsKey("base", row.marketKey)),
      plan.baseDetection,
      now,
      plan.baseWatch?.levelPx ?? null,
      // A buying grid rests its stop under a confirmed floor; a selling grid
      // rests it above a confirmed ceiling. Same indicator, same settings,
      // mirrored — and the cache in `baseLevelsInForce` keys on this too.
      direction === "long" ? "up" : "down"
    )
    if (read) {
      plan.baseWatch = read.watch
      changed = true
    }
  }

  // ----- 2. Watched exits close the grid ----------------------------------
  //
  // Venues without resting stops use a watched price and a reduce-only close.
  // The stop sits past the LOSING edge, so the same watch works either way round: below the
  // bottom on a buying grid, above the top on a selling one.
  //
  // Not the winning edge of the range. Price past the winning edge just means
  // the grid has closed everything it had out there and is waiting for price
  // to come back into its range, which is an ordinary thing for a grid to be
  // doing. End Grid is the fixed line where the grid stops following and ends.

  const held = book.positions.get(row.marketKey) ?? null
  const watchedStop =
    protocol.capabilities.gridStop === "watched" ? gridStopPx(plan) : null
  let stopped = false
  if (
    mark !== null &&
    watchedStop !== null &&
    reachedEntry(direction, mark, watchedStop)
  ) {
    closeEverything(plan, book, deps, row.marketKey, held, mark, now)
    plan.closedReason = "stop"
    stopped = true
    changed = true
  }

  const target = gridTakeProfitPx(plan)
  let ended = false
  // **End Grid finishes a grid that traded. It cannot finish one that never
  // did.** A buying grid is placed under the market and waits for price to
  // come down to it, and its End Grid line sits above the market. A rally
  // then reached the finishing line of a grid that had never bought a coin
  // and ended it there. An HBAR grid was placed at 13:47 on 20 Sep 2026 with a
  // range of $0.071434 to $0.084574, price rose to $0.087657, and it was
  // written down as "takeProfit" nineteen minutes later with no fill, no
  // cycle and nothing held. A grid waiting for a dip has no profit to take,
  // so it keeps waiting. `entered` is the same flag Follow reads: price has
  // reached this range at least once.
  if (
    !stopped &&
    plan.entered &&
    mark !== null &&
    target !== null &&
    reachedExit(direction, mark, target)
  ) {
    // Paired with a ladder, the position is not all the grid's to close. A
    // jump past the End Grid line closes what the GRID holds and no more — the
    // ladder's coins stay, still covered by the ladder's own stop. Only a
    // buying grid can be paired, so the sign here is always positive.
    const gridOnly = row.paired
      ? Math.min(gridHeldSz(plan), held ? Math.max(held.szi, 0) : 0)
      : null
    closeEverything(
      plan,
      book,
      deps,
      row.marketKey,
      gridOnly !== null && held ? { ...held, szi: gridOnly } : held,
      mark,
      now
    )
    plan.closedReason = "takeProfit"
    ended = true
    changed = true
  }

  // ----- 3. Is the grid over? ---------------------------------------------

  const position = book.positions.get(row.marketKey) ?? null
  const anyHolding = [...plan.levels, ...plan.carriedLevels].some(
    (level) => level.status === "holding"
  )
  const anyWaiting = plan.levels.some((level) => level.status === "waiting")

  // **One read saying the position is not there is not the position being
  // gone.** A live read can be blind for a few seconds — on 1 Sep 2026 a grid
  // on para:ANSEM bought 1,315 coins, and the next pass read a venue list that
  // did not yet include that venue, found no position, and declared itself
  // stopped out three seconds after buying. The position stayed open with no
  // stop and nothing managing it. So a holding grid whose position has
  // vanished FREEZES — no entries, no exits, no ending — until the position
  // has been missing long enough to outlast a slow read, and only then is the
  // absence believed. A stop that really fired loses nothing by being written
  // down a few seconds later: the coins are already sold either way.
  //
  // Real money only. A practice book settles its own fills, so its positions
  // map cannot be behind — and a backtest waiting fifteen simulated seconds
  // would end every stopped grid one candle late for no protection at all.
  const positionMissing = anyHolding && !position
  if (
    positionMissing &&
    !stopped &&
    !ended &&
    book.wallet.kind === "live"
  ) {
    const missingSince = positionGoneSince.get(row.id) ?? now
    positionGoneSince.set(row.id, missingSince)
    if (now - missingSince < POSITION_GONE_CONFIRM_MS) {
      if (changed) await deps.saveLadder(row, "active", now)
      return
    }
  } else {
    positionGoneSince.delete(row.id)
  }

  const over =
    stopped ||
    ended ||
    // Turned the wrong way round by hand: a buying grid has no business adding
    // to a short, and a selling grid none adding to a long.
    (position !== null && heldWrongWay(direction, position.szi)) ||
    // It believed it was holding and the position has stayed gone past the
    // grace above — stopped out, closed by hand, or liquidated.
    positionMissing ||
    // Every level called off and nothing held: there is no grid left. A
    // paired grid cannot wait for the POSITION to go — the ladder's coins
    // keep it alive forever — so its own emptiness is the test, or a grid
    // whose levels were all called off would sit as a zombie half of the
    // pair and block the coin for good.
    (row.paired ? !anyWaiting && !anyHolding : !anyWaiting && !position)

  // Note what is NOT here: being flat with levels still waiting. For a ladder
  // that means the trade is finished; for a grid it is the ordinary state
  // between one cycle and the next.

  if (over) {
    positionGoneSince.delete(row.id)
    cashSkipping.delete(row.id)
    for (const level of plan.levels) {
      if (level.status === "waiting") level.status = "cancelled"
    }
    if (!plan.closedReason) plan.closedReason = anyHolding ? "stop" : "flat"
    await deps.saveLadder(row, "done", now)
    return
  }

  // ----- 3b. No level may hold coins the position does not have -----------

  if (trimPhantomHoldings(plan, position, row.id, book.wallet.kind, now)) {
    changed = true
  }

  // ----- 4. Exit triggers, BEFORE entry triggers --------------------------
  //
  // No price means nothing has been reached, so no trigger can fire — but the
  // pass carries on. Returning here instead skipped the stop below it, and a
  // coin the exchange would not price is exactly when you want the stop
  // written: the position is real whether or not there is a quote for it.
  //
  // Closing frees the margin an entry on the same pass might need. The other
  // way round, a grid that crossed several levels at once would run out of
  // money holding a position it was about to close.

  const closedCarried = new Set<GridPlan["carriedLevels"][number]>()
  const exitLevels = [
    ...plan.levels.map((level, index) => ({
      level,
      carried: false,
      rung: gridRungNumber(index, plan.levels.length, direction) - 1,
    })),
    ...plan.carriedLevels.map((level) => ({
      level,
      carried: true,
      // A carried level left through the winning edge, which is Rung 1 in
      // either direction. That is where its arrow is DRAWN, and it is not a
      // name: every Pair Out close used to be stamped rung 1, and the sale
      // was then priced against whichever buy happened to be stamped rung 1,
      // or, when no buy ever was, against the newest and cheapest coins in
      // the pile. A carried level carries its own `name` instead, and is
      // paired with its own coins by `id`.
      rung: 0,
    })),
  ]
  for (const { level, carried, rung } of exitLevels) {
    if (level.status !== "holding" || level.heldSz <= 0) continue
    if (mark === null || !reachedExit(direction, mark, level.sellPx)) continue
    // Price has reached this level's way out. Close exactly what it holds —
    // never the whole position, which other levels hold their share of. The
    // position's size is signed, and a selling grid's is negative, so what is
    // available to close is its size either way round.
    const sz = Math.min(
      floorSize(level.heldSz, plan.sizeDecimals),
      position ? floorSize(Math.abs(position.szi), plan.sizeDecimals) : 0
    )
    if (sz <= 0) {
      level.status = carried ? "cancelled" : "waiting"
      level.heldSz = 0
      changed = true
      if (carried) closedCarried.add(level)
      continue
    }
    // One name for this sale and the Pair Out rescue that may follow it, so
    // both screens can say in one line what the grid did on this pass.
    const gridEventId = crypto.randomUUID()
    deps.fill(book, {
      marketKey: row.marketKey,
      side: exitSide(direction),
      px: slippedPx(mark, exitSide(direction), book.costs.slippageRate),
      sz,
      feeRate: book.costs.takerFeeRate,
      leverage: position?.leverage ?? 1,
      maxLeverage: plan.maxLeverage,
      // Only ever shrinks what is held. On a real exchange a close without
      // this, into a position that has already gone, opens the other way.
      reduceOnly: true,
      reason: "order",
      at: now,
      rung,
      closesLevelId: level.id,
      closesName: level.name,
      gridEventId,
    })
    // ----- THE RECYCLE ----------------------------------------------------
    // Back to watching, holding nothing. A nearby waiting level waits for a
    // one percent move past it before a later return may open it. Deeper
    // levels keep cycling.
    level.status = carried ? "cancelled" : "waiting"
    level.heldSz = 0
    level.armed = !carried
    delete level.rebuyAbove
    level.cycles += 1
    plan.cycles += 1
    holdNearbyEntriesAfterExit(plan, level.sellPx)
    changed = true
    if (carried) closedCarried.add(level)

    // ----- PAIR OUT -------------------------------------------------------
    // The sale above made money, so spend it on the buy furthest into the
    // loss. Both sales happen at this one price on this one pass, so the
    // position unwinds from both ends and the grid can finish near the middle
    // of its range instead of waiting for price to climb all the way back to
    // the first buy it made.
    if (plan.pairOut) {
      const paired = pairOutOneBuy({
        plan,
        candidates: exitLevels,
        closing: level,
        mark,
        marketKey: row.marketKey,
        book,
        deps,
        now,
        gridEventId,
      })
      if (paired) closedCarried.add(paired)
    }
  }
  if (closedCarried.size > 0) {
    plan.carriedLevels = plan.carriedLevels.filter(
      (level) => !closedCarried.has(level)
    )
  }

  // ----- 4b. Follow price AWAY from the loss ------------------------------
  //
  // The free move. Price has left through the winning edge, so the grid has
  // already closed every level and holds nothing: no position to settle means
  // not one order is placed. A buying grid does this going UP, a selling grid
  // going DOWN — the two switches in the window keep their names and swap
  // which one is the safe one.
  //
  // AFTER the exits, so a level that just closed recycles at the price it
  // traded at rather than at a price it never touched. BEFORE the entries, so
  // the moved levels are watched on this same pass instead of a second late.

  // The range comes into play the first time price is at or inside its winning
  // edge. Recorded here, on the plan, because follow below reads it: a range
  // that has never been in play is one somebody hung clear of the price to
  // catch a move, and follow dragging it to the market on the first pass —
  // which it did — is the opposite of what was placed.
  if (
    !plan.entered &&
    mark !== null &&
    reachedEntry(direction, mark, winEdge(direction, plan))
  ) {
    plan.entered = true
    changed = true
  }

  const followsAway = direction === "long" ? plan.follow : plan.followDown
  const followsInto = direction === "long" ? plan.followDown : plan.follow

  if (followsAway && plan.entered && mark !== null) {
    const stillHeld = book.positions.get(row.marketKey) ?? null
    const anyHeldLevel = [...plan.levels, ...plan.carriedLevels].some(
      (level) => level.status === "holding"
    )
    if (
      !anyHeldLevel &&
      (!stillHeld || !holdsEntry(direction, stillHeld.szi))
    ) {
      let moved = gridShiftAway({
        topPx: plan.topPx,
        bottomPx: plan.bottomPx,
        levels: plan.levels.length,
        spacing: plan.spacing,
        direction,
        mark,
      })
      // The last step parks at End Grid instead of putting the range past its
      // own finishing line while price is still just short of it. Preserve the
      // range's shape when shortening that final move.
      const movedWinEdge = moved === null ? null : winEdge(direction, moved)
      if (
        moved &&
        movedWinEdge !== null &&
        target !== null &&
        readyWhen(direction, movedWinEdge, target)
      ) {
        const otherEdge = lossEdge(direction, moved)
        const parked =
          plan.spacing === "compounding"
            ? otherEdge * (target / movedWinEdge)
            : otherEdge + (target - movedWinEdge)
        moved =
          direction === "long"
            ? { ...moved, topPx: target, bottomPx: parked }
            : { ...moved, bottomPx: target, topPx: parked }
      }
      if (
        moved &&
        followTheRangeAway(plan, moved, mark, roundPx, book.costs.takerFeeRate)
      ) {
        // The move that closed the old edge rung cannot also prepare the new
        // edge rung to open. The moved edge must reach its new exit price
        // before a later return may open at the traded price again.
        shiftedAwayThisPass = true
        changed = true
      }
    }
  }

  // ----- 5. Entry triggers -------------------------------------------------
  //
  // **A level trades at its own price, or it does not trade.** `armed` is what
  // enforces that: price has to have been PAST a level, on the winning side,
  // before that level may open when price comes back to it.
  //
  // Without it, every level on the far side of the price traded the instant a
  // grid was placed, because "price has reached me" was already true of all of
  // them. They were filled in one lump at whatever the market happened to be,
  // so the furthest level's round trip ran from a price it had never traded,
  // and the account sat at its biggest at the exact moment a grid should be
  // waiting. One big lump is not a grid.

  const entryLevels = shiftedAwayThisPass ? [] : plan.levels
  const skippedForCash: { key: string; name: string; buyPx: number; needs: number }[] = []
  for (const [levelIndex, level] of entryLevels.entries()) {
    if (level.status !== "waiting" || level.dead) continue
    if (mark === null) continue
    if (level.rebuyAbove !== undefined) {
      if (!reachedExit(direction, mark, level.rebuyAbove)) continue
      // A level near a closing trade may only turn on after price reaches the
      // required clearance past it. Time and small wobbles around the traded
      // price do not prepare it. Following the range can require a full rung
      // instead.
      delete level.rebuyAbove
      changed = true
    }
    // Price is past this level on the winning side, so from here on it is
    // allowed to open when price comes back to it.
    if (readyWhen(direction, mark, level.buyPx)) {
      if (!level.armed) {
        level.armed = true
        changed = true
      }
      // Not reached yet. This is also the whole of "past the losing edge stops
      // opening": there is no level out there to reach.
      continue
    }
    // Price has reached it, but has never been past it — this level is waiting
    // to be reached from the winning side, and opening here would be that lump.
    if (!level.armed) continue

    // From the FROZEN budget, every single cycle. A level that closed cheaper
    // does not get to put up more next time — a ladder rung buys back once,
    // but a grid level recycles forever, so leftover carried forward would
    // compound on every round trip.
    const sz = gridLevelSize(level, plan.sizeDecimals)
    if (sz <= 0 || sz * level.buyPx < plan.minOrderValueUsd) {
      // Too small to be a trade at this price, and it will not grow.
      level.status = "cancelled"
      changed = true
      continue
    }
    // Not affordable this minute. Left watching rather than thrown away: margin
    // frees up when another level closes. Nothing was reserved, so this costs
    // the grid nothing but a turn.
    if (level.budget / plan.leverage > deps.freeCash(book) + 1e-9) {
      skippedForCash.push({
        key: level.id ?? `level-${levelIndex}`,
        name:
          level.name ??
          `Rung ${gridRungNumber(levelIndex, plan.levels.length, direction)}`,
        buyPx: level.buyPx,
        needs: level.budget / plan.leverage,
      })
      continue
    }

    const priorSz = level.sz
    const priorStatus = level.status
    const priorHeldSz = level.heldSz
    level.sz = sz
    deps.fill(book, {
      marketKey: row.marketKey,
      side: entrySide(direction),
      // What it actually gets: price has reached the level, so an order at the
      // level fills here.
      px: slippedPx(mark, entrySide(direction), book.costs.slippageRate),
      sz,
      feeRate: book.costs.takerFeeRate,
      leverage: plan.leverage,
      maxLeverage: plan.maxLeverage,
      reduceOnly: false,
      reason: "order",
      at: now,
      rung: gridRungNumber(levelIndex, plan.levels.length, direction) - 1,
      // The buy is named too. A sale is matched to the coins this buy paid
      // for by this name, not by the rung, which the next downward move hands
      // to a different level.
      closesLevelId: level.id,
      closesName: level.name,
      triggerPx: level.buyPx,
      undo: () => {
        level.sz = priorSz
        level.status = priorStatus
        level.heldSz = priorHeldSz
      },
    })
    level.status = "holding"
    level.heldSz = sz
    changed = true
  }

  // Announced once per rung: a rung already being skipped last pass is not
  // news, and one that bought or that price left drops out of the record.
  // A pass that could not read the wallet's money neither announces nor
  // records anything: its zero is not a real answer.
  const wasSkipping = cashSkipping.get(row.id)
  const startedSkipping = deps.cashUnknown
    ? []
    : skippedForCash.filter((one) => !wasSkipping?.has(one.key))
  if (!deps.cashUnknown) {
    if (skippedForCash.length > 0) {
      cashSkipping.set(row.id, new Set(skippedForCash.map((one) => one.key)))
    } else {
      cashSkipping.delete(row.id)
    }
  }
  if (startedSkipping.length > 0 && deps.cashSkipped) {
    await deps.cashSkipped({
      marketKey: row.marketKey,
      rungs: startedSkipping.map(({ name, buyPx, needs }) => ({
        name,
        buyPx,
        needs,
      })),
      free: deps.freeCash(book),
    })
  }

  // ----- 5b. Follow price INTO the loss ------------------------------------
  //
  // The dangerous one, and the window says so beside the switch. It walks the
  // range towards the loss without moving the agreed limit away: a buying grid
  // adds a lower buy as price falls, a selling grid adds a higher sell as price
  // climbs.
  //
  // AFTER existing entries, so a level crossed during this pass opens at the
  // price it was already watching. One level is then introduced past the range
  // for the next pass. A crash cannot turn one range move into a second burst
  // of trades.

  if (followsInto && plan.entered && mark !== null) {
    const moved = gridShiftInto({
      topPx: plan.topPx,
      bottomPx: plan.bottomPx,
      levels: plan.levels.length,
      spacing: plan.spacing,
      direction,
      mark,
    })
    if (reachedEntry(direction, mark, lossEdge(direction, plan)) && !moved) {
      plan.paused = true
      plan.pauseReason = NEXT_LEVEL_OFF_TICK
      await deps.saveLadder(row, "active", now)
      return
    }
    if (moved) {
      const followed = followTheRangeInto(plan, moved, roundPx)
      if (followed.reason) {
        plan.paused = true
        plan.pauseReason = followed.reason
        await deps.saveLadder(row, "active", now)
        return
      }
      if (followed.moved) changed = true
    }
  }

  // ----- 6. Aim the stop, and only the stop -------------------------------
  //
  // AFTER the triggers, deliberately. A level that bought on this pass has to
  // have its stop written on the same pass — aiming first left a fresh position
  // sitting unprotected until the next one came round, which on a quiet market
  // is seconds and on a falling one is exactly the wrong seconds.
  //
  // A grid never writes a take-profit onto the position. Its exits are its own
  // sell triggers, one per level; a single target would sell the lot at one
  // price and defeat the whole order. `GridPlan` has no `aimedTpPx` for that
  // reason.

  const after = book.positions.get(row.marketKey) ?? null
  if (plan.lineStop || protocol.capabilities.gridStop === "watched") {
    // The watched price is the plan's `stopLoss`. `aimedSlPx` means a stop was
    // sent to the exchange, so a watched stop must leave it empty.
    if (plan.aimedSlPx !== null) {
      plan.aimedSlPx = null
      changed = true
    }
  } else if (row.paired) {
    // The position's one stop belongs to the ladder beneath this grid, so
    // nothing here may aim it — and nothing may be remembered as aimed, or
    // the hand-moved test would read the ladder's stop as a drag. The grid's
    // own protection is its fixed-size stop order, which the live pass
    // places and moves from `plan.pairedStop` after this engine has run.
    if (plan.aimedSlPx !== null) {
      plan.aimedSlPx = null
      changed = true
    }
  } else if (handProtectionSettling(plan, now)) {
    // A hand has just set this coin's stop. Every reading the engine holds may
    // still be from before that, and the hand-moved test cannot tell an old
    // reading from a real change — see `HAND_PROTECTION_QUIET_MS`. The stop the
    // hand placed is on the exchange throughout; only this opinion waits.
  } else if (!after || !holdsEntry(direction, after.szi)) {
    // Nothing held, so there is nothing to remember aiming at.
    //
    // This reset is load-bearing here in a way it never was for a ladder. The
    // hand-moved test below reads "the position's stop is not the one I last
    // wrote" as somebody having dragged it, and then leaves it alone forever. A
    // position that closed and reopened looks exactly like that — and for a
    // grid, closing and reopening is what happens every week.
    if (plan.aimedSlPx !== null) {
      plan.aimedSlPx = null
      changed = true
    }
  } else {
    const wanted = gridWantedStopPx(plan)
    if (
      aimStop(
        plan,
        after,
        wanted === null ? null : roundPx(wanted),
        (px) => {
          // A hand may move the stop; it cannot take it away. Only a real price
          // is written down, so a grid never loses its stop through this door.
          if (px !== null && px > 0) gridStopSetByHand(plan, px)
        },
        "replace"
      ) ||
      (row.stopNeedsResize === true && after.slPx !== null)
    ) {
      after.updatedAt = now
      book.touchedMarkets.add(row.marketKey)
      changed = true
    }
  }

  // ----- 7. Levels past the stop -------------------------------------------
  //
  // Against where the stop WOULD be, not only where it has been written. A
  // grid holding nothing has no position to carry a stop, and its levels past
  // one still cannot trade.

  if (
    reconcileDeadLevels(
      plan,
      // Paired, the position's stop is the ladder's and says nothing about
      // where THIS grid gives up — its own plan does.
      row.paired
        ? gridStopPx(plan)
        : (book.positions.get(row.marketKey)?.slPx ?? gridStopPx(plan))
    )
  ) {
    changed = true
  }

  // ----- 8. Write it down if any of that changed anything ------------------

  if (changed) await deps.saveLadder(row, "active", now)
}

/**
 * Re-prices every level onto a range that has moved away from its loss, or
 * leaves the grid exactly where it was and reports false.
 *
 * Drawn fully and checked fully BEFORE a single field is written, so a refused
 * move leaves a working grid rather than half a moved one.
 *
 * Three things can refuse it, and each is a real way a moved grid would be
 * worse than a parked one:
 *
 * - **The step stops clearing the fee.** On evenly spread levels the step is a
 *   fixed number of dollars, so the higher up the range sits the smaller a
 *   percentage each round trip earns, until two fees eat it. Without this the
 *   grid would eventually follow price forever, trading all day to lose money
 *   slowly. Levels spread by percent never thin, so this never bites them.
 * - **A level stops being an order.** The budgets do not change, but the coins
 *   they trade do, and a market with coarse size steps can round one to
 *   nothing.
 * - **Rounding collapses a level**, leaving an exit at or past its own entry,
 *   or an entry nudged onto the wrong side of the price that would fire on
 *   this pass. Both are the promise of a free move being quietly broken by a
 *   price tick.
 */
function followTheRangeAway(
  plan: GridPlan,
  moved: { topPx: number; bottomPx: number },
  mark: number,
  roundPx: (px: number) => number,
  takerFeeRate: number
): boolean {
  const direction = plan.direction
  // The range is saved rounded, so the levels are drawn from the ROUNDED range.
  // Drawing them from the unrounded one and saving the rounded one left the
  // next redraw a tick away from the saved levels, which read as "does not fit
  // the price step" and paused a healthy grid.
  const top = roundPx(moved.topPx)
  const bottom = roundPx(moved.bottomPx)
  if (!(top > bottom) || !(bottom > 0)) return false
  const drawn = gridLevels({
    topPx: top,
    bottomPx: bottom,
    levels: plan.levels.length,
    spacing: plan.spacing,
    direction,
  }).map((level) => ({
    buyPx: roundPx(level.buyPx),
    sellPx: roundPx(level.sellPx),
  }))
  if (drawn.length !== plan.levels.length) return false

  if (gridStepPct(drawn) <= takerFeeRate * GRID_STEP_FEE_MULTIPLE) return false

  const sized = drawn.map((level, index) => ({
    ...level,
    sz: floorSize(plan.levels[index].budget / level.buyPx, plan.sizeDecimals),
  }))
  for (const level of sized) {
    if (!(level.buyPx > 0) || !(level.sellPx > 0)) return false
    // The exit has to stay one step towards the win from the entry.
    if (!readyWhen(direction, level.sellPx, level.buyPx)) return false
    // An entry the price has already passed would fire on this pass. An entry
    // exactly AT the price is the old winning edge becoming the new nearest
    // level when the last rung closes. It moves with the range, but starts
    // unready so the same boundary cannot close and open in one move.
    if (readyWhen(direction, level.buyPx, mark)) return false
    if (level.sz <= 0 || level.sz * level.buyPx < plan.minOrderValueUsd)
      return false
  }

  // A second move must not shake the first traded price's next-rung
  // requirement off. Carry each unfinished requirement by price as that price
  // moves one place in the newly drawn range.
  const rebuyAboveByPx = new Map<number, number>()
  for (const level of plan.levels) {
    if (level.status === "waiting" && level.rebuyAbove !== undefined) {
      rebuyAboveByPx.set(level.buyPx, level.rebuyAbove)
    }
  }
  plan.topPx = top
  plan.bottomPx = bottom
  for (const [index, level] of plan.levels.entries()) {
    level.buyPx = sized[index].buyPx
    level.sellPx = sized[index].sellPx
    level.sz = sized[index].sz
    if (level.status === "waiting") {
      // **Armed means price has been above this level**, and after a move
      // away every level is below the price: the move is refused above if any
      // of them is not. Disarming the lot cost a trade every time the range
      // moved up and price came straight back down. The rungs it fell
      // through had been switched off by the move and could not buy, and only
      // a fresh pass with price above them again would switch them back on.
      // A PONS grid on 20 Sep 2026 sat with price at $0.5896 and its three
      // rungs at $0.5956, $0.61107 and $0.62693 all disarmed, having bought
      // nothing on the way down. The one level that must genuinely wait is
      // the moved edge, and `rebuyAbove` below is what holds it.
      level.armed = readyWhen(direction, mark, level.buyPx)
      const carriedRequirement = rebuyAboveByPx.get(level.buyPx)
      if (carriedRequirement !== undefined) {
        if (reachedExit(direction, mark, carriedRequirement)) {
          level.armed = true
          delete level.rebuyAbove
        } else {
          level.rebuyAbove = carriedRequirement
        }
      } else {
        delete level.rebuyAbove
      }
    }
  }
  const movedEdge = winEdgeLevel(plan)
  if (movedEdge?.status === "waiting") {
    // The one level the move really does switch off. It is the line price
    // just sold at, and buying it back on the same wobble is the CHIP case
    // below. `rebuyAbove` is the guard that matters; this keeps the flag
    // beside it honest.
    movedEdge.armed = false
    movedEdge.rebuyAbove =
      movedEdge.rebuyAbove === undefined
        ? movedEdge.sellPx
        : winningSide(direction, movedEdge.rebuyAbove, movedEdge.sellPx)
  }
  plan.shifts += 1
  return true
}

/**
 * Puts the levels back to holding no more coins than the position really has.
 *
 * **The position is the truth and a level is only a claim.** A level is marked
 * holding the moment its order is sent, because an order that filled and was
 * not written down is how a rung gets bought twice. What that rule costs is an
 * order that never filled at all: the level goes on claiming coins nobody
 * bought, and when price reaches that level's exit it sells them, out of the
 * coins other levels paid more for.
 *
 * Aster did this to a CASHCAT grid on 20 September 2026. Two market buys, one
 * for 1,674 coins and one for 1,802, came back resting instead of filled and
 * bought nothing. Both levels sold anyway, 1,802 coins at $0.1514 and 1,674 at
 * $0.1636, and each sale closed coins bought at $0.17658 and $0.16933. The
 * second lost $13.95 on a rung that had done nothing wrong, and the plan was
 * left claiming 5,086 coins against a position of 1,610.
 *
 * **The extra comes off the levels nearest the losing edge first**, because
 * those hold the coins bought most recently and a grid sells newest first. The
 * holdings that survive a sale are always the older, further-out ones. On that
 * CASHCAT grid this rule lands on exactly the 1,610 coins the exchange had.
 *
 * **Real money only, and only once the mismatch has outlasted a slow read.**
 * Same reason as the missing-position clock above: one read that is behind the
 * venue must never throw away a level's real coins. A practice book settles
 * its own fills and cannot be behind.
 */
function trimPhantomHoldings(
  plan: GridPlan,
  position: { szi: number } | null,
  rowId: string,
  walletKind: WalletBook["wallet"]["kind"],
  now: number
): boolean {
  if (!position || walletKind !== "live") {
    heldTooMuchSince.delete(rowId)
    return false
  }
  const real = Math.abs(position.szi)
  const claimed = gridHeldSz(plan)
  const extra = claimed - real
  const dust = Math.max(claimed, real, 1) * 1e-9
  if (extra <= Math.max(claimed, real) * 1e-6) {
    heldTooMuchSince.delete(rowId)
    return false
  }
  const since = heldTooMuchSince.get(rowId) ?? now
  heldTooMuchSince.set(rowId, since)
  if (now - since < POSITION_GONE_CONFIRM_MS) return false
  heldTooMuchSince.delete(rowId)

  const holding = [
    ...plan.levels.map((level) => ({ level, carried: false })),
    ...plan.carriedLevels.map((level) => ({ level, carried: true })),
  ].filter(({ level }) => level.status === "holding" && level.heldSz > 0)
  // Nearest the losing edge first: the lowest entry on a buying grid, the
  // highest on a selling one.
  holding.sort((left, right) =>
    plan.direction === "long"
      ? left.level.buyPx - right.level.buyPx
      : right.level.buyPx - left.level.buyPx
  )

  const emptied = new Set<GridPlan["carriedLevels"][number]>()
  let over = extra
  for (const { level, carried } of holding) {
    if (over <= dust) break
    const take = Math.min(level.heldSz, over)
    level.heldSz -= take
    over -= take
    if (level.heldSz > dust) continue
    level.heldSz = 0
    level.status = carried ? "cancelled" : "waiting"
    if (carried) emptied.add(level)
  }
  if (emptied.size > 0) {
    plan.carriedLevels = plan.carriedLevels.filter(
      (level) => !emptied.has(level)
    )
  }
  return true
}

/**
 * The level sitting on the winning edge of the range — the highest on a buying
 * grid, the lowest on a selling one.
 *
 * The array is always ordered lowest price first, so which end that is depends
 * on the direction and nothing else.
 */
function winEdgeLevel(plan: GridPlan): GridPlan["levels"][number] | undefined {
  return plan.direction === "long" ? plan.levels.at(-1) : plan.levels.at(0)
}

/**
 * Introduce one new level past the losing edge and leave the old winning-edge
 * level holding at its old exit. Every candidate number is checked before the
 * plan changes.
 *
 * The array stays ordered lowest price first, so which end gains the new level
 * and which end is carried away depends only on the direction:
 *
 * - Buying: the new level is the new bottom buy, at index 0, and every old
 *   level shifts one place up the array. The old top is carried.
 * - Selling: the new level is the new top sell, at the last index, and every
 *   old level shifts one place down. The old bottom is carried.
 */
function followTheRangeInto(
  plan: GridPlan,
  moved: { topPx: number; bottomPx: number },
  roundPx: (px: number) => number
): { moved: boolean; reason: string | null } {
  const direction = plan.direction
  const count = plan.levels.length
  // Same rule as the move away: the levels come from the rounded range that
  // is about to be saved, so the next pass redraws exactly these prices.
  const topPx = roundPx(moved.topPx)
  const bottomPx = roundPx(moved.bottomPx)
  const prices = gridLevels({
    topPx,
    bottomPx,
    levels: count,
    spacing: plan.spacing,
    direction,
  }).map((level) => ({
    buyPx: roundPx(level.buyPx),
    sellPx: roundPx(level.sellPx),
  }))
  if (
    prices.length !== count ||
    !(topPx > bottomPx) ||
    !(bottomPx > 0) ||
    prices.some(
      (level) =>
        !(level.buyPx > 0) || !readyWhen(direction, level.sellPx, level.buyPx)
    )
  ) {
    return { moved: false, reason: NEXT_LEVEL_OFF_TICK }
  }

  // Where the fresh level lands, and where each old level moves to. A buying
  // grid pushes the array up by one; a selling grid pushes it down by one.
  const freshAt = direction === "long" ? 0 : count - 1
  const carriedAt = direction === "long" ? count - 1 : 0
  const shift = direction === "long" ? 1 : -1

  // Old level i becomes new level i + shift. If the exchange's price tick
  // prevents that overlap, moving would rewrite the prices old coins traded
  // at. Pause instead. A gap of one tick is the same level: grids saved before
  // the levels were drawn from the rounded range carry that gap, and every old
  // level keeps its own saved prices below, so nothing is rewritten.
  for (let index = 0; index < count; index += 1) {
    if (index === carriedAt) continue
    const old = plan.levels[index]
    const next = prices[index + shift]
    if (
      !sameGridLevel(
        old.buyPx,
        next.buyPx,
        plan.priceTick,
        roundPx,
        count
      ) ||
      !sameGridLevel(
        old.sellPx,
        next.sellPx,
        plan.priceTick,
        roundPx,
        count
      )
    ) {
      return { moved: false, reason: NEXT_LEVEL_OFF_TICK }
    }
  }

  const pot = plan.levels.reduce((sum, level) => sum + level.budget, 0)
  // **The one place a placed grid's money is divided again.** A hand-set grid
  // divides it by the relative weights that were typed, so the shape survives
  // every move: the prices change, the split does not. The weights may total
  // anything positive, and still use the complete pot just as placement does.
  // Everything else re-splits evenly, as it always has.
  const manualPcts = gridManualPcts(plan, count)
  const manualTotal = manualPcts === null ? 0 : gridRungPctsSum(manualPcts)
  const shares =
    manualPcts === null || !(manualTotal > 0)
      ? gridShares(count, plan.sizing)
      : manualPcts.map((pct) => pct / manualTotal)
  const sized = prices.map((level, index) => {
    const sz = floorSize((pot * shares[index]) / level.buyPx, plan.sizeDecimals)
    return { ...level, sz, budget: sz * level.buyPx }
  })
  if (
    sized.some(
      (level) => level.sz <= 0 || level.budget + 1e-9 < plan.minOrderValueUsd
    )
  ) {
    return {
      moved: false,
      reason:
        "The next grid level is smaller than this market accepts. The grid paused before placing it.",
    }
  }

  const carriedLevel = plan.levels[carriedAt]
  const stopPx = gridStopPx(plan)
  const fresh = {
    // Named at birth, like every other level. The pass that creates it is not
    // the pass it buys on, but a level with no name is one whose coins a later
    // sale cannot find, and that is not worth leaving to ordering.
    id: crypto.randomUUID(),
    // The second, third, fourth level to be born at this end. The first was
    // placed with the grid, so this move's level is one past the moves made.
    name: gridLevelNameOf(
      gridRungNumber(freshAt, count, direction),
      plan.downShifts + 2
    ),
    buyPx: sized[freshAt].buyPx,
    sellPx: sized[freshAt].sellPx,
    sz: sized[freshAt].sz,
    budget: sized[freshAt].budget,
    heldSz: 0,
    status: "waiting" as const,
    armed: true,
    dead:
      stopPx !== null && reachedEntry(direction, sized[freshAt].buyPx, stopPx),
    cycles: 0,
  }
  const nextLevels = [...plan.levels]
  for (let index = 0; index < count; index += 1) {
    if (index === carriedAt) continue
    const level = plan.levels[index]
    // The money split follows the level's new place in the active range.
    // Coins already held keep `heldSz`; this changes only the next cycle.
    nextLevels[index + shift] = {
      ...level,
      sz: sized[index + shift].sz,
      budget: sized[index + shift].budget,
    }
  }
  nextLevels[freshAt] = fresh

  if (carriedLevel.status === "holding" && carriedLevel.heldSz > 0) {
    // Renamed for the way it went out. A level the range no longer holds is
    // not at any rung, and the one thing still true of it is that it left
    // through the top: it is the first, second, third to do so.
    plan.carriedSoFar += 1
    carriedLevel.name = gridCarriedName(plan.carriedSoFar)
    plan.carriedLevels.push(carriedLevel)
  }
  plan.levels = nextLevels
  plan.topPx = topPx
  plan.bottomPx = bottomPx
  plan.downShifts += 1
  return { moved: true, reason: null }
}

/**
 * Closes the whole position and stops every level — the one exit that ends a
 * grid rather than cycling it. A buying grid sells here; a selling grid buys
 * back.
 *
 * The POSITION's size, never the sum of what the levels think they hold: the
 * position is the truth, and a hand-trade may have changed it. It is signed,
 * and a selling grid's is negative, so the order's size is its size either way
 * round.
 */
function closeEverything(
  plan: GridPlan,
  book: WalletBook,
  deps: LadderEngineDeps,
  marketKey: string,
  held: { szi: number; leverage: number } | null,
  mark: number,
  now: number
): void {
  for (const level of [...plan.levels, ...plan.carriedLevels]) {
    level.heldSz = 0
  }
  const sz = held ? floorSize(Math.abs(held.szi), plan.sizeDecimals) : 0
  if (!held || sz <= 0) return
  const side = exitSide(plan.direction)
  deps.fill(book, {
    marketKey,
    side,
    px: slippedPx(mark, side, book.costs.slippageRate),
    sz,
    feeRate: book.costs.takerFeeRate,
    leverage: held.leverage,
    maxLeverage: plan.maxLeverage,
    reduceOnly: true,
    closePosition: true,
    reason: "order",
    at: now,
  })
}

/**
 * A level at or past the position's stop can never trade: price has to pass
 * the stop to reach it, and the stop ends the grid. It is drawn faded and
 * comes back the moment the stop sits clear of it again.
 */
function reconcileDeadLevels(plan: GridPlan, stopPx: number | null): boolean {
  let changed = false
  for (const level of plan.levels) {
    // Only a watching level can be dead. One that is holding has already
    // opened, and the stop will close it with everything else.
    const dead =
      level.status === "waiting" &&
      stopPx !== null &&
      reachedEntry(plan.direction, level.buyPx, stopPx)
    if (dead === level.dead) continue
    level.dead = dead
    changed = true
  }
  return changed
}
