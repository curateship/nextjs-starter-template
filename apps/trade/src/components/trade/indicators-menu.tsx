import * as React from "react"
import { ChartNoAxesCombinedIcon, SettingsIcon } from "lucide-react"

import { IndicatorSettingsCards } from "@/components/trade/indicator-fields"
import { TrendLineFolders } from "@/components/trade/trend-line-folders"
import type { ChartIndicators } from "@/components/trade/use-indicators"
import { useTrendLineFolders } from "@/components/trade/use-trend-line-folders"
import { useVwapCandles } from "@/components/trade/use-vwap-candles"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { ColorSwatch } from "@/components/ui/color-swatch"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Switch } from "@/components/ui/switch"
import type { MarketKey } from "@/lib/protocols/contracts"
import { MADE_MONEY_DOT } from "@/lib/trade/money-tone"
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
import type { TrendLineChart } from "@/lib/api/trade/trend-lines"
import type {
  IndicatorContext,
  IndicatorModule,
  IndicatorParams,
} from "@/lib/trade/indicators/contract"
import {
  defaultIndicatorSettings,
  defaultParamsOf,
  INDICATOR_LIST,
  indicatorsOn,
} from "@/lib/trade/indicators/registry"
import { TREND_LINES, trendLinesOffNote } from "@/lib/trade/indicators/trend-lines"
import {
  VWAP,
  VWAP_SETUPS,
  readVwapSettings,
  vwapChartLines,
  vwapNotes,
} from "@/lib/trade/indicators/vwap"

function IndicatorMark({
  module,
  params,
}: {
  module: IndicatorModule
  params: IndicatorParams
}) {
  const colors = module.fields.flatMap((field) => {
    if (field.kind !== "color") return []
    const value = params[field.key]
    return [typeof value === "string" ? value : field.fallback]
  })
  if (colors.length > 0) {
    return (
      <span aria-hidden="true" className="flex items-center gap-1">
        {colors.slice(0, 3).map((color, index) => (
          <span
            key={`${color}-${index}`}
            className="size-3 rounded-full"
            style={{ backgroundColor: color }}
          />
        ))}
      </span>
    )
  }
  if (module.kind === "orb") {
    return (
      <span
        aria-hidden="true"
        className="h-4 w-8 rounded-sm border-2 border-teal-600 bg-teal-500/10"
      />
    )
  }
  return (
    <span aria-hidden="true" className="flex w-8 flex-col gap-1">
      <span className={`h-0.5 rounded-full ${MADE_MONEY_DOT}`} />
      <span className="h-0.5 rounded-full bg-rose-600" />
    </span>
  )
}

/**
 * The on/off switches in this menu, a tenth smaller than the shared one.
 *
 * The shared switch is 44 by 24, built for a settings page where it is the
 * biggest thing on its row. Here it sits in a 32px strip beside a 12px label
 * and a colour chip, and at full size it was the loudest thing in a menu that
 * is mostly words. 40 by 22 is the same switch, a tenth down, and it is the
 * only place in the app that is not the shared size.
 *
 * The thumb has to come with it, so it is reached through its slot: 18 across,
 * 2px of gap all round, and 20px of travel so the gap on the right when it is
 * on matches the gap on the left when it is off.
 */
const EMA_ROWS = [
  { show: "show20", period: "period20", color: "color20" },
  { show: "show50", period: "period50", color: "color50" },
  { show: "show200", period: "period200", color: "color200" },
] as const

/** A whole number of candles from 1 to 1,000, or null for anything else. */
function readEmaPeriod(text: string): number | null {
  if (text.trim() === "") return null
  const next = Number(text)
  return Number.isInteger(next) && next >= 1 && next <= 1_000 ? next : null
}

/**
 * One EMA line's period. The box holds whatever is typed, so "9" can be
 * deleted before "21" goes in. Only a whole number from 1 to 1,000 reaches
 * the line, and leaving the box with anything else puts the saved one back.
 */
export function EmaPeriodInput({
  value,
  disabled,
  onCommit,
}: {
  value: number
  disabled: boolean
  onCommit: (period: number) => void
}) {
  // Null while the box is not being typed in, so it shows the saved period.
  const [typed, setTyped] = React.useState<string | null>(null)
  return (
    <Input
      aria-label={`EMA ${value} candle period`}
      aria-invalid={
        (typed !== null && readEmaPeriod(typed) === null) || undefined
      }
      type="number"
      inputMode="numeric"
      min={1}
      max={1_000}
      value={typed ?? value}
      disabled={disabled}
      onChange={(event) => {
        setTyped(event.target.value)
        const next = readEmaPeriod(event.target.value)
        if (next !== null) onCommit(next)
      }}
      onBlur={() => setTyped(null)}
    />
  )
}

