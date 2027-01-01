import { useRouter } from "@tanstack/react-router"

import { DueDayPicker } from "@/components/project/due-day-picker"
import { NewQuestion, NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import { addMilestone } from "@/lib/api/project/projects"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { LIMITS } from "@/lib/project/rules"

type Values = { name: string; dueDate: string | null }
const EMPTY: Values = { name: "", dueDate: null }

/**
 * New milestone, in the shell's New dropdown: a name and a date, then the new
 * one opens. What is typed stays after a click outside.
 */
export function NewMilestone({
  projectId,
  onCreated,
  ...opened
}: {
  projectId: string
  onCreated: (milestoneId: string) => void
  /** Given together by a list that opens it from somewhere else too. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const router = useRouter()
  return (
    <NewRecord<Values, string>
      noun="milestone"
      {...opened}
      empty={EMPTY}
      missing={({ name }) => (name.trim() ? {} : { name: "Give the milestone a name." })}
      describeError={getProjectErrorMessage}
      create={async ({ name, dueDate }) => {
        const { id } = await addMilestone({ projectId, name: name.trim(), dueDate })
        await router.invalidate()
        return id
      }}
      onCreated={onCreated}
    >
      {(form) => (
        <>
          <NewText
            form={form}
            name="name"
            label="Name"
            hint="Put tasks in it with Add task on the milestone, or with Milestone in a task's Details."
            max={LIMITS.milestoneName}
            example="Design signed off"
            autoFocus
          />
          <NewQuestion form={form} name="dueDate" label="Date">
            <DueDayPicker
              id={form.id("dueDate")}
              value={form.values.dueDate}
              placeholder="No date"
              clearLabel="Clear the milestone's date"
              onChange={(dueDate) => form.set({ dueDate })}
            />
          </NewQuestion>
        </>
      )}
    </NewRecord>
  )
}

/** The same dropdown opened by a right-click: its button stands unseen where the mouse was. */
export function NewMilestoneAt({ at, ...props }: React.ComponentProps<typeof NewMilestone> & { at: { x: number; y: number } }) {
  return (
    <div aria-hidden className="pointer-events-none fixed size-0 overflow-hidden opacity-0" style={{ left: at.x, top: at.y }}>
      <NewMilestone {...props} />
    </div>
  )
}
