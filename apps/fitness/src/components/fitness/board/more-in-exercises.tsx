import * as React from "react"

import { ActionButton } from "@/components/fitness/actions-menu"
import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { ExerciseList } from "@/components/fitness/exercise-picker"
import { MoveToDayView } from "@/components/fitness/program/exercise-actions"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { SearchIcon } from "lucide-react"
import type { Exercise } from "@/lib/api/fitness/exercises"
import { changeBoard } from "@/lib/api/fitness/programs"
import { NO_BOARD_FILTERS, nameFits } from "@/lib/fitness/board"
import { usualSets } from "@/lib/fitness/usual-sets"

/** Picks one of the exercises a search found that aren't on the week, then the day it goes on. */
function PickDay({ page, go, found, ...dropdown }: ActionView & Pick<ProgramViewProps, "page" | "go"> & { found: Exercise[] }) {
  const [picked, setPicked] = React.useState<Exercise | null>(found.length === 1 ? found[0] : null)
  const [act] = useProgramAction()
  const calisthenics = page.program.routineType === "calisthenics"
  if (picked) {
    return (
      <MoveToDayView
        {...dropdown}
        back={found.length > 1}
        onLeave={found.length > 1 ? () => setPicked(null) : dropdown.onLeave}
        title={`Add ${picked.name} to`}
        page={page}
        act={act}
        onMove={async (weekday) => {
          const items = [{ exerciseId: picked.id, ...usualSets(picked, calisthenics), weightKg: 0 }]
          const { ids } = await changeBoard({ action: "add", programId: page.program.id, weekday, items })
          go({ day: weekday, open: ids?.[0] }, { replace: true })
        }}
      />
    )
  }
  return (
    <DropdownView title="More in Exercises" back={dropdown.back} onLeave={dropdown.onLeave}>
      <ExerciseList exercises={found} onPick={setPicked} />
    </DropdownView>
  )
}

/**
 * Under the header of Board and List while a search or Filter is on: what was
 * asked when nothing on the week matches, and "3 more in Exercises" for ones
 * that could be added (Tyler, 1 Jan 2027, pick 62).
 */
export function SearchLine({ page, search, go, none }: ProgramViewProps & { /** Nothing on the week matches. */ none: boolean }) {
  const onWeek = new Set([...page.week.flatMap((day) => day.exercises), ...page.ideas].map((row) => row.exerciseId))
  const found =
    search.find && !page.program.archived
      ? page.exercises.filter((exercise) => !onWeek.has(exercise.id) && nameFits(exercise.name, search.find))
      : []
  if (!none && found.length === 0) return null
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-center gap-3 border-b px-5 py-2 text-sm text-muted-foreground">
      {none ? <NoMatches words={search.find ?? ""} noun="exercises" onClear={() => go(NO_BOARD_FILTERS, { replace: true })} /> : null}
      {found.length ? (
        <ActionButton
          variant="outline"
          size="sm"
          action={{
            tick: "more",
            label: `${found.length} more in Exercises`,
            icon: SearchIcon,
            view: (dropdown) => <PickDay {...dropdown} page={page} go={go} found={found} />,
          }}
        >
          {found.length} more in Exercises
        </ActionButton>
      ) : null}
    </div>
  )
}
