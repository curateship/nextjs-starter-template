import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { cn } from "@/lib/utils"
import { formatCount } from "@/lib/viral/creators"

const dayFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" })

/** One reading: when, as milliseconds, and a number for each line, null where that line has none. */
export type DayPoint = { at: number } & Record<string, number | null>

/**
 * The one day-by-day line chart: an X account's followers and views, a
 * Medium article's views, reads and claps, and an Archive item's views on
 * each network (Features task Part 2). Days run along the bottom on a time
 * scale, so a gap between readings shows as a gap in time, and each line's
 * colour comes from `config`.
 */
export function DayLines({
  data,
  config,
  lines,
  className = "h-[180px]",
  yWidth = 40,
}: {
  data: DayPoint[]
  config: ChartConfig
  /** The keys of `data` drawn as lines, in `config`'s colours. */
  lines: readonly string[]
  /** The chart's height. */
  className?: string
  /** Room for the numbers up the side. */
  yWidth?: number
}) {
  return (
    <div className={cn("w-full min-w-0", className)}>
      <ChartContainer config={config} className="h-full w-full">
        <LineChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="0" vertical={false} />
          <XAxis
            dataKey="at"
            type="number"
            scale="time"
            domain={["dataMin", "dataMax"]}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 10 }}
            dy={6}
            tickFormatter={(value: number) => dayFormat.format(new Date(value))}
          />
          {/* The app's short counts, "3.6k", as everywhere else; the bare "3600" was the only place that wrote it
              in full (Polish/07 Part 41). */}
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 10, dx: -5 }}
            width={yWidth}
            tickFormatter={(value: number) => formatCount(value)}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(_, payload) => {
                  const at = payload?.[0]?.payload?.at
                  return typeof at === "number" ? dayFormat.format(new Date(at)) : ""
                }}
              />
            }
          />
          {lines.map((key) => (
            <Line key={key} dataKey={key} type="monotone" isAnimationActive={false} stroke={`var(--color-${key})`} strokeWidth={2} dot={false} connectNulls />
          ))}
        </LineChart>
      </ChartContainer>
    </div>
  )
}
