import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { Loader2Icon } from "lucide-react"

import { CatchUp } from "@/components/project/catch-up"
import { HandToSelect } from "@/components/project/hand-to-select"
import { TaskList } from "@/components/project/task-list"
import { KeepDateView } from "@/components/project/task-questions"
import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { AdminAttention } from "@/lib/api/project/admin-dashboard"
import { answerMoreTaskTime, assignProjectTask, type TaskCard } from "@/lib/api/project/tasks"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { acceptEach } from "@/lib/project/accept-tasks"
import { ATTENTION_HEADINGS, ATTENTION_LABEL } from "@/lib/project/attention-headings"
import { dayLabel } from "@/lib/project/days"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { useShownTasks } from "@/lib/project/shown-changes"
import { filterTasks, hasTaskFilters, type TaskFilters } from "@/lib/project/task-filters"
import { useTaskChange } from "@/lib/project/use-task-change"

const GROUPS = ATTENTION_HEADINGS.map((key) => ({ key, label: ATTENTION_LABEL[key] }))

/**
 * The Needs you tab, second on the site admin's My dashboard and on the Team
 * dashboard (Shell look, parts 9 and 33): every task that waits on them, under
 * its heading, the longest wait first. Its last column says why: Yes and No on
 * an ask for more time, Hand to on a task with nobody on it, or how long a task
 * has been so. Accept all sits on "Handed to you", and Catch up on "Overdue",
 * where it moves the site admin's own overdue tasks and no one else's. One save
 * waits on its own row only; the other rows stay usable (Tyler, 6 Nov 2026).
 */
export function NeedsYou({
  attention,
  filters,
  onClearFilters,
  teamOf,
  catchUp = [],
  ...table
}: {
  attention: AdminAttention
  filters: TaskFilters
  onClearFilters: () => void
  /** The task's own team, which Hand to asks who has room. */
  teamOf: (projectId: string) => string | undefined
  /** The site admin's own overdue tasks. */
  catchUp?: TaskCard[]
} & Pick<
  React.ComponentProps<typeof TaskList>,
  | "foldsKey"
  | "onOpenTask"
  | "openTaskId"
  | "onRows"
  | "bulk"
  | "showAssignee"
  | "projectColumn"
  | "myUserId"
  | "onDelete"
  | "canDelete"
  | "massSelect"
  | "selectedSlot"
>) {
  const router = useRouter()
  const [run, accepting] = useAsyncAction(getProjectErrorMessage)
  const { changeOf } = useTaskChange()
  const [saving, setSaving] = React.useState<ReadonlySet<string>>(() => new Set())
  const [keeping, setKeeping] = React.useState<TaskCard | null>(null)
  const [catchingUp, setCatchingUp] = React.useState(false)
  const tasks = useShownTasks(attention.tasks)
  const handed = attention.tasks.filter((task) => attention.heading[task.id] === "handed")

  async function save(taskId: string, work: () => Promise<unknown>) {
    setSaving((current) => new Set(current).add(taskId))
    try {
      return await changeOf(taskId)(work)
    } finally {
      setSaving((current) => new Set([...current].filter((id) => id !== taskId)))
    }
  }

  function why(task: TaskCard) {
    const busy = saving.has(task.id)
    const ask = attention.asks[task.id]
    if (ask) {
      return (
        <>
          {/* Who asked and for when, with their reason on hover. */}
          <Tooltip>
            <TooltipTrigger asChild>
              <span tabIndex={0} className="mr-1 text-xs text-muted-foreground">
                Asks for {dayLabel(ask.day)}
              </span>
            </TooltipTrigger>
            <TooltipContent className="max-w-72">
              {ask.askedByName} asks for {dayLabel(ask.day)}
              {task.dueDate ? ` instead of ${dayLabel(task.dueDate)}` : ""}.{ask.reason ? ` "${ask.reason}"` : ""}
            </TooltipContent>
          </Tooltip>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            aria-label={`Yes, move "${task.title}" to ${dayLabel(ask.day)}`}
            onClick={() => void save(task.id, () => answerMoreTaskTime({ taskId: task.id, answer: "yes" }))}
          >
            {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
            Yes
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setKeeping(task)}>
            No
          </Button>
        </>
      )
    }
    const people = attention.handTo[task.id]
    if (people) {
      return (
        <HandToSelect
          task={task}
          people={people}
          teamId={teamOf(task.projectId)}
          disabled={busy}
          onPick={(assigneeUserId) => void save(task.id, () => assignProjectTask({ taskId: task.id, assigneeUserId }))}
        />
      )
    }
    return <span className="text-xs text-muted-foreground">{attention.howLong[task.id]}</span>
  }

  return (
    <>
      <TaskList
        {...table}
        name="project-needs-you"
        // Under each heading, the order its reader gives: the oldest ask, the soonest due, the longest stuck.
        tasks={filterTasks(tasks, filters).map((task, position) => ({ ...task, position }))}
        readOnly={false}
        ordered
        showProject
        groups={GROUPS}
        groupsOf={(task) => [attention.heading[task.id]]}
        answer={why}
        headingAction={(heading) =>
          heading === "handed" ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={accepting}
              onClick={() => void acceptEach(run, handed).then((done) => (done ? router.invalidate() : undefined))}
            >
              Accept all {handed.length}
            </Button>
          ) : heading === "overdue" && catchUp.length ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setCatchingUp(true)}>
              Catch up on your {catchUp.length}
            </Button>
          ) : null
        }
        emptyText={
          hasTaskFilters(filters) && attention.tasks.length ? (
            <NoMatches words={filters.q ?? ""} noun="tasks" onClear={onClearFilters} />
          ) : (
            "Nothing needs you right now."
          )
        }
      />
      <CatchUp open={catchingUp} tasks={catchUp} onClose={() => setCatchingUp(false)} />
      {keeping ? (
        <ViewDropdown
          label="Keep the date"
          onClose={() => setKeeping(null)}
          view={(dropdown) => (
            <KeepDateView
              {...dropdown}
              task={keeping}
              askedBy={attention.asks[keeping.id]?.askedByName ?? "Whoever asked"}
              change={(work) => save(keeping.id, work)}
            />
          )}
        />
      ) : null}
    </>
  )
}
