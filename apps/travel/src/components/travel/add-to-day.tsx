import * as React from "react"
import { CalendarPlusIcon } from "lucide-react"

import { DropdownView } from "@/components/shared/dropdown-view"
import type { RecordAction } from "@/components/shared/record-footer"
import { CHOICES_CLASS, ChoicesHeading, NightsStep, TickRow } from "@/components/travel/place-choices"
import { useTrip } from "@/components/travel/trip-context"
import { TripDayChoices } from "@/components/travel/trip-day-choices"
import { useAddPlaces } from "@/components/travel/use-add-places"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { formatTime } from "@/lib/travel/board"
import type { YourItem } from "@/lib/travel/trip-places"

/**
 * "+ Add to a day" (Travel features 11, parts 12, 16 and 25): the trip's days
 * and Ideas, with a Must do tick over them. One click adds it, or every one
 * ticked. A hotel by itself asks how many nights first. He stays where he is.
 */
export function AddToDay({
  items,
  onAdded,
  children,
}: {
  items: readonly YourItem[]
  /** The first card made, and the day it is on. */
  onAdded?: (id: string, day: number | null) => void
  /** The button that opens it. */
  children: React.ReactElement
}) {
  const [open, setOpen] = React.useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      {/* A click in here is no click on the row it hangs from. */}
      <PopoverContent align="end" aria-label="Add to a day" className={CHOICES_CLASS} onClick={(event) => event.stopPropagation()}>
        <Days
          items={items}
          onAdded={(id, day) => {
            setOpen(false)
            onAdded?.(id, day)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

/** The same as an action of a place on a trip's own list, for its footer and its right-click. */
export const addToDayAction = (items: readonly YourItem[], onAdded?: (id: string, day: number | null) => void): RecordAction => ({
  tick: "add",
  label: "Add to a day",
  short: "Add",
  icon: CalendarPlusIcon,
  primary: true,
  width: "18.4rem",
  view: ({ back, onLeave, onClose }) => (
    <DropdownView title="Add to a day" back={back} scrolls={false} onLeave={onLeave}>
      <div className="p-2 text-[13px]">
        <Days
          items={items}
          onAdded={(id, day) => {
            onClose()
            onAdded?.(id, day)
          }}
        />
      </div>
    </DropdownView>
  ),
})

function Days({ items, onAdded }: { items: readonly YourItem[]; onAdded: (id: string, day: number | null) => void }) {
  const { page } = useTrip()
  const { add, busy, timesOn, hotels, isHotel } = useAddPlaces()
  const [mustDo, setMustDo] = React.useState(false)
  const [night, setNight] = React.useState<number | null>(null)
  const [only] = items
  const one = items.length === 1

  async function put(day: number | null, nights?: number) {
    const id = await add(items, { day, nights, mustDo })
    if (id) onAdded(id, day)
  }
  if (night !== null) {
    return <NightsStep title={only.title} day={night} hotels={hotels} busy={busy} onBack={() => setNight(null)} onAdd={(nights) => void put(night, nights)} />
  }
  return (
    <>
      <ChoicesHeading>{one ? only.title : `${items.length} places`}</ChoicesHeading>
      <TickRow label="Must do" checked={mustDo} onChange={setMustDo} className="px-2.5 pt-1 pb-2" />
      <TripDayChoices
        busy={busy}
        // Several get a time each, so no one time stands for a day.
        timeOn={(day) => {
          const time = one ? timesOn(day, items)[0] : null
          return time && formatTime(time)
        }}
        // On the trip's last day a hotel has the one night there is.
        onPick={(day) => (one && day !== null && isHotel(only) && day < page.trip.days ? setNight(day) : void put(day))}
      />
    </>
  )
}
