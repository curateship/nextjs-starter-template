import {
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "lucide-react"

import { DashboardCardTitleHeader } from "@/components/shared/dashboard-card-header"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { formatDate, formatMonthAndYear } from "@/lib/format/format-time"
import { monthTotal, type DayResult } from "@/lib/trade/pnl/day-buckets"
import {
  currentMonth,
  daysOfMonth,
  dayStart,
  earliestMonth,
  weekdayColumn,
  type DayKey,
} from "@/lib/trade/pnl/periods"
import { PnlAmount } from "@/components/trade/pnl-amount"
import { formatChange, formatSignedUsd, formatWholeUsd } from "@/lib/trade/format"
import { moneyTone, moneyToneSurface } from "@/lib/trade/money-tone"
import { walletProfitWindowStart } from "@/lib/trade/wallets"
import { cn } from "@/lib/utils"

const WEEKDAY_HEADS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

/**
 * What a day's `money` is counted in: dollars, or a percent out of 100. `short`
 * is for a tile, which has room for five characters or so.
 */
const UNITS = {
  dollars: { full: formatSignedUsd, short: formatWholeUsd },
  percent: {
    full: (percent: number) => formatChange(percent / 100),
    short: (percent: number) => `${percent.toFixed(Math.abs(percent) < 10 ? 1 : 0)}%`,
  },
}
type Unit = keyof typeof UNITS

type Month = { year: number; month: number }

function monthAfter({ year, month }: Month, step: 1 | -1): Month {
  const next = new Date(Date.UTC(year, month - 1 + step, 1))
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1 }
}

function sameMonth(left: Month, right: Month): boolean {
  return left.year === right.year && left.month === right.month
}

function monthPrefix({ year, month }: Month): string {
  return `${year}-${String(month).padStart(2, "0")}`
}

/**
 * A month, one tile per day, each coloured by what that day settled: the one
 * green for money made, the one red for money lost, plain grey for a day with
 * no trades. Hover a tile for the dollars and the trade count.
 *
 * The arrows walk months from the current one back to August 2026, where the
 * records begin; days before 20 August are drawn faint, because there is
 * nothing to say about them rather than nothing having happened.
 *
 * `countsTrades` is off on the trading overview's calendar widget. That
 * widget reads the overview's fills alone, which carry the money but not the
 * finished trades, so it names dollars and never a trade count it lacks.
 */
export function PnlMonthGrid({
  days,
  month,
  onMonthChange,
  now,
  countsTrades = true,
  recordsSince,
  inPanel = false,
  unit = "dollars",
  picked,
  onPick,
}: {
  days: ReadonlyMap<DayKey, DayResult>
  month: Month
  onMonthChange: (month: Month) => void
  now: number
  countsTrades?: boolean
  /**
   * Where this grid's records begin. A Hyperliquid trader's can start long
   * before 20 August 2026. Unset is 20 August 2026, where the app's own
   * records begin.
   */
  recordsSince?: number
  /**
   * Inside a right panel's card, which has the icon and the title already: the
   * month and its arrows are one line, and the month's total is the line under.
   */
  inPanel?: boolean
  unit?: Unit
  /** The day whose trades are listed beside this, drawn with a ring. */
  picked?: DayKey
  /** Makes a day with trades a button. */
  onPick?: (day: DayKey) => void
}) {
  const latest = currentMonth(now)
  const earliest =
    recordsSince === undefined ? earliestMonth() : currentMonth(recordsSince)
  const total = monthTotal(days, monthPrefix(month))
  const listed = daysOfMonth(month.year, month.month)
  const leading = weekdayColumn(listed[0])
  const since = recordsSince ?? walletProfitWindowStart()
  const sinceLabel =
    recordsSince === undefined
      ? "20 August 2026"
      : formatDate(new Date(recordsSince))

  const title = formatMonthAndYear(month.year, month.month)
  const summary =
    total.trades === 0 && total.unpriced === 0 && total.money === 0 ? (
      "No trades"
    ) : (
      <>
        <PnlAmount>{UNITS[unit].full(total.money)}</PnlAmount>
        {countsTrades
          ? ` across ${total.trades} ${total.trades === 1 ? "trade" : "trades"}${total.unpriced ? `, ${total.unpriced} unpriced` : ""}`
          : total.unpriced
            ? `, ${total.unpriced} unpriced`
            : ""}
      </>
    )
  const arrows = (
          <span className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label="Earlier month"
              disabled={sameMonth(month, earliest)}
              onClick={() => onMonthChange(monthAfter(month, -1))}
            >
              <ChevronLeftIcon className="size-4" />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label="Later month"
              disabled={sameMonth(month, latest)}
              onClick={() => onMonthChange(monthAfter(month, 1))}
            >
              <ChevronRightIcon className="size-4" />
            </Button>
          </span>
  )

  return (
    <>
      {inPanel ? (
        <div className="px-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="min-w-0 truncate text-sm font-medium">{title}</h3>
            {arrows}
          </div>
          <p className="truncate text-sm text-muted-foreground">{summary}</p>
        </div>
      ) : (
        <DashboardCardTitleHeader icon={<CalendarDaysIcon />} title={title} meta={summary} action={arrows} />
      )}
      <ScrollArea className="min-h-0 flex-1" viewportClassName="h-full">
        {/* The viewport forces its first child to a plain block, so the grid
            sits one box in. */}
        <div className={cn("@container/month", inPanel ? "px-1 pt-2" : "p-3")}>
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAY_HEADS.map((head) => (
              <div
                key={head}
                className="pb-1 text-center text-xs font-medium text-muted-foreground"
              >
                {/* One letter where three would run into the next day's. */}
                <span className="@max-[13rem]/month:hidden">{head}</span>
                <span aria-hidden className="hidden @max-[13rem]/month:inline">
                  {head[0]}
                </span>
              </div>
            ))}
            {Array.from({ length: leading }, (_, index) => (
              <div key={`lead-${index}`} aria-hidden />
            ))}
            {listed.map((day) => (
              <DayTile
                key={day}
                day={day}
                result={days.get(day) ?? null}
                beforeRecords={dayStart(day) < since}
                sinceLabel={sinceLabel}
                future={dayStart(day) > now}
                countsTrades={countsTrades}
                unit={unit}
                picked={day === picked}
                onPick={onPick}
              />
            ))}
          </div>
        </div>
      </ScrollArea>
    </>
  )
}

