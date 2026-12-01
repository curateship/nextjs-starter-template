import * as React from "react"
import { format } from "date-fns"
import { CalendarIcon, CalendarRangeIcon } from "lucide-react"
import type { DateRange } from "react-day-picker"

import { IconChoiceMenu } from "@/components/content-app/content-kind-menu"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { rangeWords, TALLY_WINDOW_LABELS, TALLY_WINDOWS, type TallyRange, type TallyWindow } from "@/lib/content-app/channel-tracker/tally"

const CUSTOM = "custom"

/** A "2026-11-01" day as the calendar's local midnight, so the calendar shows that day. */
function dayDate(day: string): Date {
  const [year, month, date] = day.split("-").map(Number)
  return new Date(year, month - 1, date)
}

/**
 * The tally's time dropdown: All time, the last month, 3 months, 6 months or
 * year, and Custom dates (Tyler, 29 Nov 2026: "we should add a new filter in
 * the timeframe for a custom date"). Custom dates opens a calendar under the
 * dropdown: the first day pressed starts the stretch and the second ends it,
 * and the list follows at once. The dropdown then names the days ("Nov 1 to
 * 15, 2026"), and picking that row again opens the calendar to change them.
 *
 * In a header under 576px wide, as on a phone, it is a calendar icon alone, as
 * the kind dropdown beside it is: "All time" cut short read "A." (polish
 * batch 8, 30 Nov 2026). Its tooltip and its open list still name the time.
 * Wider, it is its words with no icon (`wordsAlone`).
 */
export function TallyTimeMenu({
  since,
  range,
  onPick,
}: {
  since: TallyWindow | null
  range: TallyRange | null
  /** A preset, `null` for All time, or custom days. */
  onPick: (choice: { since: TallyWindow | null } | { range: TallyRange }) => void
}) {
  const [open, setOpen] = React.useState(false)
  const [draft, setDraft] = React.useState<DateRange | undefined>(undefined)
  // The first day pressed, waiting for the second.
  const [start, setStart] = React.useState<Date | null>(null)

  const openCalendar = () => {
    setDraft(range ? { from: dayDate(range.from), to: dayDate(range.to) } : undefined)
    setStart(null)
    setOpen(true)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <span className="flex min-w-0">
          <IconChoiceMenu
            wordsAlone
            label="Which time"
            value={range ? CUSTOM : (since ?? "all")}
            choices={[
              { value: "all", label: TALLY_WINDOW_LABELS.all, icon: CalendarIcon },
              ...TALLY_WINDOWS.map((each) => ({ value: each, label: TALLY_WINDOW_LABELS[each], icon: CalendarIcon })),
              { value: CUSTOM, label: range ? rangeWords(range) : "Custom dates", icon: CalendarRangeIcon },
            ]}
            onPick={(next) => {
              if (next === CUSTOM) openCalendar()
              else onPick({ since: next === "all" ? null : (next as TallyWindow) })
            }}
          />
        </span>
      </PopoverAnchor>
      <PopoverContent
        align="end"
        className="w-auto p-2"
        aria-label="Custom dates"
        // The dropdown hands focus back to itself as it closes; that is not a reason to shut the calendar.
        onFocusOutside={(event) => event.preventDefault()}
      >
        <p className="px-1 pb-1 text-xs text-muted-foreground">
          {start ? "Now press the last day." : "Press the first day, then the last."}
        </p>
        <Calendar
          mode="range"
          selected={draft}
          defaultMonth={draft?.from}
          // The presses are counted here rather than by the calendar, which fills both ends on the first.
          onSelect={(_next, day) => {
            if (!start) {
              setStart(day)
              setDraft({ from: day, to: undefined })
              return
            }
            // Either way round; one day pressed twice is a stretch of one day.
            const [first, last] = start <= day ? [start, day] : [day, start]
            onPick({ range: { from: format(first, "yyyy-MM-dd"), to: format(last, "yyyy-MM-dd") } })
            setStart(null)
            setOpen(false)
          }}
          classNames={{
            range_middle: "[&>button]:!bg-muted [&>button]:!text-foreground",
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
