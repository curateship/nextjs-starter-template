import * as React from "react"
import { ChevronDownIcon } from "lucide-react"

import { useDayLabel } from "@/components/travel/use-day-label"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { FILL_COUNTS } from "@/lib/travel/fill-day"
import { tickedRowRef } from "@/lib/travel/ticked-row"
import { cn } from "@/lib/utils"

const AI_DECIDES = "any"

/** How many activities the AI adds to a day (Travel features 9, part 154). Null lets it decide. */
export function HowMany({ label, value, onChange }: { label: string; value: number | null; onChange: (count: number | null) => void }) {
  const id = React.useId()
  return (
    <div className="flex items-center justify-between gap-3">
      <Label htmlFor={id}>{label}</Label>
      <Select value={String(value ?? AI_DECIDES)} onValueChange={(next) => onChange(next === AI_DECIDES ? null : Number(next))}>
        <SelectTrigger id={id} className="w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={AI_DECIDES}>Let AI decide</SelectItem>
          {FILL_COUNTS.map((count) => (
            <SelectItem key={count} value={String(count)}>
              {count}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

const showFirstTicked = tickedRowRef('[data-slot="scroll-area-viewport"]')

/** The days the AI plans, each with a tick box (Travel features 9, part 155). Folded once there is an answer, which is what is read then. */
export function DayChoice({
  days,
  ticked,
  startDate,
  today,
  open,
  onOpen,
  onChange,
}: {
  days: readonly number[]
  ticked: readonly number[]
  startDate: string | null
  today: number | null
  open: boolean
  onOpen: (open: boolean) => void
  onChange: (days: number[]) => void
}) {
  const dayLabel = useDayLabel()
  // The list opens on the first one ticked, which on a trip that is on is today's.
  const [first] = React.useState(ticked[0])
  return (
    <div className="grid gap-1">
      <Button type="button" variant="ghost" className="-mx-2 justify-start gap-2 px-2 aria-expanded:not-hover:bg-transparent" aria-expanded={open} onClick={() => onOpen(!open)}>
        Days
        <span className="font-normal text-muted-foreground tabular-nums">
          {ticked.length} of {days.length} ticked
        </span>
        <ChevronDownIcon className={cn("ml-auto size-4 transition-transform", !open && "-rotate-90")} aria-hidden />
      </Button>
      {open ? (
        <ScrollArea className="rounded-md border" viewportClassName="max-h-52">
          <div className="p-1">
            {days.map((day) => (
              <label
                key={day}
                ref={day === first ? showFirstTicked : undefined}
                className="flex h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-sm hover:bg-accent has-focus-visible:bg-accent"
              >
                <Checkbox
                  checked={ticked.includes(day)}
                  onCheckedChange={(on) => onChange(on === true ? [...ticked, day].sort((a, b) => a - b) : ticked.filter((each) => each !== day))}
                />
                <span className="truncate">{dayLabel(day, startDate, today)}</span>
              </label>
            ))}
          </div>
        </ScrollArea>
      ) : null}
    </div>
  )
}
