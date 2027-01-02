import type * as React from "react"
import { ArrowDownIcon, ArrowUpIcon, CalendarIcon, HistoryIcon, Link2Icon, TriangleAlertIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { BodyPartIcon } from "@/components/fitness/body-part-icon"
import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { OwnCover } from "@/components/fitness/own-cover"
import { groupByBodyPart } from "@/components/fitness/program/day-groups"
import { useExerciseActions } from "@/components/fitness/program/exercise-actions"
import { PlanRows } from "@/components/fitness/program/plan-rows"
import { useRowChange } from "@/components/fitness/program/use-row-change"
import { useOpenProgramMenu } from "@/components/fitness/program/program-menu-context"
import { TONE } from "@/components/fitness/status-tones"
import { useShowLeftPanel } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import type { DayExercise, WeekDay } from "@/lib/api/fitness/programs"
import { countWords, measureOf } from "@/lib/fitness/calisthenics"
import { harderVersionOf, bodyPartOf } from "@/lib/fitness/exercise-catalog"
import { lightWeekWeight } from "@/lib/fitness/light-week"
import { formatWeight, roundToStep } from "@/lib/fitness/weights"
import { NONE, setWords } from "@/lib/fitness/words"
import { cn } from "@/lib/utils"

/** One line of Next time: an arrow in its tone, what has to happen, and the weight it leads to. */
function NextTimeRow({ tone, text, value }: { tone: keyof typeof TONE; text: string; value: string }) {
  const Icon = tone === "positive" ? ArrowUpIcon : ArrowDownIcon
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 first:pt-0 last:pb-0">
      <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-md", TONE[tone])}>
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-20 flex-1 text-sm text-muted-foreground">{text}</span>
      <span className="text-sm font-semibold tabular-nums">{value}</span>
    </li>
  )
}

/** Says a program's weights or moves stay as they are, with the way to the rule that decides it for whoever can change it. */
function RulesOff({ canChange, button, children }: { canChange: boolean; button: string; children: React.ReactNode }) {
  const openMenu = useOpenProgramMenu()
  const showLeft = useShowLeftPanel()
  return (
    <div className="grid justify-items-start gap-3">
      <p className="text-sm text-muted-foreground">{children}</p>
      {canChange && openMenu ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            showLeft?.()
            openMenu("rules")
          }}
        >
          {button}
        </Button>
      ) : null}
    </div>
  )
}

/**
 * An exercise of the week, opened on the right from the Board, List or Day, in the one
 * shape every open record has (Tyler, 1 Jan 2027, part 5): Details, with two
 * tabs. General has its sets, reps, weight and rest, changing with a click and
 * saving themselves. Next time says what happens to it next, in numbers. Then a
 * grey footer with what can be done to it.
 *
 * A Calisthenics move has a rep range instead of a weight, and Next time says
 * which harder version it steps up to (Tyler, 21 Oct 2026). One's own exercise
 * lies over its own picture.
 */
