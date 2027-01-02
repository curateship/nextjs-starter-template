import { GridLineStopField, type GridLineStopChoice } from "./grid-line-stop-field"
import type { GridLineStop } from "@/lib/trade/grid-line-stop"
import type { Drawing } from "@/lib/trade/drawings"
import * as React from "react"
import { Loader2Icon, PlusIcon, Trash2Icon } from "lucide-react"

import { LeverageSlider } from "@/components/trade/leverage-slider"
import { BaseStopFields } from "@/components/trade/base-stop-fields"
import { FloatingOrderWindow } from "@/components/trade/floating-order-window"
import {
  MIN_ORDER_WINDOW_HEIGHT,
  ORDER_WINDOW_HEIGHT,
  ORDER_WINDOW_WIDTH,
  orderWindowBeside,
} from "@/components/trade/order-window-form"
import { OptionCard } from "@/components/trade/option-card"
import { OrderRefusal } from "@/components/trade/order-refusal"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DisabledReason } from "@/components/ui/disabled-reason"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { marketSymbol } from "@/lib/protocols/contracts"
import {
  badBaseReclaimDays,
  badBaseUnderPct,
  baseStopRefusals,
} from "@/lib/trade/base-stop"
import {
  DEFAULT_BASE_STOP_RECLAIM_DAYS,
  DEFAULT_BASE_STOP_UNDER_PCT,
} from "@/lib/trade/dca"
import { formatPrice, formatUsd } from "@/lib/trade/format"
import { WARNING } from "@/lib/trade/money-tone"
import {
  DEFAULT_GRID_TAKE_PROFIT_PCT,
  DEFAULT_GRID_STOP_UNDER_PCT,
  entryWord,
  exitSide,
  GRID_PAIR_OUT_HINT,
  gridEndPx,
  gridEvenRungPcts,
  gridLevelPctsFromRows,
  gridRowPctsFromLevels,
  gridRangeForGap,
  gridRangeReshapable,
  gridRowRungNumber,
  gridRungRowsWithLargestFurthest,
  gridRungGapPct,
  gridRungPctsSum,
  gridStopBeyond,
  lossEdge,
  MAX_GRID_LEVELS,
  MAX_GRID_STOP_UNDER_PCT,
  MIN_GRID_LEVELS,
  underWater,
  type GridPlan,
  type GridStop,
} from "@/lib/trade/grid"
import type { SmartGrid } from "@/lib/trade/smart-plan"
import { showErrorToast } from "@/lib/toast/error-toast"

/** One row of the Rungs card. Its id is minted once — see the placement window. */
type Rung = { id: string; value: string }

let nextRungId = 0

function rungsFrom(pcts: readonly number[]): Rung[] {
  return pcts.map((pct) => ({
    id: `grid-edit-rung-${(nextRungId += 1)}`,
    value: String(pct),
  }))
}

/**
 * What share of the grid's money each level is on right now, in level order.
 *
 * A hand-set grid says so itself. An evenly split one is read back from what
 * the levels actually hold rather than assumed to be a clean 1/n, because the
 * market's size step rounds every level and the rounded truth is what somebody
 * opening this card should be starting from.
 */
function currentLevelPcts(plan: GridPlan): number[] {
  if (
    plan.manualRungPcts &&
    plan.manualRungPcts.length === plan.levels.length
  ) {
    return plan.manualRungPcts
  }
  const pot = plan.levels.reduce((sum, one) => sum + one.budget, 0)
  if (!(pot > 0)) return gridEvenRungPcts(plan.levels.length)
  return plan.levels.map((one) => Math.round((one.budget / pot) * 10000) / 100)
}

/**
 * Changing a running grid: how it is sliced, and where it gets out.
 *
 * The range itself is dragged on the chart, not typed here — the two blue lines
 * are the thing you set. What this window is for is everything a line cannot
 * say: how many slices the range is cut into, how much of the account each one
 * spends, and the two prices that end the grid.
 *
 * The grid keeps its own small window because its slices, range and follow
 * rules do not belong in the DCA ladder form.
 */
const NO_DRAWINGS: readonly Drawing[] = []

export function GridSettingsWindow({
  drawings = NO_DRAWINGS,
  lineAlertsPaused = false,
  grid,
  anchor = null,
  wide = true,
  wallet,
  mark,
  busy,
  pairedLeverage = null,
  positionLeverage = null,
  onSave,
  onReshape,
  onSetEnd,
  onSetFollow,
  onClose,
}: {
  drawings?: readonly Drawing[]
  lineAlertsPaused?: boolean
  grid: SmartGrid | null
  /** The chart cog this floating dropdown sits beside. */
  anchor?: HTMLElement | null
  wide?: boolean
  wallet: string
  /** Today's price, used to preview End grid at the same place as the server. */
  mark: number | null
  busy: boolean
  /** A paired DCA ladder fixes the borrowing for their shared position. */
  pairedLeverage?: number | null
  /** A position already held in this wallet fixes the borrowing. */
  positionLeverage?: number | null
  onSave: (
    grid: SmartGrid,
    stopLoss: GridStop,
    reverseWhenStopped?: boolean,
    lineStop?: GridLineStop | null
  ) => Promise<boolean>
  onReshape: (
    grid: SmartGrid,
    shape: {
      levels?: number
      potPct?: number
      leverage?: number
      manualSizing?: boolean
      manualRungPcts?: number[]
      rungGapPct?: number
    }
  ) => Promise<boolean>
  onSetEnd: (grid: SmartGrid, abovePct: number | null) => Promise<boolean>
  onSetFollow: (
    grid: SmartGrid,
    following: { up: boolean; down: boolean; pairOut: boolean }
  ) => Promise<boolean>
  onClose: () => void
}) {
  if (!grid) return null

  return (
    <FloatingOrderWindow
      label={`Settings for the ${marketSymbol(grid.marketKey)} grid`}
      wide={wide}
      openedAt={orderWindowBeside(anchor)}
      width={ORDER_WINDOW_WIDTH}
      height={ORDER_WINDOW_HEIGHT}
      minimumHeight={MIN_ORDER_WINDOW_HEIGHT}
      title="Grid settings"
      wallet={wallet}
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      <StopForm
        drawings={drawings}
        lineAlertsPaused={lineAlertsPaused}
        key={grid.id}
        grid={grid}
        mark={mark}
        busy={busy}
        pairedLeverage={pairedLeverage}
        positionLeverage={positionLeverage}
        onSave={onSave}
        onReshape={onReshape}
        onSetEnd={onSetEnd}
        onSetFollow={onSetFollow}
        onClose={onClose}
      />
    </FloatingOrderWindow>
  )
}

