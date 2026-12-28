import { typeOf, useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { formatMinutes } from "@/lib/travel/board"
import type { DayBar } from "@/lib/travel/day-bar"
import { cn } from "@/lib/utils"

/**
 * How full the day is (Travel features 3, part 8; Tyler, 5 Nov 2026: "12
 * hours, warn past it"): a thin bar of the timed cards' hours against the
 * day's own (Travel features 9, part 84), in the warning colour past them. The
 * hours on Done cards are green from the left (task "Misc 3": "When a task is
 * completed change part of this bar to green"). Past the day's hours the bar
 * is full and the green is its share of the whole day. A click says what the
 * hours are made of (part 85), and nothing shows on pointing at it (Tyler,
 * 27 Dec 2026: "remove this tooltip").
 */
export function DayFullness({ label, bar }: { label: string; bar: DayBar }) {
  const { planned, done, room } = bar
  const over = planned > room
  const whole = Math.max(planned, room)
  const text = planned
    ? `${formatMinutes(planned)} of ${formatMinutes(room)} planned${over ? ", more than the day's hours" : ""}${done ? `, ${formatMinutes(done)} done` : ""}`
    : "Nothing timed yet"
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="block w-full rounded-sm px-1 py-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          aria-label={`${label}: ${text}`}
        >
          {/* The shell's Meter draws one share; this bar needs two, so it is drawn here in the Meter's own look. */}
          <span
            role="meter"
            aria-label={`${label} planned`}
            aria-valuenow={Math.min(planned, room)}
            aria-valuemin={0}
            aria-valuemax={room}
            aria-valuetext={text}
            className="relative block h-1 w-full overflow-hidden rounded-full bg-muted"
          >
            <span
              className={cn(
                "absolute inset-y-0 left-0 rounded-full transition-[width] motion-reduce:transition-none",
                over ? "bg-amber-500 dark:bg-amber-400" : "bg-muted-foreground/40"
              )}
              style={{ width: `${(planned / whole) * 100}%` }}
            />
            {done ? (
              <span
                data-day-done=""
                className="absolute inset-y-0 left-0 rounded-full bg-emerald-500 transition-[width] motion-reduce:transition-none dark:bg-emerald-400"
                style={{ width: `${(done / whole) * 100}%` }}
              />
            ) : null}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 p-3 text-sm" aria-label={`${label} by type`}>
        <DayHours bar={bar} />
      </PopoverContent>
    </Popover>
  )
}

/** "Work 2h, Food 3h, 5h free", a line each. */
function DayHours({ bar }: { bar: DayBar }) {
  const { typesById } = useTrip()
  const left = [
    bar.overlaps ? "An overlap is counted once in the total." : null,
    bar.noLength ? `${bar.noLength} with no length` : null,
    bar.noTime ? `${bar.noTime} with no start time` : null,
  ].filter(Boolean)
  return (
    <div className="grid gap-2">
      <ul className="grid gap-1.5">
        {bar.byType.map(({ typeId, minutes }) => {
          const type = typeOf({ typeId }, typesById)
          return (
            <li key={typeId ?? "none"} className="flex items-center gap-2">
              <ActivityTypeIcon type={type} className="size-4" />
              <span className="min-w-0 truncate">{type?.name ?? "No type"}</span>
              <span className="ml-auto shrink-0 tabular-nums">{formatMinutes(minutes)}</span>
            </li>
          )
        })}
        <li className="flex items-center justify-between gap-2 text-muted-foreground">
          Free
          <span className="shrink-0 tabular-nums">{formatMinutes(bar.free)}</span>
        </li>
      </ul>
      <p className="flex items-center justify-between gap-2 border-t pt-2 font-medium">
        Planned
        <span className="shrink-0 tabular-nums">
          {formatMinutes(bar.planned)} of {formatMinutes(bar.room)}
        </span>
      </p>
      {bar.notCounted.length ? (
        <ul className="grid gap-1 text-xs text-muted-foreground" aria-label="Not counted">
          {bar.notCounted.map(({ id, title, minutes }) => (
            <li key={id} className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate">{title}, not counted</span>
              <span className="shrink-0 tabular-nums">{formatMinutes(minutes)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {left.length ? (
        <div className="text-xs text-muted-foreground">
          {left.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      ) : null}
    </div>
  )
}
