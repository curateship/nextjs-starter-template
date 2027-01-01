import * as React from "react"
import { ChevronDownIcon, RulerIcon } from "lucide-react"
import { CartesianGrid, LineChart, Line, XAxis, YAxis } from "recharts"

import { girthChange, roundTenth } from "@/components/fitness/photos/measurements"
import { OpensDot } from "@/components/fitness/progress/opens-dot"
import { PanelCard } from "@/components/shared/panel-card"
import { ChoiceDropdown } from "@/components/shared/property-rows"
import { Button } from "@/components/ui/button"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import type { MeasurementDay } from "@/lib/api/fitness/progress"
import { seriesColour } from "@/lib/dashboard/chart-colours"
import { formatDay, type Day } from "@/lib/fitness/dates"
import { formatLength, girthNumber, lengthUnit } from "@/lib/fitness/lengths"
import { MEASUREMENTS, type MeasurementKey } from "@/lib/fitness/templates"
import type { WeightUnit } from "@/lib/fitness/weights"

const config: ChartConfig = { value: { label: "Measurement", color: seriesColour(0) } }

const CHOICES = MEASUREMENTS.map((entry) => ({ value: entry.key, label: entry.label }))

/**
 * Tape measurements over time, under Bodyweight on Progress's right panel
 * (Tyler, 21 Oct 2026). One measurement at a time, picked from the heading,
 * Waist to start: each
 * photo day holding it is a dot on the line, and under the chart how much it
 * changed since the first. The measurements belong to the person, so every
 * program shows the same chart. Null means the person hasn't let this coach
 * see their photo days, and the card is left out.
 */
export function MeasurementsCard({
  days,
  since,
  unit,
  onPhotoDay,
}: {
  days: readonly MeasurementDay[] | null
  /** The first day the chart draws, or null for all of them. */
  since: Day | null
  unit: WeightUnit
  /** Opens the photo day a dot is from. */
  onPhotoDay: (id: string) => void
}) {
  const [picked, setPicked] = React.useState<MeasurementKey>("waistCm")
  if (days === null) return null
  const label = MEASUREMENTS.find((entry) => entry.key === picked)?.label ?? "Waist"
  const points = days.flatMap((entry) => {
    const value = entry[picked]
    return value === null || (since && entry.day < since) ? [] : [{ id: entry.id, day: entry.day, label: formatDay(entry.day), cm: value, value: girthNumber(value, unit) }]
  })
  const first = points[0]
  const latest = points[points.length - 1]
  const change = first && latest && points.length > 1 ? girthChange(first.cm, latest.cm, unit) : null

  return (
    <PanelCard
      icon={<RulerIcon />}
      storageId="fitness-right-measurements"
      title="Measurements"
      // Said here too: the button that changes it shows only while the card is pointed at.
      meta={label}
      action={
        <ChoiceDropdown options={CHOICES} selected={picked} onPick={(key) => setPicked(key as MeasurementKey)}>
          {() => (
            <Button type="button" variant="outline" size="xs" aria-label={`Which measurement the line shows: ${label}`}>
              {label}
              <ChevronDownIcon />
            </Button>
          )}
        </ChoiceDropdown>
      }
    >
      {points.length < 2 ? (
        <p className="text-sm text-muted-foreground">
          {since ? "Fewer than two photo days have it in this time." : "Add measurements to two photo days to see a line."}
        </p>
      ) : (
        <>
          <div className="h-40 w-full min-w-0">
            <ChartContainer config={config} className="h-full w-full">
              <LineChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 10 }} minTickGap={24} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10 }}
                  width={36}
                  domain={[(min: number) => Math.floor(min - 1), (max: number) => Math.ceil(max + 1)]}
                />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      formatter={(value) => (
                        <span className="flex w-full justify-between gap-3">
                          <span className="text-muted-foreground">{label}</span>
                          <span className="font-medium text-foreground tabular-nums">{roundTenth(Number(value))} {lengthUnit(unit)}</span>
                        </span>
                      )}
                    />
                  }
                />
                <Line
                  dataKey="value"
                  type="monotone"
                  stroke="var(--color-value)"
                  strokeWidth={2}
                  dot={<OpensDot fill="var(--color-value)" onOpen={({ id }) => onPhotoDay(String(id))} />}
                  activeDot={<OpensDot big fill="var(--color-value)" onOpen={({ id }) => onPhotoDay(String(id))} />}
                  isAnimationActive={false}
                />
              </LineChart>
            </ChartContainer>
          </div>
          {change !== null && first && latest ? (
            <p className="text-[13px]">
              {label} {formatLength(latest.cm, unit)}, {change} since {formatDay(first.day)}.
            </p>
          ) : null}
        </>
      )}
    </PanelCard>
  )
}
