import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { DropdownView } from "@/components/trade/dropdown-view"
import { onSingleClick } from "@/components/trade/on-single-click"
import { OptionCard } from "@/components/trade/option-card"
import { OrderRefusal } from "@/components/trade/order-refusal"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { CloseHow, PartCloseSize } from "@/lib/api/trade/smart-orders"
import { marketSymbol } from "@/lib/protocols/contracts"
import { formatPrice, formatSize, formatUsd } from "@/lib/trade/format"
import { showErrorToast } from "@/lib/toast/error-toast"
import type { TradePosition } from "@/lib/trade/paper"

/**
 * How much of a position to sell, how it sells, and what happens to the rest.
 *
 * **Selling some of a winner is the most ordinary thing anybody does with
 * one**, and until this window the only button sold all of it — so the choice
 * was all out or all in. The box starts on all of it, because that is what the
 * button did before and nobody should have to fill anything in to get the old
 * behaviour.
 *
 * **Market or limit is the person's choice for any amount** (Tyler, 24 Sep
 * 2026). Market pays the spread to be out right now. Limit is a reduce-only
 * post-only order that follows the price until it fills, so it never pays the
 * spread. Until the choice is touched it follows the amount: all of it starts
 * on market and a part starts on limit, which is what the window did before
 * it offered the choice. The window says which one the press will do.
 */

/** Everything except all of it at market, which is the ordinary close. */
export type PartCloseAsk = { size: PartCloseSize; how: CloseHow }

/** The shares a press fills the box with. 100 is all of it. */
const QUICK_SHARES = [25, 50, 100] as const

