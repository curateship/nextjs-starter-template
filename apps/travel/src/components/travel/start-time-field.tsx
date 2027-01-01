import * as React from "react"

import { useMarkedRow } from "@/components/travel/use-marked-row"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { formatTime, minutesOf } from "@/lib/travel/board"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import type { ListedTime } from "@/lib/travel/day-plan"
import { DEFAULT_TRIP_HOURS } from "@/lib/travel/rules"
import { spanOfHours, type Span } from "@/lib/travel/day-times"
import { parseClock } from "@/lib/travel/typed-times"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const NO_TIMES: readonly ListedTime[] = []

/** Letters and digits only, so "930" finds "9:30 AM". */
const plain = (text: string) => text.toLowerCase().replace(/[^\da-z]/g, "")

/**
 * The start time of an activity, picked from the day's times or typed (Travel
 * features 9, part 36): "9:15", "915am" and "21:30" all work, one outside the
 * day's hours too. Clear shows while a time is set (Travel polish 5, part 16).
 */
export function StartTimeField({
  id,
  label = "Start time",
  labelHidden = false,
  clears = true,
  value,
  times = NO_TIMES,
  hours = spanOfHours(DEFAULT_TRIP_HOURS),
  onChange,
  onCommit,
}: {
  id: string
  label?: string
  /** For one whose row already names it. */
  labelHidden?: boolean
  /** Off for a time there always is, such as when a place opens. Left empty it still hands over "". */
  clears?: boolean
  /** "09:15", or "" for none. */
  value: string
  /** The day's times to pick from. */
  times?: readonly ListedTime[]
  /** The day's hours, which tell a typed "3:00" is 3 PM. */
  hours?: Span
  /** Each time read as it is typed or picked. */
  onChange?: (next: string) => void
  /** A time picked from the list, cleared, or left in the box, for a field that saves by itself. */
  onCommit?: (next: string) => void
}) {
  // What is in the box while it is typed in; null shows the time itself.
  const [text, setText] = React.useState<string | null>(null)
  // A time set from outside, as Create and add another does, takes the place of what was typed.
  const [seen, setSeen] = React.useState(value)
  if (seen !== value) {
    setSeen(value)
    if (text !== null && parseClock(text, hours) !== value) setText(null)
  }
  const [open, setOpen] = React.useState(false)
  // The arrow keys were used, so Enter takes the marked time rather than the typed one.
  const [stepped, setStepped] = React.useState(false)
  const typed = text === null ? "" : plain(text)
  const rows = times.flatMap(({ minutes, taken }) => {
    const time = timeOfMinutes(minutes)
    return plain(formatTime(time)).startsWith(typed) ? { time, taken } : []
  })
  const at = value ? rows.findIndex((row) => minutesOf(row.time) >= minutesOf(value)) : rows.findIndex((row) => !row.taken)
  const shown = open ? rows.length : 0
  const { boxProps, listProps, rowProps, marked, searched } = useMarkedRow(shown, Math.max(at, 0))
  const box = React.useRef<HTMLInputElement>(null)

  function show() {
    if (open) return
    setOpen(true)
    setStepped(false)
  }
  function pick(time: string) {
    setText(null)
    setOpen(false)
    onChange?.(time)
    onCommit?.(time)
  }
  function leave() {
    setOpen(false)
    if (text === null) return
    setText(null)
    const read = parseClock(text, hours)
    if (read) onCommit?.(read)
    else if (text.trim()) showErrorToast("Type the time as hours and minutes, such as 9:15 AM.")
    else {
      onChange?.("")
      onCommit?.("")
    }
  }

  const keys = boxProps((index) => pick(rows[index].time))
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id} className={cn(labelHidden && "sr-only")}>
        {label}
      </Label>
      <div className="flex items-center gap-1">
        <Popover open={shown > 0} onOpenChange={setOpen}>
          <PopoverAnchor asChild>
            <Input
              {...keys}
              id={id}
              ref={box}
              className="min-w-0 flex-1"
              autoComplete="off"
              placeholder="9:15 AM"
              value={text ?? (value ? formatTime(value) : "")}
              onClick={show}
              onChange={(event) => {
                setText(event.target.value)
                setOpen(true)
                setStepped(false)
                searched(event.target.value)
                const read = parseClock(event.target.value, hours)
                if (read && read !== value) onChange?.(read)
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  if (!shown) {
                    show()
                    event.preventDefault()
                    return
                  }
                  setStepped(true)
                }
                // Enter with a time typed keeps it, and presses the form's own button as in every other box.
                if (event.key === "Enter" && !(shown && stepped)) leave()
                else keys.onKeyDown(event)
              }}
              onBlur={leave}
            />
          </PopoverAnchor>
          <PopoverContent
            align="start"
            className="w-(--radix-popover-trigger-width) min-w-40 p-1"
            // The box keeps the cursor, so typing goes on while the list is up.
            onOpenAutoFocus={(event) => {
              event.preventDefault()
              // Now that it is drawn, scrolled to the time it stands on.
              if (text === null) searched("")
            }}
            onCloseAutoFocus={(event) => event.preventDefault()}
            onInteractOutside={(event) => (event.target === box.current ? event.preventDefault() : undefined)}
            onMouseDown={(event) => event.preventDefault()}
          >
            <ScrollArea viewportClassName="max-h-[min(16rem,var(--radix-popover-content-available-height,16rem))]">
              <div {...listProps} aria-label="Times">
                {rows.map(({ time, taken }, index) => (
                  <div
                    key={time}
                    {...rowProps(index)}
                    aria-selected={time === value}
                    className={cn(
                      "flex h-8 cursor-pointer items-center justify-between gap-2 rounded-md px-2 text-sm tabular-nums",
                      index === marked && "bg-accent text-accent-foreground",
                      time === value && "font-medium"
                    )}
                    onClick={() => pick(time)}
                  >
                    {formatTime(time)}
                    {taken ? <span className="text-xs font-normal text-muted-foreground">taken</span> : null}
                  </div>
                ))}
              </div>
            </ScrollArea>
          </PopoverContent>
        </Popover>
        {value && clears ? (
          <Button
            type="button"
            variant="ghost"
            className="shrink-0 px-2"
            aria-label="Clear the start time"
            // The box keeps the cursor, so leaving it doesn't save the old time just before Clear takes it off.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => pick("")}
          >
            Clear
          </Button>
        ) : null}
      </div>
    </div>
  )
}
