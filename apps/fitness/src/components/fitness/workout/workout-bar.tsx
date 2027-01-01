import * as React from "react"
import { DumbbellIcon, TimerIcon } from "lucide-react"

import { useLiveState } from "@/components/fitness/workout/live-workout"
import { Meter } from "@/components/ui/meter"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * The workout still open, at the foot of every tab (Tyler, 1 Jan 2027, pick
 * 73): its name, the sets ticked and the rest still to go. A click goes back to
 * it. It has a row of its own under the view, so it never covers the last row.
 */
export function WorkoutBar({
  workout,
  onOpen,
}: {
  workout: { id: string; name: string; sets: { all: number; done: number } }
  onOpen: () => void
}) {
  const { timer } = useLiveState(workout.id)
  const { all, done } = workout.sets
  return (
    <button
      type="button"
      className={cn("@container flex min-h-12 w-full shrink-0 cursor-pointer items-center gap-3 border-t bg-muted/50 px-5 py-2 text-left text-sm hover:bg-muted", focusRingInset)}
      aria-label={`Back to ${workout.name}, ${done} of ${all} sets done`}
      onClick={onOpen}
    >
      <DumbbellIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 truncate font-medium">{workout.name}</span>
      <span className="shrink-0 text-muted-foreground tabular-nums">
        {done}/{all} sets
      </span>
      <Meter value={done} max={all} size="sm" label="Sets ticked" valueText={`${done} of ${all} sets`} className="w-24 @max-md:hidden" />
      {timer ? <RestLeft endsAt={timer.endsAt} /> : null}
      <span className="ml-auto shrink-0 text-muted-foreground @max-sm:hidden">Back to workout</span>
    </button>
  )
}

function RestLeft({ endsAt }: { endsAt: number }) {
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(tick)
  }, [])
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000))
  return (
    <span className="flex shrink-0 items-center gap-1 tabular-nums">
      <TimerIcon aria-hidden className="size-3.5 text-muted-foreground" />
      {left === 0 ? "Rest over" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}
    </span>
  )
}
