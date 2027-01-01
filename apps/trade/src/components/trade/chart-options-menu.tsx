import * as React from "react"
import { EyeIcon } from "lucide-react"

import type { ChartOptionsControl } from "@/components/trade/use-chart-options"
import {
  DropdownView,
  DropdownViews,
  DropdownViewsContent,
} from "@/components/shared/dropdown-view"
import { OptionCard } from "@/components/trade/option-card"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { PopoverTrigger } from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  DEFAULT_CHART_OPTIONS,
  type ChartOptions,
  type ChartOptionToggle,
  readChartType,
} from "@/lib/trade/chart-options"
import { TRADING_ZONES, readTradingZone } from "@/lib/trade/chart-timezone"

const CHART_OPTIONS: { key: ChartOptionToggle; label: string }[] = [
  { key: "grid", label: "Chart grid" },
  { key: "volume", label: "Volume" },
  { key: "crosshair", label: "Crosshair" },
]
const ACTIVITY_OPTIONS: { key: ChartOptionToggle; label: string }[] = [
  { key: "orderArrows", label: "Order arrows" },
  { key: "drawings", label: "Your drawings" },
]

function ToggleRow({
  id,
  label,
  checked,
  onChange,
}: {
  id: string
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label
      htmlFor={id}
      className="-mx-2 flex h-7 cursor-pointer items-center gap-2 rounded-md px-2 text-sm hover:bg-muted/60"
    >
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
      {label}
    </label>
  )
}

function ToggleRows({
  options,
  values,
  onChange,
}: {
  options: { key: ChartOptionToggle; label: string }[]
  values: ChartOptions
  onChange: (key: ChartOptionToggle, checked: boolean) => void
}) {
  return (
    <div className="grid">
      {options.map(({ key, label }) => (
        <ToggleRow
          key={key}
          id={`chart-option-${key}`}
          label={label}
          checked={values[key]}
          onChange={(checked) => onChange(key, checked)}
        />
      ))}
    </div>
  )
}

export function ChartOptionsMenu({
  control,
  trendLines,
}: {
  control: ChartOptionsControl
  /**
   * The Trend lines indicator's own switch, the same one the Indicators menu
   * has. It is not a view option, so Reset to defaults leaves it alone.
   */
  trendLines?: { on: boolean; onToggle: (on: boolean) => void }
}) {
  const [open, setOpen] = React.useState(false)
  const [trades, setTrades] = React.useState(
    control.options.orderArrowTrades?.toString() ?? ""
  )

  function openMenu(next: boolean) {
    if (next) setTrades(control.options.orderArrowTrades?.toString() ?? "")
    setOpen(next)
  }

  const tradesInvalid =
    trades !== "" &&
    (!Number.isSafeInteger(Number(trades)) || Number(trades) <= 0)

  // Every change lands as it is made — a dropdown has no Save button, and the
  // chart behind it shows the result at once. The trades count only lands
  // while it is a usable number; a half-typed value changes nothing.
  function setToggle(key: ChartOptionToggle, checked: boolean) {
    control.replace({ ...control.options, [key]: checked })
  }

  function setTradesValue(value: string) {
    setTrades(value)
    const amount = value === "" ? null : Number(value)
    if (amount === null || (Number.isSafeInteger(amount) && amount > 0)) {
      control.replace({ ...control.options, orderArrowTrades: amount })
    }
  }

  function reset() {
    setTrades(DEFAULT_CHART_OPTIONS.orderArrowTrades?.toString() ?? "")
    control.replace(DEFAULT_CHART_OPTIONS)
  }

  return (
    <DropdownViews open={open} onOpenChange={openMenu}>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <Button
                type="button"
                // No background and no border, like every button in the chart header.
                variant="ghost"
                size="icon"
                aria-label="View options"
                className="rounded-lg"
              >
                <EyeIcon className="size-4" />
              </Button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent>View options</TooltipContent>
        </Tooltip>
      <DropdownViewsContent align="end" aria-label="View options">
        <DropdownView
          title="View options"
          back={false}
          onLeave={() => setOpen(false)}
          footer={
            <Button type="button" variant="ghost" size="sm" onClick={reset}>
              Reset to defaults
            </Button>
          }
        >
          <OptionCard id="chart-option-card-chart" title="Chart">
            <div className="grid gap-2">
              <FieldLabel htmlFor="chart-option-type">Chart type</FieldLabel>
              <Select
                value={control.options.chartType}
                onValueChange={(chartType) =>
                  control.replace({
                    ...control.options,
                    chartType: readChartType(chartType),
                  })
                }
              >
                <SelectTrigger id="chart-option-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="candles">Candles</SelectItem>
                  <SelectItem value="line">Line</SelectItem>
                  <SelectItem value="heikin-ashi">Heikin-Ashi</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid">
              <ToggleRows
                options={CHART_OPTIONS}
                values={control.options}
                onChange={setToggle}
              />
              {trendLines ? (
                <ToggleRow
                  id="chart-option-trend-lines"
                  label="Trend lines and their alerts"
                  checked={trendLines.on}
                  onChange={trendLines.onToggle}
                />
              ) : null}
            </div>
          </OptionCard>
          <OptionCard
            id="chart-option-card-activity"
            title="Your activity"
            defaultOpen={false}
            problem={control.options.orderArrows && tradesInvalid}
          >
            <ToggleRows
              options={ACTIVITY_OPTIONS}
              values={control.options}
              onChange={setToggle}
            />
            {control.options.orderArrows ? (
              <div className="grid gap-2">
                <FieldLabel
                  htmlFor="chart-option-order-arrow-trades"
                  hint="Enter how many of the newest finished trades should keep their arrows. Leave this empty to show every finished trade."
                >
                  Previous trades
                </FieldLabel>
                <Input
                  id="chart-option-order-arrow-trades"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  placeholder="All"
                  value={trades}
                  aria-invalid={tradesInvalid}
                  onChange={(event) => setTradesValue(event.target.value)}
                />
              </div>
            ) : null}
          </OptionCard>
          <OptionCard
            id="chart-option-card-timezone"
            title="Timezone"
            hint="Every time on the chart uses this clock, including the axis and session starts."
            defaultOpen={false}
          >
            <Select
              value={control.options.zone}
              onValueChange={(zone) =>
                control.replace({
                  ...control.options,
                  zone: readTradingZone(zone),
                })
              }
            >
              <SelectTrigger
                id="chart-option-zone"
                aria-label="Timezone"
                className="w-full"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TRADING_ZONES.map((zone) => (
                  <SelectItem key={zone.id} value={zone.id}>
                    {zone.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </OptionCard>
        </DropdownView>
      </DropdownViewsContent>
    </DropdownViews>
  )
}
