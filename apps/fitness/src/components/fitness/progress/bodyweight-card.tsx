import * as React from "react"
import { ImageIcon, Trash2Icon, WeightIcon } from "lucide-react"
import { CartesianGrid, ComposedChart, Line, ReferenceLine, Scatter, XAxis, YAxis } from "recharts"

import { ActionButton } from "@/components/fitness/actions-menu"
import { ChartLegend } from "@/components/fitness/progress/chart-legend"
import { WeightBox } from "@/components/fitness/number-box"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { IconButton } from "@/components/fitness/icon-button"
import { ActionQuestion } from "@/components/shared/action-question"
import { PanelCard } from "@/components/shared/panel-card"
import { BoxCell } from "@/components/shared/table-cells"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Label } from "@/components/ui/label"
import { changeWeighIn, saveTarget } from "@/lib/api/fitness/progress"
import { bodyweightPace, type BodyweightPace } from "@/lib/fitness/bodyweight-target"
import { seriesColour } from "@/lib/dashboard/chart-colours"
import { formatDay, type Day } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { formatWeight, formatWeightNumber, fromKg, type WeightUnit } from "@/lib/fitness/weights"

type WeighIn = { day: Day; weightKg: number; averageKg: number; photoDayId: string | null }

const config: ChartConfig = {
  weight: { label: "Weigh-in", color: seriesColour(3) },
  average: { label: "7-day average", color: seriesColour(0) },
  target: { label: "Target", color: seriesColour(1) },
}

/**
 * The pace line under the chart: "Losing 0.4 kg a week, about 9 weeks to go",
 * read from the seven-day average over the last four weeks.
 */
function paceWords(pace: BodyweightPace, unit: WeightUnit) {
  switch (pace.kind) {
    case "onTarget":
      return "On target."
    case "tooSoon":
      return "Weigh in for two weeks to see a pace."
    case "steady":
      return "Holding steady, not moving toward the target."
    case "away":
      return "Heading away from the target."
    case "toward": {
      const rate = formatWeight(Math.abs(pace.kgPerWeek), unit)
      const weeks = pace.weeks === 1 ? "about a week to go" : `about ${pace.weeks} weeks to go`
      return `${pace.kgPerWeek < 0 ? "Losing" : "Gaining"} ${rate} a week, ${weeks}.`
    }
  }
}

/**
 * Daily bodyweight. Weight moves a kilogram or more from one morning to the
 * next with water and food, so each weigh-in is a dot and the line is the
 * average of the seven days ending on it, which shows the real direction.
 * Weigh-ins are added from New weigh-in in the middle header, and a photo day's
 * bodyweight is a dot too, unless that day has a weigh-in.
 *
 * A card on the right of the Progress view. The weigh-ins and the target are
 * changed by a click on them.
 */
export function BodyweightCard({
  weighIns,
  since,
  targetKg,
  unit,
  canEdit,
  onPhotoDay,
}: {
  weighIns: readonly WeighIn[]
  /** The first day the chart draws, or null for all of them. */
  since: Day | null
  /** The person's target bodyweight, drawn as a dashed line with the pace under the chart. */
  targetKg: number | null
  unit: WeightUnit
  /** False when a coach is looking: they read the line but don't weigh in for the client. */
  canEdit: boolean
  /** Opens the photo day a weight was written on. */
  onPhotoDay: (id: string) => void
}) {
  const [act] = useProgramAction()
  const id = React.useId()
  const recent = [...weighIns].reverse().slice(0, 10)
  const latest = weighIns[weighIns.length - 1]
  const pace = targetKg === null ? null : bodyweightPace(weighIns, targetKg)
  const drawn = since ? weighIns.filter((entry) => entry.day >= since) : weighIns
  const target = targetKg === null ? null : `Target ${formatWeight(targetKg, unit)}`

  return (
    <PanelCard icon={<WeightIcon />} storageId="fitness-right-bodyweight" title="Bodyweight" meta={latest ? formatWeight(latest.weightKg, unit) : undefined}>
      {weighIns.length === 0 ? (
        <p className="text-sm text-muted-foreground">{canEdit ? "Click New weigh-in on a few mornings to see a line." : "No weigh-ins yet."}</p>
      ) : drawn.length === 0 ? (
        <p className="text-sm text-muted-foreground">No weigh-ins in this time.</p>
      ) : (
        <WeightChart weighIns={drawn} unit={unit} targetKg={targetKg} onPhotoDay={onPhotoDay} />
      )}
      {canEdit || target ? (
        <div className="flex flex-wrap items-center gap-x-2 text-[13px]">
          {canEdit ? (
            <BoxCell
              label={target ? `${target}. Click to change it.` : "Set a target"}
              box={
                <div className="grid gap-2">
                  <Label htmlFor={id}>Target weight</Label>
                  <WeightBox id={id} label="Target weight" labelled body valueKg={targetKg} unit={unit} onCommit={(next) => void act(() => saveTarget(next))} />
                  <p className="text-xs text-muted-foreground">Empty it to have no target.</p>
                </div>
              }
            >
              {target ?? "Set a target"}
            </BoxCell>
          ) : (
            target
          )}
          {target ? <span className="text-muted-foreground">{pace ? paceWords(pace, unit) : "Weigh in to see how far there is to go."}</span> : null}
        </div>
      ) : null}
      {recent.length > 0 ? (
        <ul className="divide-y rounded-lg border bg-background">
          {recent.map((entry) => (
            <WeighInLine key={entry.day} entry={entry} unit={unit} canEdit={canEdit} onPhotoDay={onPhotoDay} />
          ))}
        </ul>
      ) : null}
    </PanelCard>
  )
}

