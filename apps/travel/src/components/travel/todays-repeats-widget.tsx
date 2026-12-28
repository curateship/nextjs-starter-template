import { useShownValue } from "@/components/travel/use-shown-value"
import { Checkbox } from "@/components/ui/checkbox"
import { saveRepeatDays } from "@/lib/api/travel/repeats"
import type { TodaysRepeat, TodaysRepeats } from "@/lib/api/travel/trips-dashboard"
import { formatMinutes, formatTime } from "@/lib/travel/board"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** Overview's "Today's repeats" (Travel features 9, part 134): each with the tick that marks it done, and its name, which opens it on the trip. */
export function TodaysRepeatRows({
  repeats,
  readOnly,
  onDone,
  row,
}: {
  repeats: TodaysRepeats["repeats"]
  readOnly: boolean
  /** Keeps a saved tick in the figures Overview holds. */
  onDone: (id: string, done: boolean) => void
  /** The widget's own row, which opens the trip. */
  row: (repeat: TodaysRepeat, line: string) => React.ReactNode
}) {
  // The trip's name only says something where two are on at once.
  const several = new Set(repeats.map((repeat) => repeat.tripId)).size > 1
  return repeats.map((repeat) => (
    <div key={repeat.id} className="flex min-w-0 items-center gap-1 pl-1.5">
      <DoneBox repeat={repeat} readOnly={readOnly} onDone={(done) => onDone(repeat.id, done)} />
      <div className={cn("min-w-0 flex-1", repeat.done && "text-muted-foreground")}>
        {row(
          repeat,
          [
            repeat.startTime ? formatTime(repeat.startTime) : null,
            repeat.durationMinutes ? formatMinutes(repeat.durationMinutes) : null,
            several ? repeat.tripName : null,
          ]
            .filter(Boolean)
            .join(" · ")
        )}
      </div>
    </div>
  ))
}

function DoneBox({ repeat, readOnly, onDone }: { repeat: TodaysRepeat; readOnly: boolean; onDone: (done: boolean) => void }) {
  const { repeatId, day, slot, title } = repeat
  const shown = useShownValue(repeat.done, async (done) => {
    try {
      await saveRepeatDays({ repeatId, days: [{ day, slot }], patch: { done } })
      onDone(done)
    } catch (error) {
      showErrorToast(getTravelErrorMessage(error))
    }
  })
  return <Checkbox aria-label={`${title} is done`} checked={shown.value} disabled={readOnly} onCheckedChange={(done) => shown.set(done === true)} />
}
