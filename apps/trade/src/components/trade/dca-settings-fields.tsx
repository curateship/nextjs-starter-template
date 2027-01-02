import { PlusIcon, Trash2Icon } from "lucide-react"

import { LeverageSlider } from "@/components/trade/leverage-slider"
import { BaseStopFields } from "@/components/trade/base-stop-fields"
import {
  rungFields,
  type DcaSettingsFormState,
  type DcaSettingsInspection,
} from "@/components/trade/dca-settings-form"
import { OptionCard } from "@/components/trade/option-card"
import { parseOrderNumber } from "@/components/trade/order-window-form"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DisabledReason } from "@/components/ui/disabled-reason"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { CandleInterval } from "@/lib/protocols/contracts"
import {
  DCA_ANCHOR_HINTS,
  DCA_ANCHOR_LABELS,
  DCA_ANCHORS,
  DCA_TP_MODE_HINTS,
  DCA_TP_MODE_LABELS,
  DCA_TP_MODES,
  LIMIT_EXIT_MODES,
  MAX_DCA_RUNGS,
  type DcaAnchor,
  type DcaTpMode,
} from "@/lib/trade/dca"
import { formatUsd } from "@/lib/trade/format"

function PercentField({
  id,
  value,
  disabled,
  invalid,
  onChange,
  onBlur,
}: {
  id: string
  value: string
  disabled: boolean
  invalid: boolean
  onChange: (value: string) => void
  onBlur: () => void
}) {
  return (
    <div className="flex items-center gap-2">
      <Input
        id={id}
        inputMode="decimal"
        value={value}
        disabled={disabled}
        aria-invalid={invalid}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        className="min-w-0 flex-1 bg-background"
      />
      <span className="shrink-0 text-xs text-muted-foreground">%</span>
    </div>
  )
}

