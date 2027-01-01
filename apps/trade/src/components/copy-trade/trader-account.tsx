import { Area, AreaChart, CartesianGrid, ReferenceArea, ReferenceLine, XAxis, YAxis } from "recharts"

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getCopyTradeErrorMessage, loadAccountOf } from "@/lib/api/trade/copy-trade"
import type { AccountLine } from "@/lib/copy-trade/account-history"
import { TRADER_PERIOD_LABELS, TRADER_PERIODS, type TraderPeriod } from "@/lib/copy-trade/rules"
import type { TraderReading } from "@/lib/copy-trade/trader"
import { formatDate, formatMonthDay } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { formatChange } from "@/lib/trade/format"
import { moneyTone } from "@/lib/trade/money-tone"
import { cn } from "@/lib/utils"

const LINE = { percent: { label: "Made / lost", color: "var(--foreground)" } } satisfies ChartConfig

/** An opened trader's Account tab: percent made over the period, with the worst stretch shaded. */
export function TraderAccount({
  address,
  period,
  reading,
  finished,
}: {
  address: string
  period: TraderPeriod
  reading: TraderReading
  /** Goes up when a read ends, so the line is read again. */
  finished: number
}) {
  const key = `${address}:${period}`
  const { data, error, retry } = useLoad(
    async () => ({ key, line: await loadAccountOf(address, period) }),
    getCopyTradeErrorMessage,
    { keys: [key, finished] }
  )
  if (data?.key !== key) {
    return error ? <ErrorRow message={error} onRetry={retry} /> : <LoadingRow label="Reading the account" />
  }
  if (!data.line) {
    return (
      <p className="p-6 text-center text-sm text-muted-foreground">
        {reading === "reading"
          ? "Reading this trader from Hyperliquid."
          : `Hyperliquid has no account history for this trader to draw${period === "all" ? "" : ` in the ${TRADER_PERIOD_LABELS[period].toLowerCase()}`}.`}
      </p>
    )
  }
  return <AccountChart line={data.line} period={period} />
}

/** The period, picked here because an opened trader has no Filter. The right panel follows it. */
export function TraderPeriodPick({ value, onPick }: { value: TraderPeriod; onPick: (period: TraderPeriod) => void }) {
  return (
    <Select
      value={value}
      onValueChange={(picked) => {
        const period = TRADER_PERIODS.find((one) => one === picked)
        if (period) onPick(period)
      }}
    >
      <SelectTrigger aria-label="Period" className="h-8 w-auto">
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {TRADER_PERIODS.map((period) => (
          <SelectItem key={period} value={period}>
            {TRADER_PERIOD_LABELS[period]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function AccountChart({ line: { points, worst, roughUntil }, period }: { line: AccountLine; period: TraderPeriod }) {
  const first = points[0].at
  const last = points[points.length - 1].at
  const made = points[points.length - 1].percent
  const ticks = [0, 1, 2, 3, 4].map((step) => first + ((last - first) * step) / 4)
  const dayOf = (at: number) => (period === "all" ? formatDate(new Date(at)) : formatMonthDay(new Date(at)))
  return (
    <div className="grid min-w-0 gap-4 p-4">
      <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
        <div className="grid gap-0.5">
          <dt className="text-muted-foreground">Made / lost</dt>
          <dd className={cn("font-medium", moneyTone(made))}>{formatChange(made / 100)}</dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="flex items-center gap-1.5 text-muted-foreground">
            {worst ? <span aria-hidden className="size-2.5 rounded-sm bg-destructive/25" /> : null}
            Worst stretch
          </dt>
          <dd className="font-medium">
            {worst ? (
              <>
                {`-${worst.percent.toFixed(1)}%`}
                <span className="font-normal text-muted-foreground">{`, ${dayOf(worst.from)} to ${dayOf(worst.to)}`}</span>
              </>
            ) : (
              "Never fell"
            )}
          </dd>
        </div>
      </dl>
      <ChartContainer config={LINE} className="aspect-auto h-72 w-full @3xl:h-96">
        <AreaChart data={points} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="trader-account-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-percent)" stopOpacity={0.08} />
              <stop offset="100%" stopColor="var(--color-percent)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} />
          {worst ? (
            <ReferenceArea
              x1={worst.from}
              x2={worst.to}
              fill="var(--destructive)"
              fillOpacity={0.12}
              ifOverflow="hidden"
            />
          ) : null}
          <XAxis
            dataKey="at"
            type="number"
            domain={[first, last]}
            ticks={ticks}
            interval={0}
            height={24}
            tickLine={false}
            axisLine={false}
            tick={({ x, y, index, payload, width }) =>
              // A narrow chart keeps the first, middle and last dates, so none touch.
              Number(width) < 480 && index % 2 === 1 ? (
                <g />
              ) : (
                <text
                  x={x}
                  y={y}
                  dy={12}
                  className="fill-muted-foreground"
                  textAnchor={index === 0 ? "start" : index === ticks.length - 1 ? "end" : "middle"}
                >
                  {dayOf(Number(payload.value))}
                </text>
              )
            }
          />
          <YAxis
            width={56}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) => `${value.toLocaleString("en-US")}%`}
          />
          <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeOpacity={0.5} strokeDasharray="4 4" />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(_, payload) => formatDate(new Date(payload?.[0]?.payload?.at))}
                formatter={(value) => (
                  <div className="flex w-full items-center justify-between gap-3">
                    <span className="text-muted-foreground">Made / lost</span>
                    <span className="font-medium tabular-nums">{formatChange(Number(value) / 100)}</span>
                  </div>
                )}
              />
            }
          />
          <Area
            type="linear"
            dataKey="percent"
            isAnimationActive={false}
            stroke="var(--color-percent)"
            strokeWidth={2}
            fill="url(#trader-account-fill)"
            activeDot={{ r: 4, fill: "var(--color-percent)", stroke: "var(--background)", strokeWidth: 2 }}
          />
        </AreaChart>
      </ChartContainer>
      {roughUntil === null ? null : (
        <p className="text-sm text-muted-foreground">
          {`Before ${formatDate(new Date(roughUntil))} Hyperliquid keeps one point every week or two, so a fall and a recovery in between don't show.`}
        </p>
      )}
    </div>
  )
}
