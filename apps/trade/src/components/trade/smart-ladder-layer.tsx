import * as React from "react"
import {
  ArrowUpDownIcon,
  GripVerticalIcon,
  SettingsIcon,
  XIcon,
} from "lucide-react"

import type { ChartSurface } from "@/components/trade/price-chart"
import type { DcaPreview } from "@/components/trade/smart-order-dialog"
import {
  exitLadderGapPctForPrice,
  exitLadderLevels,
  exitLadderPlannedSz,
  ladderExitLevels,
  ladderShapeMovable,
  lastRungStopPx,
  lastRungStopPct,
} from "@/lib/trade/dca"
import type { SmartLadder } from "@/lib/trade/smart-plan"
import type { TradeOrder } from "@/lib/trade/paper"
import { focusRing } from "@/lib/layout/focus-ring"
import {
  formatPrice,
  formatSignedUsd,
  formatUsdRounded,
} from "@/lib/trade/format"
import type { ChartColors } from "@/lib/trade/chart-theme"
import { cn } from "@/lib/utils"
import { CHART_TIP_DELAY, WithTip } from "@/components/trade/tip"

/**
 * A placed DCA ladder, drawn over the candles — and, while the placement
 * window is open, the faint preview of the one being set up.
 *
 * The rungs are drawn from the ladder's own record rather than from the order
 * rows, because not every rung has an order: a rung under the stop is alive
 * but off the book, and a two-green rung never rests one at all. Each state
 * says what it is — waiting, watching, or faded out under the stop — and a
 * waiting rung's × calls just that rung off. Placed prices stay frozen. The
 * preview is different: before Place is pressed, a rung moves the whole shape
 * and the deepest rung also carries the handle that spreads the gaps.
 *
 * **`readOnly` drops the buttons and keeps the drawing.** The live-run
 * dashboard shows the same ladder on the same candles and has nothing to act
 * with — its job is to report, and a × there would be a way to call off a real
 * rung from a page that is supposed to be a record.
 *
 * The ladder's control tag exists only before anything buys. It sits below the
 * last visible rung as a footer for the complete ladder, rather than covering
 * a priced ladder level. The anchor may also be Exit 1, but that line belongs
 * to the exit rather than to the summary. The moment the first rung buys, the
 * controls fold into the position's own entry pill
 * ("Entry · DCA ladder: 2 waiting ⚙ ×", built by the trade-lines layer).
 */

/**
 * The same tag every line on this chart wears: an outlined pill in the line's
 * own colour, on the chart's own background.
 *
 * Matched to the position and order lines deliberately. They were solid blocks
 * of colour with white words while those were outlines, so two things that are
 * both "a price this trade cares about" looked like two different kinds of
 * object — and a solid tag that wide hides the candles behind it.
 */
const TAG_CLASS =
  "absolute right-1 top-0 flex -translate-y-1/2 items-center gap-0.5 rounded-lg border bg-card/90 px-1.5 py-0.5 text-xs font-semibold"

/** One label row of breathing room between the deepest rung and its footer. */
const LADDER_SUMMARY_GAP = 28
const LADDER_SUMMARY_EDGE_INSET = 14

function ladderSummaryY(
  rungs: readonly { px: number }[],
  yFor: (price: number) => number | null,
  chartHeight: number
): number | null {
  const shown = rungs
    .map((rung) => yFor(rung.px))
    .filter((y): y is number => y !== null)
  if (shown.length === 0) return null
  const bottomRung = Math.max(...shown)
  return Math.min(
    bottomRung + LADDER_SUMMARY_GAP,
    Math.max(LADDER_SUMMARY_EDGE_INSET, chartHeight - LADDER_SUMMARY_EDGE_INSET)
  )
}

export const SmartLadderLayer = React.memo(function SmartLadderLayer({
  surface,
  colors,
  marketKey,
  ladders,
  orders = [],
  preview,
  tool,
  readOnly = false,
  walletName,
  onCancelRung,
  onCancelLadder,
  onOpenSettings,
  onReshapeLadder,
}: {
  surface: ChartSurface
  colors: ChartColors
  marketKey: string | null
  /** Every live ladder, whichever wallet holds it; this market's are drawn. */
  ladders: readonly SmartLadder[]
  /** Resting orders supply the price the exchange is actually working. */
  orders?: readonly Pick<TradeOrder, "id" | "px">[]
  /** The placement window's rung prices as edited, or null when it is shut. */
  preview: DcaPreview | null
  /** A paint tool in hand takes the pointer; these controls step aside. */
  tool: string | null
  /** Draw the ladder, offer nothing to press. */
  readOnly?: boolean
  walletName: (walletId: string) => string
  onCancelRung?: (walletId: string, ladderId: string, rungIndex: number) => void
  onCancelLadder?: (ladder: SmartLadder) => void
  onOpenSettings?: (ladder: SmartLadder, anchor: Element) => void
  onReshapeLadder?: (
    ladder: SmartLadder,
    shape:
      | { stopPx: number }
      | { clearStop: true }
      | { anchorPx: number }
      | { deepestPx: number }
      | { exitIndex: number; exitPx: number }
  ) => Promise<boolean>
}) {
  const shown = ladders.filter((ladder) => ladder.marketKey === marketKey)

  const yFor = (price: number): number | null => {
    const y = surface.yOf(price)
    if (y === null || y < 0 || y > surface.height) return null
    return y
  }

  const layerRef = React.useRef<HTMLDivElement | null>(null)

  return (
    <div
      ref={layerRef}
      className="absolute inset-0"
      style={{ pointerEvents: "none", width: surface.width }}
    >
      {preview ? (
        <PreviewLines
          preview={preview}
          colors={colors}
          yFor={yFor}
          tool={tool}
          measureTop={() =>
            layerRef.current?.getBoundingClientRect().top ?? null
          }
          priceFrom={(clientY, top) => surface.priceAt(clientY - top)}
        />
      ) : null}

      {shown.map((ladder) => (
        <LadderLines
          key={ladder.id}
          ladder={ladder}
          orders={orders}
          colors={colors}
          yFor={yFor}
          chartHeight={surface.height}
          tool={tool}
          readOnly={readOnly}
          walletName={walletName}
          onCancelRung={onCancelRung}
          onCancelLadder={onCancelLadder}
          onOpenSettings={onOpenSettings}
          onReshapeLadder={onReshapeLadder}
          measureTop={() =>
            layerRef.current?.getBoundingClientRect().top ?? null
          }
          priceFrom={(clientY, top) => surface.priceAt(clientY - top)}
        />
      ))}
    </div>
  )
})

