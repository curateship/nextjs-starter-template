import * as React from "react"
import { CheckIcon } from "lucide-react"
import { toast } from "sonner"

import { DayChoices } from "@/components/project/due-day-picker"
import { DueChip, PersonChip, PriorityChip, ProjectChip, ProjectDot, StatusBadge, StatusDot } from "@/components/project/task-bits"
import { AssigneeChoices, StatusChoices } from "@/components/project/task-choices"
import { ChoiceCell } from "@/components/shared/table-cells"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { moveProjectTask, saveTask, type TaskCard } from "@/lib/api/project/tasks"
import { longDayLabel } from "@/lib/project/days"
import { dayOffNote } from "@/lib/project/days-off"
import { TASK_PRIORITIES, TASK_PRIORITY_LABEL, TASK_STATUS_LABEL, type ProjectColor, isOpenStatus } from "@/lib/project/rules"
import { useDaysOff } from "@/lib/project/use-days-off"
import { useTaskChange } from "@/lib/project/use-task-change"

/**
 * The List's Status, Priority, Assigned to and Due cells, and the status dot
 * before each title, each opening a dropdown that changes that one thing on
 * the task (Tyler, 19 Oct 2026). They save the way the task's own panel does:
 * Stuck asks why first, handing the task to someone else asks for an
 * optional note and waits for them to accept, and a refusal names its reason.
 * The new value shows on the click and goes back if the save is refused
 * (`lib/project/shown-changes.ts`).
 */

/** The cell's own look, kept, with a hover that says it can be clicked. */
const CELL_TRIGGER =
  "-mx-1.5 inline-flex min-h-7 max-w-[calc(100%+0.75rem)] cursor-pointer items-center gap-2 rounded-md px-1.5 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-expanded:bg-muted"

/** The status, as its badge in the Status column or as a dot before the title. */
export function StatusCellMenu({ task, look }: { task: TaskCard; look: "badge" | "dot" }) {
  const { changeOf, busy } = useTaskChange()
  return (
    <StatusChoices task={task} change={changeOf(task.id)} busy={busy}>
      {() => (
        <button
          type="button"
          disabled={busy}
          aria-label={`Status: ${TASK_STATUS_LABEL[task.status]}. Change it`}
          className={
            look === "dot"
              ? // A bigger target than the dot itself.
                "-ml-1 flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-expanded:bg-muted"
              : CELL_TRIGGER
          }
        >
          {look === "dot" ? <StatusDot status={task.status} className="size-2.5" /> : <StatusBadge status={task.status} />}
        </button>
      )}
    </StatusChoices>
  )
}

export function PriorityCellMenu({ task }: { task: TaskCard }) {
  const { changeOf } = useTaskChange()
  return (
    <ChoiceCell
      label={`Priority: ${TASK_PRIORITY_LABEL[task.priority]}. Change it`}
      value={task.priority}
      options={TASK_PRIORITIES.map((priority) => ({ value: priority, label: TASK_PRIORITY_LABEL[priority] }))}
      onPick={(priority) =>
        priority === task.priority ? undefined : changeOf(task.id)(() => saveTask({ taskId: task.id, priority }), { priority })
      }
    >
      {(priority) => <PriorityChip priority={priority} />}
    </ChoiceCell>
  )
}

/** A project a task can move to, under its team's name where the list spans teams. */
export type ProjectChoice = { id: string; name: string; color: ProjectColor; group: string | null }

/**
 * The task's project as a chip that moves it to another project (Tyler,
 * 23 Oct 2026: "I should be able to select a project in the project col and
 * the text there to be in a chip form"). The dropdown lists every choice in
 * its order, under group names, with the task's own project ticked. The move
 * is the task's own Move to project, so its chat and files go with it.
 */
