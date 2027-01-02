import { GridLineStopField, type GridLineStopChoice } from "./grid-line-stop-field"
import type { GridLineStop } from "@/lib/trade/grid-line-stop"
import type { Drawing } from "@/lib/trade/drawings"
import * as React from "react"
import { Loader2Icon, PlusIcon, Trash2Icon } from "lucide-react"

import { LeverageSlider } from "@/components/trade/leverage-slider"
import { BaseStopFields } from "@/components/trade/base-stop-fields"
import { FloatingOrderWindow } from "@/components/trade/floating-order-window"
import { OptionCard } from "@/components/trade/option-card"
import {
  MIN_ORDER_WINDOW_HEIGHT,
  ORDER_WINDOW_HEIGHT,
  ORDER_WINDOW_WIDTH,
  parseOrderNumber as parsed,
  useOrderWindowForm,
} from "@/components/trade/order-window-form"
import { OrderRefusal } from "@/components/trade/order-refusal"
import { PairedOrderNotice } from "@/components/trade/paired-order-notice"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DisabledReason } from "@/components/ui/disabled-reason"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  freshGridPrefs,
  knownGridPrefs,
  rememberGridPrefs,
} from "@/lib/trade/smart-prefs-cache"
import { type MarketRow } from "@/lib/protocols/contracts"
import {
  badBaseReclaimDays,
  badBaseUnderPct,
  baseStopRefusals,
} from "@/lib/trade/base-stop"
import {
  baseStopDetection,
  DEFAULT_BASE_STOP_RECLAIM_DAYS,
  DEFAULT_BASE_STOP_UNDER_PCT,
} from "@/lib/trade/dca"
import { formatPrice, formatSignedUsd, formatUsd } from "@/lib/trade/format"
import { marketLeverageLimit } from "@/lib/trade/leverage"
import { BUY_BUTTON, LOST_MONEY, SELL_BUTTON, WARNING } from "@/lib/trade/money-tone"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import {
  DEFAULT_GRID_ABOVE_PCT,
  DEFAULT_GRID_BELOW_PCT,
  DEFAULT_GRID_RUNG_GAP_PCT,
  gridDepthFromGap,
  gridGapFromRange,
  gridHalfRangeFromGap,
  defaultGridParams,
  entryWord,
  gridEndPx,
  gridEvenRungPcts,
  gridLiquidationPx,
  gridOrderPlan,
  gridPairOutWorstUsd,
  placeGridParamsSchema,
  gridRangeFromClick,
  gridRangeFromNearRung,
  gridRowLevelIndex,
  gridRowRungNumber,
  gridRungNumber,
  gridRungRowsWithLargestFurthest,
  gridStopBeyond,
  reachedEntry,
  winEdge,
  GRID_ANCHOR_HINTS,
  GRID_ANCHOR_LABELS,
  GRID_ANCHORS,
  GRID_DIRECTION_HINTS,
  GRID_DIRECTION_PICKER_LABELS,
  GRID_DIRECTIONS,
  GRID_PAIR_OUT_HINT,
  GRID_STEP_FEE_MULTIPLE,
  MAX_GRID_LEVELS,
  MAX_GRID_ORDER_VOL_PCT,
  MAX_GRID_STOP_UNDER_PCT,
  MIN_GRID_LEVELS,
  type GridAnchor,
  type GridDirection,
  type GridParams,
  type PlaceGridParams,
  type GridSpacing,
} from "@/lib/trade/grid"

/**
 * The grid window the Smart order menu opens, floating at the level clicked.
 *
 * Where the range sits is the first thing it asks. Around today's price, or
 * under the price that was right-clicked, where the click is the top buy.
 * Placing either shape buys nothing. Everything else is the grid's shape: how
 * deep, how many levels, how the money is split between them, and the stop that
 * ends it if the range fails.
 *
 * Percentages die here. What is placed is concrete prices and sizes, and the
 * numbers shown come from the same `gridOrderPlan` the server derives them
 * from, so what is shown is what is placed.
 */

/**
 * Every grid placed here has the same percent between its rungs, which is what
 * the gap box says (Tyler, 28 Dec 2026). There used to be a "same dollars"
 * choice, and on it a 15% gap was 15% of today's price: rungs at $25 and $40
 * on a $100 coin, 60% apart. Grids already placed that way keep their rungs,
 * and an automation's Grid step still has the choice.
 */
const NEW_GRID_SPACING: GridSpacing = "compounding"

export type GridOrderState = { px: number; x: number; y: number }

/**
 * One line the chart draws while the window is open.
 *
 * A PRICE, not a level. On an evenly spread grid a level's sell price is the
 * next level's buy price, so sending one line per buy and one per sell drew two
 * dashed lines on top of each other at every price inside the range.
 */
export type GridPreviewLine = {
  px: number
  /**
   * What this line is, which decides its colour and its name. "upper" and
   * "lower" sit on the first and last rung's own prices; "edge" is the range's
   * winning edge one step past rung 1, drawn as a plain line.
   */
  kind:
    | "level"
    | "upper"
    | "lower"
    | "edge"
    | "takeProfit"
    | "stopLoss"
    | "liquidation"
  /** What this rung puts in, in dollars, shown as the chip a placed level gets. */
  usd?: number
  /** Words for the line's badge when the kind's own name is not enough. */
  label?: string
  /** The rung's number, 1 nearest the market, printed beside its money. */
  rung?: number
  /** This line can be dragged, and dropping it rewrites the window's fields. */
  grip?: boolean
}

/** The preview lines a drag may move. A level's own price is not one of them. */
export type GridPreviewDragKind = "upper" | "lower" | "takeProfit" | "stopLoss"

/**
 * The whole preview: the lines, and which way round the grid being set up
 * runs.
 *
 * The direction belongs to the preview rather than to each line, because it is
 * one choice for the window and the chart needs it to colour a level in the
 * trade it would open with.
 */
export type GridPreview = {
  direction: GridDirection
  /** The rung number printed on each end of the range. */
  levelCount: number
  lines: GridPreviewLine[]
  /** A gripped line was dropped at a price; the window rewrites its fields. */
  onMoveLine?: (kind: GridPreviewDragKind, px: number) => void
  /** The middle grip moved the full range without changing its width. */
  onMoveGrid?: (range: { topPx: number; bottomPx: number }) => void
}

/**
 * One row of the Rungs card while it is being typed into.
 *
 * The id is minted when the row appears and never changes, for the reason the
 * DCA ladder's rows carry one: keyed by position, removing the third row hands
 * the fourth row's box to the third, half-typed contents and all.
 */
type Rung = { id: string; value: string }

/** Counts up for the life of the tab; nothing is stored or compared to it. */
let nextRungId = 0

/** A percent for the card, to two decimals, without a trailing ".00". */
function pctText(value: number): string {
  return String(Math.round(value * 100) / 100)
}

/** A range around the price reaches further up than down: +21% but −17.36%. */
function bothSidesText(depths: { above: number; below: number }): string {
  return `−${pctText(depths.below)}% / +${pctText(depths.above)}%`
}

function rungsFrom(pcts: readonly number[]): Rung[] {
  return pcts.map((pct) => ({
    id: `grid-rung-${(nextRungId += 1)}`,
    value: String(pct),
  }))
}

/** Keep every valid remembered weight exactly as it was typed. */
function rememberedRungRows(params: GridParams | null): number[] {
  const pcts = params?.manualRungPcts ?? []
  if (
    pcts.length >= MIN_GRID_LEVELS &&
    pcts.length <= MAX_GRID_LEVELS &&
    pcts.every((pct) => pct > 0 && pct <= 100)
  ) {
    return pcts
  }
  if (!params?.manualSizing) return []
  const count = Math.min(
    MAX_GRID_LEVELS,
    Math.max(MIN_GRID_LEVELS, params.levels)
  )
  return gridEvenRungPcts(count)
}

const NO_DRAWINGS: readonly Drawing[] = []

