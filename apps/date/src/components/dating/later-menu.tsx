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
import { showErrorToast } from "@/lib/toast/error-toast"

import { comingWords } from "./words"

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

/**
 * The clock beside Send (part 28 of "features/12"): the message waits on the
 * server until the time picked, and is held if they write first.
 */
export function LaterMenu({ busy, onOpen, onPick }: { busy: boolean; /** Whether there is something to send, asked before the menu opens. */ onOpen: () => boolean; onPick: (at: Date) => void }) {
  const [open, setOpen] = React.useState(false)
  const [now, setNow] = React.useState(() => new Date())
  const [day, setDay] = React.useState<Date | undefined>(undefined)
  const [time, setTime] = React.useState("19:00")
  const id = React.useId()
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
          setDay(undefined)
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
            <span className="ml-auto text-xs text-muted-foreground">{comingWords(at, now).replace(/^(at|on) /, "")}</span>
          </MenuAction>
        ))}
        <MenuLine />
        <div className="grid gap-3 p-2">
          <div className="grid grid-cols-2 gap-2">
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor={`${id}-day`}>Day</Label>
              <DatePicker id={`${id}-day`} short value={day} onChange={setDay} />
            </div>
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor={`${id}-time`}>Time</Label>
              <Input id={`${id}-time`} type="time" value={time} onChange={(event) => setTime(event.target.value)} />
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (!day) return showErrorToast("Pick a day first.")
              const [hours, minutes] = time.split(":").map(Number)
              const at = new Date(day)
              at.setHours(hours || 0, minutes || 0, 0, 0)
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