export function ProjectCellMenu({
  task,
  project,
  choices,
}: {
  task: TaskCard
  project: { name: string; color: ProjectColor }
  choices: ProjectChoice[]
}) {
  const { changeOf, busy } = useTaskChange()
  const groups = [...new Set(choices.map((choice) => choice.group))]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" disabled={busy} aria-label={`Project: ${project.name}. Move it`} className={CELL_TRIGGER}>
          <ProjectChip name={project.name} color={project.color} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56 p-0">
        <ScrollArea className="min-h-0" viewportClassName="max-h-72">
          <div className="p-1">
            {groups.map((group) => (
              <React.Fragment key={group ?? "all"}>
                {group ? <DropdownMenuLabel className="text-xs text-muted-foreground">{group}</DropdownMenuLabel> : null}
                {choices
                  .filter((choice) => choice.group === group)
                  .map((choice) => {
                    const here = choice.id === task.projectId
                    return (
                      <DropdownMenuItem
                        key={choice.id}
                        role="menuitemcheckbox"
                        aria-checked={here}
                        // No message: the chip itself shows where it went (Tyler, 23 Oct 2026).
                        onSelect={() =>
                          here
                            ? undefined
                            : void changeOf(task.id)(() => moveProjectTask(task.id, choice.id), {
                                projectId: choice.id,
                                projectName: choice.name,
                              })
                        }
                      >
                        <ProjectDot color={choice.color} />
                        <span className="min-w-0 flex-1 truncate">{choice.name}</span>
                        {here ? <CheckIcon className="size-4" /> : null}
                      </DropdownMenuItem>
                    )
                  })}
              </React.Fragment>
            ))}
          </div>
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Who the task is for, as from the task's own panel. */
export function AssigneeCellMenu({
  task,
  people,
  myUserId,
}: {
  task: TaskCard
  /** The project's members. */
  people: { id: string; name: string; avatarUrl?: string }[]
  myUserId?: string
}) {
  const { changeOf, busy } = useTaskChange()
  return (
    <AssigneeChoices task={task} change={changeOf(task.id)} busy={busy} people={people} myUserId={myUserId}>
      {() => (
        <button
          type="button"
          disabled={busy}
          aria-label={`Assigned to ${task.assignee?.name ?? "nobody"}. Change it`}
          className={CELL_TRIGGER}
        >
          <PersonChip person={task.assignee} />
        </button>
      )}
    </AssigneeChoices>
  )
}

/** A day in a cell, picked from Project's own month with Today, Tomorrow and the rest above it. */
export function DayCellMenu({
  label,
  day,
  clearLabel,
  disabled,
  onOpen,
  onPick,
  children,
}: {
  label: string
  day: string | null
  clearLabel: string
  disabled?: boolean
  onOpen?: () => void
  onPick: (day: string | null) => void
  children: React.ReactNode
}) {
  const [open, setOpen] = React.useState(false)
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) onOpen?.()
      }}
    >
      <PopoverTrigger asChild>
        <button type="button" disabled={disabled} aria-label={label} className={CELL_TRIGGER}>
          {children}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={16} className="w-auto gap-0 p-0">
        <DayChoices
          value={day}
          quickOn={open}
          clearLabel={clearLabel}
          onPick={(next) => {
            setOpen(false)
            if (next !== day) onPick(next)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

/** The due date: none, one of the quick days, or any day on the calendar. */
export function DueCellMenu({ task }: { task: TaskCard }) {
  const { changeOf, busy } = useTaskChange()
  const [opened, setOpened] = React.useState(false)
  const daysOff = useDaysOff(opened)

  function pick(dueDate: string | null) {
    // A new date drops the "Due by" time, as the server does. The picker has closed, so a day off is said once the date has saved (Seven features, part 1).
    const note = !isOpenStatus(task.status) ? null : dayOffNote(daysOff, dueDate, task.assignee)
    void changeOf(task.id)(() => saveTask({ taskId: task.id, dueDate }), { dueDate, dueAt: null }).then((ok) => {
      if (ok && note) toast.warning(note)
    })
  }

  return (
    <DayCellMenu
      label={`Due ${task.dueDate ? longDayLabel(task.dueDate) : "date: none"}. Change it`}
      day={task.dueDate}
      clearLabel="Clear the due date"
      disabled={busy}
      onOpen={() => setOpened(true)}
      onPick={pick}
    >
      <DueChip dueDate={task.dueDate} dueAt={task.dueAt} status={task.status} />
    </DayCellMenu>
  )
}
