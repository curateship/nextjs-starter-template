import * as React from "react"
import { CheckIcon, ChevronDownIcon } from "lucide-react"

import { DayFinder, typeToFind } from "@/components/travel/day-finder"
import { useDayLabel } from "@/components/travel/use-day-label"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { tickedRowRef } from "@/lib/travel/ticked-row"
import { cn } from "@/lib/utils"

const showTicked = tickedRowRef('[data-slot="scroll-area-viewport"]')

/** A choice over the days that is none of them, such as Ideas or Trip start. */
export type OtherDay<Other extends string> = { value: Other; label: string }

/**
 * A form's box for a day of the trip, with a box to find one in, since a trip
 * can have 365 (Travel trips 4, part 16). One choice beside the days can be
 * typed too, as "Ideas" is; more than one stand over the search box.
 */
export function DayField<Other extends string = never>({
  id,
  value,
  days,
  startDate,
  today = null,
  others = [],
  words,
  label,
  className,
  onPick,
}: {
  id: string
  /** Its name, where no words beside it are its label. */
  label?: string
  value: number | Other
  days: readonly number[]
  startDate: string | null
  today?: number | null
  others?: readonly OtherDay<Other>[]
  /** What the box says, where the day's whole name is too wide. */
  words?: string
  className?: string
  onPick: (value: number | Other) => void
}) {
  const [open, setOpen] = React.useState(false)
  const dayLabel = useDayLabel()
  const labelOf = (each: number | Other) =>
    typeof each === "number" ? dayLabel(each, startDate, today) : (others.find((other) => other.value === each)?.label ?? "")
  const [only] = others
  const typed = others.length === 1 ? only : null
  const pick = (next: number | Other) => {
    setOpen(false)
    onPick(next)
  }
  const row = (each: number | Other) => (
    <DropdownMenuItem key={each} ref={each === value ? showTicked : undefined} onSelect={() => pick(each)}>
      <span className="truncate">{labelOf(each)}</span>
      {each === value ? <CheckIcon className="ml-auto size-4" aria-label="Picked" /> : null}
    </DropdownMenuItem>
  )
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          aria-label={label && `${label}: ${words ?? labelOf(value)}`}
          className={cn("w-full min-w-0 justify-between border-input px-2.5 font-normal", className)}
        >
          <span className="truncate">{words ?? labelOf(value)}</span>
          <ChevronDownIcon className="size-4 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" collisionPadding={16} className="w-64 overflow-hidden" onKeyDownCapture={typeToFind}>
        {typed ? null : others.map(({ value: other }) => row(other))}
        {others.length > 1 ? <DropdownMenuSeparator /> : null}
        <DayFinder
          first={typed?.label}
          days={days}
          startDate={startDate}
          onPick={(day) => pick(day ?? typed!.value)}
          viewportClassName="max-h-[min(20rem,calc(var(--radix-dropdown-menu-content-available-height)-9rem))]"
        >
          {(day) => row(day ?? typed!.value)}
        </DayFinder>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
