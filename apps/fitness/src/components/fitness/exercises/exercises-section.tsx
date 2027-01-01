import { DumbbellIcon } from "lucide-react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { Chip } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { BodyPartIcon } from "@/components/fitness/body-part-icon"
import { ExerciseRecord } from "@/components/fitness/exercises/exercise-record"
import { EquipmentTicks, equipmentWords, MuscleTicks } from "@/components/fitness/exercises/exercise-values"
import { NewExercise } from "@/components/fitness/exercises/new-exercise-record"
import { useExerciseRecordActions } from "@/components/fitness/exercises/use-exercise-record-actions"
import { FilterChoice } from "@/components/shared/filter-choice"
import { FilterPopover } from "@/components/shared/filter-popover"
import { BoxCell, ChoiceCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, shownRowIds, useRecordsList, type ListColumn } from "@/components/shared/three-panel/records-list"
import { useFolds } from "@/components/crm/crm-table"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { changeExercise, type Exercise } from "@/lib/api/fitness/exercises"
import type { ProgramSummary } from "@/lib/api/fitness/programs"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import {
  BODY_PART_LABELS,
  BODY_PARTS,
  bodyPartOf,
  EQUIPMENT,
  EQUIPMENT_LABELS,
  MOVEMENT_LABELS,
  MOVEMENTS,
  MUSCLE_LABELS,
  MUSCLES,
} from "@/lib/fitness/exercise-catalog"
import type { ProgramsOrder, ProgramsSearch } from "@/lib/fitness/programs-search"
import { ROUTINE_TYPES, routineTypeLabel } from "@/lib/fitness/routine-types"
import type { WeightUnit } from "@/lib/fitness/weights"
import { NONE } from "@/lib/fitness/words"
import { useListSearchNavigate } from "@/lib/nav/list-search"

const GROUPS = BODY_PARTS.map((part) => ({
  key: part,
  label: BODY_PART_LABELS[part],
  has: (exercise: Exercise) => bodyPartOf(exercise.muscles) === part,
}))

const MOVEMENT_OPTIONS = MOVEMENTS.map((value) => ({ value, label: MOVEMENT_LABELS[value] }))

const AT = {
  muscle: "table-cell",
  equipment: "hidden md:hidden @lg:table-cell",
  movement: "hidden md:hidden @3xl:table-cell",
}

/** An exercise's small picture, or its body part's icon when it has none (Tyler, 1 Jan 2027, picks 28 and 56). */
function ExercisePicture({ exercise }: { exercise: Exercise }) {
  return exercise.pictureUrl ? (
    <img src={exercise.pictureUrl} alt="" loading="lazy" className="size-7 shrink-0 rounded-md object-cover" />
  ) : (
    <BodyPartIcon part={bodyPartOf(exercise.muscles)} />
  )
}

/**
 * The Exercises list (Tyler, 1 Jan 2027, Part 19): one routine type at a time,
 * under its body parts. The person's own have their muscle, equipment and
 * movement changed right in the table, and built-in ones only read.
 */
