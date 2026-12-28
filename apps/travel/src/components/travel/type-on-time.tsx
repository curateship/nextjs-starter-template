import * as React from "react"
import { Loader2Icon, PlusIcon, RepeatIcon, SparklesIcon } from "lucide-react"

import { PointAnchor } from "@/components/travel/board-card"
import type { NewActivity } from "@/components/travel/new-activity"
import type { SuggestAt } from "@/components/travel/suggest-time-dialog"
import { focusTime, focusTimeAfter, TIME_ROW, type DayTimes } from "@/components/travel/use-day-times"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { formatTime } from "@/lib/travel/board"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { usePhone } from "@/lib/travel/use-phone"

/**
 * The box a clicked time turns into (Travel features 9, part 42): a name and
 * Enter makes the activity there. More opens the whole form with the name
 * kept. Left empty it goes, and with words in it it stays for later.
 */
export function TypeOnTime({ day, minutes, times, quick }: { day: number; minutes: number; times: DayTimes; quick: NewActivity["quick"] }) {
  const { words, close, more } = times
  const time = React.useMemo(() => ({ day, minutes }), [day, minutes])
  const [text, setText] = React.useState(() => words.of(time))
  const [saving, setSaving] = React.useState(false)
  const row = React.useRef<HTMLDivElement>(null)
  const phone = usePhone()
  const at = formatTime(timeOfMinutes(minutes))

  async function save() {
    if (!text.trim()) {
      close(time)
      window.requestAnimationFrame(() => focusTime(time))
      return
    }
    setSaving(true)
    const answer = await quick(day, timeOfMinutes(minutes), text)
    setSaving(false)
    if (answer === "form") more(time, row.current!)
    if (answer !== "made") return
    close(time)
    window.requestAnimationFrame(() => focusTimeAfter(time))
  }

  return (
    <div
      ref={row}
      {...{ [TIME_ROW]: minutes }}
      className="-mx-1 flex items-center gap-1 py-0.5"
      onBlur={(event) => {
        if (!text.trim() && !event.currentTarget.contains(event.relatedTarget)) close(time)
      }}
    >
      <Input
        // The box is opened by clicking its time, so typing goes straight in.
        autoFocus={!text}
        value={text}
        maxLength={200}
        readOnly={saving}
        aria-label={`Name of the activity on Day ${day} at ${at}`}
        placeholder={at}
        className="min-w-0 flex-1"
        onChange={(event) => {
          setText(event.target.value)
          words.type(time, event.target.value)
        }}
        onFocus={(event) => {
          // Once the keyboard is up, so it never covers the line.
          const box = event.currentTarget
          if (phone) window.setTimeout(() => box.scrollIntoView({ block: "center" }), 350)
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !saving) void save()
          else if (event.key === "Escape") {
            close(time)
            window.requestAnimationFrame(() => focusTime(time))
          } else return
          event.preventDefault()
        }}
      />
      <Button type="button" variant="ghost" className="shrink-0 px-2" disabled={saving} onClick={() => more(time, row.current!)}>
        {saving ? <Loader2Icon className="size-4 animate-spin" aria-label="Saving" /> : "More"}
      </Button>
    </div>
  )
}

/** A time's right-click, or press and hold on a phone (Travel features 9, part 46). */
export function TimeMenu({ times, onSuggest }: { times: DayTimes; onSuggest?: (at: SuggestAt) => void }) {
  const { menu, closeMenu, form } = times
  if (!menu) return null
  return (
    <DropdownMenu key={`${menu.at.x} ${menu.at.y}`} open onOpenChange={(open) => (open ? undefined : closeMenu())} modal={false}>
      <DropdownMenuTrigger asChild>
        <PointAnchor x={menu.at.x} y={menu.at.y} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52" onCloseAutoFocus={(event) => event.preventDefault()}>
        <DropdownMenuLabel>
          Day {menu.day} · {formatTime(timeOfMinutes(menu.minutes))}
        </DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => form(menu)}>
          <PlusIcon className="size-4" />
          New activity
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => form(menu, { repeat: true })}>
          <RepeatIcon className="size-4" />
          New repeat
        </DropdownMenuItem>
        {/* Without an AI key the window says so. */}
        {onSuggest ? (
          <DropdownMenuItem onSelect={() => onSuggest({ day: menu.day, startTime: timeOfMinutes(menu.minutes) })}>
            <SparklesIcon className="size-4" />
            Suggest something
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