function EmaSettingsCards({
  draft,
  onSet,
}: {
  draft: IndicatorParams
  onSet: (key: string, value: number | boolean | string) => void
}) {
  const period = (key: string) => Number(draft[key])
  const pairLabels = {
    "fast-medium": `${period("period20")} × ${period("period50")}`,
    "fast-slow": `${period("period20")} × ${period("period200")}`,
    "medium-slow": `${period("period50")} × ${period("period200")}`,
  }

  return (
    <>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Lines</CardTitle>
          <p className="text-sm text-muted-foreground">
            Each line can be hidden, re-timed and recoloured on its own.
          </p>
        </CardHeader>
        <CardContent className="grid gap-4">
          {EMA_ROWS.map((row) => {
            const shown = draft[row.show] === true
            const color = String(draft[row.color])
            const value = period(row.period)
            return (
              <div
                key={row.show}
                className="grid grid-cols-[6rem_3.5rem_5rem] items-center gap-2 sm:grid-cols-[10rem_5rem_8rem]"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Checkbox
                    id={`ema-${row.show}`}
                    checked={shown}
                    onCheckedChange={(checked) =>
                      onSet(row.show, checked === true)
                    }
                  />
                  <label
                    htmlFor={`ema-${row.show}`}
                    className="flex min-w-0 items-center gap-1.5 text-xs sm:gap-2 sm:text-sm"
                  >
                    <span
                      aria-hidden="true"
                      className="h-1 w-4 shrink-0 rounded-full sm:w-6"
                      style={{ backgroundColor: shown ? color : undefined }}
                    />
                    <span className="truncate">EMA {value}</span>
                  </label>
                </div>
                <EmaPeriodInput
                  value={value}
                  disabled={!shown}
                  onCommit={(next) => onSet(row.period, next)}
                />
                <div className="flex min-w-0 items-center gap-1 sm:gap-2">
                  <ColorSwatch
                    aria-label={`EMA ${value} color`}
                    value={color}
                    disabled={!shown}
                    className="w-8 sm:w-12"
                    onChange={(event) => onSet(row.color, event.target.value)}
                  />
                  <span className="truncate text-xs text-muted-foreground sm:text-sm">
                    {color.replace("#", "").toUpperCase()}
                  </span>
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Signals</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="ema-cross-signals" className="text-sm">
              Cross signals
            </label>
            <Switch
              id="ema-cross-signals"
              checked={draft.showSignals === true}
              onCheckedChange={(checked) => onSet("showSignals", checked)}
            />
          </div>
          <div className="flex items-center justify-between gap-4">
            <label
              htmlFor="ema-signal-pair"
              className="text-sm text-muted-foreground"
            >
              Arrow when these cross
            </label>
            <Select
              value={String(draft.signalPair)}
              onValueChange={(value) => onSet("signalPair", value)}
              disabled={draft.showSignals !== true}
            >
              <SelectTrigger id="ema-signal-pair">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(pairLabels).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>
    </>
  )
}

type IndicatorDialogProps = {
  module: IndicatorModule
  indicators: ChartIndicators
  context: IndicatorContext
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * Trend lines' settings. The folders that send alerts and the reasons a chart
 * has no lines come from the server, so they are loaded as the window opens.
 */
function TrendLinesDialog({
  chart,
  ...props
}: IndicatorDialogProps & { chart: TrendLineChart }) {
  const folders = useTrendLineFolders(chart)
  return (
    <IndicatorDialog
      {...props}
      notesOf={(params) => {
        const off = trendLinesOffNote(params, chart.interval)
        return off ? [off, ...folders.notes] : folders.notes
      }}
      after={{ Alerts: <TrendLineFolders {...folders} /> }}
      onSave={folders.save}
      onReset={() => folders.pick([])}
    />
  )
}

/** The buttons that fill the whole window in at once. */
function VwapSetups({
  onPick,
}: {
  onPick: (params: IndicatorParams) => void
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Setups</CardTitle>
        <p className="text-sm text-muted-foreground">
          Fills in the settings below. Nothing changes on the chart until you
          save.
        </p>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {VWAP_SETUPS.map((setup) => (
          <Tooltip key={setup.id}>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                onClick={() => onPick(setup.params)}
              >
                {setup.label}
              </Button>
            </TooltipTrigger>
            <TooltipContent className="max-w-64">{setup.hint}</TooltipContent>
          </Tooltip>
        ))}
      </CardContent>
    </Card>
  )
}

/** VWAP's settings, with the reason a line that is on isn't on this chart. */
function VwapDialog({
  marketKey,
  ...props
}: IndicatorDialogProps & { marketKey: MarketKey | null }) {
  const { interval } = props.context
  const load = useVwapCandles(marketKey, interval, null)
  const { on, params: saved } = props.indicators.settings[VWAP]
  const asked = on
    ? vwapChartLines(readVwapSettings(saved), interval)
    : []
  // With nothing asked for, nothing is loading.
  const loaded = marketKey && asked.length > 0 ? load : null
  return (
    <IndicatorDialog
      {...props}
      notesOf={(params) =>
        vwapNotes(params, interval, loaded, asked)
      }
      before={(fill) => <VwapSetups onPick={fill} />}
    />
  )
}

function IndicatorDialog({
  module,
  indicators,
  context,
  open,
  onOpenChange,
  notesOf,
  before,
  after,
  onSave,
  onReset,
}: IndicatorDialogProps & {
  /** Sentences about these settings, said above the cards. */
  notesOf?: (params: IndicatorParams) => string[]
  /** A card above the others, which can fill the settings in. */
  before?: (fill: (params: IndicatorParams) => void) => React.ReactNode
  after?: Record<string, React.ReactNode>
  /** Saves and resets what the settings themselves can't hold. */
  onSave?: () => void
  onReset?: () => void
}) {
  const saved = indicators.settings[module.kind].params
  const [draft, setDraft] = React.useState<IndicatorParams>(saved)

  function save() {
    for (const [key, value] of Object.entries(draft)) {
      if (saved[key] !== value) indicators.setParam(module.kind, key, value)
    }
    onSave?.()
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent variant="admin" className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{module.label}</DialogTitle>
          <DialogDescription>{module.description}</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            save()
          }}
        >
          <DialogBody>
            {notesOf?.(draft).map((note) => (
              <p key={note} className="text-sm text-muted-foreground">
                {note}
              </p>
            ))}
            {before?.((params) =>
              setDraft((current) => ({ ...current, ...params }))
            )}
            {module.kind === "ema" ? (
              <EmaSettingsCards
                draft={draft}
                onSet={(key, value) =>
                  setDraft((current) => ({ ...current, [key]: value }))
                }
              />
            ) : (
              <IndicatorSettingsCards
                module={module}
                params={draft}
                context={context}
                idPrefix={`indicator-dialog-${module.kind}`}
                after={after}
                onSet={(key, value) =>
                  setDraft((current) => ({ ...current, [key]: value }))
                }
              />
            )}
          </DialogBody>
          <DialogFooter>
            {module.fields.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                className="mr-auto"
                onClick={() => {
                  setDraft(defaultParamsOf(module.kind))
                  onReset?.()
                }}
              >
                Reset to defaults
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit">Save changes</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function IndicatorsMenu({
  indicators,
  context,
  marketKey = null,
}: {
  indicators: ChartIndicators
  context: IndicatorContext
  /** The coin on the chart, which Trend lines' settings speak about. */
  marketKey?: MarketKey | null
}) {
  const on = indicatorsOn(indicators.settings)
  const [editing, setEditing] = React.useState<string | null>(null)
  return (
    <>
      <Popover>
          <Tooltip>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  // No background and no border, like every button in the chart header.
                  variant="ghost"
                  size="icon"
                  aria-label={on ? `Indicators, ${on} on` : "Indicators"}
                  className="relative rounded-lg"
                >
                  <ChartNoAxesCombinedIcon className="size-4" />
                  {on ? (
                    <span className="absolute -top-1 -right-1 flex size-3 items-center justify-center rounded-full bg-foreground text-[8px] leading-none text-background">
                      {on}
                    </span>
                  ) : null}
                </Button>
              </PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent>Indicators</TooltipContent>
          </Tooltip>
        <PopoverContent
          side="bottom"
          align="end"
          sideOffset={4}
          className="w-80 gap-0 p-2"
        >
          <div className="grid gap-1">
            {INDICATOR_LIST.map((module) => {
              const state = indicators.settings[module.kind]
              return (
                <div
                  key={module.kind}
                  className="flex h-8 items-center gap-2 rounded-md px-1.5 hover:bg-muted/60"
                >
                  <Switch
                    checked={state.on}
                    onCheckedChange={(next) =>
                      indicators.toggle(module.kind, next)
                    }
                    aria-label={`${state.on ? "Hide" : "Show"} ${module.label}`}
                  />
                  <span className="min-w-0 flex-1 truncate text-xs font-medium">
                    {module.label}
                  </span>
                  <IndicatorMark module={module} params={state.params} />
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Settings for ${module.label}`}
                        onClick={() => setEditing(module.kind)}
                      >
                        <SettingsIcon className="size-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Settings</TooltipContent>
                  </Tooltip>
                </div>
              )
            })}
          </div>
          <div className="-mx-2 mt-2 flex items-center border-t px-3 pt-2 text-xs text-muted-foreground">
            <span>
              {on} of {INDICATOR_LIST.length} on
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="ml-auto"
              onClick={() => indicators.replace(defaultIndicatorSettings())}
            >
              Reset all
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      {INDICATOR_LIST.map((module) => {
        if (editing !== module.kind) return null
        const props: IndicatorDialogProps = {
          module,
          indicators,
          context,
          open: true,
          onOpenChange: (open) => setEditing(open ? module.kind : null),
        }
        if (module.kind === VWAP) {
          return (
            <VwapDialog key={module.kind} {...props} marketKey={marketKey} />
          )
        }
        return module.kind === TREND_LINES && marketKey ? (
          <TrendLinesDialog
            key={module.kind}
            {...props}
            chart={{ marketKey, interval: context.interval }}
          />
        ) : (
          <IndicatorDialog key={module.kind} {...props} />
        )
      })}
    </>
  )
}