type PreviewDrag = {
  kind: "move" | "resize" | "exit" | "stop"
  rungIndex: number
  pointerPx: number
}

const DRAG_SLOP = 3

/** How far an arrow key moves a focused handle, the same step a grid takes. */
function keyStep(event: React.KeyboardEvent) {
  return event.key === "ArrowUp" ? -8 : event.key === "ArrowDown" ? 8 : null
}

/** A movable ladder shape, either in the placement preview or still untouched. */
function PreviewLines({
  preview,
  colors,
  yFor,
  tool,
  measureTop,
  priceFrom,
  placed = false,
  onCancelRung,
  onClearStop,
  summary,
  chartHeight,
}: {
  preview: DcaPreview
  colors: ChartColors
  yFor: (price: number) => number | null
  tool: string | null
  measureTop: () => number | null
  priceFrom: (clientY: number, top: number) => number | null
  placed?: boolean
  onCancelRung?: (rungIndex: number) => void
  /** The × on the stop line: takes the stop off and leaves the rungs alone. */
  onClearStop?: () => void
  /** The placed ladder's whole-ladder controls, drawn after its last rung. */
  summary?: React.ReactNode
  chartHeight?: number
}) {
  const [dragging, setDragging] = React.useState<PreviewDrag | null>(null)
  const activeDragCleanup = React.useRef<() => void>(() => undefined)

  React.useEffect(() => () => activeDragCleanup.current(), [])

  const shownRungs = React.useMemo(() => {
    if (!dragging) return preview.rungs
    if (dragging.kind === "exit" || dragging.kind === "stop")
      return preview.rungs
    if (dragging.kind === "move") {
      const grabbed = preview.rungs[dragging.rungIndex]
      if (!grabbed || !(grabbed.px > 0) || !(dragging.pointerPx > 0)) {
        return preview.rungs
      }
      const scale = dragging.pointerPx / grabbed.px
      return preview.rungs.map((rung) => ({ ...rung, px: rung.px * scale }))
    }

    const deepest = preview.rungs.at(-1)
    if (
      !deepest ||
      !(preview.anchorPx > deepest.px) ||
      !(preview.anchorPx > dragging.pointerPx) ||
      !(dragging.pointerPx > 0)
    ) {
      return preview.rungs
    }
    const scale =
      Math.log(dragging.pointerPx / preview.anchorPx) /
      Math.log(deepest.px / preview.anchorPx)
    if (!Number.isFinite(scale) || !(scale > 0)) return preview.rungs
    return preview.rungs.map((rung) => ({
      ...rung,
      px: preview.anchorPx * (rung.px / preview.anchorPx) ** scale,
    }))
  }, [dragging, preview])

  const shownAnchorPx = React.useMemo(() => {
    if (!dragging || dragging.kind !== "move") return preview.anchorPx
    const grabbed = preview.rungs[dragging.rungIndex]
    if (!grabbed || !(grabbed.px > 0) || !(dragging.pointerPx > 0)) {
      return preview.anchorPx
    }
    return preview.anchorPx * (dragging.pointerPx / grabbed.px)
  }, [dragging, preview])

  const shownExitLevels = React.useMemo(() => {
    const previewGap = preview.exitGapPct ?? null
    if (previewGap === null) return []
    let exitGapPct = previewGap
    if (dragging?.kind === "exit") {
      const moved = exitLadderGapPctForPrice(
        { anchorPx: shownAnchorPx, rungs: shownRungs },
        dragging.rungIndex,
        dragging.pointerPx
      )
      if (moved !== null) exitGapPct = moved
    }
    return exitLadderLevels({
      anchorPx: shownAnchorPx,
      rungs: shownRungs,
      takeProfit: { mode: "exitLadder", exitGapPct },
    })
  }, [dragging, preview.exitGapPct, shownAnchorPx, shownRungs])

  /**
   * Sends one finished move, by mouse or by key. A price the ladder cannot take
   * is dropped here. A good one stays on screen until the save answers, and
   * nothing else can be sent while it waits.
   */
  const drop = (
    kind: PreviewDrag["kind"],
    rungIndex: number,
    px: number | null
  ) => {
    if (px === null || !(px > 0)) {
      setDragging(null)
      return
    }
    setDragging({ kind, rungIndex, pointerPx: px })
    let result: void | Promise<boolean>
    if (kind === "stop") {
      if (
        !preview.onMoveStop ||
        lastRungStopPct(preview.rungs, px) === null
      ) {
        setDragging(null)
        return
      }
      result = preview.onMoveStop(px)
    } else if (kind === "exit") {
      if (
        !preview.onMoveExit ||
        exitLadderGapPctForPrice(
          { anchorPx: preview.anchorPx, rungs: preview.rungs },
          rungIndex,
          px
        ) === null
      ) {
        setDragging(null)
        return
      }
      result = preview.onMoveExit(rungIndex, px)
    } else if (kind === "resize") {
      if (!(px < preview.anchorPx)) {
        setDragging(null)
        return
      }
      result = preview.onResize(px)
    } else {
      const grabbed = preview.rungs[rungIndex]
      if (!grabbed || !(grabbed.px > 0)) {
        setDragging(null)
        return
      }
      const anchorPx = preview.anchorPx * (px / grabbed.px)
      result = preview.onMove(anchorPx)
    }
    void Promise.resolve(result).finally(() => {
      setDragging(null)
    })
  }

  const startDrag =
    (kind: PreviewDrag["kind"], rungIndex: number) =>
    (event: React.PointerEvent) => {
      if (event.button !== 0) return
      event.preventDefault()
      event.stopPropagation()
      if (dragging) return
      const top = measureTop()
      if (top === null) return

      activeDragCleanup.current()
      let frame = 0
      const fromY = event.clientY
      const pointerStartPx = priceFrom(fromY, top)
      const grabbedPx = kind === "move" ? preview.rungs[rungIndex]?.px : null
      const readPx = (clientY: number) => {
        const px = priceFrom(clientY, top)
        return kind === "move" &&
          px !== null &&
          pointerStartPx !== null &&
          grabbedPx != null
          ? grabbedPx + px - pointerStartPx
          : px
      }
      let lastY = event.clientY
      const update = () => {
        frame = 0
        const px = readPx(lastY)
        if (px !== null && px > 0) {
          setDragging({ kind, rungIndex, pointerPx: px })
        }
      }
      const onMove = (move: PointerEvent) => {
        lastY = move.clientY
        if (!frame) frame = requestAnimationFrame(update)
      }
      const cleanup = () => {
        window.removeEventListener("pointermove", onMove)
        window.removeEventListener("pointerup", onUp)
        window.removeEventListener("pointercancel", onCancel)
        if (frame) cancelAnimationFrame(frame)
        frame = 0
        activeDragCleanup.current = () => undefined
      }
      const onCancel = () => {
        cleanup()
        setDragging(null)
      }
      const onUp = (up: PointerEvent) => {
        cleanup()
        if (Math.abs(up.clientY - fromY) < DRAG_SLOP) {
          setDragging(null)
          return
        }
        drop(kind, rungIndex, readPx(up.clientY))
      }

      window.addEventListener("pointermove", onMove)
      window.addEventListener("pointerup", onUp)
      window.addEventListener("pointercancel", onCancel)
      activeDragCleanup.current = cleanup
    }

  const controls = tool ? "none" : "auto"
  const stopPx =
    dragging?.kind === "stop" &&
    lastRungStopPct(shownRungs, dragging.pointerPx) !== null
      ? dragging.pointerPx
      : lastRungStopPx(shownRungs, preview.stopPct ?? 0)
  const stopPnl =
    stopPx === null
      ? 0
      : shownRungs.reduce(
          (total, rung) =>
            total + (stopPx - rung.px) * (rung.dollars / rung.px),
          0
        )
  const stopY = stopPx === null ? null : yFor(stopPx)
  const deepestIndex = shownRungs.length - 1

  /** A focused handle moves one small screen step with the arrow keys. */
  const moveFromKey =
    (kind: PreviewDrag["kind"], rungIndex: number) =>
    (event: React.KeyboardEvent) => {
      const step = keyStep(event)
      if (step === null || tool) return
      event.preventDefault()
      if (dragging) return
      const from =
        kind === "stop"
          ? stopPx
          : kind === "exit"
            ? shownExitLevels[rungIndex]
            : shownRungs[rungIndex]?.px
      const y = from == null ? null : yFor(from)
      const top = measureTop()
      if (y === null || top === null) return
      drop(kind, rungIndex, priceFrom(top + y + step, top))
    }

  const summaryY =
    summary && chartHeight !== undefined
      ? ladderSummaryY(
          stopPx === null ? shownRungs : [...shownRungs, { px: stopPx }],
          yFor,
          chartHeight
        )
      : null

  return (
    <>
      {shownRungs.map((rung, index) => {
        const y = yFor(rung.px)
        if (y === null) return null
        return (
          <div
            key={`preview-${index}`}
            className="absolute inset-x-0"
            style={{ top: y }}
          >
            <div
              className={cn(
                "border-t border-dashed",
                placed ? "opacity-100" : "opacity-40"
              )}
              style={{ borderColor: colors.up }}
            />
            <span
              data-chart-order-bar
              className={cn(
                TAG_CLASS,
                "tabular-nums",
                placed ? "opacity-100" : "opacity-80"
              )}
              style={{
                borderColor: colors.up,
                color: colors.up,
                pointerEvents: controls,
              }}
              data-order-frame-control
            >
              <WithTip tip="Drag to move the whole DCA ladder" delay={CHART_TIP_DELAY}>
                <button
                  type="button"
                  className={cn(
                    "flex cursor-ns-resize items-center gap-0.5 rounded",
                    focusRing
                  )}
                  aria-label={`Move the whole DCA ladder from rung ${index + 1}`}
                  onPointerDown={startDrag("move", index)}
                  onKeyDown={moveFromKey("move", index)}
                >
                  <GripVerticalIcon className="size-3" />
                  Rung {index + 1} · {formatUsdRounded(rung.dollars)}
                </button>
              </WithTip>
              {index === deepestIndex ? (
                <WithTip tip="Drag to spread the rungs apart or bring them closer" delay={CHART_TIP_DELAY}>
                  <button
                    type="button"
                    className={cn(
                      "cursor-ns-resize rounded p-0.5 hover:bg-current/15",
                      focusRing
                    )}
                    aria-label="Expand or contract the DCA ladder"
                    onPointerDown={startDrag("resize", index)}
                    onKeyDown={moveFromKey("resize", index)}
                  >
                    <ArrowUpDownIcon className="size-3" />
                  </button>
                </WithTip>
              ) : null}
              {placed && onCancelRung ? (
                <button
                  type="button"
                  className="rounded p-0.5 hover:bg-current/15 focus-visible:bg-current/15 focus-visible:outline-none"
                  aria-label={`Cancel rung ${index + 1}`}
                  onClick={() => onCancelRung(index)}
                >
                  <XIcon className="size-3" />
                </button>
              ) : null}
            </span>
          </div>
        )
      })}

      {stopY !== null ? (
        <div
          data-dca-stop
          className="absolute inset-x-0"
          style={{ top: stopY }}
        >
          <div
            className="border-t border-dashed"
            style={{ borderColor: colors.down }}
          />
          <span
            data-chart-order-bar
            className={TAG_CLASS}
            style={{
              borderColor: colors.down,
              color: colors.down,
              pointerEvents: controls,
            }}
            data-order-frame-control
          >
            <WithTip tip={`Combined loss if every rung fills, before fees. Stop at ${formatPrice(stopPx!)}. Drag to move the stop.`} delay={CHART_TIP_DELAY}>
              <button
                type="button"
                disabled={!preview.onMoveStop}
                className={cn("flex cursor-ns-resize items-center gap-0.5 rounded", focusRing)}
                aria-label="Move DCA stop loss"
                onPointerDown={startDrag("stop", deepestIndex)}
                onKeyDown={moveFromKey("stop", deepestIndex)}
              >
                <GripVerticalIcon className="size-3" />
                Stop loss · {formatSignedUsd(stopPnl)}
              </button>
            </WithTip>
            {placed && onClearStop ? (
              <WithTip tip="Take the stop off. The rungs stay where they are." delay={CHART_TIP_DELAY}>
                <button
                  type="button"
                  className={cn("rounded p-0.5 hover:bg-current/15", focusRing)}
                  aria-label="Remove the DCA ladder's stop loss"
                  onClick={onClearStop}
                >
                  <XIcon className="size-3" />
                </button>
              </WithTip>
            ) : null}
          </span>
        </div>
      ) : null}

      {preview.firstRungExit ? (
        <FirstRungExitLine
          px={shownAnchorPx}
          rungs={shownRungs}
          colors={colors}
          yFor={yFor}
          controls={controls}
          faded={!placed}
        />
      ) : null}

      {preview.averageExitPct != null ? (
        <AverageExitLine
          pct={preview.averageExitPct}
          rungs={shownRungs}
          colors={colors}
          yFor={yFor}
          controls={controls}
          faded={!placed}
        />
      ) : null}

      {shownExitLevels.map((px, index) => {
        const y = yFor(px)
        if (y === null) return null
        const sourceRungIndex = shownRungs.length - 1 - index
        const sourceRung = shownRungs[sourceRungIndex]
        const sourceSz = sourceRung ? sourceRung.dollars / sourceRung.px : 0
        const profit = sourceRung ? (px - sourceRung.px) * sourceSz : 0
        return (
          <div
            key={`preview-exit-${index}`}
            className="absolute inset-x-0 opacity-40"
            style={{ top: y }}
          >
            <div
              className="border-t border-dashed"
              style={{ borderColor: colors.down }}
            />
            <span
              data-chart-order-bar
              className={cn(TAG_CLASS, "tabular-nums opacity-80")}
              style={{
                borderColor: colors.down,
                color: colors.down,
                pointerEvents: controls,
              }}
              data-order-frame-control
            >
              <WithTip tip="Drag to move every exit and change the gap above the buys" delay={CHART_TIP_DELAY}>
                <button
                  type="button"
                  className={cn(
                    "flex cursor-ns-resize items-center gap-0.5 rounded",
                    focusRing
                  )}
                  aria-label={`Move the whole exit ladder from rung ${sourceRungIndex + 1}'s exit`}
                  onPointerDown={startDrag("exit", index)}
                  onKeyDown={moveFromKey("exit", index)}
                >
                  <GripVerticalIcon className="size-3" />
                  Exit rung {sourceRungIndex + 1} for profit at{" "}
                  {formatSignedUsd(profit)}
                </button>
              </WithTip>
            </span>
          </div>
        )
      })}

      {summaryY !== null ? (
        <div
          data-dca-ladder-summary
          className="absolute inset-x-0"
          style={{ top: summaryY }}
          onPointerDown={(event) => {
            if (
              event.target instanceof Element &&
              event.target.closest("[data-dca-ladder-move]")
            ) {
              startDrag("move", 0)(event)
            }
          }}
          onKeyDown={(event) => {
            if (
              event.target instanceof Element &&
              event.target.closest("[data-dca-ladder-move]")
            ) {
              // Rung 1 can be off the top of the chart while the summary shows.
              const onScreen = shownRungs.findIndex(
                (rung) => yFor(rung.px) !== null
              )
              moveFromKey("move", onScreen)(event)
            }
          }}
        >
          {summary}
        </div>
      ) : null}
    </>
  )
}

