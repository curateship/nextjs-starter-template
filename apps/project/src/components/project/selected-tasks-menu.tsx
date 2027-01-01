import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { CheckIcon, Loader2Icon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import { DayChoices } from "@/components/project/due-day-picker"
import { ProjectDot, RoomNote, StatusDot } from "@/components/project/task-bits"
import { SelectedMenu, SelectedMenuRow, SelectedMenuSeparator, type SelectedMenuControls } from "@/components/shared/mass-select"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { changeTasks, type BulkChange, type BulkOutcome } from "@/lib/api/project/tasks"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { reportBulkOutcome } from "@/lib/project/bulk-outcome"
import { getProjectErrorMessage } from "@/lib/project/errors"
import {
  BIN_DAYS,
  LIMITS,
  TASK_PRIORITIES,
  TASK_PRIORITY_LABEL,
  TASK_STATUSES,
  TASK_STATUS_LABEL,
  type ProjectColor,
} from "@/lib/project/rules"
import { reloadTask } from "@/lib/project/shown-changes"
import { usePeopleRoom } from "@/lib/project/use-people-room"
import { useAfterDelete } from "@/lib/project/use-remembered-task"
import { showErrorToast } from "@/lib/toast/error-toast"

export type BulkTargets = {
  people: { id: string; name: string; avatarUrl?: string }[]
  projects: { id: string; name: string; color: ProjectColor }[]
}

/** "2 of the 12 tasks are now due on someone's day off." */
function daysOffLine(count: number, changed: number) {
  if (changed === 1) return "The task is now due on a day off."
  return `${count} of the ${changed} tasks ${count === 1 ? "is" : "are"} now due on someone's day off.`
}

/**
 * The ticked tasks as the shell's "3 selected" button, left of the search.
 * Each task is changed on its own on the server, so one that can't change is
 * refused alone and the result names it with the reason. Hand to asks for one
 * optional note, which goes with every ticked task, and Stuck for one reason
 * for all of them, each as a page of the same menu (Shell look, part 70).
 * Delete asks first.
 */
export function SelectedTasksMenu({
  taskIds,
  targets,
  onDone,
}: {
  taskIds: string[]
  targets: BulkTargets
  /** Clears the ticks: after a change, and from Clear selection. */
  onDone: () => void
}) {
  const router = useRouter()
  const afterDelete = useAfterDelete()
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const [askingDelete, setAskingDelete] = React.useState(false)
  const [handingTo, setHandingTo] = React.useState<{ id: string; name: string } | null>(null)
  const count = taskIds.length
  const tasks = `${count} ${plural(count, "task")}`

  async function apply(change: BulkChange, verb: string) {
    let outcome: BulkOutcome = { changed: [], refused: [] }
    const ok = await run(async () => {
      outcome = await changeTasks({ taskIds, change })
    })
    if (!ok) return false
    reportBulkOutcome(outcome, verb)
    if (outcome.onDaysOff) toast.warning(daysOffLine(outcome.onDaysOff, outcome.changed.length))
    onDone()
    for (const taskId of outcome.changed) void reloadTask(taskId)
    // A deleted task can't stay open in the right panel, as when one is deleted alone.
    if (change.kind === "delete") await afterDelete(...outcome.changed)
    else await router.invalidate()
    return true
  }
  const act = (menu: SelectedMenuControls, change: BulkChange, verb: string) => {
    menu.close()
    void apply(change, verb)
  }

  return (
    <>
      <SelectedMenu
        count={count}
        busy={busy}
        holdWhileBusy
        // The month is wider than a list of words.
        contentClassName="has-[.rdp-root]:w-auto"
        onClear={onDone}
        main={(menu) => (
          <>
            <SelectedMenuRow onClick={() => act(menu, { kind: "status", status: "done", stuckReason: null }, "marked Done")}>
              <CheckIcon className="size-4 text-muted-foreground" />
              Mark Done
            </SelectedMenuRow>
            <SelectedMenuRow page="status" onClick={() => menu.step("status")}>
              Status
            </SelectedMenuRow>
            <SelectedMenuRow page="hand" onClick={() => menu.step("hand")}>
              Hand to
            </SelectedMenuRow>
            <SelectedMenuRow page="due" onClick={() => menu.step("due")}>
              Due date
            </SelectedMenuRow>
            <SelectedMenuRow page="priority" onClick={() => menu.step("priority")}>
              Priority
            </SelectedMenuRow>
            {targets.projects.length ? (
              <SelectedMenuRow page="move" onClick={() => menu.step("move")}>
                Move to project
              </SelectedMenuRow>
            ) : null}
            <SelectedMenuSeparator />
            {/* Asks first, then puts each in its project's bin (Tyler, 31 Oct 2026: "Add a mass delete button"). */}
            <SelectedMenuRow
              className="text-destructive hover:text-destructive focus-visible:text-destructive"
              onClick={() => {
                menu.close()
                setAskingDelete(true)
              }}
            >
              <Trash2Icon className="size-4" />
              Delete
            </SelectedMenuRow>
          </>
        )}
        pages={{
          status: {
            title: "Status",
            content: (menu) =>
              TASK_STATUSES.map((status) => (
                <SelectedMenuRow
                  key={status}
                  page={status === "stuck" ? "stuck" : undefined}
                  onClick={() =>
                    status === "stuck" ? menu.step("stuck") : act(menu, { kind: "status", status, stuckReason: null }, "changed")
                  }
                >
                  <StatusDot status={status} />
                  {TASK_STATUS_LABEL[status]}
                </SelectedMenuRow>
              )),
          },
          stuck: {
            title: count === 1 ? "Why is it stuck?" : "Why are they stuck?",
            content: (menu) => (
              <WhyForm
                description={
                  count === 1
                    ? "Whoever handed it out is told."
                    : `The ${tasks} move to Stuck with this one reason, and whoever handed each out is told.`
                }
                label="Reason"
                confirmLabel="Mark Stuck"
                missing="Say in a line why."
                maxLength={LIMITS.reason}
                busy={busy}
                onCancel={menu.close}
                onConfirm={async (reason) => {
                  if (await apply({ kind: "status", status: "stuck", stuckReason: reason }, "marked Stuck")) menu.close()
                }}
              />
            ),
          },
          hand: {
            title: "Hand to",
            content: (menu) => (
              <HandToRows
                people={targets.people}
                onNobody={() => act(menu, { kind: "assign", assigneeUserId: null, note: null }, "unassigned")}
                onPick={(person) => {
                  setHandingTo(person)
                  menu.step("note")
                }}
              />
            ),
          },
          note: {
            title: `Hand ${count === 1 ? "it" : tasks} to ${handingTo?.name ?? "them"}`,
            content: (menu) => (
              <WhyForm
                description={
                  count === 1 ? "They are asked to accept it." : `They are asked to accept each. The same note goes with all ${tasks}.`
                }
                label="Note (optional)"
                confirmLabel="Hand over"
                maxLength={LIMITS.handoverNote}
                busy={busy}
                onCancel={menu.close}
                onConfirm={async (note) => {
                  if (!handingTo) return
                  const ok = await apply({ kind: "assign", assigneeUserId: handingTo.id, note: note || null }, "handed over")
                  if (ok) menu.close()
                }}
              />
            ),
          },
          due: {
            title: "Due date",
            content: (menu) => (
              <>
                <SelectedMenuRow onClick={() => act(menu, { kind: "due", dueDate: null }, "changed")}>No due date</SelectedMenuRow>
                <DayChoices
                  value={null}
                  onPick={(day) => (day ? act(menu, { kind: "due", dueDate: day }, "changed") : undefined)}
                />
              </>
            ),
          },
          priority: {
            title: "Priority",
            content: (menu) =>
              TASK_PRIORITIES.map((priority) => (
                <SelectedMenuRow key={priority} onClick={() => act(menu, { kind: "priority", priority }, "changed")}>
                  {TASK_PRIORITY_LABEL[priority]}
                </SelectedMenuRow>
              )),
          },
          move: {
            title: "Move to project",
            content: (menu) => (
              <ScrollArea viewportClassName="max-h-72">
                {targets.projects.map((project) => (
                  <SelectedMenuRow key={project.id} onClick={() => act(menu, { kind: "move", projectId: project.id }, "moved")}>
                    <ProjectDot color={project.color} />
                    <span className="truncate">{project.name}</span>
                  </SelectedMenuRow>
                ))}
              </ScrollArea>
            ),
          },
        }}
      />
      <ConfirmDialog
        open={askingDelete}
        onOpenChange={(open) => (open || busy ? undefined : setAskingDelete(false))}
        title={`Delete ${tasks}?`}
        description={`${
          count === 1 ? "It moves to its" : "Each moves to its"
        } project's bin with its chat and files, and can be brought back for ${BIN_DAYS} days.`}
        confirmLabel={`Delete ${plural(count, "task")}`}
        destructive
        loading={busy}
        onConfirm={() => void apply({ kind: "delete" }, "deleted").then((ok) => ok && setAskingDelete(false))}
      />
    </>
  )
}

/** Who has room is read as this page opens. */
function HandToRows({
  people,
  onNobody,
  onPick,
}: {
  people: BulkTargets["people"]
  onNobody: () => void
  onPick: (person: { id: string; name: string }) => void
}) {
  const room = usePeopleRoom()
  return (
    <ScrollArea viewportClassName="max-h-72">
      <SelectedMenuRow onClick={onNobody}>Nobody</SelectedMenuRow>
      {people.map((person) => (
        <SelectedMenuRow key={person.id} page="note" onClick={() => onPick(person)}>
          <span className="truncate">
            {person.name}
            <RoomNote room={room[person.id]} />
          </span>
        </SelectedMenuRow>
      ))}
    </ScrollArea>
  )
}

/** One line for every ticked task. */
function WhyForm({
  description,
  label,
  confirmLabel,
  missing,
  maxLength,
  busy,
  onCancel,
  onConfirm,
}: {
  description: string
  label: string
  confirmLabel: string
  /** Said when the line is needed and empty. Left out, it may stay empty. */
  missing?: string
  maxLength: number
  busy: boolean
  onCancel: () => void
  onConfirm: (words: string) => Promise<void>
}) {
  const id = React.useId()
  const box = React.useRef<HTMLInputElement>(null)
  const [words, setWords] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  // After the menu has moved the keyboard to its back row, which it does as a page opens.
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => box.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <form
      className="grid gap-3 p-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (busy) return
        if (missing && !words.trim()) {
          setInvalid(true)
          showErrorToast(missing)
          box.current?.focus()
          return
        }
        void onConfirm(words.trim())
      }}
    >
      <p className="text-sm text-muted-foreground">{description}</p>
      <div className="grid gap-2">
        <Label htmlFor={id}>{label}</Label>
        <Input
          ref={box}
          id={id}
          value={words}
          maxLength={maxLength}
          aria-required={Boolean(missing) || undefined}
          aria-invalid={invalid || undefined}
          onChange={(event) => {
            setWords(event.target.value)
            setInvalid(false)
          }}
        />
      </div>
      <div className="-mx-3 -mb-1 flex justify-end gap-2 border-t px-3 pt-2.5 pb-1">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
          {confirmLabel}
        </Button>
      </div>
    </form>
  )
}