export function GridOrderDialog({
  drawings = NO_DRAWINGS,
  lineAlertsPaused = false,
  state,
  wide = true,
  market,
  equity,
  free,
  takerFeeRate,
  busy,
  pairedWithLadder = false,
  otherGridsNeed = 0,
  pairedLeverage = null,
  positionLeverage = null,
  onPreview,
  onPlace,
  onClose,
}: {
  state: GridOrderState
  drawings?: readonly Drawing[]
  lineAlertsPaused?: boolean
  wide?: boolean
  market: MarketRow
  /** What the account is worth — the pot the share is cut from. */
  equity: number
  /** Cash not already behind something, said in the header. */
  free: number
  /** One side of a round trip, for the "does the step clear the fee" check. */
  takerFeeRate: number
  busy: boolean
  /**
   * A DCA ladder is already working this coin, so placing the grid pairs
   * the two. The window then says out loud what they will share.
   */
  pairedWithLadder?: boolean
  /**
   * The margin this wallet's other grids still need for their waiting rungs.
   * Added to this grid's to warn, never to refuse, when together they promise
   * more than the wallet has free (Tyler, 15 Oct 2026).
   */
  otherGridsNeed?: number
  /** The borrowing already fixed by a DCA ladder sharing this position. */
  pairedLeverage?: number | null
  /** The borrowing already fixed by a position held in this wallet. */
  positionLeverage?: number | null
  /** The levels as edited, live — the chart draws them as faint lines. */
  onPreview: (preview: GridPreview | null) => void
  onPlace: (input: {
    lineStop?: GridLineStop | null
    topPx: number
    bottomPx: number
    params: PlaceGridParams
    /** What every level would spend, for the rules window's button. */
    dollars: number | null
    /** How many levels it has, for the same button. */
    count: number
  }) => Promise<boolean>
  onClose: () => void
}) {
  const [lineChoice, setLineChoice] = React.useState<GridLineStopChoice>({ enabled: false, stop: null })
  // ----- The settings, remembered server-side ----------------------------

  // The window opens ON the last-known settings — the copy the browser kept
  // from the last read or placement — and falls back to the defaults only
  // before either has ever happened. A fresh read still runs behind it, but
  // because it almost always answers with the same values the fields were
  // seeded with, nothing on screen moves. Opening on defaults and swapping
  // when the read landed made the range choice visibly snap a second in.
  const [seeded] = React.useState(knownGridPrefs)
  const { edited, touched, showValidation, setShowValidation } =
    useOrderWindowForm()
  const [direction, setDirection] = React.useState<GridDirection>(
    seeded?.direction ?? defaultGridParams().direction
  )
  const [levels, setLevels] = React.useState(
    String(seeded?.levels ?? defaultGridParams().levels)
  )
  /**
   * How far apart the rungs sit, in percent — the one thing the Range card
   * asks about the range's size. Tyler, 3 Sep 2026: "we just need to set a %
   * between rungs." The depth of the range is rungs times gap, worked out
   * below, and is what the server is sent and what is remembered as before.
   */
  const [gapPct, setGapPct] = React.useState(
    String(seeded?.rungGapPct ?? DEFAULT_GRID_RUNG_GAP_PCT)
  )
  const [potPct, setPotPct] = React.useState(
    String(seeded?.potPct ?? defaultGridParams().potPct)
  )
  // The hand-set split. The rows are kept whether the switch is on or off, so
  // switching it off to look at the even split and back on again does not lose
  // what was typed.
  const [manualOn, setManualOn] = React.useState(seeded?.manualSizing ?? false)
  const [rungs, setRungs] = React.useState<Rung[]>(() =>
    rungsFrom(
      gridRungRowsWithLargestFurthest(
        seeded?.direction ?? defaultGridParams().direction,
        rememberedRungRows(seeded)
      )
    )
  )
  const [chosenLeverage, setChosenLeverage] = React.useState(
    String(seeded?.leverage ?? defaultGridParams().leverage)
  )
  const fixedLeverage = positionLeverage ?? pairedLeverage
  const leverage =
    fixedLeverage === null ? chosenLeverage : String(fixedLeverage)
  const [maxOrderVolPct, setMaxOrderVolPct] = React.useState(
    seeded ? String(seeded.maxOrderVolPct) : "0"
  )
  const [anchor, setAnchor] = React.useState<GridAnchor>(
    seeded?.anchor ?? "price"
  )
  const [follow, setFollow] = React.useState(seeded?.follow ?? false)
  const [followDown, setFollowDown] = React.useState(
    seeded?.followDown ?? false
  )
  const [pairOut, setPairOut] = React.useState(seeded?.pairOut ?? false)
  const [tpOn, setTpOn] = React.useState(
    seeded ? seeded.takeProfitPct !== null : true
  )
  // End grid and the stop both sit one gap past the range — Tyler, 3 Sep
  // 2026 — so neither has a box of its own. Dragging one of them on the chart
  // gives it its own distance until the gap is typed again, which takes both
  // back to the gap.
  const [tpDragPct, setTpDragPct] = React.useState<number | null>(null)
  const [slDragPct, setSlDragPct] = React.useState<number | null>(null)
  // The Stop loss card's own on/off box. A grid with it off runs until End
  // Grid is reached or somebody stops it by hand — Tyler, 22 Sep 2026. On by
  // default, because a grid with no stop is the deliberate choice.
  const [stopOn, setStopOn] = React.useState(
    seeded ? seeded.stopLoss !== null : true
  )
  const [baseOn, setBaseOn] = React.useState(
    seeded ? seeded.stopLoss?.base != null : false
  )
  const [reverseOn, setReverseOn] = React.useState(
    seeded?.reverseWhenStopped ?? false
  )
  const [baseUnderPct, setBaseUnderPct] = React.useState(
    String(seeded?.stopLoss?.base?.underPct ?? DEFAULT_BASE_STOP_UNDER_PCT)
  )
  const [baseReclaimDays, setBaseReclaimDays] = React.useState(
    String(
      seeded?.stopLoss?.base?.reclaimDays ?? DEFAULT_BASE_STOP_RECLAIM_DAYS
    )
  )

  React.useEffect(() => {
    let stale = false
    void freshGridPrefs().then((params) => {
      // A field already typed into is never overwritten — the remembered
      // settings lost the race and the hand wins. Values equal to what the
      // fields were seeded with change nothing on screen.
      if (stale || !params || edited.current) return
      setDirection(params.direction)
      setLevels(String(params.levels))
      if (params.rungGapPct !== null) setGapPct(String(params.rungGapPct))
      setPotPct(String(params.potPct))
      setManualOn(params.manualSizing)
      // The fresh server answer replaces the browser seed as one setup. A
      // saved even split has no custom rows, so it must clear rows left in the
      // tab cache rather than pairing them with the fresh direction.
      setRungs(
        rungsFrom(
          gridRungRowsWithLargestFurthest(
            params.direction,
            rememberedRungRows(params)
          )
        )
      )
      setChosenLeverage(String(params.leverage))
      setMaxOrderVolPct(String(params.maxOrderVolPct))
      setAnchor(params.anchor)
      setFollow(params.follow)
      setFollowDown(params.followDown)
      setPairOut(params.pairOut)
      setTpOn(params.takeProfitPct !== null)
      setReverseOn(params.reverseWhenStopped)
      setStopOn(params.stopLoss !== null)
      if (params.stopLoss) {
        setBaseOn(params.stopLoss.base !== null)
        if (params.stopLoss.base) {
          setBaseUnderPct(String(params.stopLoss.base.underPct))
          setBaseReclaimDays(String(params.stopLoss.base.reclaimDays))
        }
      }
    })
    return () => {
      stale = true
    }
    // Deliberately once: re-running it would overwrite what is being typed.
  }, [])

  // ----- The honest arithmetic, live -------------------------------------

  // The two ends as prices. Worked out here and nowhere else, so what the
  // summary counts, what the chart previews and what the server is sent are the
  // same numbers.
  const rungCount = rungs.length
  const borrowing = parsed(leverage)

  const maxBorrowing = marketLeverageLimit(market.maxLeverage)
  const borrowingInvalid =
    borrowing === null ||
    !Number.isInteger(borrowing) ||
    borrowing < 1 ||
    borrowing > maxBorrowing

  // The typed weights, in the card's row order — the top of the range first,
  // both directions. A row that is not a number reads as -1 so the refusal
  // below can name it.
  //
  // Held through `useMemo` so the list keeps its identity between renders. The
  // settings memo below feeds the preview the chart draws, and a fresh array
  // every render would redraw the chart on every render for ever.
  const rungPcts = React.useMemo(
    () => rungs.map((one) => parsed(one.value) ?? -1),
    [rungs]
  )
  const rungsUsable =
    rungs.length >= MIN_GRID_LEVELS &&
    rungs.length <= MAX_GRID_LEVELS &&
    rungPcts.every((pct) => pct > 0 && pct <= 100)
  const badRung = rungPcts.findIndex((pct) => !(pct > 0 && pct <= 100))

  /**
   * A range set by dragging an edge on the chart, in plain prices.
   *
   * Tyler's rule: dragging an edge moves THAT edge, one for one, and nothing
   * else. A click-hung range cannot say that in its one depth field — its
   * other edge is solved from the depth, so writing the depth moves both —
   * and "around today's price" cannot hold a range sitting entirely under
   * the price at all. Prices can, and prices are what placing actually
   * sends; the percent fields only seed the next window. Typing in the
   * Range card takes the range back from the drag.
   */
  const [draggedRange, setDraggedRange] = React.useState<{
    topPx: number
    bottomPx: number
  } | null>(null)

  // On a hand-set grid the ROWS are the level count: adding a rung is how you
  // add a level, so a second box saying how many would be a box that argues
  // with them.
  const levelCount = manualOn ? rungCount : parsed(levels)

  // One answer per box, shared by its red outline and its refusal below, so a
  // box that refuses is always the box that is outlined.
  const badLevels =
    !manualOn &&
    (levelCount === null ||
      !Number.isInteger(levelCount) ||
      levelCount < MIN_GRID_LEVELS ||
      levelCount > MAX_GRID_LEVELS)
  const typedPot = parsed(potPct)
  const badPot = typedPot === null || !(typedPot > 0 && typedPot <= 100)
  const typedGuard = parsed(maxOrderVolPct)
  const badGuard =
    typedGuard === null ||
    !(typedGuard >= 0 && typedGuard <= MAX_GRID_ORDER_VOL_PCT)
  // A line alert replaces the base stop and hides its boxes, and a box nobody
  // can see must not refuse the grid.
  const baseAsked = stopOn && baseOn && !lineChoice.enabled
  const unusableBaseUnder =
    parsed(baseUnderPct) === null || badBaseUnderPct(baseUnderPct)
  const unusableBaseDays =
    parsed(baseReclaimDays) === null || badBaseReclaimDays(baseReclaimDays)
  const badBaseUnder = baseAsked && unusableBaseUnder
  const badBaseDays = baseAsked && unusableBaseDays
  // The reversed grid's stop goes on the End grid line, so without that line
  // there is nothing to reverse into and the tick would never do anything.
  const reverses = tpOn && reverseOn

  /**
   * The gap between rungs: the typed one, or the real one once the range was
   * dragged. Read off the dragged prices rather than written on the drop, so
   * changing the level count or the spread afterwards cannot leave the box
   * saying a gap the chart does not show. Moving the whole grid keeps the gap,
   * and dragging one edge changes it (Tyler, 28 Dec 2026).
   *
   * Two decimals, because the box shows it, both exits use it and the next
   * window opens on it. A blank or impossible level count has no gap to read,
   * so the typed one stands until the count makes sense again.
   */
  const draggedGap =
    draggedRange && levelCount !== null
      ? gridGapFromRange({
          ...draggedRange,
          levels: levelCount,
          spacing: NEW_GRID_SPACING,
          direction,
        })
      : null
  const gapText = draggedGap === null ? gapPct : pctText(draggedGap)
  const gap = parsed(gapText)

  /**
   * The range's size, from the gap and the count.
   *
   * Every rung is the gap above the one below it, so 3 rungs 10% apart under a
   * $100 click are $100, $90.91 and $82.64, which is 17.36% deep. Hanging off
   * a click the click IS rung 1, so the depth is one gap fewer than the rungs.
   * Around today's price the rungs straddle it, half the steps each side.
   */
  const depths = React.useMemo(() => {
    if (gap === null || levelCount === null || levelCount < 1) return null
    if (anchor === "click") {
      const depth = gridDepthFromGap({
        gapPct: gap,
        steps: levelCount - 1,
        spacing: NEW_GRID_SPACING,
        direction,
      })
      if (depth === null) return null
      return direction === "long"
        ? { above: DEFAULT_GRID_ABOVE_PCT, below: depth }
        : { above: depth, below: DEFAULT_GRID_BELOW_PCT }
    }
    return gridHalfRangeFromGap({
      gapPct: gap,
      levels: levelCount,
      spacing: NEW_GRID_SPACING,
    })
  }, [gap, levelCount, anchor, direction])
  const above = depths?.above ?? null
  const below = depths?.below ?? null

  const typedRange = React.useMemo(() => {
    // Hanging off the click solves the far edge BACKWARDS from it, so the
    // clicked price gets its own level. `gridRangeFromClick` owns that
    // algebra, and the reason it is not simply "edge = click" is written there.
    if (anchor === "click") {
      const depth = direction === "long" ? below : above
      return depth === null || levelCount === null
        ? null
        : gridRangeFromClick({
            clickPx: state.px,
            rangePct: depth,
            levels: levelCount,
            spacing: NEW_GRID_SPACING,
            direction,
          })
    }
    if (above === null || below === null || !(market.price > 0)) return null
    return {
      topPx: market.price * (1 + above / 100),
      bottomPx: market.price * (1 - below / 100),
    }
  }, [
    anchor,
    direction,
    above,
    below,
    levelCount,
    state.px,
    market.price,
  ])

  const range = draggedRange ?? typedRange
  const top = range?.topPx ?? null
  const bottom = range?.bottomPx ?? null

  /** Typing the gap takes the range back from a chart drag. */
  const typeRange = (set: (value: string) => void) => (value: string) => {
    setDraggedRange(null)
    setTpDragPct(null)
    setSlDragPct(null)
    set(value)
  }

  const takeProfitPct = tpDragPct ?? gap
  // Rungs can sit further apart than a stop is allowed to sit past them. The
  // stop then takes the furthest it may, and its readout says so, rather than
  // the whole preview vanishing with nothing left to drag back.
  const stopUnderPct =
    slDragPct ?? (gap === null ? null : Math.min(gap, MAX_GRID_STOP_UNDER_PCT))
  // End grid is measured from the higher of the range's top and today's
  // price (the lower of the two on a selling grid): a line on the wrong side
  // of the price would close the grid the moment it was placed. The readout
  // says which one it was measured from.
  const endFromPrice =
    top !== null &&
    bottom !== null &&
    (direction === "long" ? market.price > top : market.price < bottom)

  const params = React.useMemo((): PlaceGridParams | null => {
    const candidate: PlaceGridParams = {
      direction,
      levels: levelCount ?? -1,
      // Remembered whichever way the count was set, so switching to the gap
      // later opens on the last one typed. A gap that is not a usable number
      // must not block a grid that is counting its rungs another way.
      rungGapPct: gap !== null && gap > 0 && gap <= 100 ? gap : null,
      potPct: parsed(potPct) ?? -1,
      // A grid placed by hand is sized once, off the account right now.
      compound: true,
      leverage: borrowing ?? -1,
      maxOrderVolPct: parsed(maxOrderVolPct) ?? -1,
      spacing: NEW_GRID_SPACING,
      sizing: "even",
      manualSizing: manualOn,
      // The card's rows as they stand, so what is remembered is what was on
      // screen. Sent even while the switch is off, so the next window opens on
      // it; `draftGridOrder` only reads it when the switch is on, and turns it
      // into level order there.
      manualRungPcts: rungsUsable ? rungPcts : null,
      anchor,
      follow,
      followDown,
      pairOut,
      // Remembered as depths, so the next grid on another coin opens at the
      // same shape rather than at this coin's prices.
      //
      // Hanging off the click reads only ONE of these — the depth away from
      // the click, which is below for a buying grid and above for a selling
      // one. A leftover from a bad typing session in the other field must not
      // block a grid that no longer looks at it.
      //
      // A dragged range is placed by its prices, so a depth past what may be
      // remembered is remembered as the most allowed instead of blocking it.
      abovePct: draggedRange ? Math.min(above ?? 999, 999) : (above ?? -1),
      rangePct: draggedRange ? Math.min(below ?? 99, 99) : (below ?? -1),
      baseDetection: baseStopDetection(),
      // One gap past the range, both of them, unless one was dragged.
      takeProfitPct: tpOn ? (takeProfitPct ?? -1) : null,
      // Only meaningful beside a stop: a grid with no stop has nothing to
      // reverse on. Sent as false rather than hidden, so a stopless grid is
      // never remembered carrying a switch that can never fire.
      reverseWhenStopped: stopOn && reverses,
      stopLoss: stopOn
        ? {
            // A line alert hides this stop, so one dragged too far is held at
            // the most allowed instead of blocking the grid.
            underPct:
              stopUnderPct === null
                ? -1
                : lineChoice.enabled
                  ? Math.min(stopUnderPct, MAX_GRID_STOP_UNDER_PCT)
                  : stopUnderPct,
            // Hidden behind a line alert, a base stop that cannot be used is
            // left out instead of blocking the grid.
            base: baseOn &&
              !(lineChoice.enabled && (unusableBaseUnder || unusableBaseDays))
              ? {
                  underPct: parsed(baseUnderPct) ?? -1,
                  reclaimDays: parsed(baseReclaimDays) ?? -1,
                }
              : null,
          }
        : null,
    }
    const checked = placeGridParamsSchema.safeParse(candidate)
    return checked.success ? checked.data : null
  }, [
    direction,
    levelCount,
    gap,
    draggedRange,
    potPct,
    manualOn,
    rungPcts,
    rungsUsable,
    borrowing,
    maxOrderVolPct,
    anchor,
    follow,
    followDown,
    pairOut,
    above,
    below,
    tpOn,
    takeProfitPct,
    stopUnderPct,
    reverses,
    stopOn,
    baseOn,
    baseUnderPct,
    baseReclaimDays,
    lineChoice.enabled,
    unusableBaseUnder,
    unusableBaseDays,
  ])

  const plan = React.useMemo(
    () =>
      params && top !== null && bottom !== null && top > bottom && bottom > 0
        ? gridOrderPlan({
            topPx: top,
            bottomPx: bottom,
            equity,
            params,
            sizeDecimals: market.sizeDecimals,
            volume24hUsd: market.volume24hUsd,
          })
        : null,
    [params, top, bottom, equity, market.sizeDecimals, market.volume24hUsd]
  )

  // Remove the preview before the browser paints the closed window. A passive
  // cleanup left it under the newly saved grid for one frame, which flickered.
  React.useLayoutEffect(() => () => onPreview(null), [onPreview])

  const takeProfitPx =
    tpOn &&
    top !== null &&
    bottom !== null &&
    bottom > 0 &&
    market.price > 0 &&
    takeProfitPct !== null &&
    takeProfitPct > 0
      ? gridEndPx(
          direction,
          { topPx: top, bottomPx: bottom },
          market.price,
          takeProfitPct
        )
      : null

  // Null with the card switched off, which is what takes the stop line off the
  // preview and the stop-past-liquidation refusal out of the way.
  const stopPx =
    stopOn && top !== null && bottom !== null && bottom > 0
      ? gridStopBeyond(
          direction,
          { topPx: top, bottomPx: bottom },
          stopUnderPct ?? 0
        )
      : null

  /**
   * A preview line was dragged and dropped on the chart. The drop rewrites
   * what the line came from — a percent field, or the hand-set range — so
   * the window and the chart never say two different grids.
   */
  const onMoveLine = React.useCallback(
    (kind: GridPreviewDragKind, px: number) => {
      if (busy || !(px > 0)) return
      if (top === null || bottom === null) return
      /**
       * Dragging an edge moves THAT edge, one for one, and nothing else —
       * Tyler's rule. Around today's price that is what the two fields
       * already mean, so the drop writes the field. A click-hung range
       * cannot say it in its one depth — its other edge is solved from the
       * depth — so the drop becomes a hand-set range in plain prices, which
       * is what placing sends anyway. A drop that would turn the range
       * inside out changes nothing.
       */
      /**
       * UPPER PRICE and LOWER PRICE sit on rung 1 and the deepest rung. The
       * deepest rung IS the range's far edge, so that drop is the edge. Rung
       * 1 sits a step inside the other edge, so its drop is turned into the
       * edge that puts rung 1 under the hand, with the far edge held.
       */
      const nearEdge = (rungPx: number, farPx: number): number | null => {
        if (levelCount === null) return null
        const moved = gridRangeFromNearRung({
          rungPx,
          farPx,
          levels: levelCount,
          spacing: NEW_GRID_SPACING,
          direction,
        })
        return moved === null ? null : winEdge(direction, moved)
      }
      if (kind === "upper") {
        const edge = direction === "long" ? nearEdge(px, bottom) : px
        if (edge === null || !(edge > bottom)) return
        // One gap cannot say "the top moved and the bottom did not", so a
        // drop becomes a hand-set range in plain prices and the gap box reads
        // the new gap off it. Typing a gap takes the range back.
        touched(setDraggedRange)({ topPx: edge, bottomPx: bottom })
        return
      }
      if (kind === "lower") {
        const edge = direction === "short" ? nearEdge(px, top) : px
        if (edge === null || !(edge < top)) return
        touched(setDraggedRange)({ topPx: top, bottomPx: edge })
        return
      }
      const pct = (value: number) => Math.round(value * 100) / 100
      if (kind === "takeProfit") {
        // `gridEndPx` at zero percent IS the edge it measures from, so the
        // dropped price inverts against the same base the placement uses.
        const from = gridEndPx(
          direction,
          { topPx: top, bottomPx: bottom },
          market.price,
          0
        )
        const value =
          direction === "long" ? (px / from - 1) * 100 : (1 - px / from) * 100
        if (value > 0) touched(setTpDragPct)(pct(value))
        return
      }
      const edge = direction === "long" ? bottom : top
      const value =
        direction === "long" ? (1 - px / edge) * 100 : (px / edge - 1) * 100
      if (value > 0) touched(setSlDragPct)(pct(value))
    },
    [
      busy,
      anchor,
      market.price,
      direction,
      top,
      bottom,
      levelCount,
      touched,
      setDraggedRange,
    ]
  )

  /**
   * The middle grip moves both ends by the same percent. Plain prices are the
   * only honest way to hold that result because a moved range may sit wholly
   * above or below today's price, where the two percent fields cannot describe
   * it. Typing either field takes control back, just like an edge drag.
   */
  const onMoveGrid = React.useCallback(
    (moved: { topPx: number; bottomPx: number }) => {
      if (busy || !(moved.bottomPx > 0) || !(moved.topPx > moved.bottomPx)) {
        return
      }
      touched(setDraggedRange)(moved)
    },
    [busy, touched, setDraggedRange]
  )

  /**
   * What firing the stop would cost if every level had opened first — the
   * worst case, which is the one a stop exists for. Fees are not in it; they
   * are unknowable before the fills.
   */
  const stopResultUsd =
    plan && stopPx !== null
      ? plan.levels.reduce(
          (sum, level) =>
            sum +
            (stopPx - level.buyPx) * level.sz * (direction === "long" ? 1 : -1),
          0
        )
      : null

  // Where the exchange would take the whole trade, with every level open, and
  // the margin that would be gone. Null when borrowing cannot reach it.
  const liquidationPx =
    plan && borrowing !== null && !borrowingInvalid
      ? gridLiquidationPx({
          direction,
          levels: plan.levels,
          leverage: borrowing,
          maxLeverage: market.maxLeverage ?? 1,
        })
      : null
  const liquidationUsd =
    plan && borrowing !== null && borrowing > 0
      ? plan.totalCost / borrowing
      : null

  // Every waiting rung of every grid on the wallet, this one included, against
  // the free money. A rung price reaches while money is short is skipped, so
  // the window says so before Place rather than the bell saying so later.
  const gridsNeed =
    plan && borrowing !== null && borrowing > 0
      ? otherGridsNeed + plan.totalCost / borrowing
      : null
  const overPromised = gridsNeed !== null && gridsNeed > free + 0.005

  React.useEffect(() => {
    if (!plan) {
      onPreview(null)
      return
    }
    // Every price a level sits at, then the two named rungs, the range's
    // winning edge and the two ways out. UPPER PRICE and LOWER PRICE sit on
    // the first and last rung's own prices: rung 1 is the level nearest the
    // market and the deepest rung's price IS the range's far edge. Those two
    // are drawn once, as the named lines. Levels are ordered lowest price
    // first either way. Each level carries its dollars, so the grid can be
    // read before it is placed the way a placed one is read.
    const nearIndex = direction === "long" ? plan.levels.length - 1 : 0
    const farIndex = direction === "long" ? 0 : plan.levels.length - 1
    const count = plan.levels.length
    const lines: GridPreviewLine[] = plan.levels
      .map((level, index) => ({ level, index }))
      .filter(({ index }) => index !== nearIndex && index !== farIndex)
      .map(({ level, index }) => ({
        px: level.buyPx,
        kind: "level" as const,
        usd: level.dollars,
        rung: gridRungNumber(index, count, direction),
      }))
    const near = plan.levels[nearIndex]
    const far = plan.levels[farIndex]
    // Both named lines drag, whatever the anchor. On a click-hung range the
    // worked-out edge's drop is turned back into the one depth that puts it
    // there — see `onMoveLine`.
    if (top !== null && bottom !== null && near && far) {
      lines.push({
        px: direction === "long" ? near.buyPx : top,
        kind: "upper",
        grip: !busy,
        usd: (direction === "long" ? near : far).dollars,
        rung: gridRungNumber(
          direction === "long" ? nearIndex : farIndex,
          count,
          direction
        ),
      })
      lines.push({
        px: direction === "long" ? bottom : near.buyPx,
        kind: "lower",
        grip: !busy,
        usd: (direction === "long" ? far : near).dollars,
        rung: gridRungNumber(
          direction === "long" ? farIndex : nearIndex,
          count,
          direction
        ),
      })
      lines.push({
        px: winEdge(direction, { topPx: top, bottomPx: bottom }),
        kind: "edge",
      })
    }
    // Both ways out sit one gap past the range and follow it. Dragging one
    // gives it its own distance — see `onMoveLine`.
    if (takeProfitPx !== null)
      lines.push({ px: takeProfitPx, kind: "takeProfit", grip: !busy })
    if (stopPx !== null && !lineChoice.enabled) {
      lines.push({
        px: stopPx,
        kind: "stopLoss",
        grip: !busy,
        label:
          stopResultUsd === null
            ? undefined
            : `SL ${formatSignedUsd(stopResultUsd)}`,
      })
    }
    if (liquidationPx !== null) {
      lines.push({
        px: liquidationPx,
        kind: "liquidation",
        label:
          liquidationUsd === null
            ? "LIQUIDATION"
            : `LIQUIDATION ${formatSignedUsd(-liquidationUsd)}`,
      })
    }
    onPreview({
      direction,
      levelCount: plan.levels.length,
      lines,
      onMoveLine,
      onMoveGrid,
    })
  }, [
    lineChoice.enabled,
    plan,
    direction,
    onPreview,
    top,
    bottom,
    takeProfitPx,
    stopPx,
    stopResultUsd,
    liquidationPx,
    liquidationUsd,
    anchor,
    busy,
    onMoveLine,
    onMoveGrid,
  ])

  /**
   * Would the exchange close this short out before the stop was reached?
   *
   * The same arithmetic and the same worst case the server refuses on, so the
   * window says no before the button is pressed rather than after. A buying
   * grid cannot hit this: its worst case is bounded by zero.
   */
  const stopPastLiquidation =
    direction === "short" &&
    stopPx !== null &&
    liquidationPx !== null &&
    reachedEntry(direction, stopPx, liquidationPx)

  // A typed gap can compound to a depth past what a grid may be saved with.
  // Named here, or it would fall through to the refusal that names nothing.
  const tooFar =
    !draggedRange &&
    levelCount !== null &&
    levelCount >= 1 &&
    (depths === null || depths.below > 99 || depths.above > 999)

  // Only a stop dragged on the chart can land here: one that follows the gap
  // is held at the most a stop may sit past the range.
  const stopTooFar =
    stopOn &&
    !lineChoice.enabled &&
    stopUnderPct !== null &&
    stopUnderPct > MAX_GRID_STOP_UNDER_PCT

  // Every refusal the server would give, plus one for each box, in the order
  // the boxes sit in the window. It appears after a bad field loses focus or
  // Place is pressed. Rungs is asked before the range, because a count that
  // is not a number leaves no range to ask about.
  const refusal =
    gap === null || !(gap > 0)
      ? "Type the gap between rungs as a percent above zero."
      : badLevels
        ? `Rungs has to be a whole number between ${MIN_GRID_LEVELS} and ${MAX_GRID_LEVELS}.`
        : tooFar
          ? `${levelCount} rungs ${gapPct}% apart reach too far from the price. Use a smaller gap or fewer rungs.`
          : top === null || bottom === null || !(top > 0) || !(bottom > 0)
            ? anchor === "click"
              ? `Set how far ${direction === "long" ? "below" : "above"} your click the grid reaches, and between ${MIN_GRID_LEVELS} and ${MAX_GRID_LEVELS} rungs.`
              : "Both ends of the range need to be a percentage above zero."
            : bottom >= top
              ? "The bottom of the grid has to be below the top."
              : badPot
                ? "Share of account % has to be a number above zero and no more than 100."
                : borrowingInvalid
                  ? `Leverage must be a whole number from 1× to ${maxBorrowing}× on this market.`
                  : manualOn && badRung !== -1
                    ? `Rung ${gridRowRungNumber(badRung, rungs.length, direction)} needs a weight above zero and no more than 100.`
                    : manualOn && !rungsUsable
                      ? `A hand-set grid needs between ${MIN_GRID_LEVELS} and ${MAX_GRID_LEVELS} rungs.`
                      : badBaseUnder
                        ? baseStopRefusals(direction).under
                        : badBaseDays
                          ? baseStopRefusals(direction).days
                          : badGuard
                            ? `Liquidity guard % has to be between 0 and ${MAX_GRID_ORDER_VOL_PCT}. 0 turns it off.`
                            : stopTooFar
                              ? `The stop can sit no more than ${MAX_GRID_STOP_UNDER_PCT}% past the range. Type the gap again to bring it back.`
                              : !params
                                ? "These settings do not make a grid yet. Check each box."
                                : plan &&
                                    plan.stepPct <= takerFeeRate * GRID_STEP_FEE_MULTIPLE
                                  ? "Those rungs sit too close together to clear the trading fee. Each round trip would lose money. Use a wider gap or fewer rungs."
                                  : plan && plan.tooSmallIndex !== null
                                    ? manualOn
                                      ? `Rung ${gridRungNumber(plan.tooSmallIndex, plan.levels.length, direction)} is too small to be an order on this market. Give it a bigger share, or raise the share of the account.`
                                      : `Rung ${gridRungNumber(plan.tooSmallIndex, plan.levels.length, direction)} is too small to be an order on this market. Use fewer rungs or a bigger share.`
                                    : stopPastLiquidation
                                      ? "The exchange would close this short out before the stop was reached, so the stop would never fire. Move the stop closer to the range, use less borrowing, use a smaller share of the account, or use fewer rungs."
                                      : null

  const ready = !busy && refusal === null && plan !== null

  const submit = async () => {
    if (busy) return
    if (!ready || !params || top === null || bottom === null) {
      setShowValidation(true)
      if (refusal) showErrorToast(refusal)
      return
    }
    if (lineChoice.enabled && !lineChoice.stop) { showErrorToast("Choose a drawing alert for the stop loss."); return }
    const placed = await onPlace({
      lineStop: lineChoice.enabled ? lineChoice.stop : null,
      topPx: top,
      bottomPx: bottom,
      params,
      dollars: plan?.totalCost ?? null,
      count: plan?.levels.length ?? params.levels,
    })
    // The server remembers these on placing; the browser's copy keeps the
    // next window from opening on anything older.
    if (placed) rememberGridPrefs(params)
    if (placed) onClose()
  }

  // The deepest level: the bottom of the range on a buying grid, the top on a
  // selling one. Its money is the figure the summary shows.
  const deepest =
    plan?.levels[direction === "long" ? 0 : plan.levels.length - 1]
  const deepestUsd = deepest?.dollars ?? null
  const deepestMargin =
    deepestUsd === null || borrowing === null ? null : deepestUsd / borrowing

  // ----- The Rungs card's rows -------------------------------------------

  const setRung = (id: string, value: string) =>
    setRungs((held) =>
      held.map((one) => (one.id === id ? { ...one, value } : one))
    )
  const removeRung = (id: string) =>
    setRungs((held) => held.filter((one) => one.id !== id))
  // A new row copies the last weight and leaves every existing row alone.
  // The dollar amounts re-scale because the weights still divide one pot.
  const addRung = () =>
    setRungs((held) => {
      const last = parsed(held[held.length - 1]?.value ?? "")
      return [...held, ...rungsFrom([last !== null && last > 0 ? last : 10])]
    })
  const evenSplit = () =>
    setRungs((held) => rungsFrom(gridEvenRungPcts(held.length)))
  // Switching the card on with no usable rows starts from the even split the
  // grid was already using, so nothing about the grid changes the moment
  // somebody opens the card to look at it.
  const toggleManual = (next: boolean) => {
    if (next && !rungsUsable) {
      const count = Math.min(
        MAX_GRID_LEVELS,
        Math.max(MIN_GRID_LEVELS, parsed(levels) ?? defaultGridParams().levels)
      )
      setRungs(rungsFrom(gridEvenRungPcts(count)))
    }
    setManualOn(next)
  }

  /**
   * Turning the grid round turns the rows over, so the grid mirrors.
   *
   * A share belongs to a RUNG, and rung 1 is the first trade the grid makes:
   * the top of the range when price falls into it, the bottom when price
   * climbs into it. The rows stay sorted top-of-range first, so keeping rung
   * 1's share means the values move to the other end of the list — and the
   * grid on the chart comes out as the mirror of the one you were looking at.
   *
   * Each row keeps its own id, so only the contents of the boxes change and
   * nothing being typed into jumps to another row.
   */
  const chooseDirection = (next: GridDirection) => {
    if (next === direction) return
    setDirection(next)
    setRungs((held) => {
      // The typed text, not the parsed number, so a half-finished box comes
      // through the switch as whatever was in it.
      const flipped = [...held].reverse()
      return held.map((one, index) => ({ ...one, value: flipped[index].value }))
    })
  }

  // What the smallest and the biggest rung control. An even grid's levels are
  // all the same size, so it names one figure instead.
  const rungDollars = plan?.levels.map((one) => one.dollars) ?? []
  const smallestUsd = rungDollars.length ? Math.min(...rungDollars) : null
  const largestUsd = rungDollars.length ? Math.max(...rungDollars) : null
  // What the weakest Pair Out pair would make on the grid as it is drawn.
  // Below zero the shape cannot work: the deep buys are too close in size to
  // the early ones to pay for them, and the window says so before the grid is
  // placed rather than after the first pair has lost money. Null means the
  // shape makes no pairs at all, which every two-level grid does, because the
  // only other buy is worth exactly the price it would be rescued at.
  const pairOutWorstUsd =
    pairOut && plan ? gridPairOutWorstUsd(plan.levels, direction) : null
  return (
    <FloatingOrderWindow
      label={`Grid on ${market.symbol}`}
      wide={wide}
      openedAt={state}
      width={ORDER_WINDOW_WIDTH}
      height={ORDER_WINDOW_HEIGHT}
      minimumHeight={MIN_ORDER_WINDOW_HEIGHT}
      title="Grid"
      // Red the moment the grid is a short, so the window and its button
      // agree with the chart about which way the money points.
      titleClassName={direction === "short" ? LOST_MONEY : undefined}
      // Open while the rungs on the chart are dragged into place: nothing
      // outside closes it, and its own × does. The header carries the free
      // cash — Tyler asked for it back — but not the wallet name.
      free={free}
      persistent
      onClose={onClose}
    >
      <ScrollArea className="h-full" viewportClassName="[&>div]:block!">
        <div className="grid gap-4 p-3">
          <OptionCard
            id="grid-range"
            title="Range"
            hint={
              direction === "long"
                ? "Where the grid works. Each buy sells one step above itself."
                : "Where the grid works. Each short buys back one step below itself."
            }
            summary={
              draggedRange
                ? `${formatPrice(draggedRange.bottomPx)} to ${formatPrice(draggedRange.topPx)}`
                : depths === null
                  ? "-"
                  : anchor === "click"
                    ? direction === "long"
                      ? `−${pctText(depths.below)}%`
                      : `+${pctText(depths.above)}%`
                    : bothSidesText(depths)
            }
          >
            {/* Which way round the grid runs. The first thing the card asks,
                because every label under it changes with the answer.

                Two boxes side by side rather than one, because "Long" and
                "Short" are the words for the two things and neither reads as
                the absence of the other. Exactly one is always ticked:
                clicking the one already on does nothing, so the grid can never
                be left with no direction at all. */}
            <div className="flex items-center gap-6">
              {GRID_DIRECTIONS.map((one) => (
                <div key={one} className="flex items-center gap-2">
                  <Checkbox
                    id={`grid-direction-${one}`}
                    checked={direction === one}
                    disabled={busy}
                    onCheckedChange={touched(() => chooseDirection(one))}
                  />
                  <FieldLabel
                    htmlFor={`grid-direction-${one}`}
                    hint={GRID_DIRECTION_HINTS[one]}
                  >
                    {GRID_DIRECTION_PICKER_LABELS[one]}
                  </FieldLabel>
                </div>
              ))}
            </div>
            <div className="grid gap-2">
              <FieldLabel
                htmlFor="grid-anchor"
                hint={GRID_ANCHOR_HINTS[direction][anchor]}
              >
                Where the range sits
              </FieldLabel>
              <Select
                value={anchor}
                disabled={busy}
                onValueChange={touched((next: string) => {
                  // A new anchor speaks for the range again.
                  setDraggedRange(null)
                  setAnchor(next as GridAnchor)
                })}
              >
                <SelectTrigger
                  id="grid-anchor"
                  className="w-full bg-background"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GRID_ANCHORS.map((one) => (
                    <SelectItem key={one} value={one}>
                      {GRID_ANCHOR_LABELS[direction][one]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {/* One box for the range's size: how far apart the rungs sit.
                The depth is rungs times gap and is said on the line under it,
                so there is no second box to argue with this one. */}
            <div className="grid gap-2">
              <FieldLabel
                htmlFor="grid-gap"
                hint="How far apart the rungs sit. At 10%, every rung is 10% above the one below it: $100, $110, $121."
              >
                Gap between rungs %
              </FieldLabel>
              <Input
                id="grid-gap"
                inputMode="decimal"
                value={gapText}
                disabled={busy}
                aria-invalid={showValidation && (gap === null || !(gap > 0))}
                onChange={(event) =>
                  touched(typeRange(setGapPct))(event.target.value)
                }
                onBlur={() => setShowValidation(true)}
                className="bg-background"
              />
            </div>
            {/* A dragged range no longer hangs off the click or today's price,
                so how far it reaches from either would be wrong. Its two
                prices are said instead. */}
            {draggedRange ? null : (
              <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {anchor === "click"
                    ? direction === "long"
                      ? "Reaches below your click"
                      : "Reaches above your click"
                    : "Around the price"}
                </span>
                <span className="whitespace-nowrap tabular-nums">
                  {depths === null
                    ? "-"
                    : anchor === "click"
                      ? `${pctText(direction === "long" ? depths.below : depths.above)}%`
                      : bothSidesText(depths)}
                </span>
              </div>
            )}
            {draggedRange ? (
              <p className="text-xs text-muted-foreground">
                The range is where you dragged it:{" "}
                {formatPrice(draggedRange.bottomPx)} to{" "}
                {formatPrice(draggedRange.topPx)}. Typing a gap takes it back.
              </p>
            ) : null}
            {/* The Rungs card counts the levels once it is on, so the box that
                counts them here would be a second answer to one question.
                Hidden entirely — the Rungs card's own header already says how
                many rungs there are. */}
            {manualOn ? null : (
              <div className="grid gap-2">
                <FieldLabel
                  htmlFor="grid-levels"
                  hint={`How many ${entryWord(direction)}s the range is split into. ${MAX_GRID_LEVELS} is the most.`}
                >
                  Rungs
                </FieldLabel>
                <Input
                  id="grid-levels"
                  inputMode="numeric"
                  value={levels}
                  disabled={busy}
                  aria-invalid={showValidation && badLevels}
                  onChange={(event) => touched(setLevels)(event.target.value)}
                  onBlur={() => setShowValidation(true)}
                  className="bg-background"
                />
              </div>
            )}
            <div className="grid gap-2">
              <FieldLabel
                htmlFor="grid-pot"
                hint={
                  manualOn
                    ? "The share of the account the whole grid may spend. The Rungs card divides this money between the rungs."
                    : "The share of the account the whole grid may spend. Every rung gets the same amount."
                }
              >
                Share of account %
              </FieldLabel>
              <Input
                id="grid-pot"
                inputMode="decimal"
                value={potPct}
                disabled={busy}
                aria-invalid={showValidation && badPot}
                onChange={(event) => touched(setPotPct)(event.target.value)}
                onBlur={() => setShowValidation(true)}
                className="bg-background"
              />
            </div>
            <LeverageSlider
              id="grid-leverage"
              value={borrowing ?? 1}
              max={maxBorrowing}
              disabled={busy || fixedLeverage !== null}
              hint={
                fixedLeverage === null
                  ? "Dollars of coin per dollar behind the grid. 1 is cash; higher risks the exchange closing the position."
                  : positionLeverage !== null
                    ? "Fixed by the position already held on this coin. One position has one leverage."
                    : "Fixed by the DCA ladder on this coin. One position has one leverage."
              }
              onChange={(next) => touched(setChosenLeverage)(String(next))}
            />
            {/* What each level puts up and what the whole grid costs.

                A hand-set grid's levels are deliberately different sizes, so
                one figure for "each" would be a figure that is true of no
                level. It names the two ends instead, and every row in the
                Rungs card says its own.

                On its own white surface — Tyler's ask — so the money reads
                as the card's answer rather than more prose. bg-background is
                the same surface the inputs above it sit on. */}
            <div className="grid gap-1 rounded-lg border bg-background p-3 text-xs text-muted-foreground">
              {manualOn ? (
                <>
                  <div className="flex items-baseline justify-between gap-2">
                    <span>Smallest {entryWord(direction)} controls</span>
                    <span className="tabular-nums">
                      {smallestUsd === null ? "-" : formatUsd(smallestUsd)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span>Biggest {entryWord(direction)} controls</span>
                    <span className="tabular-nums">
                      {largestUsd === null ? "-" : formatUsd(largestUsd)}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-baseline justify-between gap-2">
                    <span>Each {entryWord(direction)} controls</span>
                    <span className="tabular-nums">
                      {deepestUsd === null ? "-" : formatUsd(deepestUsd)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span>Margin per {entryWord(direction)}</span>
                    <span className="tabular-nums">
                      {deepestMargin === null ? "-" : formatUsd(deepestMargin)}
                    </span>
                  </div>
                </>
              )}
              <div className="flex items-baseline justify-between gap-2">
                <span>Whole grid controls</span>
                <span className="tabular-nums">
                  {plan === null ? "-" : formatUsd(plan.totalCost)}
                </span>
              </div>
            </div>
          </OptionCard>

          {/* The hand-set split. Under Range because Share of account % is
              the money it divides, and the two read as one decision. */}
          <OptionCard
            id="grid-rungs"
            title="Rungs"
            foldWhenOff={false}
            toggle={{
              checked: manualOn,
              disabled: busy,
              onChange: touched(toggleManual),
            }}
            summary={manualOn ? `${rungs.length} rungs · 100% used` : null}
            hint={`The numbers are relative weights. The grid always divides all of its money between them. Rung 1 is the first ${entryWord(direction)}.`}
          >
            {rungs.map((rung, index) => {
              // Rows read top of the range first; levels read bottom first.
              const level = plan?.levels[gridRowLevelIndex(index, rungs.length)]
              // The rows run down the range like the chart. The NUMBER on
              // each one counts outward from the market, so it runs the other
              // way on a selling grid.
              const number = gridRowRungNumber(index, rungs.length, direction)
              return (
                <div key={rung.id} className="flex items-center gap-2">
                  <span className="w-4 text-right text-xs text-muted-foreground">
                    {number}
                  </span>
                  <div className="flex w-24 items-center gap-2">
                    <Input
                      id={`grid-rung-${number}`}
                      inputMode="decimal"
                      value={rung.value}
                      disabled={busy}
                      aria-label={`Rung ${number} weight`}
                      aria-invalid={
                        showValidation && parsed(rung.value) === null
                      }
                      onChange={(event) =>
                        touched(setRung)(rung.id, event.target.value)
                      }
                      onBlur={() => setShowValidation(true)}
                      className="min-w-0 bg-background"
                    />
                  </div>
                  {/* The money, the way the DCA ladder's rows say it. The
                      price is on the chart, where prices live. */}
                  <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground tabular-nums">
                    {level ? formatUsd(level.dollars) : "-"}
                  </span>
                  <DisabledReason
                    disabled={busy || rungs.length <= MIN_GRID_LEVELS}
                    reason={
                      busy
                        ? "Waiting on the exchange."
                        : `A grid needs at least ${MIN_GRID_LEVELS} rungs.`
                    }
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7 text-muted-foreground"
                      disabled={busy || rungs.length <= MIN_GRID_LEVELS}
                      aria-label={`Remove rung ${number}`}
                      onClick={() => touched(removeRung)(rung.id)}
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
                100%{plan === null ? "" : ` · ${formatUsd(plan.totalCost)}`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <DisabledReason
                disabled={busy || rungs.length >= MAX_GRID_LEVELS}
                reason={
                  busy
                    ? "Waiting on the exchange."
                    : `A grid takes at most ${MAX_GRID_LEVELS} rungs.`
                }
              >
                <Button
                  type="button"
                  variant="outline"
                  className="justify-start"
                  disabled={busy || rungs.length >= MAX_GRID_LEVELS}
                  onClick={touched(addRung)}
                >
                  <PlusIcon className="size-4" />
                  Add rung
                </Button>
              </DisabledReason>
              <DisabledReason
                disabled={busy || rungs.length < MIN_GRID_LEVELS}
                reason={
                  busy
                    ? "Waiting on the exchange."
                    : `A grid needs at least ${MIN_GRID_LEVELS} rungs.`
                }
              >
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy || rungs.length < MIN_GRID_LEVELS}
                  onClick={touched(evenSplit)}
                >
                  Even split
                </Button>
              </DisabledReason>
            </div>
          </OptionCard>

          <OptionCard
            id="grid-sl-on"
            title="Stop loss"
            foldWhenOff={false}
            /**
             * The box the card was always named for. Off, the grid is placed
             * with no stop at all: it runs until End grid is reached or
             * somebody ends it by hand — Tyler, 22 Sep 2026.
             *
             * Switching it off drops the drawing-alert stop with it. A line
             * alert IS a stop, so leaving one behind an unticked Stop loss box
             * would place a stop the window says is not there.
             */
            toggle={{
              checked: stopOn,
              disabled: busy,
              onChange: touched((next: boolean) => {
                setStopOn(next)
                if (!next) setLineChoice({ enabled: false, stop: null })
              }),
            }}
            summary={
              !stopOn
                ? "Off"
                : lineChoice.enabled
                  ? "Line alert"
                  : stopUnderPct === null
                    ? "-"
                    : `${direction === "long" ? "−" : "+"}${pctText(stopUnderPct)}%`
            }
            hint={
              direction === "long"
                ? "A stop one gap below the range. Price cutting through it sells everything held and ends the grid."
                : "A stop one gap above the range. Price cutting through it buys the whole short back and ends the grid."
            }
          >
            <>
              <GridLineStopField marketKey={market.key} drawings={drawings} paused={lineAlertsPaused} busy={busy}
                paired={pairedWithLadder} value={lineChoice} onChange={setLineChoice} />
              {/* No percent of its own: the stop sits one gap under the
                  bottom rung, the same gap the rungs keep — Tyler, 3 Sep
                  2026. The lines under say where that lands and what it would
                  cost. A line alert replaces this stop, so neither is true
                  while one is chosen. */}
              {lineChoice.enabled ? null : (
                <>
                  <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                    <span>Sits past the range by</span>
                    <span className="tabular-nums">
                      {stopUnderPct === null
                        ? "-"
                        : `${direction === "long" ? "−" : "+"}${pctText(stopUnderPct)}%`}
                    </span>
                  </div>
                  {stopResultUsd === null ? null : (
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {`If every rung fills and the stop fires: ${formatSignedUsd(stopResultUsd)}, before fees.`}
                    </p>
                  )}
                </>
              )}
              <div className="flex items-center gap-2">
                <DisabledReason
                  disabled={busy || !tpOn}
                  reason={
                    busy
                      ? "Trade is saving another change."
                      : "Needs End grid, which is off in Advanced settings."
                  }
                >
                  <Checkbox
                    id="grid-reverse-on"
                    checked={reverses}
                    disabled={busy || !tpOn}
                    onCheckedChange={touched(
                      (next: boolean | "indeterminate") =>
                        setReverseOn(next === true)
                    )}
                  />
                </DisabledReason>
                <FieldLabel
                  htmlFor="grid-reverse-on"
                  hint="When the stop fires, a grid running the other way is placed over the same range, with its stop on the End grid line. The new grid starts with this off. Needs End grid on."
                >
                  Reverse on stop loss
                </FieldLabel>
              </div>
              {lineChoice.enabled ? null : (
                <BaseStopFields
                  on={baseOn}
                  underPct={baseUnderPct}
                  reclaimDays={baseReclaimDays}
                  disabled={busy}
                  showErrors={showValidation}
                  direction={direction}
                  onOn={touched(setBaseOn)}
                  onUnderPct={touched(setBaseUnderPct)}
                  onReclaimDays={touched(setBaseReclaimDays)}
                  onBlur={() => setShowValidation(true)}
                />
              )}
            </>
          </OptionCard>

          <OptionCard
            id="grid-advanced"
            title="Advanced settings"
            defaultOpen={false}
            footer={
              plan?.volumeCapped ? (
                <p className="text-xs text-muted-foreground">
                  The liquidity guard is shrinking some buys. The amounts above
                  show it.
                </p>
              ) : null
            }
          >
            {/* End grid: on or off, one gap past the range. It lived on a card
                of its own with a percent of its own; Tyler moved it here and
                tied it to the gap on 3 Sep 2026. */}
            <div className="flex items-center gap-2">
              <Checkbox
                id="grid-tp-on"
                checked={tpOn}
                disabled={busy}
                onCheckedChange={touched(
                  (next: boolean | "indeterminate") => {
                    setTpOn(next === true)
                    // Reverse on stop loss needs this line. It comes off with
                    // it, and switching the line back on never ticks it again:
                    // flipping the grid round is always a fresh choice.
                    setReverseOn(false)
                  }
                )}
              />
              <FieldLabel
                htmlFor="grid-tp-on"
                hint={
                  direction === "long"
                    ? "A fixed line one gap above the range, or above today's price if that is higher. Reaching it closes the grid. Off, the grid runs until you stop it or the stop fires."
                    : "A fixed line one gap below the range, or below today's price if that is lower. Reaching it closes the grid. Off, the grid runs until you stop it or the stop fires."
                }
              >
                End grid
              </FieldLabel>
            </div>
            {tpOn ? (
              <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {endFromPrice
                    ? "Ends past today's price by"
                    : "Ends past the range by"}
                </span>
                <span className="tabular-nums">
                  {takeProfitPct === null
                    ? "-"
                    : `${direction === "long" ? "+" : "−"}${pctText(takeProfitPct)}%`}
                </span>
              </div>
            ) : null}
            <div className="flex items-center gap-2">
              <Checkbox
                id="grid-follow"
                checked={follow}
                disabled={busy}
                onCheckedChange={touched((next: boolean | "indeterminate") =>
                  setFollow(next === true)
                )}
              />
              <FieldLabel
                htmlFor="grid-follow"
                hint={
                  direction === "long"
                    ? "Price past the top slides the range up behind it. End grid stays fixed."
                    : "Careful: walks the grid towards its loss, adding one higher short per pass. Sold rungs keep their buy-backs."
                }
              >
                Follow price up
              </FieldLabel>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="grid-follow-down"
                checked={followDown}
                disabled={busy}
                onCheckedChange={touched((next: boolean | "indeterminate") =>
                  setFollowDown(next === true)
                )}
              />
              <FieldLabel
                htmlFor="grid-follow-down"
                hint={
                  direction === "long"
                    ? "Careful: walks the grid towards its loss, adding one lower buy per pass. Filled rungs keep their sells."
                    : "Price past the bottom slides the range down behind it. End grid stays fixed."
                }
              >
                Follow price down
              </FieldLabel>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="grid-pair-out"
                checked={pairOut}
                disabled={busy}
                onCheckedChange={touched((next: boolean | "indeterminate") =>
                  setPairOut(next === true)
                )}
              />
              <FieldLabel htmlFor="grid-pair-out" hint={GRID_PAIR_OUT_HINT}>
                Pair out old buys
              </FieldLabel>
            </div>
            {pairOut && plan ? (
              <p className="text-xs text-muted-foreground">
                {pairOutWorstUsd === null
                  ? "This shape makes no pairs, so the switch would do nothing. Use more rungs."
                  : pairOutWorstUsd > 0
                    ? `Worst pair as drawn: makes ${formatUsd(pairOutWorstUsd)}.`
                    : `Worst pair as drawn: loses ${formatUsd(Math.abs(pairOutWorstUsd))}. Put more of the money on the far rungs in the Rungs card, or leave this off.`}
              </p>
            ) : null}
            <div className="grid gap-2">
              <FieldLabel
                htmlFor="grid-vol-pct"
                hint="Caps each buy at this share of the coin's daily volume. 0 turns it off."
              >
                Liquidity guard %
              </FieldLabel>
              <Input
                id="grid-vol-pct"
                inputMode="decimal"
                value={maxOrderVolPct}
                disabled={busy}
                aria-invalid={showValidation && badGuard}
                onChange={(event) =>
                  touched(setMaxOrderVolPct)(event.target.value)
                }
                onBlur={() => setShowValidation(true)}
                className="bg-background"
              />
            </div>
          </OptionCard>
        </div>
      </ScrollArea>

      {/* Below the scroll, not in it: however many levels the grid has, the
            refusal and the button that explains it stay on screen. */}
      <div className="border-t p-3">
        {pairedWithLadder ? (
          <PairedOrderNotice
            line="The exchange can close this and the ladder."
            tip="This coin already has a ladder, so placing this grid pairs the two. The grid's stop must sit above the ladder's first buy. On the exchange they share one position, with one pot of margin, one leverage and one liquidation price. If the ladder falls far enough, the exchange can close the grid's coins with it."
          />
        ) : null}
        {overPromised && gridsNeed !== null ? (
          <p className={cn("pb-3 text-xs", WARNING)}>
            {`Your grids on this wallet would need ${formatUsd(gridsNeed)} to buy every waiting rung, this one included, and it has ${formatUsd(Math.max(free, 0))} free. A rung price reaches while money is short is skipped until money frees up.`}
          </p>
        ) : null}
        <OrderRefusal id="grid-refusal" className="pb-3">
          {showValidation ? refusal : null}
        </OrderRefusal>
        <Button
          type="button"
          onClick={() => void submit()}
          aria-describedby={
            showValidation && refusal ? "grid-refusal" : undefined
          }
          disabled={busy}
          // Green places buys, red places shorts — the button agrees with the
          // window's own label about which way the money points.
          className={cn(
            "w-full",
            direction === "long" ? BUY_BUTTON : SELL_BUTTON
          )}
        >
          {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
          {`Place${plan ? ` ${plan.levels.length}` : ""} ${entryWord(direction)}${
            plan && plan.levels.length === 1 ? "" : "s"
          }`}
        </Button>
      </div>
    </FloatingOrderWindow>
  )
}
