import * as React from "react"
import { Link } from "@tanstack/react-router"
import { CheckIcon, HourglassIcon, PlusIcon, XIcon } from "lucide-react"

import type { Change } from "@/lib/project/use-task-change"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DatePicker } from "@/components/ui/date-picker"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { addTaskWait, removeTaskWait } from "@/lib/api/project/planning"
import {
  findTasksToWaitFor,
  setTaskRepeat,
  type RepeatInput,
  type RepeatRule,
  type TaskChoice,
  type TaskDetail,
} from "@/lib/api/project/tasks"
import { dateFromKey, keyFromDate, todayKey } from "@/lib/project/dates"
import { addDays, dayLabel, weekdayOf } from "@/lib/project/days"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { LIMITS, WEEK_DAYS } from "@/lib/project/rules"
import { REPEAT_LABEL } from "@/lib/project/task-words"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const NEVER = "never"

/** Whether the task comes back on its own, and when. Each pick saves. */
export function RepeatField({
  taskId,
  repeat,
  dueDate,
  disabled,
  change,
}: {
  taskId: string
  repeat: RepeatRule | null
  dueDate: string | null
  disabled: boolean
  change: Change
}) {
  function save(next: RepeatInput | null) {
    return change(() => setTaskRepeat({ taskId, repeat: next }))
  }

  return (
    <div className="grid gap-2">
      <Label htmlFor="task-repeat">Repeat</Label>
      <Select
        value={repeat?.every ?? NEVER}
        disabled={disabled}
        onValueChange={(value) => void save(value === NEVER ? null : startingRule(value as RepeatRule["every"], dueDate ?? todayKey()))}
      >
        <SelectTrigger id="task-repeat" className="w-full sm:w-fit">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NEVER}>Doesn't repeat</SelectItem>
          {Object.entries(REPEAT_LABEL).map(([every, label]) => (
            <SelectItem key={every} value={every}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {repeat?.every === "week" || repeat?.every === "two_weeks" ? (
        <fieldset className="flex flex-wrap gap-x-4 gap-y-2">
          <legend className="sr-only">On these days</legend>
          {WEEK_DAYS.map(({ day, short }) => {
            const id = `repeat-day-${day}`
            const on = repeat.weekDays.includes(day)
            return (
              <div key={day} className="flex items-center gap-2">
                <Checkbox
                  id={id}
                  checked={on}
                  disabled={disabled}
                  onCheckedChange={(checked) => {
                    const days = checked
                      ? [...repeat.weekDays, day]
                      : repeat.weekDays.filter((d) => d !== day)
                    if (days.length === 0) {
                      showErrorToast("Pick at least one day of the week.")
                      return
                    }
                    void save({ every: repeat.every, weekDays: days })
                  }}
                />
                <Label htmlFor={id} className="font-normal">
                  {short}
                </Label>
              </div>
            )
          })}
        </fieldset>
      ) : null}
      {repeat?.every === "month" ? (
        <div className="flex items-center gap-2 text-sm">
          <Label htmlFor="repeat-month-day" className="font-normal">
            On day
          </Label>
          <Select
            value={String(repeat.monthDay)}
            disabled={disabled}
            onValueChange={(value) => void save({ every: "month", monthDay: Number(value) })}
          >
            <SelectTrigger id="repeat-month-day" className="w-fit">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                <SelectItem key={day} value={String(day)}>
                  {day}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-muted-foreground">of each month, or its last day</span>
        </div>
      ) : null}
      {repeat?.every === "two_weeks" ? (
        <p className="text-xs text-muted-foreground">
          The week of {dayLabel(mondayOf(repeat.from))} counts as the first, then every other week.
        </p>
      ) : null}
      {repeat?.every === "quarter" ? (
        <div className="grid gap-2">
          <Label htmlFor="repeat-quarter-from" className="font-normal">
            First date
          </Label>
          <DatePicker
            id="repeat-quarter-from"
            value={dateFromKey(repeat.from)}
            disabled={disabled}
            onChange={(date) => {
              const from = keyFromDate(date)
              if (from) void save({ every: "quarter", from })
            }}
          />
          <p className="text-xs text-muted-foreground">{quarterWords(repeat.from)}</p>
        </div>
      ) : null}
      {repeat?.every === "last_workday" ? (
        <p className="text-xs text-muted-foreground">The team's last work day of each month.</p>
      ) : null}
      {repeat ? (
        <p className="text-xs text-muted-foreground">
          A fresh copy appears at midnight on the day, once this one is Done. Until then, no new
          copy is made.
        </p>
      ) : null}
    </div>
  )
}

/**
 * What a repeat starts as when it is picked, before its days or date are
 * changed: the weekday or the date of the day the task is due, or of today.
 */
function startingRule(every: RepeatRule["every"], day: string): RepeatInput {
  switch (every) {
    case "week":
    case "two_weeks":
      return { every, weekDays: [weekdayOf(day)] }
    case "month":
      return { every, monthDay: Number(day.slice(8)) }
    case "quarter":
      return { every, from: todayKey() }
    default:
      return { every }
  }
}

function mondayOf(day: string) {
  return addDays(day, -((weekdayOf(day) + 6) % 7))
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** "Comes back on the 15th of Jan, Apr, Jul and Oct." */
function quarterWords(from: string) {
  const [, month, day] = from.split("-").map(Number)
  const months = [0, 3, 6, 9].map((step) => (month - 1 + step) % 12).sort((a, b) => a - b)
  const names = months.map((index) => MONTH_NAMES[index])
  const last = day > 28 ? ", or the month's last day" : ""
  return `Comes back on the ${ordinal(day)} of ${names.slice(0, 3).join(", ")} and ${names[3]}${last}.`
}

function ordinal(day: number) {
  const tens = day % 100
  if (tens >= 11 && tens <= 13) return `${day}th`
  return `${day}${["th", "st", "nd", "rd"][day % 10] ?? "th"}`
}

/** The tasks this one waits on, and a search to add another. Each saves as it is picked or taken off. */
export function WaitingOnField({
  detail,
  disabled,
  change,
}: {
  detail: TaskDetail
  disabled: boolean
  change: Change
}) {
  const { task } = detail
  const [query, setQuery] = React.useState("")
  const [picking, setPicking] = React.useState(false)
  const [tries, setTries] = React.useState(0)
  // Each answer carries the search it answers, so a search still out reads as
  // Searching… rather than as the last search's result.
  const searchKey = `${tries}:${query}`
  const [found, setFound] = React.useState<
    { key: string; choices: TaskChoice[] } | { key: string; error: string } | null
  >(null)
  const answer = found?.key === searchKey ? found : null

  React.useEffect(() => {
    if (!picking) return
    let live = true
    const timer = setTimeout(() => {
      findTasksToWaitFor(task.id, query).then(
        (choices) => live && setFound({ key: searchKey, choices }),
        (error: unknown) => live && setFound({ key: searchKey, error: getProjectErrorMessage(error) })
      )
    }, 200)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [picking, query, searchKey, task.id])

  async function pick(choice: TaskChoice) {
    const ok = await change(() => addTaskWait(task.id, choice.id))
    if (ok) {
      setPicking(false)
      setQuery("")
    }
  }

  const waits = detail.waitingOn
  const full = waits.length >= LIMITS.waitsPerTask
  return (
    <div className="grid gap-2">
      {/* Points at the field only when there is one to type in or press. */}
      <Label htmlFor={picking || (!full && !disabled) ? "task-waiting-on" : undefined}>Waiting on</Label>
      {waits.length ? (
        <ul className="grid gap-1">
          {waits.map((wait) => (
            <li key={wait.id} className="flex items-center gap-2 text-sm">
              {wait.done ? (
                <CheckIcon className="size-4 shrink-0 text-muted-foreground" aria-label="Done" />
              ) : (
                <HourglassIcon className="size-4 shrink-0 text-muted-foreground" aria-label="Not done yet" />
              )}
              {wait.title && wait.projectId ? (
                <Link
                  to="/projects/$projectId"
                  params={{ projectId: wait.projectId }}
                  search={{ task: wait.id }}
                  className={cn(
                    "min-w-0 flex-1 break-words underline-offset-4 hover:underline",
                    wait.done && "text-muted-foreground line-through"
                  )}
                >
                  {wait.title}
                </Link>
              ) : (
                <span className="min-w-0 flex-1 text-muted-foreground">1 task in another project</span>
              )}
              {disabled ? null : (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Stop waiting on ${wait.title ?? "that task"}`}
                  onClick={() => void change(() => removeTaskWait(task.id, wait.id))}
                >
                  <XIcon className="size-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {waits.length && task.waitingOn?.ready ? (
        <p className="text-sm text-muted-foreground">
          {waits.length === 1 ? "It's Done" : "They're all Done"}, so this one is ready to start.
        </p>
      ) : null}
      {picking ? null : full ? (
        <p className="text-xs text-muted-foreground">
          That's the most, {LIMITS.waitsPerTask}. Take one off to add another.
        </p>
      ) : disabled ? (
        waits.length ? null : <p className="text-sm text-muted-foreground">Not waiting on anything.</p>
      ) : (
        <div>
          <Button id="task-waiting-on" type="button" variant="outline" onClick={() => setPicking(true)}>
            <PlusIcon className="size-4" />
            {waits.length ? "Add another task" : "Pick a task it waits on"}
          </Button>
        </div>
      )}
      {picking ? (
        <div className="grid gap-2">
          <Input
            id="task-waiting-on"
            value={query}
            placeholder="Search tasks by title"
            autoFocus
            onChange={(event) => setQuery(event.target.value)}
          />
          {answer === null ? (
            <LoadingRow label="Searching…" />
          ) : "error" in answer ? (
            <ErrorRow message={answer.error} className="py-4" onRetry={() => setTries((n) => n + 1)} />
          ) : answer.choices.length ? (
            <ul className="grid gap-1">
              {answer.choices.map((choice) => (
                <li key={choice.id}>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-auto w-full justify-start py-1.5 text-left"
                    onClick={() => void pick(choice)}
                  >
                    <span className="grid min-w-0">
                      <span className="truncate">{choice.title}</span>
                      <span className="truncate text-xs text-muted-foreground">{choice.projectName}</span>
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No tasks match.</p>
          )}
          <div>
            <Button type="button" variant="outline" size="sm" onClick={() => setPicking(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
