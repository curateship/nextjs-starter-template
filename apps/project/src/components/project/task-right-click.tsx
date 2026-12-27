import * as React from "react"
import { createPortal } from "react-dom"
import { useRouter } from "@tanstack/react-router"
import { CalendarCheckIcon, CopyIcon, ListChecksIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { saveTask, type TaskCard } from "@/lib/api/project/tasks"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { canDoToday } from "@/lib/project/dates"
import { dayOffNote } from "@/lib/project/days-off"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { saveShown } from "@/lib/project/shown-changes"
import { useDaysOff } from "@/lib/project/use-days-off"

/**
 * A point on the page for a menu or dropdown to open from. It sits in the
 * page's body so no scroller or moved panel shifts it off the mouse.
 */
export const PointAnchor = React.forwardRef<HTMLSpanElement, { x: number; y: number }>(function PointAnchor(
  { x, y, ...props },
  ref
) {
  return createPortal(
    <span ref={ref} aria-hidden {...props} className="pointer-events-none fixed size-0" style={{ left: x, top: y }} />,
    document.body
  )
})

/**
 * Duplicate and Delete for a right-clicked task, the Board card's "..." items.
 * Delete shows only where it is allowed. A task that is overdue or has no date
 * gets "Do today" first (Tyler, 27 Dec 2026), which makes it due today, the
 * same save as picking Today in its Due cell.
 */
export function TaskRightClickMenu({
  at,
  task,
  today,
  onClose,
  canDelete,
  onDuplicate,
  onDelete,
  massSelect,
}: {
  at: { x: number; y: number }
  task: TaskCard
  /** The tab's own today, "YYYY-MM-DD". */
  today: string
  onClose: () => void
  canDelete: boolean
  onDuplicate: () => void
  onDelete: () => void
  /**
   * Mass select near the top, where the list has it (Tyler, 6 Nov 2026: "Add mass
   * select here on right click on tasks"); "Hide select" while it is on.
   */
  massSelect?: { on: boolean; onToggle: () => void }
}) {
  const router = useRouter()
  const [run] = useAsyncAction(getProjectErrorMessage)
  const offersToday = canDoToday(task, today)
  const daysOff = useDaysOff(offersToday)

  function doToday() {
    const note = dayOffNote(daysOff, today, task.assignee)
    void saveShown({
      router,
      taskId: task.id,
      // A new date drops the "Due by" time, as the server does.
      patch: { dueDate: today, dueAt: null },
      save: () => run(() => saveTask({ taskId: task.id, dueDate: today })),
    }).then((ok) => {
      if (ok && note) toast.warning(note)
    })
  }

  return (
    // Not modal, so a right-click on another task moves the menu there in one go.
    // Open while mounted: the page shows it on a right-click and takes it away on close.
    <DropdownMenu open onOpenChange={(open) => (open ? undefined : onClose())} modal={false}>
      <DropdownMenuTrigger asChild>
        <PointAnchor x={at.x} y={at.y} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-44" onCloseAutoFocus={(event) => event.preventDefault()}>
        {offersToday ? (
          <DropdownMenuItem onSelect={doToday}>
            <CalendarCheckIcon className="size-4" />
            Do today
          </DropdownMenuItem>
        ) : null}
        {massSelect ? (
          <DropdownMenuItem onSelect={massSelect.onToggle}>
            <ListChecksIcon className="size-4" />
            {massSelect.on ? "Hide select" : "Mass select"}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onSelect={onDuplicate}>
          <CopyIcon className="size-4" />
          Duplicate
        </DropdownMenuItem>
        {canDelete ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2Icon className="size-4" />
              Delete
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