function LadderLines({
  ladder,
  orders,
  colors,
  yFor,
  chartHeight,
  tool,
  readOnly,
  walletName,
  onCancelRung,
  onCancelLadder,
  onOpenSettings,
  onReshapeLadder,
  measureTop,
  priceFrom,
}: {
  ladder: SmartLadder
  orders: readonly Pick<TradeOrder, "id" | "px">[]
  colors: ChartColors
  yFor: (price: number) => number | null
  chartHeight: number
  tool: string | null
  readOnly: boolean
  walletName: (walletId: string) => string
  onCancelRung?: (walletId: string, ladderId: string, rungIndex: number) => void
  onCancelLadder?: (ladder: SmartLadder) => void
  onOpenSettings?: (ladder: SmartLadder, anchor: Element) => void
  onReshapeLadder?: (
    ladder: SmartLadder,
    shape:
      | { stopPx: number }
      | { clearStop: true }
      | { anchorPx: number }
      | { deepestPx: number }
      | { exitIndex: number; exitPx: number }
  ) => Promise<boolean>
  measureTop: () => number | null
  priceFrom: (clientY: number, top: number) => number | null
}) {
  const plan = ladder.plan
  const waiting = plan.rungs.filter((rung) => rung.status === "waiting").length
  const bought = plan.rungs.some(
    (rung) => rung.status === "filled" || rung.status === "sold"
  )
  const exits = ladderExitLevels(plan)
  const orderPrices = new Map(orders.map((order) => [order.id, order.px]))
  const mirroredExits =
    plan.takeProfit?.mode === "exitLadder" ? exitLadderLevels(plan) : []
  const shapeMoves =
    !readOnly && onReshapeLadder !== undefined && ladderShapeMovable(plan)
  // While a paint tool is held, these controls must not steal its presses.
  const controls = tool || readOnly ? "none" : "auto"
  const visibleRungs = plan.rungs.filter(
    (rung) => rung.status === "waiting" || rung.status === "skipped"
  )
  const settledSummaryY = ladderSummaryY(visibleRungs, yFor, chartHeight)
  // Before anything buys there is no sell yet, so the first-rung exit is drawn
  // from the plan. Once rung 1 buys, the position's own target line takes over.
  const firstRungExit =
    plan.takeProfit?.mode === "firstRung" && !plan.marketBuyFirst && !bought
  // The same for "At the average price": until a buy sets a real average, the
  // line sits where the sell would land if every rung bought.
  const averageExitPct =
    plan.takeProfit?.mode === "average" && !bought
      ? (plan.takeProfit.pct ?? null)
      : null

  // Whole-ladder controls sit after the final rung instead of covering the
  // anchor. In exit-ladder mode the anchor is Exit 1, and the exit line already
  // owns that price. After the first buy, the position entry carries them.
  const summary = bought ? null : (
    <WithTip tip={`${walletName(ladder.walletId)}: the ladder hangs from ${formatPrice(plan.anchorPx)}.${shapeMoves ? " Drag any rung to move it, or use the deepest rung's resize handle." : " Rung prices are frozen after the ladder starts buying."}`} delay={CHART_TIP_DELAY}>
      <span
        data-chart-order-bar
        className={TAG_CLASS}
        style={{
          borderColor: colors.up,
          color: colors.up,
          pointerEvents: controls,
        }}
      >
        {shapeMoves ? (
          <WithTip tip="Drag to move the whole DCA ladder" delay={CHART_TIP_DELAY}>
            <button
              type="button"
              className={cn(
                "flex cursor-ns-resize items-center gap-0.5 rounded",
                focusRing
              )}
              aria-label="Move the whole DCA ladder from summary"
              data-dca-ladder-move
            >
              <GripVerticalIcon className="size-3" />
              DCA ladder{waiting > 0 ? ` · ${waiting} waiting` : ""}
            </button>
          </WithTip>
        ) : (
          <>DCA ladder{waiting > 0 ? ` · ${waiting} waiting` : ""}</>
        )}
        {readOnly ? null : (
          <button
            type="button"
            aria-label="Change the ladder settings"
            className="rounded p-0.5 hover:bg-current/15 focus-visible:bg-current/15 focus-visible:outline-none"
            onClick={(event) => onOpenSettings?.(ladder, event.currentTarget)}
          >
            <SettingsIcon className="size-3" />
          </button>
        )}
        {waiting > 0 && !readOnly ? (
          <button
            type="button"
            aria-label="Stop buying deeper: cancel every waiting rung"
            className="rounded p-0.5 hover:bg-current/15 focus-visible:bg-current/15 focus-visible:outline-none"
            onClick={() => onCancelLadder?.(ladder)}
          >
            <XIcon className="size-3" />
          </button>
        ) : null}
      </span>
    </WithTip>
  )

  return (
    <>
      {shapeMoves ? (
        <PreviewLines
          preview={{
            anchorPx: plan.anchorPx,
            stopPct:
              plan.stopLoss?.mode === "lastRung" ? plan.stopLoss.pct : null,
            onMoveStop: (stopPx) =>
              onReshapeLadder?.(ladder, { stopPx }) ?? false,
            rungs: plan.rungs.map((rung) => ({
              px: rung.px,
              dollars: rung.px * rung.sz,
            })),
            exitGapPct:
              plan.takeProfit?.mode === "exitLadder"
                ? (plan.takeProfit.exitGapPct ?? 0)
                : null,
            firstRungExit,
            averageExitPct,
            onMoveExit: (exitIndex, exitPx) =>
              onReshapeLadder?.(ladder, { exitIndex, exitPx }) ?? false,
            onMove: (anchorPx) =>
              onReshapeLadder?.(ladder, { anchorPx }) ?? false,
            onResize: (deepestPx) =>
              onReshapeLadder?.(ladder, { deepestPx }) ?? false,
          }}
          colors={colors}
          yFor={yFor}
          tool={tool}
          placed
          onCancelRung={(index) =>
            onCancelRung?.(ladder.walletId, ladder.id, index)
          }
          // Inside `shapeMoves`, so the ladder is editable and
          // `onReshapeLadder` is there. The only question left is whether
          // there is a stop to take off.
          onClearStop={
            plan.stopLoss === null
              ? undefined
              : () => void onReshapeLadder?.(ladder, { clearStop: true })
          }
          summary={summary}
          chartHeight={chartHeight}
          measureTop={measureTop}
          priceFrom={priceFrom}
        />
      ) : (
        plan.rungs.map((rung, index) => {
          // A skipped rung stays on the chart, faded, rather than disappearing:
          // five buys were asked for, and one quietly going away with nothing
          // said is the one thing this must never do.
          //
          // **The word is "skipped" and it is the same word everywhere.** The
          // plan, the schema and the toast that placed the ladder all say
          // skipped; this tag used to say "missed", which read as a second thing
          // that could happen to a rung.
          const skipped = rung.status === "skipped"
          if (rung.status !== "waiting" && !skipped) return null
          const y = yFor(rung.px)
          if (y === null) return null
          return (
            <div
              key={`rung-${index}`}
              className={cn(
                "absolute inset-x-0",
                (rung.dead || skipped) && "opacity-40"
              )}
              style={{ top: y }}
            >
              <div
                className="border-t border-dashed"
                style={{ borderColor: colors.up }}
              />
              <WithTip tip={skipped
                    ? "This rung never bought. Price reached it while the cash was already spent, or passed it while it sat under your stop. It will not buy now."
                    : rung.dead
                      ? "Below your stop. If the stop hits, this rung is cancelled without buying. It wakes up if the stop moves back down."
                      : plan.twoGreen
                        ? rung.touched
                          ? "Price has reached this rung. It buys at market once two green candles in a row confirm."
                          : "Watching. Nothing rests on the book until price reaches it and two green candles confirm."
                        : readOnly
                          ? "A waiting rung. Nothing rests on the book. It buys at market the moment price reaches this level."
                          : "A waiting rung. Nothing rests on the book. It buys at market the moment price reaches this level. The × calls it off."} delay={CHART_TIP_DELAY}>
                <span
                  data-chart-order-bar
                  className={TAG_CLASS}
                  style={{
                    borderColor: colors.up,
                    color: colors.up,
                    pointerEvents: controls,
                  }}
                >
                  {/* Dollars, not a coin count. "Rung 1 · 2" read as a range,
                    and 2 of a coin says nothing about what is at stake. */}
                  {skipped
                    ? `Rung ${index + 1} · skipped`
                    : `Rung ${index + 1} · ${formatUsdRounded(rung.px * rung.sz)}`}
                  {skipped || readOnly ? null : (
                    <button
                      type="button"
                      aria-label={`Cancel rung ${index + 1}`}
                      className="rounded p-0.5 hover:bg-current/15 focus-visible:bg-current/15 focus-visible:outline-none"
                      onClick={() =>
                        onCancelRung?.(ladder.walletId, ladder.id, index)
                      }
                    >
                      <XIcon className="size-3" />
                    </button>
                  )}
                </span>
              </WithTip>
            </div>
          )
        })
      )}

      {!shapeMoves && firstRungExit ? (
        <FirstRungExitLine
          px={plan.anchorPx}
          rungs={plan.rungs.map((rung) => ({
            px: rung.px,
            dollars: rung.px * rung.sz,
          }))}
          colors={colors}
          yFor={yFor}
          controls={controls}
          faded={false}
        />
      ) : null}

      {!shapeMoves && averageExitPct !== null ? (
        <AverageExitLine
          pct={averageExitPct}
          // A skipped or cancelled rung will never buy, so it never moves the
          // average.
          rungs={plan.rungs
            .filter((rung) => rung.status === "waiting")
            .map((rung) => ({ px: rung.px, dollars: rung.px * rung.sz }))}
          colors={colors}
          yFor={yFor}
          controls={controls}
          faded={false}
        />
      ) : null}

      {!shapeMoves && !bought && settledSummaryY !== null ? (
        <div
          data-dca-ladder-summary
          className="absolute inset-x-0"
          style={{ top: settledSummaryY }}
        >
          {summary}
        </div>
      ) : null}

      {plan.rungs.map((rung, index) => {
        if (!rung.sellOrderId) return null
        const exitPx = orderPrices.get(rung.sellOrderId) ?? exits[index]
        const y = yFor(exitPx)
        if (y === null) return null
        return (
          <div
            key={`sell-${index}`}
            className="absolute inset-x-0"
            style={{ top: y }}
          >
            <div
              className="border-t border-dashed"
              style={{ borderColor: colors.down }}
            />
            <WithTip tip="Rung sell, managed by the ladder, so it cannot be dragged. Change the exit rules to move it." delay={CHART_TIP_DELAY}>
              <span
                data-chart-order-bar
                className={TAG_CLASS}
                style={{
                  borderColor: colors.down,
                  color: colors.down,
                  pointerEvents: controls,
                }}
              >
                Rung {index + 1} sell · {formatUsdRounded(exitPx * rung.sz)}
              </span>
            </WithTip>
          </div>
        )
      })}

      {plan.limitExitOrder
        ? (() => {
            // "Sell with a limit order": the one sell for everything, waiting
            // on the book. The ladder owns it, so it is drawn here rather than
            // as a plain order, and it does not drag.
            const limitExit = plan.limitExitOrder
            const exitPx = orderPrices.get(limitExit.orderId) ?? limitExit.px
            const y = yFor(exitPx)
            if (y === null) return null
            return (
              <div className="absolute inset-x-0" style={{ top: y }}>
                <div
                  className="border-t border-dashed"
                  style={{ borderColor: colors.down }}
                />
                <WithTip tip="One limit sell for everything the ladder holds. The ladder manages it, so it cannot be dragged. Change the exit in the ladder's settings to move it." delay={CHART_TIP_DELAY}>
                  <span
                    data-chart-order-bar
                    className={TAG_CLASS}
                    style={{
                      borderColor: colors.down,
                      color: colors.down,
                      pointerEvents: controls,
                    }}
                  >
                    Sell all · {formatUsdRounded(exitPx * limitExit.sz)}
                  </span>
                </WithTip>
              </div>
            )
          })()
        : null}

      {!shapeMoves && (
        <ExitLadderLines
          ladder={ladder}
          levels={mirroredExits}
          colors={colors}
          yFor={yFor}
          controls={controls}
          movable={!readOnly && onReshapeLadder !== undefined && !tool}
          measureTop={measureTop}
          priceFrom={priceFrom}
          onMove={(exitIndex, exitPx) =>
            onReshapeLadder?.(ladder, { exitIndex, exitPx }) ?? false
          }
        />
      )}
    </>
  )
}

