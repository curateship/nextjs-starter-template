import * as React from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { BlockHeadingActions } from "@/components/shared/notes/block-card"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { InfoTip } from "@/components/ui/field-label"
import { LoadingRow } from "@/components/ui/loading-row"
import { loadWeek, type MyWeek, type MyWeekTask } from "@/lib/api/project/checkins"
import { addDays, dayLabel } from "@/lib/project/days"
import { getProjectErrorMessage } from "@/lib/project/errors"

type Loaded = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; week: MyWeek }

/**
 * What the My week block on My dashboard shows: from Monday to today, what I
 * finished, carried over and dropped, and how many work days I checked in.
 * Arrows step back a week at a time, up to 12 weeks, and each hides when there
 * is nowhere further to go. Read from my own saved check-ins. Only the site admin sees it besides me, on my page in their
 * Members list; teammates never do.
 */
export function MyWeek({ reload }: { reload: unknown }) {
  const [monday, setMonday] = React.useState<string | undefined>(undefined)
  const [loaded, setLoaded] = React.useState<Loaded>({ state: "loading" })
  const [tries, setTries] = React.useState(0)

  React.useEffect(() => {
    let live = true
    loadWeek(monday).then(
      (week) => live && setLoaded({ state: "ready", week }),
      (error: unknown) => live && setLoaded({ state: "error", message: getProjectErrorMessage(error) })
    )
    return () => {
      live = false
    }
  }, [monday, tries, reload])

  const week = loaded.state === "ready" ? loaded.week : null
  const arrow = (days: number, label: string, Icon: typeof ChevronLeftIcon) => (
    <Button type="button" variant="outline" size="icon-sm" aria-label={label} onClick={() => setMonday(addDays(week!.monday, days))}>
      <Icon className="size-4" />
    </Button>
  )

  return (
    <>
      {week ? (
        <BlockHeadingActions>
          <InfoTip about="My week" tip="Only you and the site admin see this." />
        </BlockHeadingActions>
      ) : null}
      {loaded.state === "loading" ? (
        <LoadingRow label="Loading your week…" />
      ) : loaded.state === "error" ? (
        <ErrorRow
          message={loaded.message}
          onRetry={() => {
            setLoaded({ state: "loading" })
            setTries((n) => n + 1)
          }}
        />
      ) : (
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
          {/* Here and not in the heading, where a narrow panel cut the card's own name to fit it. */}
          <div className="flex min-h-7 items-center justify-between gap-2 text-sm">
            <span className="text-muted-foreground">{weekSpan(loaded.week.monday, loaded.week.lastDay)}</span>
            <div className="flex shrink-0 gap-1">
              {loaded.week.monday > loaded.week.firstMonday ? arrow(-7, "The week before", ChevronLeftIcon) : null}
              {loaded.week.monday < loaded.week.thisMonday ? arrow(7, "The week after", ChevronRightIcon) : null}
            </div>
          </div>
          <WeekLines week={loaded.week} />
        </div>
      )}
    </>
  )
}

/** "Oct 12 to 13" inside one month, "Sep 29 to Oct 3" across two. */
function weekSpan(monday: string, lastDay: string) {
  const first = dayLabel(monday)
  const last = dayLabel(lastDay)
  if (monday === lastDay) return first
  const [firstMonth] = first.split(" ")
  const [lastMonth, ...rest] = last.split(" ")
  return firstMonth === lastMonth && rest.length === 1 ? `${first} to ${rest[0]}` : `${first} to ${last}`
}

/** One week's lines, also drawn on a person's page for the site admin. */
export function WeekLines({ week }: { week: MyWeek }) {
  const share = week.workDays ? Math.round((week.checkedIn / week.workDays) * 100) : 0
  return (
    <div className="grid min-w-0 gap-3 text-sm">
      <p>
        {week.workDays
          ? `Checked in on ${week.checkedIn} of ${week.workDays} work ${week.workDays === 1 ? "day" : "days"}`
          : "No work days saved yet this week"}
      </p>
      {week.workDays ? (
        <div
          role="progressbar"
          aria-label="Work days checked in"
          aria-valuemin={0}
          aria-valuemax={week.workDays}
          aria-valuenow={week.checkedIn}
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full rounded-full bg-foreground" style={{ width: `${share}%` }} />
        </div>
      ) : null}
      <div className="grid gap-2">
        <TaskGroup label="Finished" tasks={week.finished} />
        <TaskGroup label="Carried over" tasks={week.carriedOver} />
        <TaskGroup label="Dropped" tasks={week.dropped} />
      </div>
    </div>
  )
}

/** "Finished 3", then the titles, a drop with its reason. A group with nothing in it reads "None". */
function TaskGroup({ label, tasks }: { label: string; tasks: (MyWeekTask & { reason?: string })[] }) {
  return (
    <div className="grid gap-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground">{label}</span>
        <span>{tasks.length ? tasks.length : "None"}</span>
      </div>
      {tasks.length ? (
        <ul className="grid gap-0.5 pl-3 text-xs text-muted-foreground">
          {tasks.map((task, index) => (
            <li key={`${task.taskId ?? task.title}-${index}`} className="break-words">
              {task.title}
              {task.reason ? `: ${task.reason}` : ""}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
