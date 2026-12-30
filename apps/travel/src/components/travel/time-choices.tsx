import * as React from "react"
import { BookmarkIcon, Loader2Icon, PlusIcon, RepeatIcon, SparklesIcon } from "lucide-react"

import { PointAnchor } from "@/components/travel/board-card"
import { PickedTime } from "@/components/travel/day-times"
import { NamePlaces } from "@/components/travel/name-places"
import type { NewActivity, OpenWith } from "@/components/travel/new-activity"
import { CHOICE_CLASS, CHOICES_CLASS, ChoicesHeading, NightsField, TickRow } from "@/components/travel/place-choices"
import { SearchPlaces } from "@/components/travel/search-places"
import type { SuggestAt } from "@/components/travel/suggest-time-dialog"
import { takeClickedOpen, useTrip } from "@/components/travel/trip-context"
import { ActivityTypeSelect } from "@/components/travel/type-icon"
import { useAddPlaces } from "@/components/travel/use-add-places"
import { useDayPlan } from "@/components/travel/use-day-plan"
import { focusPicked, focusTimeAfter, type DayTimes, type PickedTimeRow } from "@/components/travel/use-day-times"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { formatTime } from "@/lib/travel/board"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { readName } from "@/lib/travel/typed-times"
import type { YourItem } from "@/lib/travel/trip-places"

type Step = { at: "choices" } | { at: "search" } | { at: "new"; words: string }

/**
 * The dropdown a free time opens (Travel features 11, part 5; Tyler, 29 Dec
 * 2026: "Clicking on here open 2 options in a dropdown"): Search your Places,
 * and Add a new one. It hangs from the time, and closing it gives the keyboard
 * back to that time, or to the day's next free one once something was added.
 */
export function TimeChoices({
  picked,
  quick,
  onForm,
  onClose,
}: {
  picked: PickedTimeRow
  quick: NewActivity["quick"]
  /** The whole New activity form, for a Maps link or a repeat typed as the name. */
  onForm: (time: PickedTimeRow, more: OpenWith) => void
  onClose: () => void
}) {
  const [step, setStep] = React.useState<Step>({ at: "choices" })
  const added = React.useRef(false)
  const handedOff = React.useRef(false)
  const { day, minutes } = picked
  const startTime = timeOfMinutes(minutes)
  const back = () => setStep({ at: "choices" })
  const done = () => {
    added.current = true
    onClose()
  }
  return (
    <Popover open onOpenChange={(open) => (open ? undefined : onClose())}>
      <PopoverAnchor asChild>
        <PickedTime picked={picked} />
      </PopoverAnchor>
      <PopoverContent
        align="start"
        aria-label={`Day ${day} at ${formatTime(startTime)}`}
        className={CHOICES_CLASS}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          // Something else was clicked, which keeps the keyboard.
          if (handedOff.current || (document.activeElement && document.activeElement !== document.body)) return
          if (added.current) focusTimeAfter(picked)
          else focusPicked(picked)
        }}
      >
        {step.at === "search" ? (
          <SearchPlaces day={day} startTime={startTime} onBack={back} onAdded={done} onNew={(words) => setStep({ at: "new", words })} />
        ) : step.at === "new" ? (
          <AddNew
            day={day}
            startTime={startTime}
            startWords={step.words}
            quick={quick}
            onBack={back}
            onAdded={done}
            onForm={(title) => {
              handedOff.current = true
              onClose()
              onForm(picked, { title })
            }}
          />
        ) : (
          <>
            <ChoicesHeading>
              Day {day} at {formatTime(startTime)}
            </ChoicesHeading>
            <button type="button" className={CHOICE_CLASS} onClick={() => setStep({ at: "search" })}>
              <BookmarkIcon className="size-4 shrink-0" aria-hidden />
              Search your Places
            </button>
            <button type="button" className={CHOICE_CLASS} onClick={() => setStep({ at: "new", words: "" })}>
              <PlusIcon className="size-4 shrink-0" aria-hidden />
              Add a new one
            </button>
          </>
        )}
      </PopoverContent>
    </Popover>
  )
}