/**
 * Where "Sell everything above first rung" will sell, drawn before anything
 * has bought: one line at the price the ladder hangs off. The tooltip gives
 * the profit if rung 1 alone fills, the smallest win this exit can take.
 */
function FirstRungExitLine({
  px,
  rungs,
  ...line
}: {
  px: number
  rungs: readonly { px: number; dollars: number }[]
  colors: ChartColors
  yFor: (price: number) => number | null
  controls: "none" | "auto"
  faded: boolean
}) {
  const first = rungs[0]
  if (!first || !(first.px > 0)) return null
  const profit = (px - first.px) * (first.dollars / first.px)
  return (
    <PlannedExitLine
      {...line}
      px={px}
      kind="data-dca-first-rung-exit"
      label="Sell everything above first rung"
      title={`Everything the ladder buys sells here, at ${formatPrice(px)}, however many rungs fill. If only rung 1 buys, that sell makes ${formatSignedUsd(profit)} before fees.`}
    />
  )
}

/**
 * Where "At the average price" will sell if every rung buys, drawn before
 * anything has bought. The average is weighted by coins, so a $500 rung pulls
 * it twice as hard as a $250 one. Fewer buys leave the average higher, and the
 * real sell moves up with it.
 */
function AverageExitLine({
  pct,
  rungs,
  ...line
}: {
  pct: number
  rungs: readonly { px: number; dollars: number }[]
  colors: ChartColors
  yFor: (price: number) => number | null
  controls: "none" | "auto"
  faded: boolean
}) {
  let dollars = 0
  let coins = 0
  for (const rung of rungs) {
    if (!(rung.px > 0)) continue
    dollars += rung.dollars
    coins += rung.dollars / rung.px
  }
  if (!(coins > 0)) return null
  const averagePx = dollars / coins
  const px = averagePx * (1 + pct / 100)
  const profit = (px - averagePx) * coins
  return (
    <PlannedExitLine
      {...line}
      px={px}
      kind="data-dca-average-exit"
      label={`Sell at average +${Number(pct.toFixed(2))}%`}
      title={`If every rung buys, the average buy is ${formatPrice(averagePx)}, so everything sells here at ${formatPrice(px)} and makes ${formatSignedUsd(profit)} before fees. Fewer buys leave the average higher, and the sell moves up with it.`}
    />
  )
}