export function ClosePositionView({
  position,
  mark,
  walletName,
  busy,
  onCloseAll,
  onClosePart,
  onDismiss,
}: {
  position: TradePosition
  /** Today's price, for turning dollars into coins on screen. */
  mark: number
  walletName: string
  busy: boolean
  onCloseAll: (position: TradePosition) => void
  onClosePart: (position: TradePosition, ask: PartCloseAsk) => void
  onDismiss: () => void
}) {
  const symbol = marketSymbol(position.marketKey)
  const heldCoin = Math.abs(position.szi)
  const heldUsd = heldCoin * mark
  const long = position.szi > 0

  const [unit, setUnit] = React.useState<"usd" | "coins">("usd")
  // Starts on all of it: that is what this button did before it could do
  // anything else, and the old behaviour is never something to fill in. Keep
  // that choice separate from the displayed figure. The mark keeps moving
  // while this window is open, and a stored dollar value would become more
  // than the holding as soon as the price fell.
  const [allPreset, setAllPreset] = React.useState(true)
  // Null until the person picks one, so the default can follow the amount.
  const [chosenHow, setChosenHow] = React.useState<CloseHow | null>(null)
  const [amount, setAmount] = React.useState(() => String(round(heldUsd, 2)))
  const [typedByHand, setTypedByHand] = React.useState(false)
  const [showValidation, setShowValidation] = React.useState(false)

  const shownAmount = allPreset
    ? String(round(unit === "usd" ? heldUsd : heldCoin, unit === "usd" ? 2 : 8))
    : amount
  const typed = Number(shownAmount.trim())
  const ok = shownAmount.trim() !== "" && Number.isFinite(typed) && typed > 0
  const askedCoin = !ok ? 0 : unit === "usd" ? typed / mark : typed
  /**
   * How close to the whole position still counts as the whole position.
   *
   * **The box's own rounding is bigger than you would think.** All of a $99.29
   * position is 35.699133 coins, and the box shows that as "99.29" because it
   * holds cents. Read back, "99.29" is 35.699 coins — a hair short — so
   * pressing the button offered to sell 99.998% of the position and leave a
   * fraction of a cent behind. Anything within the box's own last digit is
   * therefore all of it.
   */
  const grain = unit === "usd" ? 0.005 / mark : 5e-9
  const slack = Math.max(grain, heldCoin * 1e-6)
  const tooBig = !allPreset && askedCoin > heldCoin + slack
  // Never "all of it" when it is more than all of it: the title and the button
  // would then offer to close the whole position while the line underneath
  // said the amount was refused.
  const all = allPreset || (!tooBig && askedCoin >= heldCoin - slack)
  const leftCoin = all ? 0 : heldCoin - askedCoin
  const how: CloseHow = chosenHow ?? (all ? "market" : "limit")

  const refusal = !ok
    ? `How much to sell has to be a number above zero. All of it is ${unit === "usd" ? formatUsd(heldUsd) : `${formatSize(heldCoin)} ${symbol}`}.`
    : tooBig
      ? `This position only holds ${formatSize(heldCoin)} ${symbol}, worth ${formatUsd(heldUsd)}. Sell that much or less.`
      : null

  const setShare = (share: number) => {
    setTypedByHand(false)
    setAllPreset(share === 100)
    if (share === 100) return
    const coins = (heldCoin * share) / 100
    setAmount(
      String(
        round(unit === "usd" ? coins * mark : coins, unit === "usd" ? 2 : 8)
      )
    )
  }

  const confirm = () => {
    if (refusal) {
      setShowValidation(true)
      showErrorToast(refusal)
      return
    }
    if (all && how === "market") onCloseAll(position)
    else {
      onClosePart(position, {
        size: all ? { unit: "all" } : { unit, amount: typed },
        how,
      })
    }
    onDismiss()
  }

  return (
    <DropdownView
      title={`Close ${all ? "the" : "part of the"} ${symbol} position in ${walletName}?`}
      back={false}
      // Only an amount typed by hand. A share or an order type is one click
      // to pick again.
      dirty={typedByHand}
      busy={busy}
      onLeave={onDismiss}
      footer={
        <>
          {/* Over the buttons: the middle scrolls, and a refusal that scrolls
              away is one the button can be clicked without ever seeing. */}
          <OrderRefusal id="close-refusal" className="w-full">
            {showValidation ? refusal : null}
          </OrderRefusal>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={onDismiss}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            aria-describedby={
              showValidation && refusal ? "close-refusal" : undefined
            }
            disabled={busy}
            // A double-click on the X that opened this must not answer it.
            onClick={onSingleClick(confirm)}
          >
            {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
            {/* No figure on the button while the box is refused: "Sell 0"
                reads as an amount somebody chose, and nothing was chosen. */}
            {refusal
              ? "Sell"
              : all
                ? "Close all of it"
                : `Sell ${unit === "usd" ? formatUsd(typed) : `${formatSize(askedCoin)} ${symbol}`}`}
          </Button>
        </>
      }
    >
      <p className="text-xs text-muted-foreground">
        {long ? "Long" : "Short"} {formatSize(heldCoin)} {symbol}, worth{" "}
        {formatUsd(heldUsd)} at {formatPrice(mark)}.
      </p>

      <OptionCard
        id="position-close"
        title="How much comes off"
        problem={showValidation && refusal !== null}
      >
            <div className="grid gap-2">
              <FieldLabel
                htmlFor="close-amount"
                hint="How much of the position to sell."
              >
                Sell
              </FieldLabel>
              <div className="flex gap-2">
                <Input
                  id="close-amount"
                  inputMode="decimal"
                  className="flex-1"
                  value={shownAmount}
                  disabled={busy}
                  onChange={(event) => {
                    setShowValidation(false)
                    setAllPreset(false)
                    setTypedByHand(true)
                    setAmount(event.target.value)
                  }}
                  onBlur={() => setShowValidation(true)}
                  aria-invalid={showValidation && refusal !== null}
                  aria-describedby={
                    showValidation && refusal ? "close-refusal" : undefined
                  }
                />
                <Select
                  value={unit}
                  disabled={busy}
                  onValueChange={(next) => {
                    const chosen = next as "usd" | "coins"
                    // The same amount, said in the other unit, so switching
                    // never quietly changes what would be sold.
                    if (ok && !allPreset) {
                      setAmount(
                        String(
                          chosen === "usd"
                            ? round(askedCoin * mark, 2)
                            : round(askedCoin, 8)
                        )
                      )
                    }
                    setUnit(chosen)
                  }}
                >
                  <SelectTrigger className="w-32 shrink-0">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="usd">USD</SelectItem>
                    <SelectItem value="coins">{symbol}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {/* Shares rather than a third unit: "half of it" is the thought,
                  and the box then shows what half comes to in the unit already
                  chosen, so there is one number on screen and not two. */}
              <div className="flex gap-2">
                {QUICK_SHARES.map((share) => (
                  <Button
                    key={share}
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setShare(share)}
                  >
                    {share === 100 ? "All of it" : `${share}%`}
                  </Button>
                ))}
              </div>
            </div>

            <div className="grid gap-2">
              <FieldLabel
                htmlFor="close-how"
                hint="Market sells now and pays the spread. Limit waits just off the price and follows it until it fills, so it never pays the spread."
              >
                Order type
              </FieldLabel>
              <Select
                value={how}
                disabled={busy}
                onValueChange={(next) => setChosenHow(next as CloseHow)}
              >
                <SelectTrigger id="close-how" className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="market">Market</SelectItem>
                  <SelectItem value="limit">Limit</SelectItem>
                </SelectContent>
              </Select>
            </div>
      </OptionCard>

      {/* Out of the card, so folding it never hides what the button does. */}
      <p className="text-xs text-muted-foreground">{outcome()}</p>
    </DropdownView>
  )

  /** What the press does, in dollars, before it is pressed. */
  function outcome(): string {
    if (refusal) return "Fix the amount above and this will say what happens."
    const chase =
      "It is sold with a limit that follows the price and never pays the spread, so it fills when the market comes to it rather than straight away. It does not give up, because being half out is worse than any price the rest would have got."
    if (all) {
      return how === "market"
        ? `All ${formatSize(heldCoin)} ${symbol} is sold at whatever the market costs right now, and everything it has made or lost is banked. This cannot be undone.`
        : `All ${formatSize(heldCoin)} ${symbol}, about ${formatUsd(heldUsd)} at ${formatPrice(mark)}. The stop stays on until it has sold. ${chase}`
    }
    const soldUsd = askedCoin * mark
    const leftUsd = leftCoin * mark
    const rest =
      position.slPx !== null
        ? `${formatUsd(leftUsd)} keeps running with its stop at ${formatPrice(position.slPx)}.`
        : `${formatUsd(leftUsd)} keeps running, with no stop under it.`
    const sale =
      how === "market"
        ? "It is sold at whatever the market costs right now."
        : chase
    return `${formatUsd(soldUsd)} of the ${formatUsd(heldUsd)} position, about ${formatSize(askedCoin)} ${symbol} at ${formatPrice(mark)}. ${rest} ${sale}`
  }
}

/** Trims the arithmetic residue off a figure before it goes in a box. */
function round(value: number, places: number): number {
  return Number(value.toFixed(places))
}