/** One bodyweight. Its number is changed by a click, and one from a photo day opens that day, where it is changed. */
function WeighInLine({ entry, unit, canEdit, onPhotoDay }: { entry: WeighIn; unit: WeightUnit; canEdit: boolean; onPhotoDay: (id: string) => void }) {
  const [act] = useProgramAction()
  const id = React.useId()
  const day = formatDay(entry.day)
  const { photoDayId } = entry
  const words = formatWeight(entry.weightKg, unit)
  return (
    <li className="flex min-h-11 items-center gap-2 py-1 pr-1 pl-3">
      <span className="grid min-w-0 flex-1">
        <span className="truncate text-[13px]">{day}</span>
        <span className="truncate text-xs text-muted-foreground tabular-nums">Average {formatWeight(entry.averageKg, unit)}</span>
      </span>
      <span className="text-[13px] whitespace-nowrap tabular-nums">
        {canEdit && !photoDayId ? (
          <BoxCell
            label={`Weigh-in of ${day}: ${words}. Click to change it.`}
            box={
              <div className="grid gap-2">
                <Label htmlFor={id}>Weight</Label>
                <WeightBox
                  id={id}
                  label="Weight"
                  labelled
                  body
                  optional={false}
                  valueKg={entry.weightKg}
                  unit={unit}
                  onCommit={(weightKg) => {
                    if (weightKg !== null) void act(() => changeWeighIn({ action: "save", day: entry.day, weightKg }))
                  }}
                />
              </div>
            }
          >
            {words}
          </BoxCell>
        ) : (
          words
        )}
      </span>
      {photoDayId ? (
        <IconButton size="icon-sm" label={`Open the photo day of ${day}`} onClick={() => onPhotoDay(photoDayId)}>
          <ImageIcon />
        </IconButton>
      ) : canEdit ? (
        <ActionButton
          variant="ghost"
          size="icon-sm"
          action={{
            tick: "delete",
            label: `Delete the weigh-in of ${day}`,
            icon: Trash2Icon,
            destructive: true,
            view: (dropdown) => (
              <ActionQuestion
                {...dropdown}
                title="Delete this weigh-in?"
                description={`The weigh-in of ${day} goes, and the average line is worked out without it.`}
                confirmLabel="Delete weigh-in"
                destructive
                describeError={getFitnessErrorMessage}
                work={() => act(() => changeWeighIn({ action: "delete", day: entry.day }))}
              />
            ),
          }}
        >
          <Trash2Icon />
        </ActionButton>
      ) : null}
    </li>
  )
}

function WeightChart({
  weighIns,
  unit,
  targetKg,
  onPhotoDay,
}: {
  weighIns: readonly WeighIn[]
  unit: WeightUnit
  targetKg: number | null
  onPhotoDay: (id: string) => void
}) {
  const round = (kg: number) => Math.round(fromKg(kg, unit) * 10) / 10
  const target = targetKg === null ? null : round(targetKg)
  const data = weighIns.map((entry) => ({
    label: formatDay(entry.day),
    weight: round(entry.weightKg),
    average: round(entry.averageKg),
    photoDayId: entry.photoDayId,
  }))
  return (
    <div className="grid gap-3">
      <ChartLegend
        items={[
          { key: "weight", label: "Weigh-in", color: seriesColour(3), mark: "dot" },
          { key: "average", label: "7-day average", color: seriesColour(0), mark: "line" },
          ...(targetKg === null
            ? []
            : [{ key: "target", label: `Target ${formatWeightNumber(targetKg, unit)} ${unit}`, color: seriesColour(1), mark: "dashed" as const }]),
        ]}
      />
      <div className="h-48 w-full min-w-0">
        <ChartContainer config={config} className="h-full w-full">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 10 }} minTickGap={24} />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 10 }}
              width={40}
              domain={[
                (min: number) => Math.floor(Math.min(min, target ?? min) - 1),
                (max: number) => Math.ceil(Math.max(max, target ?? max) + 1),
              ]}
            />
            {target === null ? null : (
              <ReferenceLine y={target} stroke="var(--color-target)" strokeDasharray="6 4" strokeWidth={1.5} ifOverflow="extendDomain" />
            )}
            <ChartTooltip
              content={
                <ChartTooltipContent
                  formatter={(value, name) => (
                    <span className="flex w-full justify-between gap-3">
                      <span className="text-muted-foreground">{String(config[String(name)]?.label ?? name)}</span>
                      <span className="font-medium text-foreground tabular-nums">
                        {String(value)} {unit}
                      </span>
                    </span>
                  )}
                />
              }
            />
            <Scatter
              dataKey="weight"
              fill="var(--color-weight)"
              isAnimationActive={false}
              onClick={(dot: { payload?: { photoDayId?: string | null } }) => dot.payload?.photoDayId && onPhotoDay(dot.payload.photoDayId)}
            />
            <Line
              dataKey="average"
              type="monotone"
              stroke="var(--color-average)"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ChartContainer>
      </div>
    </div>
  )
}
