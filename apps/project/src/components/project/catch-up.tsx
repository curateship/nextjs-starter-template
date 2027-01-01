import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { DueDayPicker } from "@/components/project/due-day-picker"
import { DueDate } from "@/components/project/task-bits"
import { FormButtons, FormDropdown, WIDE_DROPDOWN } from "@/components/shared/clicked-dropdown"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { FieldLabel } from "@/components/ui/field-label"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { changeTasks, type TaskCard } from "@/lib/api/project/tasks"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { reportBulkOutcome } from "@/lib/project/bulk-outcome"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { useQuickDays } from "@/lib/project/use-quick-days"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * My overdue tasks in one dropdown, all ticked, moved to one day or left with
 * no date. It is the bulk bar's due date change, so each move is checked on
 * its own and counts toward "Date moved 3 times" (Tyler, 13 Oct 2026).
 *
 * Today and Tomorrow sit beside the date and pick it in one click (Tyler,
 * 25 Oct 2026). No date is the footer's "Leave with no date". Tomorrow skips
 * the team's days off, as everywhere else. Closing after unticking a task or
 * picking a day asks first.
 */
export function CatchUp({
  open,
  tasks,
  onClose,
}: {
  open: boolean
  tasks: TaskCard[]
  onClose: () => void
}) {
  const router = useRouter()
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const [unticked, setUnticked] = React.useState<ReadonlySet<string>>(() => new Set())
  const [day, setDay] = React.useState<string | null>(null)
  const quick = useQuickDays(open)
  const [dayMissing, setDayMissing] = React.useState(false)
  const ticked = tasks.filter((task) => !unticked.has(task.id))

  function close() {
    setUnticked(new Set())
    setDay(null)
    setDayMissing(false)
    onClose()
  }

  async function apply(dueDate: string | null) {
    if (ticked.length === 0) {
      showErrorToast("Tick at least one task.")
      return
    }
    let outcome = { changed: [] as string[], refused: [] as { title: string; reason: string }[] }
    const ok = await run(async () => {
      outcome = await changeTasks({ taskIds: ticked.map((task) => task.id), change: { kind: "due", dueDate } })
    })
    if (!ok) return
    reportBulkOutcome(outcome, dueDate ? "moved" : "left with no date")
    await router.invalidate()
    close()
  }

  function move() {
    if (!day) {
      setDayMissing(true)
      return
    }
    void apply(day)
  }

  return (
    <FormDropdown
      open={open}
      title="Catch up on overdue"
      tip="Untick any you'll still finish today, then move the rest to one day or leave them with no date."
      width={WIDE_DROPDOWN}
      dirty={ticked.length < tasks.length || day !== null}
      busy={busy}
      onClose={close}
      onSubmit={move}
      footer={
        <>
          <Button type="button" variant="outline" size="sm" className="mr-auto" disabled={busy} onClick={() => void apply(null)}>
            Leave with no date
          </Button>
          <FormButtons submitLabel={`Move ${ticked.length} ${plural(ticked.length, "task")}`} busy={busy} onCancel={close} />
        </>
      }
    >
      <p className="text-sm font-medium">
        {ticked.length} of {tasks.length} {plural(tasks.length, "task")} ticked
      </p>
      <ScrollArea viewportClassName="max-h-72">
        <ul className="grid gap-2 pr-3">
          {tasks.map((task) => {
            const boxId = `catch-up-${task.id}`
            return (
              <li key={task.id} className="flex items-start gap-3">
                <Checkbox
                  id={boxId}
                  className="mt-0.5"
                  checked={!unticked.has(task.id)}
                  disabled={busy}
                  onCheckedChange={(value) =>
                    setUnticked((current) => {
                      const next = new Set(current)
                      if (value === true) next.delete(task.id)
                      else next.add(task.id)
                      return next
                    })
                  }
                />
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <Label htmlFor={boxId} className="font-medium break-words">
                    {task.title}
                  </Label>
                  <span className="flex flex-wrap gap-x-3 text-xs">
                    <span className="text-muted-foreground">{task.projectName}</span>
                    <DueDate dueDate={task.dueDate} dueAt={task.dueAt} status={task.status} />
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      </ScrollArea>
      <div className="grid gap-2">
        <FieldLabel htmlFor="catch-up-day">New due date</FieldLabel>
        <div className="flex gap-2">
          <DueDayPicker
            id="catch-up-day"
            className="w-auto min-w-0 flex-1"
            value={day}
            disabled={busy}
            aria-invalid={dayMissing}
            onChange={(next) => {
              setDay(next)
              setDayMissing(false)
            }}
          />
          {quick
            ?.filter((option) => option.key === "today" || option.key === "tomorrow")
            .map((option) => (
              <Button
                key={option.key}
                type="button"
                variant={day === option.day ? "secondary" : "outline"}
                aria-pressed={day === option.day}
                disabled={busy}
                onClick={() => {
                  setDay(option.day)
                  setDayMissing(false)
                }}
              >
                {option.label}
              </Button>
            ))}
        </div>
        {dayMissing ? (
          <p role="alert" className="text-sm text-destructive">
            Pick the day to move them to.
          </p>
        ) : null}
      </div>
    </FormDropdown>
  )
}