function StopForm({
  drawings,
  lineAlertsPaused,
  grid,
  mark,
  busy,
  pairedLeverage,
  positionLeverage,
  onSave,
  onReshape,
  onSetEnd,
  onSetFollow,
  onClose,
}: {
  drawings: readonly Drawing[]
  lineAlertsPaused: boolean
  grid: SmartGrid
  mark: number | null
  busy: boolean
  pairedLeverage: number | null
  positionLeverage: number | null
  onSave: (
    grid: SmartGrid,
    stopLoss: GridStop,
    reverseWhenStopped?: boolean,
    lineStop?: GridLineStop | null
  ) => Promise<boolean>
  onReshape: (
    grid: SmartGrid,
    shape: {
      levels?: number
      potPct?: number
      leverage?: number
      manualSizing?: boolean
      manualRungPcts?: number[]
      rungGapPct?: number
    }
  ) => Promise<boolean>
  onSetEnd: (grid: SmartGrid, abovePct: number | null) => Promise<boolean>
  onSetFollow: (
    grid: SmartGrid,
    following: { up: boolean; down: boolean; pairOut: boolean }
  ) => Promise<boolean>
  onClose: () => void
}) {
  const plan = grid.plan
  const [lineChoice, setLineChoice] = React.useState<GridLineStopChoice>({ enabled: !!plan.lineStop, stop: plan.lineStop ?? null })
  const lineChanged = JSON.stringify(lineChoice.enabled ? lineChoice.stop : null) !== JSON.stringify(plan.lineStop ?? null)
  const [levels, setLevels] = React.useState(String(plan.levels.length))
  const [potPct, setPotPct] = React.useState(String(plan.potPct))
  // The gap as the placement window types it, rounded the way it is shown.
  const planGap = gridRungGapPct(plan)
  const shownGap = planGap === null ? "" : String(Number(planGap.toFixed(2)))
  const [gapPct, setGapPct] = React.useState(shownGap)
  const [manualOn, setManualOn] = React.useState(plan.manualSizing)
  const [rungs, setRungs] = React.useState<Rung[]>(() =>
    // The plan speaks in level order; the card's rows run top of the range
    // first, which is that list read backwards. A backwards saved split is
    // shown in the corrected order, but the grid changes only after Save.
    rungsFrom(
      gridRungRowsWithLargestFurthest(
        plan.direction,
        gridRowPctsFromLevels(currentLevelPcts(plan))
      )
    )
  )
  const [leverage, setLeverage] = React.useState(String(plan.leverage))
  const [followOn, setFollowOn] = React.useState(plan.follow)
  const [followDownOn, setFollowDownOn] = React.useState(plan.followDown)
  // Read as a plain boolean. Every stored grid has the field, because the plan
  // schema defaults it, but a checkbox handed undefined stops being controlled
  // and then reports its change as undefined rather than as false.
  const planPairOut = plan.pairOut === true
  const [pairOutOn, setPairOutOn] = React.useState(planPairOut)
  const [endOn, setEndOn] = React.useState(plan.takeProfitPx !== null)
  const [endPct, setEndPct] = React.useState(
    String(
      plan.takeProfitPct ??
        (plan.takeProfitPx !== null
          ? (
              (plan.takeProfitPx / Math.max(plan.topPx, mark ?? plan.topPx) -
                1) *
              100
            ).toFixed(2)
          : DEFAULT_GRID_TAKE_PROFIT_PCT)
    )
  )
  const [endTouched, setEndTouched] = React.useState(false)
  const [underPct, setUnderPct] = React.useState(
    String(plan.stopLoss?.underPct ?? DEFAULT_GRID_STOP_UNDER_PCT)
  )
  const [baseOn, setBaseOn] = React.useState(plan.stopLoss?.base != null)
  const [reverseOn, setReverseOn] = React.useState(
    plan.reverseWhenStopped ?? false
  )
  const [baseUnderPct, setBaseUnderPct] = React.useState(
    String(plan.stopLoss?.base?.underPct ?? DEFAULT_BASE_STOP_UNDER_PCT)
  )
  const [baseReclaimDays, setBaseReclaimDays] = React.useState(
    String(plan.stopLoss?.base?.reclaimDays ?? DEFAULT_BASE_STOP_RECLAIM_DAYS)
  )
  const [showValidation, setShowValidation] = React.useState(false)

  const parsedLevels = Number(levels)
  // The Levels box is not on screen while the Rungs card is counting them, so
  // a leftover in it must not refuse a grid that no longer reads it.
  const badLevels =
    !manualOn &&
    !(
      Number.isInteger(parsedLevels) &&
      parsedLevels >= MIN_GRID_LEVELS &&
      parsedLevels <= MAX_GRID_LEVELS
    )
  const parsedPot = Number(potPct)
  const badPot = !(
    Number.isFinite(parsedPot) &&
    parsedPot > 0 &&
    parsedPot <= 100
  )
  const parsedLeverage = Number(leverage)
  const maxBorrowing = Math.max(
    plan.leverage,
    Math.min(50, Math.floor(plan.maxLeverage))
  )
  const badLeverage = !(
    Number.isInteger(parsedLeverage) &&
    parsedLeverage >= 1 &&
    parsedLeverage <= maxBorrowing
  )
  const canReshape = gridRangeReshapable(plan)
  const fixedLeverage = positionLeverage ?? pairedLeverage

  // ----- The hand-set split ----------------------------------------------

  const rungPcts = rungs.map((one) => Number(one.value))
  const rungSum = gridRungPctsSum(rungPcts)
  const badRung = rungPcts.findIndex(
    (pct) => !(Number.isFinite(pct) && pct > 0 && pct <= 100)
  )
  const badRungCount =
    rungs.length < MIN_GRID_LEVELS || rungs.length > MAX_GRID_LEVELS
  // The card's rows go to the server as they are; level order is that list
  // read backwards, which is what the running grid is compared against.
  const levelPcts = gridLevelPctsFromRows(rungPcts)
  const wasLevelPcts = currentLevelPcts(plan)
  // A hand-set grid's level count comes from the rows, so a changed row count
  // IS a re-slice. Amounts are compared with a little slack, because the ones
  // read back off the levels were rounded to two decimals to be shown.
  const splitChanged =
    manualOn !== plan.manualSizing ||
    (manualOn &&
      (levelPcts.length !== wasLevelPcts.length ||
        levelPcts.some(
          (pct, index) =>
            !Number.isFinite(pct) || Math.abs(pct - wasLevelPcts[index]) > 0.005
        )))
  // The gap holds when the count changes, and the range grows or shrinks to
  // fit (Tyler, 2 Jan 2027: "keep the gap"). So a new gap and a new count both
  // redraw the range off rung 1. An untouched gap is sent as the grid's real
  // one rather than the two decimals in the box, so no rung moves by the
  // rounding.
  const gapChanged = gapPct.trim() !== shownGap
  const rungCount = manualOn ? rungs.length : parsedLevels
  const badCount = manualOn ? badRungCount : badLevels
  const countChanged = !badCount && rungCount !== plan.levels.length
  const nextGap = gapChanged
    ? Number(gapPct)
    : countChanged && planGap !== null
      ? Number(planGap.toFixed(6))
      : null
  const gapRange =
    nextGap === null || badCount
      ? null
      : gridRangeForGap(plan, nextGap, rungCount)
  const badGap =
    nextGap !== null && !badCount && (gapRange === null || nextGap > 100)
  const rangeSettingsChanged =
    gapChanged ||
    splitChanged ||
    (!manualOn && parsedLevels !== plan.levels.length) ||
    parsedPot !== plan.potPct ||
    parsedLeverage !== plan.leverage
  const badRungs =
    manualOn &&
    rangeSettingsChanged &&
    (badRung !== -1 || badRungCount)
  const resliced =
    !badLevels &&
    !badGap &&
    !badPot &&
    !badLeverage &&
    !badRungs &&
    rangeSettingsChanged

  // What one round trip would be worth after re-slicing, which is the number
  // that decides whether more levels is a good idea or a slower way to pay
  // fees. A range cut finer earns less each time round.
  const shownRange = gapRange ?? plan
  const step =
    !badLevels && rungCount > 0
      ? (shownRange.topPx - shownRange.bottomPx) / rungCount
      : null
  // What Pair Out would have to work with right now: every buy the grid still
  // holds that is under water at today's price, carried ones included. The
  // same `underWater` the engine picks its partner with, so the count cannot
  // promise a buy the engine would leave alone.
  const baggedCount =
    mark === null
      ? null
      : [...plan.carriedLevels, ...plan.levels].filter(
          (level) =>
            level.status === "holding" &&
            level.heldSz > 0 &&
            underWater(plan.direction, level.buyPx, mark)
        ).length

  const followChanged =
    followOn !== plan.follow ||
    followDownOn !== plan.followDown ||
    pairOutOn !== planPairOut
  const parsedEnd = Number(endPct)
  const badEnd =
    endOn && !(Number.isFinite(parsedEnd) && parsedEnd > 0 && parsedEnd <= 999)
  const endChanged =
    endTouched &&
    (endOn !== (plan.takeProfitPx !== null) ||
      (endOn && parsedEnd !== plan.takeProfitPct))
  const endAt =
    endOn && !badEnd && mark !== null
      ? gridEndPx(plan.direction, plan, mark, parsedEnd)
      : endOn
        ? plan.takeProfitPx
        : null
  // A line alert replaces the percent and base stops and hides their boxes. A
  // box nobody can see must not refuse the save, so one left unusable goes
  // back to what the grid was saved with.
  const typedUnder = Number(underPct)
  const usableUnder =
    Number.isFinite(typedUnder) &&
    typedUnder >= 0 &&
    typedUnder <= MAX_GRID_STOP_UNDER_PCT
  const badUnder = !lineChoice.enabled && !usableUnder
  const parsedUnder =
    lineChoice.enabled && !usableUnder
      ? (plan.stopLoss?.underPct ?? DEFAULT_GRID_STOP_UNDER_PCT)
      : typedUnder
  const parsedBaseUnder =
    lineChoice.enabled && badBaseUnderPct(baseUnderPct)
      ? (plan.stopLoss?.base?.underPct ?? DEFAULT_BASE_STOP_UNDER_PCT)
      : Number(baseUnderPct)
  const parsedDays =
    lineChoice.enabled && badBaseReclaimDays(baseReclaimDays)
      ? (plan.stopLoss?.base?.reclaimDays ?? DEFAULT_BASE_STOP_RECLAIM_DAYS)
      : Number(baseReclaimDays)
  // The same two rules the base fields themselves outline, asked one box at a
  // time so the refusal below can name which of them is the problem.
  const baseAsked = baseOn && !lineChoice.enabled
  const badBaseUnder = baseAsked && badBaseUnderPct(baseUnderPct)
  const badBaseDays = baseAsked && badBaseReclaimDays(baseReclaimDays)
  const badBase = badBaseUnder || badBaseDays
  // Reverse on stop loss puts the new stop on the End grid line, so it comes
  // off with that line and back with it. A grid already saved with Reverse on
  // and no End grid keeps its tick, so the mismatch is on screen and can be
  // fixed before the stop fires.
  const savedWithoutEnd =
    (plan.reverseWhenStopped ?? false) && plan.takeProfitPx === null
  const reverses = reverseOn && (endOn || savedWithoutEnd)
  const reverseLocked = !endOn && !savedWithoutEnd
  // Saving End grid off clears Reverse on the server too, so that alone is not
  // a change to the stop.
  const reverseChanged =
    reverses !==
    ((plan.reverseWhenStopped ?? false) && !(endChanged && !endOn))
  const stopMoved =
    plan.stopLoss === null ||
    (plan.stopLoss !== null &&
      (parsedUnder !== plan.stopLoss.underPct ||
        baseOn !== (plan.stopLoss.base !== null) ||
        (baseOn &&
          plan.stopLoss.base !== null &&
          (parsedBaseUnder !== plan.stopLoss.base.underPct ||
            parsedDays !== plan.stopLoss.base.reclaimDays))))
  const stopChanged = reverseChanged || stopMoved

  // Where it would rest, shown as a price. A percent below a percent is a
  // number nobody can check; the price it lands on is one anybody can.
  const restsAt = !badUnder
    ? plan.stopLoss?.mode === "fixed" && !stopMoved && !lineChanged
      ? plan.stopLoss.px
      : gridStopBeyond(plan.direction, shownRange, parsedUnder)
    : null

  // The end of the range the stop hangs off, and the word for it. The bottom
  // on a buying grid, the top on a selling one.
  const lossPx = lossEdge(plan.direction, shownRange)
  // A stop dragged to a price stays at that price, so a range that grows can
  // reach past it.
  const restsInside =
    restsAt !== null &&
    (plan.direction === "long" ? restsAt > lossPx : restsAt < lossPx)
  const edgeWord = plan.direction === "long" ? "bottom" : "top"
  const stopFieldLabel =
    plan.direction === "long" ? "Below the bottom %" : "Above the top %"

  // Every reason this window would refuse, said above the button so nobody
  // presses Save to find out. Same order as the cards on screen.
  const refusal = badLevels
    ? `Rungs has to be a whole number between ${MIN_GRID_LEVELS} and ${MAX_GRID_LEVELS}.`
    : badGap
      ? nextGap !== null && nextGap > 100
        ? "Gap between rungs % can be no more than 100."
        : nextGap !== null && nextGap > 0
          ? `${rungCount} rungs ${gapPct.trim()}% apart reach too far from the price. Use a smaller gap or fewer rungs.`
          : "Gap between rungs % has to be a number above zero."
    : badPot
      ? "Share of account % has to be a number above zero and no more than 100."
      : badLeverage
        ? `Leverage has to be a whole number between 1× and ${maxBorrowing}×.`
        : manualOn && rangeSettingsChanged && badRung !== -1
          ? `Rung ${gridRowRungNumber(badRung, rungs.length, plan.direction)} needs a weight above zero and no more than 100.`
          : manualOn && rangeSettingsChanged && badRungCount
            ? `A hand-set grid needs between ${MIN_GRID_LEVELS} and ${MAX_GRID_LEVELS} rungs.`
            : badEnd
                ? "Above price or range % has to be a number above zero and no more than 999."
                : badUnder
                  ? `${stopFieldLabel} has to be between 0 and ${MAX_GRID_STOP_UNDER_PCT}. At 0 the stop rests on the range's ${edgeWord} of ${formatPrice(lossPx)}.`
                  : badBaseUnder
                    ? baseStopRefusals(plan.direction).under
                    : badBaseDays
                      ? baseStopRefusals(plan.direction).days
                      : null

  const save = async () => {
    if (busy) return
    if (lineChoice.enabled && !lineChoice.stop) { showErrorToast("Choose a drawing alert for the stop loss."); return }
    if (
      badUnder ||
      badBase ||
      badLevels ||
      badGap ||
      badPot ||
      badLeverage ||
      badRungs ||
      badEnd
    ) {
      setShowValidation(true)
      if (refusal) showErrorToast(refusal)
      return
    }
    // Re-slice first: it redraws every level, and the stop is written against
    // the range those levels sit in.
    if (resliced) {
      const shaped = await onReshape(grid, {
        // On a hand-set grid the rows are the level count, so the server is
        // sent the split and works the count out from it.
        levels: manualOn ? undefined : parsedLevels,
        potPct: parsedPot,
        leverage: parsedLeverage,
        manualSizing: manualOn,
        manualRungPcts: manualOn ? rungPcts : undefined,
        rungGapPct: nextGap ?? undefined,
      })
      if (!shaped) return
    }
    if (endChanged) {
      const ended = await onSetEnd(grid, endOn ? parsedEnd : null)
      if (!ended) return
    }
    // Then following, which only flips a flag. After the re-slice so it is
    // written onto the levels the re-slice drew, not the ones it replaced.
    if (followChanged) {
      const followed = await onSetFollow(grid, {
        up: followOn,
        down: followDownOn,
        pairOut: pairOutOn,
      })
      if (!followed) return
    }
    // The switch travels only when it changed — a hand that never touched it
    // must not overwrite what the engine holds, and a two-argument call stays
    // a two-argument call.
    const nextStop = {
      underPct: parsedUnder,
      base: baseOn
        ? { underPct: parsedBaseUnder, reclaimDays: parsedDays }
        : null,
    }
    const saved = lineChanged
      ? await onSave(grid, nextStop, reverses, lineChoice.enabled ? lineChoice.stop : null)
      : stopChanged
      ? reverseChanged
        ? await onSave(grid, nextStop, reverses)
        : await onSave(grid, nextStop)
      : true
    if (saved) onClose()
  }

  // ----- The Rungs card's rows -------------------------------------------

  const setRung = (id: string, value: string) => {
    setShowValidation(false)
    setRungs((held) =>
      held.map((one) => (one.id === id ? { ...one, value } : one))
    )
  }
  const removeRung = (id: string) =>
    setRungs((held) => held.filter((one) => one.id !== id))
  const addRung = () =>
    setRungs((held) => {
      const last = Number(held[held.length - 1]?.value)
      return [
        ...held,
        ...rungsFrom([Number.isFinite(last) && last > 0 ? last : 10]),
      ]
    })
  const evenSplit = () =>
    setRungs((held) => rungsFrom(gridEvenRungPcts(held.length)))

  // What the whole grid is working with, as the typed settings would leave it.
  // The pot moves in step with Share of account % and with Borrowing, so a row
  // shows what it would actually control rather than what it controls today.
  const potNow = (() => {
    const held = plan.levels.reduce((sum, one) => sum + one.budget, 0)
    if (badPot || badLeverage || !(plan.potPct > 0) || !(plan.leverage > 0)) {
      return held
    }
    return held * (parsedPot / plan.potPct) * (parsedLeverage / plan.leverage)
  })()

  return (
    <>
      <ScrollArea className="h-full" viewportClassName="[&>div]:block!">
        <div className="grid gap-4 p-3">
          <OptionCard
            id="grid-edit-range"
            title="Range"
            hint="How many rungs the grid has, how far apart they sit, how much of the account they share, and how much coin each dollar controls."
            summary={`${rungCount} rungs`}
          >
            <div className="grid gap-2">
              {/* The Rungs card's own header counts its rungs, so nothing is
                  said here while it is on. */}
              {manualOn ? null : (
                <>
                  <FieldLabel
                    htmlFor="grid-edit-levels"
                    hint={`How many rungs the grid has. The gap between them stays the same, so more rungs make the range reach further ${plan.direction === "long" ? "down" : "up"}. Rung 1 keeps its price.`}
                  >
                    Rungs
                  </FieldLabel>
                  <DisabledReason
                    disabled={busy || !canReshape}
                    reason={
                      busy
                        ? "Trade is saving another change."
                        : "The number of rungs can change only while the grid holds no coin. With one open entry, the range lines can still compress or expand around it."
                    }
                    className="w-full"
                  >
                    <Input
                      id="grid-edit-levels"
                      inputMode="numeric"
                      value={levels}
                      aria-invalid={showValidation && badLevels}
                      disabled={busy || !canReshape}
                      onChange={(event) => {
                        setShowValidation(false)
                        setLevels(event.target.value)
                      }}
                      onBlur={() => setShowValidation(true)}
                      className="bg-background"
                    />
                  </DisabledReason>
                </>
              )}
              <FieldLabel
                htmlFor="grid-edit-gap"
                hint={`How far apart the rungs sit, ${
                  plan.spacing === "compounding"
                    ? "as a percent counted upward from one rung to the next"
                    : "in equal dollars, as a percent of rung 1's price"
                }. Rung 1 stays where it is and the rest move ${
                  plan.direction === "long" ? "down" : "up"
                } to the new gap.`}
              >
                Gap between rungs %
              </FieldLabel>
              <DisabledReason
                disabled={busy || !canReshape}
                reason={
                  busy
                    ? "Trade is saving another change."
                    : "The gap can change only while the grid holds no coin. With one open entry, the range lines can still compress or expand around it."
                }
                className="w-full"
              >
                <Input
                  id="grid-edit-gap"
                  inputMode="decimal"
                  value={gapPct}
                  aria-invalid={showValidation && badGap}
                  disabled={busy || !canReshape}
                  onChange={(event) => {
                    setShowValidation(false)
                    setGapPct(event.target.value)
                  }}
                  onBlur={() => setShowValidation(true)}
                  className="bg-background"
                />
              </DisabledReason>
              {step !== null ? (
                <p className="text-xs text-muted-foreground">
                  {formatPrice(step)} between rungs, which is what one round
                  trip earns a coin before fees.
                </p>
              ) : null}
            </div>
            <div className="grid gap-2">
              <FieldLabel
                htmlFor="grid-edit-pot"
                hint={
                  manualOn
                    ? "The share of the account the whole grid spends. The Rungs card divides this money between the rungs."
                    : "The share of the account the whole grid spends, split evenly across the rungs. Every rung always spends the same amount, cycle after cycle."
                }
              >
                Share of account %
              </FieldLabel>
              <DisabledReason
                disabled={busy || !canReshape}
                reason={
                  busy
                    ? "Trade is saving another change."
                    : "The account share can change only while the grid holds no coin. With one open entry, the range lines can still compress or expand around it."
                }
                className="w-full"
              >
                <Input
                  id="grid-edit-pot"
                  inputMode="decimal"
                  value={potPct}
                  aria-invalid={showValidation && badPot}
                  disabled={busy || !canReshape}
                  onChange={(event) => {
                    setShowValidation(false)
                    setPotPct(event.target.value)
                  }}
                  onBlur={() => setShowValidation(true)}
                  className="bg-background"
                />
              </DisabledReason>
            </div>
            <LeverageSlider
              id="grid-edit-leverage"
              value={fixedLeverage ?? parsedLeverage}
              max={maxBorrowing}
              disabled={busy || !canReshape || fixedLeverage !== null}
              hint={
                positionLeverage !== null
                  ? "The position already held in this wallet fixed the leverage for this coin. Grid buys add to the same position, so they must use the same number."
                  : pairedLeverage !== null
                    ? "The paired DCA ladder fixed the leverage for this coin. The grid shares the same position, so both must use the same number."
                    : canReshape
                      ? "How many dollars of coin each dollar behind the grid buys. Changing leverage redraws every waiting rung."
                      : "Leverage can change only while the grid holds no coin and still has buys waiting."
              }
              onChange={(next) => {
                setShowValidation(false)
                setLeverage(String(next))
              }}
            />
            {resliced ? (
              <p className={`text-xs ${WARNING}`}>
                {gapRange === null
                  ? "Saving redraws every waiting rung."
                  : `Saving redraws every waiting rung. The range becomes ${formatPrice(gapRange.bottomPx)} to ${formatPrice(gapRange.topPx)}.`}{" "}
                Nothing buys until price reaches a rung.
              </p>
            ) : null}
          </OptionCard>

          {/* The hand-set split, beside the money it divides. Editable only
              while the grid holds nothing, the same rule the range and the
              borrowing are under: redrawing a level under coins it already
              bought would leave it selling at a price it never paid. */}
          <OptionCard
            id="grid-edit-rungs"
            title="Rungs"
            foldWhenOff={false}
            toggle={{
              checked: manualOn,
              disabled: busy || !canReshape,
              onChange: (next) => {
                setShowValidation(false)
                setManualOn(next)
              },
            }}
            summary={manualOn ? `${rungs.length} rungs · 100% used` : null}
            hint={
              canReshape
                ? `The numbers are relative weights. The grid always divides all of its money between them. Rung 1 is the first ${entryWord(plan.direction)}.`
                : "The split can change only while the grid holds no coin. Re-sizing under held coins would mis-price their sells."
            }
          >
            {rungs.map((rung, index) => {
              // The rows run down the range; the NUMBER counts outward from
              // the market, so it runs the other way on a selling grid.
              const number = gridRowRungNumber(
                index,
                rungs.length,
                plan.direction
              )
              const pct = Number(rung.value)
              const dollars =
                Number.isFinite(pct) && pct > 0 && rungSum > 0
                  ? (potNow * pct) / rungSum
                  : null
              return (
                <div key={rung.id} className="flex items-center gap-2">
                  <span className="w-4 text-right text-xs text-muted-foreground">
                    {number}
                  </span>
                  <div className="flex w-24 items-center gap-2">
                    <Input
                      id={`grid-edit-rung-${number}`}
                      inputMode="decimal"
                      value={rung.value}
                      disabled={busy || !canReshape}
                      aria-label={`Rung ${number} weight`}
                      aria-invalid={showValidation && !(pct > 0 && pct <= 100)}
                      onChange={(event) => setRung(rung.id, event.target.value)}
                      onBlur={() => setShowValidation(true)}
                      className="min-w-0 bg-background"
                    />
                  </div>
                  {/* The money, the way the DCA ladder's rows say it. The
                      price is on the chart, where prices live. */}
                  <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground tabular-nums">
                    {dollars === null ? "-" : formatUsd(dollars)}
                  </span>
                  <DisabledReason
                    disabled={busy || !canReshape || rungs.length <= MIN_GRID_LEVELS}
                    reason={
                      busy
                        ? "Waiting on the exchange."
                        : rungs.length <= MIN_GRID_LEVELS
                          ? `A grid needs at least ${MIN_GRID_LEVELS} rungs.`
                          : "This grid cannot be reshaped while it holds a position."
                    }
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7 text-muted-foreground"
                      disabled={
                        busy || !canReshape || rungs.length <= MIN_GRID_LEVELS
                      }
                      aria-label={`Remove rung ${number}`}
                      onClick={() => removeRung(rung.id)}
                    >
                      <Trash2Icon className="size-4" />
                    </Button>
                  </DisabledReason>
                </div>
              )
            })}
            {/* Weights can add to any number; the orders always use one pot. */}
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="text-muted-foreground">Grid uses</span>
              <span className="text-muted-foreground tabular-nums">
                100% · {formatUsd(potNow)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <DisabledReason
                disabled={busy || !canReshape || rungs.length >= MAX_GRID_LEVELS}
                reason={
                  busy
                    ? "Waiting on the exchange."
                    : rungs.length >= MAX_GRID_LEVELS
                      ? `A grid takes at most ${MAX_GRID_LEVELS} rungs.`
                      : "This grid cannot be reshaped while it holds a position."
                }
              >
                <Button
                  type="button"
                  variant="outline"
                  className="justify-start"
                  disabled={
                    busy || !canReshape || rungs.length >= MAX_GRID_LEVELS
                  }
                  onClick={addRung}
                >
                  <PlusIcon className="size-4" />
                  Add rung
                </Button>
              </DisabledReason>
              <DisabledReason
                disabled={busy || !canReshape || rungs.length < MIN_GRID_LEVELS}
                reason={
                  busy
                    ? "Waiting on the exchange."
                    : rungs.length < MIN_GRID_LEVELS
                      ? `A grid needs at least ${MIN_GRID_LEVELS} rungs.`
                      : "This grid cannot be reshaped while it holds a position."
                }
              >
                <Button
                  type="button"
                  variant="ghost"
                  disabled={
                    busy || !canReshape || rungs.length < MIN_GRID_LEVELS
                  }
                  onClick={evenSplit}
                >
                  Even split
                </Button>
              </DisabledReason>
            </div>
          </OptionCard>

          <OptionCard
            id="grid-end-on"
            title="End grid"
            hint={`Reaching End grid closes the grid and ${exitSide(plan.direction)}s back anything it still holds.`}
            summary={
              endOn
                ? `${plan.direction === "long" ? "+" : "−"}${endPct}%`
                : null
            }
            foldWhenOff={false}
            toggle={{
              checked: endOn,
              disabled: busy,
              onChange: (next) => {
                setShowValidation(false)
                setEndTouched(true)
                setEndOn(next)
              },
            }}
          >
            {endOn ? (
              <>
                <div className="grid gap-2">
                  <FieldLabel
                    htmlFor="grid-end-pct"
                    hint="Measured above today's price or the top of the range, whichever is higher. Reaching this line closes the grid."
                  >
                    Above price or range %
                  </FieldLabel>
                  <Input
                    id="grid-end-pct"
                    inputMode="decimal"
                    value={endPct}
                    aria-invalid={showValidation && badEnd}
                    disabled={busy}
                    onChange={(event) => {
                      setShowValidation(false)
                      setEndTouched(true)
                      setEndPct(event.target.value)
                    }}
                    onBlur={() => setShowValidation(true)}
                    className="bg-background"
                  />
                </div>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="text-muted-foreground">Grid ends at</span>
                  <span className="tabular-nums">
                    {endAt === null ? "-" : formatPrice(endAt)}
                  </span>
                </div>
              </>
            ) : null}
          </OptionCard>

          <OptionCard
            id="grid-edit-following"
            title="Following"
            summary={
              plan.shifts === 0 && plan.downShifts === 0
                ? "Not moved"
                : `${plan.shifts} up · ${plan.downShifts} down`
            }
          >
            <div className="flex items-center gap-2">
              <Checkbox
                id="grid-follow-on"
                checked={followOn}
                disabled={busy}
                onCheckedChange={(next) => {
                  setShowValidation(false)
                  setFollowOn(next === true)
                }}
              />
              <FieldLabel
                htmlFor="grid-follow-on"
                hint={
                  plan.direction === "long"
                    ? "When price climbs past the top of the range, the whole range slides up behind it and the grid carries on instead of waiting above its range. It costs nothing, because by the time price is up there every rung has already sold. The stop under the range slides up with it. The End grid line stays fixed and closes the grid when price reaches it."
                    : "Careful: this walks a selling grid towards its loss. When price climbs past the top, the range adds one new higher sell per pass. Rungs already sold keep their original buy-back prices, and the stop stays where it is."
                }
              >
                Follow price up
              </FieldLabel>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="grid-follow-down-on"
                checked={followDownOn}
                disabled={busy}
                onCheckedChange={(next) => {
                  setShowValidation(false)
                  setFollowDownOn(next === true)
                }}
              />
              <FieldLabel
                htmlFor="grid-follow-down-on"
                hint={
                  plan.direction === "long"
                    ? "Careful: this walks a buying grid towards its loss. When price falls through the bottom, the range adds one new lower buy per pass. Filled rungs above it keep their original sell prices, and the stop stays where it is."
                    : "When price falls past the bottom of the range, the whole range slides down behind it and the grid carries on instead of waiting below its range. It costs nothing, because by the time price is down there every rung has already bought back. The stop above the range slides down with it. The End grid line stays fixed and closes the grid when price reaches it."
                }
              >
                Follow price down
              </FieldLabel>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="grid-pair-out-on"
                checked={pairOutOn}
                disabled={busy}
                onCheckedChange={(next) => {
                  setShowValidation(false)
                  setPairOutOn(next === true)
                }}
              />
              <FieldLabel htmlFor="grid-pair-out-on" hint={GRID_PAIR_OUT_HINT}>
                Pair out old buys
              </FieldLabel>
            </div>
            {pairOutOn && baggedCount !== null ? (
              <p className="text-xs text-muted-foreground">
                {baggedCount === 0
                  ? "Nothing is under today's price, so there is nothing to pair out yet."
                  : `${baggedCount} ${baggedCount === 1 ? "buy is" : "buys are"} under today's price. The next ${baggedCount === 1 ? "sale takes it" : "sales take them"} out, one per sale.`}
              </p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              {plan.shifts === 0 && plan.downShifts === 0
                ? "The range has not moved yet."
                : `Moved up ${plan.shifts} time${plan.shifts === 1 ? "" : "s"} and down ${plan.downShifts} time${plan.downShifts === 1 ? "" : "s"}.`}
            </p>
          </OptionCard>

          <OptionCard
            id="grid-edit-stop"
            title="Stop loss"
            hint="The stop stays beyond the losing end of the range and ends the grid if price reaches it."
            summary={lineChoice.enabled ? "Line alert" : `${plan.direction === "long" ? "−" : "+"}${underPct}%`}
          >
            <div className="grid gap-4">
              <GridLineStopField marketKey={grid.marketKey} drawings={drawings} paused={lineAlertsPaused} busy={busy}
                paired={pairedLeverage !== null} linkedStop={plan.lineStop} value={lineChoice} onChange={setLineChoice} />
              {lineChoice.enabled ? null : (
                <div className="grid gap-2">
                  <Label htmlFor="grid-stop-pct">{stopFieldLabel}</Label>
                  <Input
                    id="grid-stop-pct"
                    inputMode="decimal"
                    value={underPct}
                    aria-invalid={showValidation && badUnder}
                    disabled={busy}
                    onChange={(event) => {
                      setShowValidation(false)
                      setUnderPct(event.target.value)
                    }}
                    onBlur={() => setShowValidation(true)}
                    className="bg-background"
                  />
                  <p className="text-xs text-muted-foreground">
                    {restsAt === null
                      ? `The ${edgeWord} of the range is ${formatPrice(lossPx)}.`
                      : restsInside
                        ? `Rests at ${formatPrice(restsAt)}, inside the range. Rungs past it, out to ${formatPrice(lossPx)}, never trade.`
                        : `Rests at ${formatPrice(restsAt)}, ${plan.direction === "long" ? "under" : "over"} the range's ${edgeWord} of ${formatPrice(lossPx)}.`}
                  </p>
                </div>
              )}
              <div className="flex items-center gap-2">
                <DisabledReason
                  disabled={busy || reverseLocked}
                  reason={
                    busy
                      ? "Trade is saving another change."
                      : "Needs End grid switched on, in the End grid card."
                  }
                >
                  <Checkbox
                    id="grid-stop-reverse"
                    checked={reverses}
                    disabled={busy || reverseLocked}
                    onCheckedChange={(next) => {
                      setShowValidation(false)
                      setReverseOn(next === true)
                    }}
                  />
                </DisabledReason>
                <FieldLabel
                  htmlFor="grid-stop-reverse"
                  hint="When the stop fires, a grid running the other way is placed over the same range: its stop on the End grid line, its End grid the same distance past the fired stop as the stop sits past the range. The new grid starts with this switch off. Needs End grid switched on."
                >
                  Reverse on stop loss
                </FieldLabel>
              </div>
              {reverses && !endOn ? (
                <p className={`text-xs ${WARNING}`}>
                  Needs End grid, which is off. The stop would close this grid
                  and place nothing. Switch End grid on, or untick this.
                </p>
              ) : null}
              {lineChoice.enabled ? null : (
                <BaseStopFields
                  on={baseOn}
                  underPct={baseUnderPct}
                  reclaimDays={baseReclaimDays}
                  disabled={busy}
                  showErrors={showValidation}
                  direction={plan.direction}
                  onOn={(next) => {
                    setShowValidation(false)
                    setBaseOn(next)
                  }}
                  onUnderPct={(next) => {
                    setShowValidation(false)
                    setBaseUnderPct(next)
                  }}
                  onReclaimDays={(next) => {
                    setShowValidation(false)
                    setBaseReclaimDays(next)
                  }}
                  onBlur={() => setShowValidation(true)}
                />
              )}
            </div>
          </OptionCard>
        </div>
      </ScrollArea>

      {/* Below the scroll like the right-click Grid order window, so a long
          form never moves the refusal or Save button off screen. */}
      <div className="border-t p-3">
        <OrderRefusal id="grid-stop-refusal" className="pb-3">
          {showValidation ? refusal : null}
        </OrderRefusal>
        <Button
          type="button"
          className="w-full"
          aria-describedby={
            showValidation && refusal ? "grid-stop-refusal" : undefined
          }
          disabled={busy}
          onClick={() => void save()}
        >
          {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
          Save changes
        </Button>
      </div>
    </>
  )
}
