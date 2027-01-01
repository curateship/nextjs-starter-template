import * as React from "react"
import { PlusIcon } from "lucide-react"

import { draftOf } from "@/components/fitness/exercises/exercise-draft"
import { ExerciseFields } from "@/components/fitness/exercises/exercise-fields"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { IconButton } from "@/components/fitness/icon-button"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { ScrollArea } from "@/components/ui/scroll-area"
import { changeExercise } from "@/lib/api/fitness/exercises"
import type { RoutineTypeId } from "@/lib/fitness/routine-types"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { showErrorToast } from "@/lib/toast/error-toast"

/** New exercise, in a dropdown from its button: one of the person's own, which only they see. It opens once it is made. */
export function NewExercise({ routineType, left = false }: { routineType: RoutineTypeId; left?: boolean }) {
  const setListSearch = useListSearchNavigate()
  const [open, setOpen] = React.useState(false)
  const [draft, setDraft] = React.useState(() => draftOf(null, routineType))
  const [nameInvalid, setNameInvalid] = React.useState(false)
  const [act, busy] = useProgramAction()

  async function create() {
    const name = draft.name.trim()
    if (!name) {
      setNameInvalid(true)
      return showErrorToast("Give the exercise a name.")
    }
    let made: string | undefined
    if (!(await act(async () => (made = (await changeExercise({ action: "create", input: { ...draft, name, pictureUrl: draft.pictureUrl || null } })).id)))) return
    setOpen(false)
    setDraft(draftOf(null, routineType))
    // The list shows its own type, and a search would hide the new one.
    setListSearch({ type: draft.routineType === "strength" ? undefined : draft.routineType, q: undefined, open: made })
  }

  return (
    <NewRecordDropdown
      label="New exercise"
      open={open}
      onOpenChange={(next) => {
        if (next && !draft.name) setDraft(draftOf(null, routineType))
        setOpen(next)
      }}
      submitLabel="Create exercise"
      busy={busy}
      align={left ? "start" : "end"}
      wide
      onSubmit={() => void create()}
      trigger={
        left ? (
          <IconButton label="New exercise">
            <PlusIcon />
          </IconButton>
        ) : (
          <DashboardToolbarButton type="button">
            <PlusIcon className="size-4" />
            New exercise
          </DashboardToolbarButton>
        )
      }
    >
      {/* The fields scroll between the top and the button, so a phone reaches both. 5rem is the button and its gaps. */}
      <ScrollArea className="-mx-1" viewportClassName="max-h-[max(10rem,calc(var(--radix-popover-content-available-height)-5rem))]">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-1">
          <ExerciseFields
            draft={draft}
            nameInvalid={nameInvalid}
            onChange={(next) => {
              if (next.name.trim()) setNameInvalid(false)
              setDraft(next)
            }}
          />
        </div>
      </ScrollArea>
    </NewRecordDropdown>
  )
}