/** A name, a type and two ticks, for a place that isn't in his Places. Enter adds it. */
function AddNew({
  day,
  startTime,
  startWords,
  quick,
  onBack,
  onAdded,
  onForm,
}: {
  day: number
  startTime: string
  startWords: string
  quick: NewActivity["quick"]
  onBack: () => void
  onAdded: () => void
  onForm: (title: string) => void
}) {
  const { page, openActivity } = useTrip()
  const plan = useDayPlan()
  const { add, busy: adding, hotels, isHotel } = useAddPlaces()
  const [name, setName] = React.useState(startWords)
  const [typeId, setTypeId] = React.useState<string | null>(null)
  const [nights, setNights] = React.useState(1)
  const [mustDo, setMustDo] = React.useState(false)
  // Off each time, so "Lunch" is never saved by accident (part 7).
  const [save, setSave] = React.useState(false)
  const [invalid, setInvalid] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  // One of his places picked under Name, which is a hotel: its nights are asked for here too.
  const [hotel, setHotel] = React.useState<YourItem | null>(null)
  const id = React.useId()
  const read = readName(name, { hours: plan.hoursOn(day), dated: page.trip.startDate !== null, kept: {} })
  const at = read.time?.startTime ?? startTime
  const asksNights = isHotel({ typeId })
  const busy = saving || adding

  async function put(item: YourItem, forNights?: number) {
    const made = await add([item], { day, startTime: at, nights: forNights, mustDo })
    if (!made) return
    onAdded()
    void openActivity(made)
    takeClickedOpen(made)
  }

  async function submit() {
    if (busy) return
    if (hotel) {
      await put(hotel, nights)
      return
    }
    setInvalid(!name.trim())
    setSaving(true)
    const answer = await quick(day, startTime, name, { typeId, nights: asksNights ? nights : null, mustDo, save })
    setSaving(false)
    if (answer === "form") onForm(name)
    else if (answer === "made") onAdded()
  }

  return (
    <form
      aria-label="Add a new one"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <ChoicesHeading onBack={onBack}>
        {hotel ? hotel.title : "Add a new one"}, Day {day} at {formatTime(at)}
      </ChoicesHeading>
      <div className="grid gap-4 p-2 text-sm">
        {hotel ? null : (
          <>
            <div className="grid gap-2">
              <Label htmlFor={`${id}-name`}>Name</Label>
              <NamePlaces
                words={read.title}
                day={day}
                onPick={(item) => {
                  if (isHotel(item)) setHotel(item)
                  else void put(item)
                }}
              >
                <Input
                  id={`${id}-name`}
                  autoFocus
                  value={name}
                  maxLength={200}
                  autoComplete="off"
                  placeholder="Name, or a Google Maps link"
                  aria-invalid={invalid || undefined}
                  onChange={(event) => {
                    setName(event.target.value)
                    setInvalid(false)
                  }}
                />
              </NamePlaces>
            </div>
            <div className="grid gap-2">
              <Label htmlFor={`${id}-type`}>Type</Label>
              <ActivityTypeSelect id={`${id}-type`} types={page.types} value={typeId} onChange={setTypeId} />
            </div>
          </>
        )}
        {asksNights || hotel ? (
          <NightsField id={`${id}-nights`} days={page.trip.days} day={day} value={nights} hotels={hotels} onChange={setNights} />
        ) : null}
        <TickRow label="Must do" checked={mustDo} onChange={setMustDo} />
        {hotel ? null : <TickRow label="Save it to Places too" checked={save} onChange={setSave} />}
        <Button type="submit" className="justify-self-end" disabled={busy}>
          {busy ? <Loader2Icon className="size-4 animate-spin" aria-hidden /> : null}
          Add to Day {day}
        </Button>
      </div>
    </form>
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
