import * as React from "react"
import { ArrowLeftIcon, Loader2Icon } from "lucide-react"

import { RatingValue } from "@/components/travel/stars"
import { useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { mostNights, nightsWords, takenNightLine } from "@/lib/travel/hotel-nights"
import type { YourItem } from "@/lib/travel/trip-places"
import { cn } from "@/lib/utils"

/** The parts the dropdowns that put his places on a trip are drawn from (Travel features 11, stages 3 and 4). */

/** Their width and look, the shell's own dropdown's. */
export const CHOICES_CLASS = "w-[294px] max-w-[calc(100vw-1rem)] gap-0 p-2 text-[13px]"
export const CHOICE_CLASS =
  "flex min-h-8 w-full min-w-0 cursor-pointer items-center gap-2 rounded-md px-2.5 py-1 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
/** A list in one scrolls, and what is around it stays in view. */
export const CHOICES_HEIGHT = "max-h-[min(20rem,calc(var(--radix-popover-content-available-height)-9rem))]"

/** "Day 4 at 1:00 PM", over the choices, with the way back once one was picked. */
export function ChoicesHeading({ onBack, children }: { onBack?: () => void; children: React.ReactNode }) {
  if (!onBack) return <p className="truncate px-2.5 py-1.5 font-medium">{children}</p>
  return (
    <button type="button" aria-label="Back" className={cn(CHOICE_CLASS, "font-medium")} onClick={onBack}>
      <ArrowLeftIcon className="size-4 shrink-0" aria-hidden />
      <span className="truncate">{children}</span>
    </button>
  )
}

/** One of his places: its type's icon, its name with his stars, and why he saved it. */
export function PlaceWords({ item, sub }: { item: Pick<YourItem, "title" | "typeId" | "rating" | "line">; sub?: string | null }) {
  const { typesById } = useTrip()
  const under = sub === undefined ? item.line : sub
  return (
    <>
      <ActivityTypeIcon type={typesById.get(item.typeId ?? "")} />
      <span className="grid min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate">{item.title}</span>
          {item.rating === null ? null : <RatingValue rating={item.rating} className="shrink-0 text-xs" />}
        </span>
        {under ? <span className="truncate text-xs text-muted-foreground">{under}</span> : null}
      </span>
    </>
  )
}

/** A tick with its words, on a row of its own. */
export function TickRow({ label, checked, onChange, className }: { label: string; checked: boolean; onChange: (checked: boolean) => void; className?: string }) {
  const id = React.useId()
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Checkbox id={id} checked={checked} onCheckedChange={(next) => onChange(next === true)} />
      <Label htmlFor={id} className="font-normal">
        {label}
      </Label>
    </div>
  )
}

const NO_NIGHTS = "none"

/**
 * How many nights a hotel is for, from the day it is added to (Travel features
 * 11, part 10): up to the trip's last night, with a line when one already has
 * a hotel. Adding it still works then.
 */
export function NightsField({
  id,
  days,
  day,
  value,
  hotels,
  onChange,
  onNone,
}: {
  id: string
  days: number
  day: number
  /** Null only with `onNone`. */
  value: number | null
  hotels: readonly (string | null)[]
  onChange: (nights: number) => void
  /** Offers None, for an activity that need not be a stay. */
  onNone?: () => void
}) {
  const most = mostNights(days, day)
  const nights = value === null ? null : Math.min(value, most)
  const taken = nights === null ? null : takenNightLine(hotels, day, nights)
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Nights</Label>
      <Select value={String(nights ?? NO_NIGHTS)} onValueChange={(next) => (next === NO_NIGHTS ? onNone?.() : onChange(Number(next)))}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {onNone ? (
            <SelectItem value={NO_NIGHTS}>
              <span className="text-muted-foreground">None</span>
            </SelectItem>
          ) : null}
          {Array.from({ length: most }, (_, index) => (
            <SelectItem key={index} value={String(index + 1)}>
              {nightsWords(index + 1)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {taken ? (
        <p role="status" className="text-xs text-muted-foreground">
          {taken}
        </p>
      ) : null}
    </div>
  )
}

/** The step a picked hotel takes before it goes on a day. */
export function NightsStep({
  title,
  day,
  hotels,
  busy,
  onBack,
  onAdd,
}: {
  title: string
  day: number
  hotels: readonly (string | null)[]
  busy: boolean
  onBack: () => void
  onAdd: (nights: number) => void
}) {
  const { page } = useTrip()
  const [nights, setNights] = React.useState(1)
  const id = React.useId()
  return (
    <form
      aria-label={`Nights at ${title}`}
      onSubmit={(event) => {
        event.preventDefault()
        if (!busy) onAdd(Math.min(nights, mostNights(page.trip.days, day)))
      }}
    >
      <ChoicesHeading onBack={onBack}>
        {title}, from Day {day}
      </ChoicesHeading>
      <div className="grid gap-4 px-2.5 pt-2 pb-1 text-sm">
        <NightsField id={id} days={page.trip.days} day={day} value={nights} hotels={hotels} onChange={setNights} />
        <Button type="submit" className="justify-self-end" disabled={busy} autoFocus>
          {busy ? <Loader2Icon className="size-4 animate-spin" aria-hidden /> : null}
          Add to Day {day}
        </Button>
      </div>
    </form>
  )
}