export function DcaSettingsFields({
  idPrefix,
  form,
  full,
  interval,
  busy,
  showValidation,
  inspection,
  maxLeverage,
  suggestedSlPct,
  plannedRungs = [],
  volumeCapped = false,
  marketBuyFirstOption = false,
  showAccountMoney = false,
  takeProfitFixed = false,
  stopLossFixed = false,
  onChange,
  onBlur,
}: {
  idPrefix: string
  form: DcaSettingsFormState
  full: boolean
  interval: CandleInterval
  busy: boolean
  showValidation: boolean
  inspection: DcaSettingsInspection
  /** The highest whole leverage this market allows. */
  maxLeverage: number
  suggestedSlPct: number
  plannedRungs?: readonly { dollars: number }[]
  volumeCapped?: boolean
  /** Placement-only choice. A saved ladder has either bought or is already waiting. */
  marketBuyFirstOption?: boolean
  /** Placement-only: say under the Total what the account itself puts up. */
  showAccountMoney?: boolean
  takeProfitFixed?: boolean
  stopLossFixed?: boolean
  onChange: (next: DcaSettingsFormState) => void
  onBlur: () => void
}) {
  const id = (name: string) => `${idPrefix}-${name}`
  const change = <Key extends keyof DcaSettingsFormState>(
    key: Key,
    value: DcaSettingsFormState[Key]
  ) => onChange({ ...form, [key]: value })
  const setRung = (rungId: string, value: string) =>
    change(
      "rungs",
      form.rungs.map((rung) => (rung.id === rungId ? { ...rung, value } : rung))
    )
  const removeRung = (rungId: string) =>
    change(
      "rungs",
      form.rungs.filter((rung) => rung.id !== rungId)
    )
  const addRung = () => {
    const last = parseOrderNumber(form.rungs.at(-1)?.value ?? "")
    const next = last !== null && last > 0 ? Math.min(99, last + 3) : 5
    change("rungs", [...form.rungs, ...rungFields([next])])
  }

  // The rungs are the coin bought, which is borrowing included.
  const totalDollars = plannedRungs.reduce((sum, rung) => sum + rung.dollars, 0)
  const leverage = Number(form.leverage)
  const accountDollars =
    showAccountMoney && leverage > 1 ? totalDollars / leverage : null

  return (
    <>
      {full ? (
        <OptionCard
          id={id("ladder")}
          title="Ladder"
          hint="Each step is measured below the buy above it, so the drops compound. Change the boxes here or drag the ladder on the chart."
        >
          {form.rungs.map((rung, index) => (
            <div key={rung.id} className="flex items-center gap-2">
              <span className="w-4 text-right text-xs text-muted-foreground">
                {index + 1}
              </span>
              <div className="flex w-24 items-center gap-2">
                <Input
                  id={id(`rung-${index + 1}`)}
                  inputMode="decimal"
                  value={rung.value}
                  disabled={busy}
                  aria-label={`Rung ${index + 1}, percent below the buy above`}
                  aria-invalid={
                    showValidation && inspection.invalid.rungs[index]
                  }
                  onChange={(event) => setRung(rung.id, event.target.value)}
                  onBlur={onBlur}
                  className="min-w-0 bg-background"
                />
                <span className="text-xs text-muted-foreground">%</span>
              </div>
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground tabular-nums">
                {plannedRungs[index]
                  ? formatUsd(plannedRungs[index].dollars)
                  : "-"}
              </span>
              <DisabledReason
                disabled={busy || form.rungs.length <= 1}
                reason={
                  busy
                    ? "Waiting on the exchange."
                    : "A ladder needs at least 1 rung."
                }
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7 text-muted-foreground"
                  disabled={busy || form.rungs.length <= 1}
                  aria-label={`Remove rung ${index + 1}`}
                  onClick={() => removeRung(rung.id)}
                >
                  <Trash2Icon className="size-4" />
                </Button>
              </DisabledReason>
            </div>
          ))}
          {plannedRungs.length > 0 ? (
            // Lined up under the rung dollars: every rung buying spends this.
            <div data-dca-ladder-total className="flex items-center gap-2">
              <span className="w-4" />
              <span className="w-24 text-xs font-medium">Total</span>
              <span className="min-w-0 flex-1 truncate text-xs font-medium tabular-nums">
                {formatUsd(totalDollars)}
              </span>
            </div>
          ) : null}
          {plannedRungs.length > 0 && accountDollars !== null ? (
            <div
              data-dca-ladder-account
              className="flex items-center gap-2 text-xs text-muted-foreground"
            >
              <span className="w-4" />
              <span className="w-24">From account</span>
              <span className="min-w-0 flex-1 truncate tabular-nums">
                {formatUsd(accountDollars)}
              </span>
            </div>
          ) : null}
          <DisabledReason
            disabled={busy || form.rungs.length >= MAX_DCA_RUNGS}
            reason={
              busy
                ? "Waiting on the exchange."
                : `A ladder takes at most ${MAX_DCA_RUNGS} rungs.`
            }
            className="w-full"
          >
            <Button
              type="button"
              variant="outline"
              className="w-full justify-start"
              disabled={busy || form.rungs.length >= MAX_DCA_RUNGS}
              onClick={addRung}
            >
              <PlusIcon className="size-4" />
              Add rung
            </Button>
          </DisabledReason>
          {marketBuyFirstOption ? (
            <div className="flex items-center gap-2">
              <Checkbox
                id={id("market-first")}
                checked={form.marketBuyFirst}
                disabled={busy}
                onCheckedChange={(value) =>
                  change("marketBuyFirst", value === true)
                }
              />
              <FieldLabel
                htmlFor={id("market-first")}
                hint="Buy rung 1 now at today's market price for the dollars shown above. The deeper rungs stay waiting at their shown prices."
              >
                Buy rung 1 at market now
              </FieldLabel>
            </div>
          ) : null}
          {marketBuyFirstOption &&
          form.marketBuyFirst &&
          form.tpOn &&
          form.tpMode !== "average" ? (
            <div className="grid gap-2">
              <FieldLabel
                htmlFor={id("market-first-exit")}
                hint="The exit above rung 1's actual market purchase price. A $100 buy with 10% exits at $110. The entry gap and extra exit gap do not add to this exit."
              >
                Rung 1 exit %
              </FieldLabel>
              <PercentField
                id={id("market-first-exit")}
                value={form.marketFirstExitPct}
                disabled={busy}
                invalid={
                  showValidation && inspection.invalid.marketFirstExitPct
                }
                onChange={(value) => change("marketFirstExitPct", value)}
                onBlur={onBlur}
              />
            </div>
          ) : null}
        </OptionCard>
      ) : null}

      {full ? (
        <OptionCard
          id={id("position")}
          title="Position"
          hint="How much of the account this ladder may put to work, and how that money is spread across the buys."
        >
          <div className="grid gap-4">
            <div className="grid gap-2">
              <FieldLabel
                htmlFor={id("pot")}
                hint="The most of the account the whole ladder can spend, split across the buys by the size ramp."
              >
                Max position
              </FieldLabel>
              <PercentField
                id={id("pot")}
                value={form.maxPositionPct}
                disabled={busy}
                invalid={showValidation && inspection.invalid.maxPositionPct}
                onChange={(value) => change("maxPositionPct", value)}
                onBlur={onBlur}
              />
            </div>
            <div className="grid gap-2">
              <FieldLabel
                htmlFor={id("ramp")}
                hint="How much bigger each buy is than the one above it. 1 makes every buy equal, and 2 doubles each buy."
              >
                Size ramp ×
              </FieldLabel>
              <Input
                id={id("ramp")}
                inputMode="decimal"
                value={form.sizeMultiplier}
                disabled={busy}
                aria-invalid={
                  showValidation && inspection.invalid.sizeMultiplier
                }
                onChange={(event) =>
                  change("sizeMultiplier", event.target.value)
                }
                onBlur={onBlur}
                className="bg-background"
              />
            </div>
            <LeverageSlider
              id={id("leverage")}
              value={Number(form.leverage) || 1}
              max={maxLeverage}
              disabled={busy}
              hint="How many dollars of coin each dollar of the account buys. 1 uses no borrowing. A higher choice lets the exchange close the position sooner if it falls."
              onChange={(next) => change("leverage", String(next))}
            />
          </div>
        </OptionCard>
      ) : null}

      <OptionCard
        id={id("tp-on")}
        title="Exit"
        hint={DCA_TP_MODE_HINTS[form.tpMode]}
        foldWhenOff={false}
        toggle={{
          checked: form.tpOn,
          disabled: busy,
          onChange: (value) => change("tpOn", value),
        }}
      >
        {takeProfitFixed ? (
          <p className="text-xs text-muted-foreground">
            The exit was moved by hand and sits where it was put. Saving puts it
            back under a rule.
          </p>
        ) : null}
        {form.tpOn ? (
          <div className="grid gap-4">
            <div className="grid gap-2">
              <FieldLabel htmlFor={id("tp-mode")}>Exit</FieldLabel>
              <Select
                value={form.tpMode}
                disabled={busy}
                onValueChange={(value) => change("tpMode", value as DcaTpMode)}
              >
                <SelectTrigger id={id("tp-mode")} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent data-order-frame-control>
                  {DCA_TP_MODES.map((mode) => (
                    <SelectItem key={mode} value={mode}>
                      {DCA_TP_MODE_LABELS[mode]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {form.tpMode === "average" ? (
              <div className="grid gap-2">
                <FieldLabel
                  htmlFor={id("tp-pct")}
                  hint="How far above the average buy the ladder exits."
                >
                  Exit %
                </FieldLabel>
                <PercentField
                  id={id("tp-pct")}
                  value={form.tpPct}
                  disabled={busy}
                  invalid={showValidation && inspection.invalid.takeProfit}
                  onChange={(value) => change("tpPct", value)}
                  onBlur={onBlur}
                />
              </div>
            ) : form.tpMode === "exitLadder" ? (
              <div className="grid gap-2">
                <FieldLabel
                  htmlFor={id("exit-gap")}
                  hint="Extra room above the mirrored exit prices. Dragging an exit line changes the same number."
                >
                  Extra gap
                </FieldLabel>
                <PercentField
                  id={id("exit-gap")}
                  value={form.exitGapPct}
                  disabled={busy}
                  invalid={showValidation && inspection.invalid.exitGap}
                  onChange={(value) => change("exitGapPct", value)}
                  onBlur={onBlur}
                />
              </div>
            ) : null}
            {(LIMIT_EXIT_MODES as readonly string[]).includes(form.tpMode) ? (
              <div className="flex items-center gap-2">
                <Checkbox
                  id={id("tp-limit")}
                  checked={form.tpLimit}
                  disabled={busy}
                  onCheckedChange={(value) => change("tpLimit", value === true)}
                />
                <FieldLabel
                  htmlFor={id("tp-limit")}
                  hint="Off, the exchange holds a target that sells everything at the market once price touches it, which can slip on a big position. On, one limit sell for everything waits on the book at the exit price and fills there or better, at the lower fee. If price brushes the exit and turns back, part of it may be left waiting."
                >
                  Sell with a limit order
                </FieldLabel>
              </div>
            ) : null}
          </div>
        ) : null}
      </OptionCard>

      <OptionCard
        id={id("sl-on")}
        title="Stop loss"
        hint="Place the stop below the average buy, below the last rung, or under a confirmed base. If the stop hits, everything sells and waiting rungs are cancelled."
        foldWhenOff={false}
        toggle={{
          checked: form.slOn,
          disabled: busy,
          onChange: (value) =>
            onChange({
              ...form,
              slOn: value,
              ...(value
                ? {
                    slPct: String(
                      form.slReference === "lastRung" ? 2 : suggestedSlPct
                    ),
                  }
                : {}),
            }),
        }}
      >
        {stopLossFixed ? (
          <p className="text-xs text-muted-foreground">
            The stop was moved by hand and sits where it was put. Saving puts it
            back under a rule.
          </p>
        ) : null}
        {form.slOn ? (
          <>
            <div className="grid gap-2">
              <FieldLabel
                htmlFor={id("sl-reference")}
                hint={
                  form.slReference === "base"
                    ? "No DCA stop is placed until a 4h base confirms below the held position. Only the hard stop remains."
                    : undefined
                }
              >
                Stop position
              </FieldLabel>
              <Select
                value={form.slReference}
                disabled={busy}
                onValueChange={(value) =>
                  onChange({
                    ...form,
                    slReference: value as "average" | "lastRung" | "base",
                    slPct: String(value === "lastRung" ? 2 : suggestedSlPct),
                  })
                }
              >
                <SelectTrigger
                  id={id("sl-reference")}
                  className="w-full bg-background"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="average">Stop under average buy</SelectItem>
                  <SelectItem value="lastRung">Stop under last rung</SelectItem>
                  <SelectItem value="base">Stop under the base</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {form.slReference !== "base" ? (
              <div className="grid gap-2">
                <FieldLabel
                  htmlFor={id("sl-pct")}
                  hint={
                    form.slReference === "lastRung"
                      ? "Distance below the deepest buy rung. Drag the red stop line on the chart to change the distance."
                      : "Distance below the average price paid for the held coins."
                  }
                >
                  Stop
                </FieldLabel>
                <PercentField
                  id={id("sl-pct")}
                  value={form.slPct}
                  disabled={busy}
                  invalid={showValidation && inspection.invalid.stopLoss}
                  onChange={(value) => change("slPct", value)}
                  onBlur={onBlur}
                />
              </div>
            ) : null}
            {form.slReference === "base" ? (
              <BaseStopFields
                on
                underPct={form.baseUnderPct}
                reclaimDays={form.baseReclaimDays}
                disabled={busy}
                showErrors={showValidation}
                onUnderPct={(value) => change("baseUnderPct", value)}
                onReclaimDays={(value) => change("baseReclaimDays", value)}
                onBlur={onBlur}
              />
            ) : null}
          </>
        ) : null}
      </OptionCard>

      {full ? (
        <OptionCard
          id={id("advanced")}
          title="Advanced settings"
          defaultOpen={false}
          footer={
            volumeCapped ? (
              <p className="text-xs text-muted-foreground">
                The liquidity limit is shrinking some buys. The rung amounts
                above include the limit.
              </p>
            ) : null
          }
        >
          <div className="grid gap-2">
            <FieldLabel
              htmlFor={id("anchor")}
              hint={DCA_ANCHOR_HINTS[form.anchor]}
            >
              Rungs measured from
            </FieldLabel>
            <Select
              value={form.anchor}
              disabled={busy}
              onValueChange={(value) => change("anchor", value as DcaAnchor)}
            >
              <SelectTrigger id={id("anchor")} className="w-full bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent data-order-frame-control>
                {DCA_ANCHORS.map((anchor) => (
                  <SelectItem key={anchor} value={anchor}>
                    {DCA_ANCHOR_LABELS[anchor]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <FieldLabel
              htmlFor={id("vol-guard")}
              hint="No single buy can exceed this share of the coin's last 24 hours of trading volume. Thin coins get smaller orders. 0 turns the limit off."
            >
              Max order, % of day's volume
            </FieldLabel>
            <PercentField
              id={id("vol-guard")}
              value={form.maxOrderVolPct}
              disabled={busy}
              invalid={showValidation && inspection.invalid.maxOrderVolPct}
              onChange={(value) => change("maxOrderVolPct", value)}
              onBlur={onBlur}
            />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id={id("two-green")}
              checked={form.twoGreen}
              disabled={busy}
              onCheckedChange={(value) => change("twoGreen", value === true)}
            />
            <FieldLabel
              htmlFor={id("two-green")}
              hint={`Nothing rests on the exchange. The ladder watches the ${interval} candles and buys once two green closes confirm the turn, so a fill can sit away from its line.`}
            >
              Only buy after 2 green {interval} candles
            </FieldLabel>
          </div>
        </OptionCard>
      ) : null}
    </>
  )
}
