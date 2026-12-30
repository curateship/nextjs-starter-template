import * as React from "react"
import { ArrowLeftIcon, ChartNoAxesCombinedIcon } from "lucide-react"

import { IndicatorSettingsCards } from "@/components/trade/indicator-fields"
import { OptionCard } from "@/components/trade/option-card"
import { TrendLineFolders } from "@/components/trade/trend-line-folders"
import type { ChartIndicators } from "@/components/trade/use-indicators"
import { useTrendLineFolders } from "@/components/trade/use-trend-line-folders"
import { useVwapCandles } from "@/components/trade/use-vwap-candles"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ColorSwatch } from "@/components/ui/color-swatch"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Switch } from "@/components/ui/switch"
import { focusRingInset } from "@/lib/layout/focus-ring"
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
import { cn } from "@/lib/utils"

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

/** Where every settings view's field ids and remembered folds start. */
const idPrefixOf = (kind: string) => `indicator-menu-${kind}`

function EmaSettingsCards({
  params,
  onSet,
}: {
  params: IndicatorParams
  onSet: (key: string, value: number | boolean | string) => void
}) {
  const period = (key: string) => Number(params[key])
  const pairLabels = {
    "fast-medium": `${period("period20")} × ${period("period50")}`,
    "fast-slow": `${period("period20")} × ${period("period200")}`,
    "medium-slow": `${period("period50")} × ${period("period200")}`,
  }

  return (
    <>
      <OptionCard
        id={`${idPrefixOf("ema")}-Lines`}
        title="Lines"
        hint="Each line can be hidden, re-timed and recoloured on its own."
      >
        {EMA_ROWS.map((row) => {
          const shown = params[row.show] === true
          const color = String(params[row.color])
          const value = period(row.period)
          return (
            <div
              key={row.show}
              className="grid grid-cols-[minmax(0,1fr)_4.5rem_5.5rem] items-center gap-2"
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
                  className="min-w-0 truncate text-sm"
                >
                  EMA {value}
                </label>
              </div>
              <EmaPeriodInput
                value={value}
                disabled={!shown}
                onCommit={(next) => onSet(row.period, next)}
              />
              <div className="flex min-w-0 items-center gap-1.5">
                <ColorSwatch
                  aria-label={`EMA ${value} color`}
                  value={color}
                  disabled={!shown}
                  className="w-8"
                  onChange={(event) => onSet(row.color, event.target.value)}
                />
                <span className="truncate text-xs text-muted-foreground">
                  {color.replace("#", "").toUpperCase()}
                </span>
              </div>
            </div>
          )
        })}
      </OptionCard>
      <OptionCard
        id={`${idPrefixOf("ema")}-Signals`}
        title="Signals"
        defaultOpen={false}
      >
        <div className="flex items-center justify-between gap-4">
          <label htmlFor="ema-cross-signals" className="text-sm">
            Cross signals
          </label>
          <Switch
            id="ema-cross-signals"
            checked={params.showSignals === true}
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
            value={String(params.signalPair)}
            onValueChange={(value) => onSet("signalPair", value)}
            disabled={params.showSignals !== true}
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
      </OptionCard>
    </>
  )
}

type IndicatorViewProps = {
  module: IndicatorModule
  indicators: ChartIndicators
  context: IndicatorContext
  onBack: () => void
}

/**
 * Trend lines' settings. The folders that send alerts and the reasons a chart
 * has no lines come from the server, so they are loaded as the view opens.
 */
function TrendLinesView({
  chart,
  ...props
}: IndicatorViewProps & { chart: TrendLineChart }) {
  const folders = useTrendLineFolders(chart)
  const { params } = props.indicators.settings[TREND_LINES]
  const off = trendLinesOffNote(params, chart.interval)
  return (
    <IndicatorView
      {...props}
      notes={off ? [off, ...folders.notes] : folders.notes}
      after={{ Alerts: <TrendLineFolders {...folders} /> }}
      onReset={() => folders.pick([])}
    />
  )
}

/** The buttons that fill all of VWAP's settings in at once. */
function VwapSetups({
  onPick,
}: {
  onPick: (params: IndicatorParams) => void
}) {
  return (
    <OptionCard
      id={`${idPrefixOf(VWAP)}-Setups`}
      title="Setups"
      hint="Each one fills in the settings below and changes the chart."
    >
      <div className="flex flex-wrap gap-2">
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
      </div>
    </OptionCard>
  )
}

/** VWAP's settings, with the reason a line that is on isn't on this chart. */
function VwapView({
  marketKey,
  ...props
}: IndicatorViewProps & { marketKey: MarketKey | null }) {
  const { interval } = props.context
  const load = useVwapCandles(marketKey, interval, null)
  const { on, params } = props.indicators.settings[VWAP]
  const asks =
    on && vwapChartLines(readVwapSettings(params), interval).length > 0
  // With nothing asked for, nothing is loading.
  const loaded = marketKey && asks ? load : null
  return (
    <IndicatorView
      {...props}
      notes={vwapNotes(params, interval, loaded)}
      before={
        <VwapSetups
          onPick={(setup) => {
            for (const [key, value] of Object.entries(setup)) {
              props.indicators.setParam(VWAP, key, value)
            }
          }}
        />
      }
    />
  )
}

/**
 * One indicator's settings, in the menu's place, under a back arrow. There is
 * no Save button: every change is on the chart as it is made, as it is in the
 * View options menu beside this one.
 */
