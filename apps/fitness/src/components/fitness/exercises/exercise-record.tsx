import { ActivityIcon, CalendarDaysIcon, DumbbellIcon, ImageIcon, MoveIcon, StickyNoteIcon, TagIcon, TimerIcon, TrendingUpIcon, TrophyIcon, WeightIcon } from "lucide-react"
import { useNavigate } from "@tanstack/react-router"

import { RecordFrame } from "@/components/crm/record-frame"
import { BodyPartIcon } from "@/components/fitness/body-part-icon"
import { EquipmentTicks, equipmentWords, MuscleTicks, muscleWords } from "@/components/fitness/exercises/exercise-values"
import { ImageUpload } from "@/components/shared/image-upload"
import { PropertyBoxRow, PropertyButton, PropertyFact, PropertyLong, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { ErrorRow } from "@/components/ui/error-row"
import { changeExercise, loadExerciseUseFor, type Exercise } from "@/lib/api/fitness/exercises"
import { countWords } from "@/lib/fitness/calisthenics"
import { WEEKDAY_NAMES } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { bodyPartOf, EXERCISE_CATALOG, harderVersionOf, MOVEMENT_LABELS, MOVEMENTS, type Movement } from "@/lib/fitness/exercise-catalog"
import { routineTypeLabel } from "@/lib/fitness/routine-types"
import { formatWeight, type WeightUnit } from "@/lib/fitness/weights"
import { NONE } from "@/lib/fitness/words"
import { useLoad } from "@/lib/hooks/use-load"

const NAME_MAX = 80
const NOTE_MAX = 300
const MOVEMENT_OPTIONS = MOVEMENTS.map((value) => ({ value, label: MOVEMENT_LABELS[value] }))

/** What its sets count, in words. */
function countsWords(exercise: Exercise) {
  if (exercise.routineType === "calisthenics") return exercise.isTimed ? "Seconds held" : "Reps, no weight"
  return exercise.isBodyweight ? "Your bodyweight, plus anything added" : "The bar or the weights"
}

/**
 * One exercise of the library (Tyler, 1 Jan 2027, Part 19): what it works and
 * needs, the person's best set, and the days of their active program it is on
 * (pick 52). Each line of their own exercise changes by a click and saves by
 * itself. A built-in one only reads, apart from the painful mark.
 */
export function ExerciseRecord({
  exercise,
  unit,
  actions,
  act,
  onChanged,
}: {
  exercise: Exercise
  unit: WeightUnit
  actions: RecordAction[]
  act: (work: () => Promise<unknown>) => Promise<boolean>
  onChanged: () => Promise<unknown>
}) {
  const navigate = useNavigate()
  const { id: exerciseId, builtIn } = exercise
  const calisthenics = exercise.routineType === "calisthenics"
  const use = useLoad(() => loadExerciseUseFor(exerciseId), getFitnessErrorMessage, { keys: [exerciseId], remember: `fitness-exercise-use-${exerciseId}` })
  const set = (change: Extract<Parameters<typeof changeExercise>[0], { action: "set" }>["change"]) =>
    act(() => changeExercise({ action: "set", exerciseId, change }))

  const harderSlug = harderVersionOf(exercise.slug)
  const harder = harderSlug ? EXERCISE_CATALOG.find((entry) => entry.slug === harderSlug)?.name : undefined
  const muscles = { icon: <ActivityIcon />, label: "Muscles", value: muscleWords(exercise.muscles) || NONE, tone: exercise.muscles.length ? ("plain" as const) : ("empty" as const) }
  const equipment = { icon: <DumbbellIcon />, label: "Equipment", value: equipmentWords(exercise.equipment) || NONE, tone: exercise.equipment.length ? ("plain" as const) : ("empty" as const) }
  const movement = { icon: <MoveIcon />, label: "Movement", value: MOVEMENT_LABELS[exercise.movement] }
  const counts = { icon: calisthenics ? <TimerIcon /> : <WeightIcon />, label: calisthenics ? "Counts" : "Weight", value: countsWords(exercise) }

  const best = use.data?.best
  const bestWords = !best
    ? NONE
    : best.measure === "load"
      ? `${formatWeight(best.heaviestKg, unit)}, ${formatWeight(best.oneRepMaxKg, unit)} one-rep max`
      : countWords(best.mostReps, best.measure)
  const days = [...(use.data?.days ?? [])].sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7))
  const program = use.data?.program

  return (
    <RecordFrame
      avatar={
        exercise.pictureUrl ? { picture: <img src={exercise.pictureUrl} alt="" className="size-full object-cover" /> } : <BodyPartIcon part={bodyPartOf(exercise.muscles)} />
      }
      title={exercise.name}
      line={`${builtIn ? "Built in" : "Yours"}. ${routineTypeLabel(exercise.routineType)}.`}
      hideLabel="Hide the exercise"
      onRename={
        builtIn
          ? undefined
          : async (name) => {
              if (!(await set({ name: name.slice(0, NAME_MAX) }))) throw new Error("Not saved")
            }
      }
      body={
        <RecordDetails storageId="fitness-library-exercise-details">
          <PropertyRows>
            {builtIn ? (
              <>
                <PropertyFact {...muscles} />
                <PropertyFact {...equipment} />
                <PropertyFact {...movement} />
                <PropertyFact {...counts} />
              </>
            ) : (
              <>
                <PropertyBoxRow {...muscles}>
                  <MuscleTicks exerciseId={exerciseId} value={exercise.muscles} onSaved={onChanged} />
                </PropertyBoxRow>
                <PropertyBoxRow {...equipment}>
                  <EquipmentTicks exerciseId={exerciseId} value={exercise.equipment} onSaved={onChanged} />
                </PropertyBoxRow>
                <PropertyMenuRow {...movement} options={MOVEMENT_OPTIONS} selected={exercise.movement} onPick={(next) => void set({ movement: next as Movement })} />
                <PropertyMenuRow
                  {...counts}
                  options={
                    calisthenics
                      ? [
                          { value: "no", label: "Reps, no weight" },
                          { value: "yes", label: "Seconds held" },
                        ]
                      : [
                          { value: "no", label: "The bar or the weights" },
                          { value: "yes", label: "Your bodyweight, plus anything added" },
                        ]
                  }
                  selected={(calisthenics ? exercise.isTimed : exercise.isBodyweight) ? "yes" : "no"}
                  onPick={(next) => void set(calisthenics ? { isTimed: next === "yes" } : { isBodyweight: next === "yes" })}
                />
              </>
            )}
            {harder ? <PropertyFact icon={<TrendingUpIcon />} label="Harder version" value={harder} /> : null}
            {use.data ? (
              <>
                {best && program ? (
                  <PropertyButton
                    icon={<TrophyIcon />}
                    label="Your best"
                    value={bestWords}
                    onClick={() => void navigate({ to: "/programs/$programId", params: { programId: program.id }, search: { view: "progress", open: exerciseId } })}
                  />
                ) : (
                  <PropertyFact icon={<TrophyIcon />} label="Your best" value={bestWords} tone={best ? "plain" : "empty"} />
                )}
                {program && days.length ? (
                  <PropertyLong icon={<CalendarDaysIcon />} label="On" tip={`The days of ${program.name}, your active program.`}>
                    {days.map((day) => (
                      <button
                        key={day.weekday}
                        type="button"
                        className="w-fit max-w-full cursor-pointer truncate rounded-sm text-left hover:underline hover:underline-offset-2"
                        onClick={() => void navigate({ to: "/programs/$programId", params: { programId: program.id }, search: { day: day.weekday } })}
                      >
                        {WEEKDAY_NAMES[day.weekday]}, {day.name}
                      </button>
                    ))}
                  </PropertyLong>
                ) : (
                  <PropertyFact icon={<CalendarDaysIcon />} label="On" value={program ? "No day yet" : "No active program"} tone="empty" />
                )}
              </>
            ) : null}
            {exercise.avoided ? (
              <PropertyTextRow
                icon={<StickyNoteIcon />}
                label="What hurts"
                shown={exercise.avoidNote || "Say what hurts"}
                tone={exercise.avoidNote ? "plain" : "empty"}
                value={exercise.avoidNote}
                maxLength={NOTE_MAX}
                placeholder="Left knee at the bottom"
                onCommit={(note) => void act(() => changeExercise({ action: "avoid", exerciseId, note }))}
              />
            ) : null}
            {builtIn ? null : (
              <PropertyLong icon={<ImageIcon />} label="Picture" stacked>
                <ImageUpload
                  label="Picture"
                  showLabel={false}
                  value={exercise.pictureUrl ?? ""}
                  aspect="square"
                  emptyLabel="Add a picture"
                  className="max-w-28"
                  onChange={(url) => void set({ pictureUrl: url || null })}
                />
              </PropertyLong>
            )}
            <PropertyFact icon={<TagIcon />} label="Routine type" value={routineTypeLabel(exercise.routineType)} />
          </PropertyRows>
          {use.error ? <ErrorRow message={use.error} onRetry={use.retry} className="pt-2" /> : null}
          {exercise.avoided ? <p className="pt-2 text-sm text-muted-foreground">It's on your pain list, so Swap never offers it.</p> : null}
        </RecordDetails>
      }
      footer={<RecordFooter kind="fitness-library-exercise" defaults={["add-to-day", "painful"]} label={`More for ${exercise.name}`} actions={actions} />}
    />
  )
}