function DayTile({
  day,
  result,
  beforeRecords,
  future,
  countsTrades,
  sinceLabel,
  unit,
  picked,
  onPick,
}: {
  day: DayKey
  result: DayResult | null
  beforeRecords: boolean
  future: boolean
  countsTrades: boolean
  sinceLabel: string
  unit: Unit
  picked: boolean
  onPick?: (day: DayKey) => void
}) {
  const number = Number(day.slice(-2))
  const quiet = beforeRecords || future
  const traded =
    result !== null &&
    (result.trades > 0 || result.unpriced > 0 || result.money !== 0)
  const words = beforeRecords
    ? `Before records begin on ${sinceLabel}.`
    : future
      ? "Not yet."
      : !traded
        ? "No trades."
        : `${UNITS[unit].full(result.money)}${countsTrades ? ` across ${result.trades} ${result.trades === 1 ? "trade" : "trades"}` : ""}${result.unpriced ? `, plus ${result.unpriced} ${result.unpriced === 1 ? "fill" : "fills"} the exchange has not priced` : ""}.`

  const pick = onPick && traded && !quiet ? () => onPick(day) : undefined
  const Tile = pick ? "button" : "div"

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Tile
          {...(pick ? { type: "button" as const, onClick: pick, "aria-pressed": picked } : { tabIndex: 0 })}
          aria-label={`${day}: ${words}`}
          className={cn(
            // The width is the column's: a square this tall would cover the next day.
            "flex aspect-square min-h-11 w-full flex-col items-center justify-center rounded-md text-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            pick && "cursor-pointer hover:brightness-95 dark:hover:brightness-125",
            picked && "ring-2 ring-foreground",
            quiet
              ? "text-muted-foreground/50"
              : traded
                ? (moneyToneSurface(result.money) ?? "bg-muted")
                : "bg-muted text-muted-foreground"
          )}
        >
          <span className="font-medium tabular-nums">{number}</span>
          {traded && !quiet ? (
            // In a narrow panel the colour says which way the day went, and
            // the words under the pointer say the money.
            <PnlAmount className={cn("tabular-nums @max-[19rem]/month:hidden", moneyTone(result.money))}>
              {result.money === 0 && result.unpriced
                ? "-"
                : UNITS[unit].short(result.money)}
            </PnlAmount>
          ) : null}
        </Tile>
      </TooltipTrigger>
      <TooltipContent>{words}</TooltipContent>
    </Tooltip>
  )
}
