import * as React from "react"
import { ClockIcon } from "lucide-react"

import { MenuAction, MenuLine } from "@/components/shared/folding-menu"
import { keepOpenForInnerBoxes } from "@/components/shared/notes/pick-rows"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { TheirZone } from "@/lib/dating/their-zone"
import { formatClockTime } from "@/lib/format/format-time"
import { showErrorToast } from "@/lib/toast/error-toast"

/** This evening is 7:00 PM and tomorrow morning 9:00 AM, on the clock of whoever clicks. */
const EVENING = 19
const MORNING = 9

function atHour(day: Date, hour: number): Date {
  const at = new Date(day)
  at.setHours(hour, 0, 0, 0)
  return at
}

/** The quick picks still ahead of now. */
export function laterPicks(now: Date): { label: string; at: Date }[] {
  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)
  return [
    { label: "In an hour", at: new Date(now.getTime() + 3_600_000) },
    { label: "This evening", at: atHour(now, EVENING) },
    { label: "Tomorrow morning", at: atHour(tomorrow, MORNING) },
  ].filter((pick) => pick.at > now)
}

/** The day and "19:00" as one moment, or null while the time is empty. */
function momentOf(day: Date, time: string): Date | null {
  const [hours, minutes] = time.split(":").map(Number)
  if (!time || Number.isNaN(hours) || Number.isNaN(minutes)) return null
  const at = new Date(day)
  at.setHours(hours, minutes, 0, 0)
  return at
}

/** The next day a time can be: today while it is ahead, else tomorrow. */
export function nextDayAt(time: string, now: Date): Date {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const at = momentOf(today, time)
  return at && at <= now ? new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) : today
}

/** What a time is on the lead's clock, and that it is a guess when nobody said where they live. Null when Date can't tell their clock. */
export function theirTimeWords(name: string, at: Date, { zone, from }: TheirZone): string | null {
  if (from === "phone") return null
  const part = (options: Intl.DateTimeFormatOptions) => at.toLocaleString("en-US", { timeZone: zone, ...options })
  const words = `That is ${part({ weekday: "short" })} ${part({ hour: "numeric", minute: "2-digit" })} for ${name}`
  return from === "card" || from === "number" ? `${words}, a guess from their ${from}.` : `${words}.`
}

/**
 * The clock beside Send (part 28 of "features/12"): the message waits on the
 * server until the time picked, and is held if they write first. Day is filled
 * in with the next one the time can be, until a day is picked (part 8 of
 * "features/13").
 */
export function LaterMenu({ name, zone, busy, onOpen, onPick }: { name: string; zone: TheirZone; busy: boolean; /** Whether there is something to send, asked before the menu opens. */ onOpen: () => boolean; onPick: (at: Date) => void }) {
  const [open, setOpen] = React.useState(false)
  const [now, setNow] = React.useState(() => new Date())
  const [picked, setPicked] = React.useState<Date | undefined>(undefined)
  const [time, setTime] = React.useState("19:00")
  const id = React.useId()
  const day = picked ?? nextDayAt(time, now)
  const at = momentOf(day, time)
  const theirs = at && theirTimeWords(name, at, zone)
  const pick = (at: Date) => {
    setOpen(false)
    onPick(at)
  }
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next && !onOpen()) return
        if (next) {
          setNow(new Date())
          setPicked(undefined)
        }
        setOpen(next)
      }}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" size="icon" aria-label="Send later" disabled={busy}>
              <ClockIcon />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Send later. If they write first, it waits for you.</TooltipContent>
      </Tooltip>
      <PopoverContent align="end" collisionPadding={16} onInteractOutside={keepOpenForInnerBoxes} className="grid w-[min(18rem,calc(100vw-2rem))] gap-0.5 p-2">
        {laterPicks(now).map(({ label, at }) => (
          <MenuAction key={label} icon={<ClockIcon />} onClick={() => pick(at)}>
            {label}
            <span className="ml-auto text-xs text-muted-foreground">{formatClockTime(at)}</span>
          </MenuAction>
        ))}
        <MenuLine />
        <div className="grid gap-3 p-2">
          <div className="grid grid-cols-2 gap-2">
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor={`${id}-day`}>Day</Label>
              <DatePicker id={`${id}-day`} short value={day} onChange={setPicked} />
            </div>
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor={`${id}-time`}>Time</Label>
              <Input id={`${id}-time`} type="time" value={time} onChange={(event) => setTime(event.target.value)} />
            </div>
          </div>
          {theirs ? <p className="text-xs text-muted-foreground">{theirs}</p> : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (!at) return showErrorToast("Pick a time first.")
              if (at <= new Date()) return showErrorToast("That time has passed. Pick a later one.")
              pick(at)
            }}
          >
            Send then
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