function IndicatorView({
  module,
  indicators,
  context,
  onBack,
  notes = [],
  before,
  after,
  onReset,
}: IndicatorViewProps & {
  /** Sentences about these settings, said above the cards. */
  notes?: string[]
  /** A card above the others. */
  before?: React.ReactNode
  after?: Record<string, React.ReactNode>
  /** Resets what the settings themselves can't hold. */
  onReset?: () => void
}) {
  const { params } = indicators.settings[module.kind]
  const onSet = (key: string, value: number | boolean | string) =>
    indicators.setParam(module.kind, key, value)

  // Escape goes back to the list. It is heard before the menu, which would
  // close on it, and an open pick list still gets its own.
  const goBack = React.useRef(onBack)
  React.useEffect(() => {
    goBack.current = onBack
  }, [onBack])
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      if (document.querySelector('[data-slot="select-content"]')) return
      event.preventDefault()
      event.stopPropagation()
      goBack.current()
    }
    window.addEventListener("keydown", onKeyDown, true)
    return () => window.removeEventListener("keydown", onKeyDown, true)
  }, [])

  return (
    <>
      <div className="border-b p-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          // The row that had the keyboard is gone.
          autoFocus
          aria-label={`Back to indicators from ${module.label}`}
          className="w-full justify-start"
          onClick={onBack}
        >
          <ArrowLeftIcon className="size-4" />
          {module.label}
        </Button>
      </div>
      {/* The viewport holds the height, less the strips above and below it, so
          a long list of cards scrolls inside the screen. */}
      <ScrollArea viewportClassName="max-h-[min(40rem,calc(var(--radix-popover-content-available-height)-6.5rem))]">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2 p-3">
          <p className="px-1 text-xs text-muted-foreground">
            {module.description}
          </p>
          {notes.map((note) => (
            <p key={note} className="px-1 text-xs">
              {note}
            </p>
          ))}
          {before}
          {module.kind === "ema" ? (
            <EmaSettingsCards params={params} onSet={onSet} />
          ) : (
            <IndicatorSettingsCards
              module={module}
              params={params}
              context={context}
              idPrefix={idPrefixOf(module.kind)}
              after={after}
              onSet={onSet}
            />
          )}
        </div>
      </ScrollArea>
      <div className="flex justify-end border-t p-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            indicators.reset(module.kind)
            onReset?.()
          }}
        >
          Reset to defaults
        </Button>
      </div>
    </>
  )
}

/** Every indicator's switch and colors. A click on the row opens its settings. */
function IndicatorList({
  indicators,
  cameFrom,
  onEdit,
}: {
  indicators: ChartIndicators
  /** Whose settings were just left, so the keyboard lands back on its row. */
  cameFrom: string | null
  onEdit: (kind: string) => void
}) {
  return (
    <>
      <div className="grid gap-1 p-2">
        {INDICATOR_LIST.map((module) => {
          const state = indicators.settings[module.kind]
          return (
            <div
              key={module.kind}
              className="relative flex h-8 items-center gap-2 rounded-md pr-2 pl-1.5 hover:bg-muted/60"
            >
              <Switch
                // Above the row's button, which covers the whole row.
                className="relative z-10"
                checked={state.on}
                onCheckedChange={(next) => indicators.toggle(module.kind, next)}
                aria-label={`${state.on ? "Hide" : "Show"} ${module.label}`}
              />
              <button
                type="button"
                autoFocus={cameFrom === module.kind}
                aria-label={`Settings for ${module.label}`}
                onClick={() => onEdit(module.kind)}
                className={cn(
                  "flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md text-left after:absolute after:inset-0",
                  focusRingInset
                )}
              >
                <span className="min-w-0 flex-1 truncate text-xs font-medium">
                  {module.label}
                </span>
                <IndicatorMark module={module} params={state.params} />
              </button>
            </div>
          )
        })}
      </div>
      <div className="flex items-center border-t px-3 py-2 text-xs text-muted-foreground">
        <span>
          {indicatorsOn(indicators.settings)} of {INDICATOR_LIST.length} on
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
    </>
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
  const [cameFrom, setCameFrom] = React.useState<string | null>(null)
  const module = INDICATOR_LIST.find((one) => one.kind === editing)

  function view() {
    if (!module) {
      return (
        <IndicatorList
          indicators={indicators}
          cameFrom={cameFrom}
          onEdit={setEditing}
        />
      )
    }
    const props: IndicatorViewProps = {
      module,
      indicators,
      context,
      onBack: () => {
        setCameFrom(module.kind)
        setEditing(null)
      },
    }
    if (module.kind === VWAP) {
      return <VwapView {...props} marketKey={marketKey} />
    }
    return module.kind === TREND_LINES && marketKey ? (
      <TrendLinesView
        {...props}
        chart={{ marketKey, interval: context.interval }}
      />
    ) : (
      <IndicatorView {...props} />
    )
  }

  return (
    <Popover
      onOpenChange={(open) => {
        // Put back to the list as it opens, not as it closes, or the list
        // would flash while the menu fades out.
        if (!open) return
        setEditing(null)
        setCameFrom(null)
      }}
    >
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
        collisionPadding={8}
        aria-label="Indicators"
        className="w-80 max-w-[calc(100vw-1rem)] gap-0 p-0"
      >
        {view()}
      </PopoverContent>
    </Popover>
  )
}