export function DayExercisePanel({
  page,
  day,
  row: saved,
  go,
}: Pick<ProgramViewProps, "page" | "go"> & { day: WeekDay; row: DayExercise }) {
  const actionsOf = useExerciseActions({ page, go })
  const { row, change } = useRowChange(saved)
  const exercise = page.exercises.find((entry) => entry.id === row.exerciseId)
  const name = exercise?.name ?? "Exercise"
  const unit = page.preferences.unit
  const canChange = !page.program.archived
  const calisthenics = page.program.routineType === "calisthenics"
  const measure = measureOf(exercise)
  const shown = groupByBodyPart(day.exercises, new Map(page.exercises.map((entry) => [entry.id, entry]))).flatMap(
    (group) => group.rows
  )
  const position = shown.findIndex((entry) => entry.id === row.id) + 1
  const last = page.lastTimes[row.exerciseId]
  const light = lightWeekWeight(page, row.weightKg, exercise?.isBodyweight ?? false)

  return (
    <OwnCover url={exercise?.builtIn ? null : exercise?.pictureUrl}>
      <RecordFrame
        avatar={<BodyPartIcon part={bodyPartOf(exercise?.muscles ?? [])} />}
        title={name}
        line={`Exercise ${position} of ${day.exercises.length} · ${day.name}`}
        hideLabel="Hide the exercise"
        body={
          <>
            <RecordDetails
              storageId="fitness-exercise-details"
              tabs={[
                {
                  key: "general",
                  name: "General",
                  lines: (
                    <PropertyRows>
                      <PlanRows
                        row={row}
                        exercise={exercise}
                        page={page}
                        readOnly={!canChange}
                        weekLine={light === null ? null : `${formatWeight(light, unit)} this week`}
                        onChange={change}
                      />
                      <PropertyFact
                        icon={<HistoryIcon />}
                        label="Last time"
                        value={last ? setWords(last, unit, exercise?.isBodyweight, measure) : NONE}
                        tone={last ? "plain" : "empty"}
                      />
                      {row.groupKey ? <PropertyFact icon={<Link2Icon />} label="Superset" value="Yes" tip="Done back to back with the exercises beside it, with one rest after the last of them." /> : null}
                      {exercise?.avoided ? (
                        <PropertyFact icon={<TriangleAlertIcon />} label="Painful" value={exercise.avoidNote || "Yes"} tone="missing" />
                      ) : null}
                      <PropertyFact icon={<CalendarIcon />} label="Day" value={day.name} />
                    </PropertyRows>
                  ),
                },
                {
                  key: "next",
                  name: "Next time",
                  lines: calisthenics ? (
                    <CalisthenicsNext page={page} row={row} canChange={canChange} />
                  ) : (
                    <WeightNext page={page} row={row} isBodyweight={exercise?.isBodyweight ?? false} canChange={canChange} />
                  ),
                },
              ]}
            />
            {exercise?.avoided ? (
              <RecordNotice>{name} is on {page.program.mine ? "your" : "their"} pain list. Swaps leave it out.</RecordNotice>
            ) : null}
          </>
        }
        footer={
          <RecordFooter
            kind="fitness-exercise"
            defaults={["progress", "swap"]}
            label={`More for ${name}`}
            actions={actionsOf(day, saved)}
          />
        }
      />
    </OwnCover>
  )
}

type NextProps = { page: ProgramViewProps["page"]; row: DayExercise; canChange: boolean }

function WeightNext({ page, row, isBodyweight, canChange }: NextProps & { isBodyweight: boolean }) {
  const { strength, preferences } = page
  const { unit, stepKg } = preferences
  if (!strength.autoIncrease) {
    return (
      <RulesOff canChange={canChange} button="Weight rules">
        Automatic changes are off for this program, so {isBodyweight ? "the added weight" : "it"} stays at{" "}
        {formatWeight(row.weightKg, unit)} until you change it.
      </RulesOff>
    )
  }
  const down = Math.max(0, roundToStep(row.weightKg * (1 - strength.dropPercent / 100), stepKg))
  const missesLeft = Math.max(strength.missesBeforeDrop - row.missStreak, 1)
  return (
    <ul className="divide-y">
      <NextTimeRow
        tone="positive"
        text={`Hit all ${row.sets} sets of ${row.reps}`}
        value={formatWeight(row.weightKg + strength.increaseKg, unit)}
      />
      <NextTimeRow
        tone="warning"
        text={missesLeft === 1 ? "Miss reps once more" : `Miss reps ${missesLeft} sessions in a row`}
        value={formatWeight(down, unit)}
      />
      {row.missStreak > 0 ? (
        <li className="pt-3 text-[13px] text-muted-foreground">
          Reps were missed {row.missStreak} {row.missStreak === 1 ? "session" : "sessions"} in a row so far.
        </li>
      ) : null}
    </ul>
  )
}

function CalisthenicsNext({ page, row, canChange }: NextProps) {
  const exercise = page.exercises.find((entry) => entry.id === row.exerciseId)
  const measure = measureOf(exercise)
  const { autoStepUp, sessionsToStep } = page.calisthenics
  if (!autoStepUp) {
    return (
      <RulesOff canChange={canChange} button="Step-up rules">
        Stepping up is off for this program, so the move and its range stay as they are until you change them.
      </RulesOff>
    )
  }
  const from = row.repsMin ?? row.reps
  const to = row.repsMax ?? row.reps + 4
  const harderSlug = harderVersionOf(exercise?.slug ?? null)
  const harder = harderSlug ? page.exercises.find((entry) => entry.slug === harderSlug) : undefined
  return (
    <ul className="divide-y">
      <li className="pb-3 text-[13px] text-muted-foreground">
        The next session aims for {countWords(Math.min(to, Math.max(from, row.reps)), measure)} a set.
      </li>
      <NextTimeRow
        tone="positive"
        text={sessionsToStep > 1 ? `Every set at ${to}, ${sessionsToStep} sessions in a row` : `Every set at ${to}`}
        value={harder ? harder.name : countWords(to + 1, measure)}
      />
      <NextTimeRow tone="warning" text={`Any set short of ${to}: next time aims one more than your lowest set`} value="Same move" />
    </ul>
  )
}
