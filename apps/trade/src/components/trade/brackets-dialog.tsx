import * as React from "react"
import { Loader2Icon, PlusIcon, Trash2Icon } from "lucide-react"

import { DropdownView } from "@/components/shared/dropdown-view"
import { OptionCard } from "@/components/trade/option-card"
import { OrderRefusal } from "@/components/trade/order-refusal"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { marketSymbol } from "@/lib/protocols/contracts"
import {
  bracketPercent,
  bracketPrice,
  bracketTyped,
} from "@/lib/trade/brackets"
import {
  formatFeeUsd,
  formatPrice,
  formatSignedUsd,
  formatSize,
  formatUsd,
} from "@/lib/trade/format"
import type { LiveFill } from "@/lib/trade/live-trades"
import { WARNING } from "@/lib/trade/money-tone"
import { projectedProfit, type TradePosition } from "@/lib/trade/paper"
import { positionFees } from "@/lib/trade/position-fees"
import { formatDateTime } from "@/lib/format/format-time"

/**
 * Where a position gets out, either way.
 *
 * A position can bank profit at three fixed prices and sizes. The stop remains
 * one whole-position price. Leaving the stop empty removes it, while removing
 * every target row clears the targets.
 */

export function BracketsView({
  position,
  fills,
  busy,
  onSave,
  onClose,
}: {
  position: TradePosition
  /** Every execution on hand — what the fee total is added up from. */
  fills: readonly LiveFill[]
  busy: boolean
  onSave: (
    position: TradePosition,
    brackets: {
      targets: Array<{ px: number; sz: number | null }>
      slPx: number | null
    }
  ) => Promise<boolean>
  onClose: () => void
}) {
  const [stopPct, setStopPct] = React.useState(() =>
    bracketPercent(position.entryPx, position.slPx)
  )
  const heldSz = Math.abs(position.szi)
  const [targets, setTargets] = React.useState(() => {
    return position.targets.map((target) => ({
      id: crypto.randomUUID(),
      price: String(target.px),
      dollars: String(Number(((target.sz ?? heldSz) * target.px).toFixed(2))),
    }))
  })
  // What it opened with, to tell whether anything here is unsaved.
  const typed = JSON.stringify([
    stopPct.trim(),
    targets.map((one) => [one.price.trim(), one.dollars.trim()]),
  ])
  const [opened] = React.useState(typed)
  const [touched, setTouched] = React.useState<ReadonlySet<string>>(new Set())
  const [attempted, setAttempted] = React.useState(false)
  const touch = (key: string) =>
    setTouched((current) => new Set(current).add(key))

  const long = position.szi > 0
  const symbol = marketSymbol(position.marketKey)
  const slPx = bracketPrice({
    entryPx: position.entryPx,
    percent: stopPct,
    long,
    winning: false,
  })
  const badStop = bracketTyped(stopPct, slPx)
  const parsedTargets = targets.map((target) => {
    const px = Number(target.price.trim())
    const dollars = Number(target.dollars.trim())
    const validPx = Number.isFinite(px) && px > 0
    const validDollars = Number.isFinite(dollars) && dollars > 0
    return {
      ...target,
      px,
      // Its own name, so the box keeps showing what was typed: "10." read
      // back as a number is "10", and a decimal point could never be typed.
      usd: dollars,
      sz: validPx && validDollars ? dollars / px : 0,
      validPx,
      validDollars,
    }
  })
  const coveredSz = parsedTargets.reduce((sum, target) => sum + target.sz, 0)
  const tooMuch = coveredSz > heldSz * (1 + 1e-6)
  const badTarget = parsedTargets.some(
    (target) => !target.validPx || !target.validDollars
  )

  const refusal = badTarget
    ? "Each exit needs a price and a dollar size above zero."
    : tooMuch
      ? `The exits add up to ${formatUsd(parsedTargets.reduce((sum, target) => sum + target.usd, 0))} at their prices, but the position holds ${formatUsd(heldSz * position.entryPx)} bought at the entry. Lower one or more exit sizes.`
      : badStop
        ? long
          ? "Stop loss % has to be above zero and under 100. 100% below the entry is a price of nothing. Leave it empty for no stop."
          : "Stop loss % has to be a number above zero. Leave it empty for no stop."
        : null

  const save = async () => {
    if (busy) return
    setAttempted(true)
    if (badTarget || badStop || tooMuch) return
    const savedTargets = parsedTargets.map((target) => ({
      px: target.px,
      sz:
        parsedTargets.length === 1 && target.sz >= heldSz * (1 - 1e-6)
          ? null
          : target.sz,
    }))
    const saved = await onSave(position, {
      targets: savedTargets,
      slPx,
    })
    if (saved) onClose()
  }

  return (
    <DropdownView
      title={`Stop and exit for ${symbol}`}
      back={false}
      dirty={typed !== opened}
      busy={busy}
      onLeave={onClose}
      onSubmit={() => void save()}
      footer={
        <>
          {/* Over the buttons rather than under the fields: the middle
              scrolls, and a refusal that scrolls away is one the button can be
              clicked without ever seeing. */}
          <OrderRefusal id="brackets-refusal" className="w-full">
            {refusal}
          </OrderRefusal>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            aria-describedby={refusal ? "brackets-refusal" : undefined}
            disabled={busy}
          >
            {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
            Save changes
          </Button>
        </>
      }
    >
      <p className="text-xs text-muted-foreground">
        {long ? "Long" : "Short"} {Math.abs(position.szi)} at{" "}
        {formatPrice(position.entryPx)}, on {position.leverage}× leverage.
      </p>

      <OptionCard
        id="position-exits"
        title="Where it gets out"
        problem={refusal !== null}
      >
            <div className="grid gap-4">
              {parsedTargets.map((target, index) => (
                <div
                  key={target.id}
                  className="grid gap-2 border-b pb-4 last:border-b-0 last:pb-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium">Exit {index + 1}</p>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Remove exit ${index + 1}`}
                      disabled={busy}
                      onClick={() =>
                        setTargets((current) =>
                          current.filter((one) => one.id !== target.id)
                        )
                      }
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-2">
                      <FieldLabel
                        htmlFor={`brackets-target-price-${target.id}`}
                        hint={`The price where exit ${index + 1} sells its slice.`}
                      >
                        Price
                      </FieldLabel>
                      <Input
                        id={`brackets-target-price-${target.id}`}
                        inputMode="decimal"
                        value={target.price}
                        disabled={busy}
                        onBlur={() => touch(`${target.id}:price`)}
                        onChange={(event) =>
                          setTargets((current) =>
                            current.map((one) =>
                              one.id === target.id
                                ? { ...one, price: event.target.value }
                                : one
                            )
                          )
                        }
                        aria-invalid={
                          !target.validPx &&
                          (attempted || touched.has(`${target.id}:price`))
                        }
                      />
                    </div>
                    <div className="grid gap-2">
                      <FieldLabel
                        htmlFor={`brackets-target-size-${target.id}`}
                        hint={`The dollar value exit ${index + 1} sells at its exit price.`}
                      >
                        Size at exit
                      </FieldLabel>
                      <Input
                        id={`brackets-target-size-${target.id}`}
                        inputMode="decimal"
                        value={target.dollars}
                        disabled={busy}
                        onBlur={() => touch(`${target.id}:dollars`)}
                        onChange={(event) =>
                          setTargets((current) =>
                            current.map((one) =>
                              one.id === target.id
                                ? { ...one, dollars: event.target.value }
                                : one
                            )
                          )
                        }
                        aria-invalid={
                          !target.validDollars &&
                          (attempted || touched.has(`${target.id}:dollars`))
                        }
                      />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {target.validPx && target.validDollars
                      ? `${formatSize(target.sz)} sold · ${formatSignedUsd(
                          projectedProfit(
                            {
                              szi: Math.sign(position.szi) * target.sz,
                              entryPx: position.entryPx,
                            },
                            target.px
                          )
                        )} banked`
                      : "Enter a valid price and dollar size."}
                  </p>
                  {target.validPx &&
                  target.validDollars &&
                  (long
                    ? target.px < position.entryPx
                    : target.px > position.entryPx) ? (
                    <p className="text-xs text-muted-foreground">
                      This exit will be at a loss.
                    </p>
                  ) : null}
                </div>
              ))}
              {targets.length < 3 ? (
                <Button
                  type="button"
                  variant="outline"
                  className="justify-self-start"
                  disabled={busy}
                  onClick={() =>
                    setTargets((current) => [
                      ...current,
                      { id: crypto.randomUUID(), price: "", dollars: "" },
                    ])
                  }
                >
                  <PlusIcon />
                  Add exit
                </Button>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Three exits is the maximum.
                </p>
              )}
              <p className="text-xs text-muted-foreground tabular-nums">
                {targets.length === 0
                  ? "No exits set."
                  : `${formatUsd(Math.min(coveredSz, heldSz) * position.entryPx)} of ${formatUsd(heldSz * position.entryPx)} covered at the entry price.`}
              </p>
            </div>

            <div className="grid gap-2">
              <FieldLabel
                htmlFor="brackets-stop"
                hint="How far the price can move against you before the position is closed to stop the loss growing. Leave it empty for no stop."
              >
                Stop loss %
              </FieldLabel>
              <Input
                id="brackets-stop"
                inputMode="decimal"
                placeholder="None"
                value={stopPct}
                disabled={busy}
                onBlur={() => touch("stop")}
                onChange={(event) => setStopPct(event.target.value)}
                aria-invalid={badStop && (attempted || touched.has("stop"))}
              />
              <p className="text-xs text-muted-foreground tabular-nums">
                {slPx
                  ? `${formatPrice(slPx)} · ${formatSignedUsd(projectedProfit(position, slPx))}`
                  : "No stop set."}
              </p>
            </div>
      </OptionCard>

      <PositionCost position={position} fills={fills} />
    </DropdownView>
  )
}

/**
 * What this position has cost so far, in one line the row has no room for.
 *
 * **Whose figure it is has to be on screen, not implied.** No exchange reports
 * "fees so far on this open position", so this is an addition of the fills the
 * app has been given, and the words say that. Where the count starts is part
 * of the answer for the same reason: a total that begins after the position
 * opened is a smaller number than the truth, and printing it plain would be
 * the made-up figure `workspace/docs/screens/reading-the-figures.md` exists to prevent.
 *
 * A practice position is different in one way only: the engine charged the
 * fees itself, so it has the whole figure and nothing to qualify.
 */
function PositionCost({
  position,
  fills,
}: {
  position: TradePosition
  fills: readonly LiveFill[]
}) {
  const fees = React.useMemo(
    () => (position.live ? positionFees(fills, position) : null),
    [fills, position]
  )
  const paid = position.live ? fees?.paid : position.feesPaid

  return (
    <OptionCard
      id="position-cost"
      title="What it has cost so far"
      summary={paid === undefined ? "-" : formatFeeUsd(paid)}
      defaultOpen={false}
    >
      <div className="grid gap-1">
        <p className="text-sm tabular-nums">
          {paid === undefined ? "-" : formatFeeUsd(paid)}{" "}
          <span className="text-xs text-muted-foreground">in fees</span>
        </p>
        <p className="text-xs text-muted-foreground">
          {!position.live
            ? "Charged by the practice engine on every fill this position has made."
            : fees === null
              ? "No fill has been reported for this position yet, so there is nothing to add up. That is not the same as no fee having been charged."
              : `Added up by this app from ${countedFills(fees.countedFills)} the exchange reported, starting ${formatDateTime(new Date(fees.countedFrom))}. It is not a total the exchange states itself.`}
        </p>
        {fees !== null && !fees.whole ? (
          <p className={`text-xs ${WARNING}`}>
            That start is after this position opened, so the real total is
            bigger. The fills on hand do not reach back any further. KuCoin
            only answers for a day at a time, and the panel holds the newest few
            thousand fills rather than an account&rsquo;s whole history.
          </p>
        ) : null}
      </div>
    </OptionCard>
  )
}

function countedFills(count: number): string {
  return count === 1 ? "1 fill" : `${count} fills`
}
