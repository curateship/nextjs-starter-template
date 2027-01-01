import * as React from "react"
import { ClockIcon } from "lucide-react"

import { DropdownView } from "@/components/shared/dropdown-view"
import { MenuAction, MenuLine } from "@/components/shared/folding-menu"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import type { ActionView } from "@/components/shared/record-footer"
import { DatePicker } from "@/components/ui/date-picker"
import { Label } from "@/components/ui/label"
import type { TheirZone } from "@/lib/dating/their-zone"
import { formatClockTime } from "@/lib/format/format-time"
import { showErrorToast } from "@/lib/toast/error-toast"

import { TimePick } from "./time-pick"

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

/** The day and "19:00" as one moment. */
function momentOf(day: Date, time: string): Date {
  const [hours, minutes] = time.split(":").map(Number)
  const at = new Date(day)
  at.setHours(hours, minutes, 0, 0)
  return at
}

/** The next day a time can be: today while it is ahead, else tomorrow. */
export function nextDayAt(time: string, now: Date): Date {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return momentOf(today, time) <= now ? new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) : today
}

/** What a time is on the lead's clock, and that it is a guess when nobody said where they live. Null when Date can't tell their clock. */
export function theirTimeWords(name: string, at: Date, { zone, from }: TheirZone): string | null {
  if (from === "phone") return null
  const part = (options: Intl.DateTimeFormatOptions) => at.toLocaleString("en-US", { timeZone: zone, ...options })
  const words = `That is ${part({ weekday: "short" })} ${part({ hour: "numeric", minute: "2-digit" })} for ${name}`
  return from === "card" || from === "number" ? `${words}, a guess from their ${from}.` : `${words}.`
}

/**
 * Send later (part 28 of "features/12"): the message waits on the server until
 * the time picked, and is held if they write first. Day is filled in with the
 * next one the time can be, until a day is picked (part 8 of "features/13").
 */
export function LaterView({ name, zone, onPick, back, onLeave, onClose }: ActionView & { name: string; zone: TheirZone; onPick: (at: Date) => void }) {
  const [now] = React.useState(() => new Date())
  const [picked, setPicked] = React.useState<Date | undefined>(undefined)
  const [time, setTime] = React.useState("19:00")
  const id = React.useId()
  const day = picked ?? nextDayAt(time, now)
  const at = momentOf(day, time)
  const theirs = theirTimeWords(name, at, zone)
  const pick = (when: Date) => {
    onClose()
    onPick(when)
  }
  return (
    <DropdownView
      title="Send later"
      tip="If they write first, it waits for you."
      back={back}
      onLeave={onLeave}
      onSubmit={() => (at <= new Date() ? showErrorToast("That time has passed. Pick a later one.") : pick(at))}
      footer={<FormButtons submitLabel="Send then" onCancel={onLeave} />}
    >
      <div className="-mx-2 grid gap-0.5">
        {laterPicks(now).map((quick) => (
          <MenuAction key={quick.label} icon={<ClockIcon />} onClick={() => pick(quick.at)}>
            {quick.label}
            <span className="ml-auto text-xs text-muted-foreground">{formatClockTime(quick.at)}</span>
          </MenuAction>
        ))}
        <MenuLine />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor={`${id}-day`}>Day</Label>
          <DatePicker id={`${id}-day`} short value={day} onChange={setPicked} />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor={`${id}-time`}>Time</Label>
          <TimePick id={`${id}-time`} value={time} onPick={setTime} />
        </div>
      </div>
      {theirs ? <p className="text-xs text-muted-foreground">{theirs}</p> : null}
    </DropdownView>
  )
}