/** One dashed red sell line with its tag, for an exit that has not bought yet. */
function PlannedExitLine({
  px,
  kind,
  label,
  title,
  colors,
  yFor,
  controls,
  faded,
}: {
  px: number
  kind: "data-dca-first-rung-exit" | "data-dca-average-exit"
  label: string
  title: string
  colors: ChartColors
  yFor: (price: number) => number | null
  controls: "none" | "auto"
  faded: boolean
}) {
  const y = yFor(px)
  if (y === null) return null
  return (
    <div
      {...{ [kind]: "" }}
      className={cn("absolute inset-x-0", faded && "opacity-40")}
      style={{ top: y }}
    >
      <div
        className="border-t border-dashed"
        style={{ borderColor: colors.down }}
      />
      <WithTip tip={title} delay={CHART_TIP_DELAY}>
        <span
          data-chart-order-bar
          className={cn(TAG_CLASS, faded && "opacity-80")}
          style={{
            borderColor: colors.down,
            color: colors.down,
            pointerEvents: controls,
          }}
        >
          {label}
        </span>
      </WithTip>
    </div>
  )
}

function ExitLadderLines({
  ladder,
  levels,
  colors,
  yFor,
  controls,
  movable,
  measureTop,
  priceFrom,
  onMove,
}: {
  ladder: SmartLadder
  levels: readonly number[]
  colors: ChartColors
  yFor: (price: number) => number | null
  controls: "none" | "auto"
  movable: boolean
  measureTop: () => number | null
  priceFrom: (clientY: number, top: number) => number | null
  onMove: (exitIndex: number, exitPx: number) => boolean | Promise<boolean>
}) {
  const [movingScale, setMovingScale] = React.useState<number | null>(null)
  const activeDragCleanup = React.useRef<() => void>(() => undefined)
  React.useEffect(() => () => activeDragCleanup.current(), [])

  const shownLevels = React.useMemo(
    () =>
      movingScale === null
        ? levels
        : levels.map((level) => level * movingScale),
    [levels, movingScale]
  )

  const validPx = (exitIndex: number, px: number | null) =>
    px !== null && exitLadderGapPctForPrice(ladder.plan, exitIndex, px) !== null
      ? px
      : null

  /** Sends one finished move, by mouse or by key. */
  const drop = (exitIndex: number, px: number | null) => {
    const startingPx = levels[exitIndex]
    if (px === null || !(startingPx > 0)) {
      setMovingScale(null)
      return
    }
    setMovingScale(px / startingPx)
    void Promise.resolve(onMove(exitIndex, px)).finally(() =>
      setMovingScale(null)
    )
  }

  /** A focused exit moves one small screen step with the arrow keys. */
  const moveFromKey = (exitIndex: number) => (event: React.KeyboardEvent) => {
    const step = keyStep(event)
    if (step === null || !movable) return
    event.preventDefault()
    if (movingScale !== null) return
    const y = yFor(levels[exitIndex])
    const top = measureTop()
    if (y === null || top === null) return
    drop(exitIndex, validPx(exitIndex, priceFrom(top + y + step, top)))
  }

  const startDrag =
    (exitIndex: number) => (event: React.PointerEvent<HTMLButtonElement>) => {
      if (!movable || movingScale !== null || event.button !== 0) return
      event.preventDefault()
      event.stopPropagation()
      const top = measureTop()
      const startingPx = levels[exitIndex]
      if (top === null || !(startingPx > 0)) return

      activeDragCleanup.current()
      const fromY = event.clientY
      let frame = 0
      let lastY = event.clientY
      const readValidPx = (clientY: number) =>
        validPx(exitIndex, priceFrom(clientY, top))
      const update = () => {
        frame = 0
        const px = readValidPx(lastY)
        if (px !== null) setMovingScale(px / startingPx)
      }
      const onPointerMove = (move: PointerEvent) => {
        lastY = move.clientY
        if (!frame) frame = requestAnimationFrame(update)
      }
      const cleanup = () => {
        window.removeEventListener("pointermove", onPointerMove)
        window.removeEventListener("pointerup", onPointerUp)
        window.removeEventListener("pointercancel", onPointerCancel)
        if (frame) cancelAnimationFrame(frame)
        activeDragCleanup.current = () => undefined
      }
      const onPointerCancel = () => {
        cleanup()
        setMovingScale(null)
      }
      const onPointerUp = (up: PointerEvent) => {
        cleanup()
        if (Math.abs(up.clientY - fromY) < DRAG_SLOP) {
          setMovingScale(null)
          return
        }
        drop(exitIndex, readValidPx(up.clientY))
      }

      window.addEventListener("pointermove", onPointerMove)
      window.addEventListener("pointerup", onPointerUp)
      window.addEventListener("pointercancel", onPointerCancel)
      activeDragCleanup.current = cleanup
    }

  return shownLevels.map((px, index) => {
    const exit = ladder.plan.exitRungs[index]
    if (exit?.status === "sold") return null
    const y = yFor(px)
    if (y === null) return null
    const armed = Boolean(exit?.orderId && exit.armedSz > 0)
    const sourceRungIndex = ladder.plan.rungs.length - 1 - index
    const sourceRung = ladder.plan.rungs[sourceRungIndex]
    const sourceSz = armed
      ? (exit?.armedSz ?? 0)
      : exitLadderPlannedSz(ladder.plan, index)
    const profit = sourceRung ? (px - sourceRung.px) * sourceSz : 0
    const label = `Exit rung ${sourceRungIndex + 1} for profit at ${formatSignedUsd(profit)}`
    return (
      <div
        key={`exit-${index}`}
        className={cn("absolute inset-x-0", !armed && "opacity-40")}
        style={{ top: y }}
      >
        <div
          className={cn("border-t", !armed && "border-dashed")}
          style={{ borderColor: colors.down }}
        />
        <WithTip tip={movable
              ? "Drag to move every exit and change the gap above the buys."
              : armed
                ? "A reduce-only sell managed by the ladder."
                : "This exit becomes active once the ladder holds enough coins to cover it."} delay={CHART_TIP_DELAY}>
          <span
            data-chart-order-bar
            className={TAG_CLASS}
            style={{
              borderColor: colors.down,
              color: colors.down,
              pointerEvents: controls,
            }}
          >
            {movable ? (
              <button
                type="button"
                className={cn(
                  "flex cursor-ns-resize items-center gap-0.5 rounded",
                  focusRing
                )}
                aria-label={`Move the whole exit ladder from rung ${sourceRungIndex + 1}'s exit`}
                onPointerDown={startDrag(index)}
                onKeyDown={moveFromKey(index)}
              >
                <GripVerticalIcon className="size-3" />
                {label}
              </button>
            ) : (
              label
            )}
          </span>
        </WithTip>
      </div>
    )
  })
}
