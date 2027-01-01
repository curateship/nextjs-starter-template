import { DumbbellIcon, LayersIcon, RepeatIcon, TimerIcon } from "lucide-react"

import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { NumberLine, WeightBox } from "@/components/fitness/number-box"
import { PropertyBoxRow, PropertyFact, PropertyMenuRow } from "@/components/shared/property-rows"
import { Label } from "@/components/ui/label"
import type { Exercise } from "@/lib/api/fitness/exercises"
import type { DayExercise } from "@/lib/api/fitness/programs"
import { measureOf, rangeWords } from "@/lib/fitness/calisthenics"
import { REST_SECONDS } from "@/lib/fitness/usual-sets"
import { formatWeight } from "@/lib/fitness/weights"
import { restWords } from "@/lib/fitness/words"

type Numbers = Pick<DayExercise, "sets" | "reps" | "repsMin" | "repsMax" | "weightKg" | "restSeconds">
export type PlanField = keyof Numbers

/** The rests to pick from, with the row's own when it is none of them. */
export const restOptions = (now?: number) =>
  [...new Set([...REST_SECONDS, ...(now ? [now] : [])])]
    .sort((a, b) => a - b)
    .map((seconds) => ({ value: String(seconds), label: restWords(seconds) }))

type PlanProps = {
  row: Numbers & { id: string }
  exercise: Exercise | undefined
  page: ProgramViewProps["page"]
  /** What stands beside the weight, such as "55 kg this week" in a light week. */
  weekLine?: string | null
  onChange: (change: Partial<Numbers>) => void
}

/**
 * What an exercise asks for: sets, reps or a range, weight and rest, each with
 * its words and the box that changes it. The lines of Details and the List's
 * cells are both drawn from these. A Calisthenics move has no weight.
 */
export function planFields({ row, exercise, page, weekLine, onChange }: PlanProps) {
  const { unit, stepKg } = page.preferences
  const measure = measureOf(exercise)
  const ranged = page.program.routineType === "calisthenics"
  const from = row.repsMin ?? row.reps
  const to = row.repsMax ?? row.reps + 4
  const repsLabel = measure === "seconds" ? "Seconds" : "Reps"
  const weightLabel = exercise?.isBodyweight ? "Added weight" : "Weight"
  const weightWords = row.weightKg > 0 ? formatWeight(row.weightKg, unit) : "None"
  const id = `plan-${row.id}`
  return {
    sets: {
      label: "Sets",
      value: String(row.sets),
      box: <NumberLine id={`${id}-sets`} label="Sets" value={row.sets} min={1} max={20} onCommit={(value) => onChange({ sets: value })} />,
    },
    reps: {
      label: repsLabel,
      value: ranged ? rangeWords(from, to, measure) : String(row.reps),
      box: ranged ? (
        <div className="grid grid-cols-2 gap-3">
          <NumberLine
            id={`${id}-from`}
            label={`${repsLabel} from`}
            value={from}
            min={1}
            max={100}
            onCommit={(value) => onChange(value > to ? { repsMin: value, repsMax: value } : { repsMin: value })}
          />
          <NumberLine id={`${id}-to`} label="To" value={to} min={from} max={100} onCommit={(value) => onChange({ repsMax: value })} />
        </div>
      ) : (
        <NumberLine id={`${id}-reps`} label={repsLabel} value={row.reps} min={1} max={100} onCommit={(value) => onChange({ reps: value })} />
      ),
    },
    weight: ranged
      ? null
      : {
          label: weightLabel,
          value: weekLine ? `${weightWords} · ${weekLine}` : weightWords,
          empty: row.weightKg <= 0,
          box: (
            <div className="grid gap-2">
              <Label htmlFor={`${id}-weight`}>{weightLabel}</Label>
              <WeightBox
                id={`${id}-weight`}
                label={weightLabel}
                labelled
                valueKg={row.weightKg}
                unit={unit}
                stepKg={stepKg}
                placeholder="0"
                onCommit={(kg) => onChange({ weightKg: kg ?? 0 })}
              />
              <p className="text-[13px] text-muted-foreground">
                {exercise?.isBodyweight
                  ? "Only what hangs from a belt or sits in a vest. Leave at 0 for bodyweight alone."
                  : "Leave at 0 until you know it, or when it's assisted."}
              </p>
              {weekLine ? (
                <p className="text-[13px] text-muted-foreground">This is the usual weight. This week is light: {weekLine}.</p>
              ) : null}
            </div>
          ),
        },
    rest: {
      label: "Rest",
      value: restWords(row.restSeconds),
      options: restOptions(row.restSeconds),
      selected: String(row.restSeconds),
      onPick: (value: string) => onChange({ restSeconds: Number(value) }),
    },
  }
}

/**
 * Those as lines of Details that change with a click (Tyler, 1 Jan 2027, fix
 * F1). Used for an exercise on a day and for an idea.
 */
export function PlanRows({ readOnly, ...plan }: PlanProps & { readOnly: boolean }) {
  const { sets, reps, weight, rest } = planFields(plan)
  const lines = [
    { icon: <LayersIcon />, tone: "plain" as const, ...sets },
    { icon: <RepeatIcon />, tone: "plain" as const, ...reps },
    ...(weight ? [{ icon: <DumbbellIcon />, tone: weight.empty ? ("empty" as const) : ("plain" as const), ...weight }] : []),
  ]
  return (
    <>
      {lines.map(({ icon, label, value, tone, box }) =>
        readOnly ? (
          <PropertyFact key={label} icon={icon} label={label} value={value} tone={tone} />
        ) : (
          <PropertyBoxRow key={label} icon={icon} label={label} value={value} tone={tone}>
            {box}
          </PropertyBoxRow>
        )
      )}
      {readOnly ? (
        <PropertyFact icon={<TimerIcon />} label={rest.label} value={rest.value} />
      ) : (
        <PropertyMenuRow icon={<TimerIcon />} {...rest} />
      )}
    </>
  )
}
