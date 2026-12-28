import { CheckIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { formatMinutes, formatTime } from "@/lib/travel/board"
import { timeOfMinutes } from "@/lib/travel/day-hours"

/**
 * "Overlaps by 30m" between two activities, with its ways out (Travel features
 * 9, parts 59 to 61): the later one moves, the earlier one ends sooner, or the
 * tick says it is fine. A way out that isn't there has no button.
 */
export function OverlapLine({
  minutes,
  earlier,
  later,
  moveTo,
  endAt,
  onMove,
  onEnd,
  onFine,
}: {
  minutes: number
  /** The two activities' names. */
  earlier: string
  later: string
  /** When the later one has room, in minutes, or null when the day has none. */
  moveTo: number | null
  /** When the later one starts, or null when the earlier one would be left too short. */
  endAt: number | null
  onMove: (to: number) => void
  onEnd: (at: number) => void
  /** Left off with no signal, when nothing here could be saved. */
  onFine?: () => void
}) {
  const [to, at] = [moveTo, endAt].map((time) => (time === null || !onFine ? null : formatTime(timeOfMinutes(time))))
  return (
    <li className="grid gap-1 px-1 text-xs text-destructive">
      <span className="flex items-center gap-2">
        <span className="h-px flex-1 bg-border" />
        Overlaps by {formatMinutes(minutes)}
        {onFine ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button type="button" variant="ghost" size="icon-xs" aria-label={`${later} overlapping ${earlier} is fine`} onClick={onFine}>
                <CheckIcon className="size-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>This overlap is fine</TooltipContent>
          </Tooltip>
        ) : null}
        <span className="h-px flex-1 bg-border" />
      </span>
      {to || at ? (
        <span className="-mx-1 flex flex-wrap justify-center gap-1">
          {to ? (
            <Button type="button" variant="outline" size="xs" className="text-foreground" aria-label={`Move ${later} to ${to}`} onClick={() => onMove(moveTo!)}>
              Move to {to}
            </Button>
          ) : null}
          {at ? (
            <Button type="button" variant="outline" size="xs" className="text-foreground" aria-label={`End ${earlier} at ${at}`} onClick={() => onEnd(endAt!)}>
              End at {at}
            </Button>
          ) : null}
        </span>
      ) : null}
    </li>
  )
}