export function ExercisesSection({
  exercises,
  programs,
  unit,
  search,
  frame,
  onChanged,
}: {
  exercises: readonly Exercise[]
  /** The person's own programs, for Add to a day. */
  programs: readonly ProgramSummary[]
  unit: WeightUnit
  search: ProgramsSearch
  frame: CrmFrame
  onChanged: () => Promise<unknown>
}) {
  const setListSearch = useListSearchNavigate()
  const q = search.q ?? ""
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const open = exercises.find((exercise) => exercise.id === search.open)
  // An old link to one exercise shows its own type, whatever the address says of the type.
  const type = search.type ?? (open?.routineType as ProgramsSearch["type"]) ?? "strength"
  const sort: ProgramsOrder = search.order ?? "name"
  const direction = search.direction ?? "asc"

  const value = (exercise: Exercise) => {
    if (sort === "muscle") return exercise.muscles[0] ? MUSCLE_LABELS[exercise.muscles[0]] : "~"
    if (sort === "equipment") return equipmentWords(exercise.equipment) || "~"
    if (sort === "movement") return MOVEMENT_LABELS[exercise.movement]
    return exercise.name.toLowerCase()
  }
  const sign = direction === "asc" ? 1 : -1
  const ofType = exercises.filter((exercise) => exercise.routineType === type)
  const rows = ofType
    .filter((exercise) => words.every((word) => exercise.name.toLowerCase().includes(word)))
    .filter((exercise) => !search.muscle || exercise.muscles.includes(search.muscle))
    .filter((exercise) => !search.equipment || exercise.equipment.includes(search.equipment))
    .filter((exercise) => !search.mine || !exercise.builtIn)
    .filter((exercise) => !search.painful || exercise.avoided)
    .sort((a, b) => {
      const left = value(a)
      const right = value(b)
      return (left < right ? -1 : left > right ? 1 : 0) * sign || a.name.localeCompare(b.name)
    })

  const filterKey = [q, type, search.muscle, search.equipment, search.mine, search.painful].join("|")
  const actions = useExerciseRecordActions({ programs, onChanged })
  const work = useRecordWork({ describeError: getFitnessErrorMessage, refresh: onChanged })
  const folds = useFolds()
  const list = useRecordsList({
    noun: { one: "exercise", many: "exercises" },
    rows,
    // Under the body parts, the first one drawn is the first of Chest.
    shownIds: search.flat ? undefined : shownRowIds(rows, GROUPS, folds),
    openId: search.open,
    filterKey,
    listKey: `${filterKey}|${sort}|${direction}|${search.flat}`,
    work: { ...work, busy: actions.busy },
    describeError: getFitnessErrorMessage,
  })
  const ticked = exercises.filter((exercise) => list.ticked.includes(exercise.id))
  const filters = [search.muscle, search.equipment, search.mine, search.painful].filter(Boolean).length
  const clearFilters = { muscle: undefined, equipment: undefined, mine: undefined, painful: undefined }

  const columns: ListColumn<Exercise, ProgramsOrder>[] = [
    {
      key: "muscle",
      label: "Main muscle",
      column: "preview",
      className: AT.muscle,
      cell: (exercise) => {
        const shown = exercise.muscles[0] ? MUSCLE_LABELS[exercise.muscles[0]] : NONE
        return exercise.builtIn ? (
          shown
        ) : (
          <BoxCell
            label={`Muscles of ${exercise.name}`}
            box={<MuscleTicks key={exercise.id} exerciseId={exercise.id} value={exercise.muscles} onSaved={onChanged} />}
          >
            {shown}
          </BoxCell>
        )
      },
    },
    {
      key: "equipment",
      label: "Equipment",
      column: "preview",
      className: AT.equipment,
      cell: (exercise) => {
        const shown = <span className="block max-w-56 truncate">{equipmentWords(exercise.equipment) || NONE}</span>
        return exercise.builtIn ? (
          shown
        ) : (
          <BoxCell
            label={`Equipment of ${exercise.name}`}
            box={<EquipmentTicks key={exercise.id} exerciseId={exercise.id} value={exercise.equipment} onSaved={onChanged} />}
          >
            {shown}
          </BoxCell>
        )
      },
    },
    {
      key: "movement",
      label: "Movement",
      className: AT.movement,
      cell: (exercise) =>
        exercise.builtIn ? (
          MOVEMENT_LABELS[exercise.movement]
        ) : (
          <ChoiceCell
            label={`Movement of ${exercise.name}`}
            value={exercise.movement}
            options={MOVEMENT_OPTIONS}
            onPick={(movement) => actions.act(() => changeExercise({ action: "set", exerciseId: exercise.id, change: { movement } }))}
          >
            {(movement) => MOVEMENT_LABELS[movement]}
          </ChoiceCell>
        ),
    },
  ]

  return frame({
    ids: list.ids,
    showMiddleFor: filterKey,
    showRightFor: list.showRightFor,
    middle: (
      <RecordsList<Exercise, ProgramsOrder>
        name="fitness-exercises"
        list={list}
        rows={rows}
        heading={{ icon: DumbbellIcon, label: "Exercises" }}
        search={{ value: q, label: "Search exercises by name" }}
        filter={
          <FilterPopover count={filters} onClear={() => setListSearch(clearFilters)} save={null}>
            {/* One type always shows, so this row has no "all" and doesn't count as a filter. */}
            <FilterRow id="exercises-type" label="Routine type">
              <Select value={type} onValueChange={(next) => setListSearch({ type: next, open: undefined })}>
                <SelectTrigger id="exercises-type" className="h-8 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROUTINE_TYPES.map((each) => (
                    <SelectItem key={each.id} value={each.id}>
                      {each.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterRow>
            <FilterChoice
              id="exercises-group"
              label="Group"
              all="By body part"
              value={search.flat}
              options={[{ value: "yes", label: "One list" }]}
              onPick={(flat) => setListSearch({ flat })}
            />
            <FilterChoice
              id="exercises-muscle"
              label="Muscle"
              all="Every muscle"
              value={search.muscle}
              options={MUSCLES.map((muscle) => ({ value: muscle, label: MUSCLE_LABELS[muscle] }))}
              onPick={(muscle) => setListSearch({ muscle })}
            />
            <FilterChoice
              id="exercises-equipment"
              label="Equipment"
              all="Any equipment"
              value={search.equipment}
              options={EQUIPMENT.map((item) => ({ value: item, label: EQUIPMENT_LABELS[item] }))}
              onPick={(equipment) => setListSearch({ equipment })}
            />
            <FilterChoice
              id="exercises-mine"
              label="Whose"
              all="Everyone's"
              value={search.mine}
              options={[{ value: "yes", label: "Yours" }]}
              onPick={(mine) => setListSearch({ mine })}
            />
            <FilterChoice
              id="exercises-painful"
              label="Painful"
              all="Any"
              value={search.painful}
              options={[{ value: "yes", label: "Painful" }]}
              onPick={(painful) => setListSearch({ painful })}
            />
          </FilterPopover>
        }
        primary={<NewExercise routineType={type} />}
        main={{
          label: "Exercise",
          key: "name",
          cell: (exercise) => ({
            name: exercise.name,
            lead: <ExercisePicture exercise={exercise} />,
            children:
              exercise.avoided || !exercise.builtIn ? (
                <span className="flex shrink-0 items-center gap-1">
                  {exercise.builtIn ? null : <Chip muted>Yours</Chip>}
                  {exercise.avoided ? <Chip muted>Painful</Chip> : null}
                </span>
              ) : null,
          }),
        }}
        columns={columns}
        sort={sort}
        direction={direction}
        onSort={(order) => setListSearch({ order, direction: order === sort && direction === "asc" ? "desc" : "asc" })}
        usualSort={{ sort: "name", direction: "asc" }}
        onSortReset={() => setListSearch({ order: undefined, direction: undefined })}
        groups={search.flat ? undefined : GROUPS}
        folds={folds}
        actions={actions.actionsOf}
        rowButtons={false}
        bulk={{ actions: actions.bulk(ticked) }}
        empty={
          words.length || filters ? (
            <NoMatches words={q} noun="exercises" onClear={() => setListSearch({ ...clearFilters, q: undefined })} />
          ) : (
            `No ${routineTypeLabel(type).toLowerCase()} exercises yet. Add your own with New exercise.`
          )
        }
      />
    ),
    right: {
      label: "Exercise",
      showLabel: "Show the exercise",
      content: open ? (
        <ExerciseRecord key={open.id} exercise={open} unit={unit} actions={actions.actionsOf(open)} act={actions.act} onChanged={onChanged} />
      ) : (
        <EmptyRecord title="Exercise" icon={<DumbbellIcon aria-hidden />} line={ofType.length ? NO_MATCH_LINE : "No exercises yet."} hideLabel="Hide the exercise" />
      ),
    },
  })
}
