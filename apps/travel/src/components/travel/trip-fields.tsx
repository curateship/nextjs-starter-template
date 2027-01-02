import * as React from "react"
import {
  BanknoteIcon,
  CalendarDaysIcon,
  CalendarCheckIcon,
  CalendarClockIcon,
  CircleDotIcon,
  Clock3Icon,
  GlobeIcon,
  HourglassIcon,
  ImageIcon,
  MapPinIcon,
  RepeatIcon,
  RouteIcon,
  TagIcon,
  TimerIcon,
  TypeIcon,
} from "lucide-react"

import { DropdownView, DropdownViews, DropdownViewsContent } from "@/components/shared/dropdown-view"
import { MenuChoiceRow, MenuRow, MenuViewRow } from "@/components/shared/notes/menu-views"
import { keepOpenForInnerBoxes } from "@/components/shared/notes/pick-rows"
import { ChoiceDropdown, PropertyButton } from "@/components/shared/property-rows"
import { CurrencyChoices } from "@/components/travel/currency-select"
import { DayChoices } from "@/components/travel/day-choices"
import { HoursFields } from "@/components/travel/hours-fields"
import { DotWords } from "@/components/travel/record-lines"
import { daysThatGo, RemoveDaysView, type LostCards } from "@/components/travel/remove-days"
import { RepeatsList } from "@/components/travel/repeats-list"
import { SavingInput } from "@/components/travel/saving-fields"
import { useZoneRows, ZoneChoices } from "@/components/travel/time-zone-select"
import { coverWords, useTripCover } from "@/components/travel/trip-cover"
import { useSaveTrip } from "@/components/travel/trip-budget-card"
import { useTrip } from "@/components/travel/trip-context"
import { TagTicks } from "@/components/travel/trip-tags"
import { useTripAction } from "@/components/travel/use-trip-action"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { PopoverTrigger } from "@/components/ui/popover"
import { saveTripEnd } from "@/lib/api/travel/days"
import { showErrorToast } from "@/lib/toast/error-toast"
import { formatHours } from "@/lib/travel/board"
import { daysBetween, formatLongDate, lastDate } from "@/lib/travel/dates"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { eachRepeat } from "@/lib/travel/repeat-cards"
import {
  MAX_TRIP_DAYS,
  readTripHours,
  TIME_GAPS,
  TIME_STEPS,
  TRAVEL_MODES,
  TRAVEL_MODE_LABEL,
  TRIP_NAME_MAX,
  TRIP_STATUSES,
  TRIP_STATUS_DOT,
  TRIP_STATUS_LABEL,
  type TravelMode,
  type TripHours,
  type TripStatus,
} from "@/lib/travel/rules"
import { cn } from "@/lib/utils"

const WHERE_I_AM = ""
const PINNED_ZONES = [{ value: WHERE_I_AM, label: "Where I am" }]

/**
 * One thing about a trip that can be changed. Trip settings on the trip page
 * and the picked trip's lines on the Trips dashboard are drawn from the same
 * ones, so a field is never in one and missing from the other (Travel trips 4,
 * parts 3 and 4).
 */
type TripField = {
  id: string
  icon: React.ReactNode
  label: string
  value: string
  /** The value as it is drawn, where it is more than words, such as a status with its dot. */
  drawn?: React.ReactNode
  empty?: boolean
} & (
  | { choices: { options: { value: string; label: React.ReactNode }[]; selected: string; onPick: (value: string) => void } }
  | {
      choices?: undefined
      /** Boxes to type in, with room round them. Otherwise it is a list or a month that runs edge to edge. */
      form?: boolean
      /** Has a lot in it, so in Trip settings it takes the dropdown's place under a back arrow. */
      panel?: boolean
      /**
       * `frame` puts the field's name over it where the dropdown has none of its own. A button that belongs at the
       * foot is handed over as `footer`, which a view in Trip settings draws in its grey footer.
       */
      view: (how: { leave: () => void; frame: Frame }) => React.ReactNode
    }
)

type Frame = (content: React.ReactNode, footer?: React.ReactNode) => React.ReactNode

/** Where the dropdown has no name or footer of its own: the field, then its button under it. */
const bare: Frame = (content, footer) => (
  <>
    {content}
    {footer}
  </>
)

type FieldLook = { icon: React.ReactNode; label: string; value: React.ReactNode; empty?: boolean }
const lookOf = ({ icon, label, value, drawn, empty }: TripField): FieldLook => ({ icon, label, value: drawn ?? value, empty })

/** A field as a row of Trip settings. It drops what it holds, and one with a lot in it opens inside the same dropdown. */
export function FieldMenuRow({ field }: { field: TripField }) {
  const look = lookOf(field)
  if (field.choices) return <MenuChoiceRow id={`trip-${field.id}`} {...look} {...field.choices} />
  if (!field.panel) return <FieldDropdown field={field}>{() => <MenuRow {...look} />}</FieldDropdown>
  const { form = false, view } = field
  return (
    <MenuViewRow
      id={`trip-${field.id}`}
      {...look}
      view={(leave) =>
        view({
          leave,
          frame: (content, footer) => (
            <DropdownView title={field.label} scrolls={form} footer={footer} onLeave={leave}>
              {content}
            </DropdownView>
          ),
        })
      }
    />
  )
}

/** The same field as a line of the picked trip. */
export function FieldLine({ field }: { field: TripField }) {
  const { empty, ...look } = lookOf(field)
  return <FieldDropdown field={field}>{(open) => <PropertyButton {...look} tone={empty ? "empty" : undefined} open={open} />}</FieldDropdown>
}

/** What a field holds, dropped from its row: choices, a small box to type in, or a long list or a month, which shuts once one is picked. */
function FieldDropdown({ field, children }: { field: TripField; children: (open: boolean) => React.ReactElement }) {
  const [open, setOpen] = React.useState(false)
  const row = React.useRef<HTMLButtonElement>(null)
  if (field.choices) return <ChoiceDropdown {...field.choices}>{children}</ChoiceDropdown>
  const { label, form = false, view } = field
  return (
    <DropdownViews
      open={open}
      onOpenChange={(next) => {
        // Leaving a field saves it, so closing first leaves the field being typed in.
        if (!next && document.activeElement instanceof HTMLElement) document.activeElement.blur()
        setOpen(next)
      }}
    >
      <PopoverTrigger asChild ref={row}>
        {children(open)}
      </PopoverTrigger>
      <DropdownViewsContent
        align="end"
        aria-label={label}
        style={{ width: form ? "20rem" : "max-content" }}
        className={cn(!form && "min-w-64")}
        // A list opened from inside keeps it open. Trip settings is a box too, but one this row stands in, so a click on
        // another of its rows shuts this one (Tyler, 1 Jan 2027: "why doesnt the other closes when new one open?").
        onInteractOutside={(event) => {
          const around = row.current?.closest('[data-slot="popover-content"]')
          if (!(event.target instanceof Node && around?.contains(event.target))) keepOpenForInnerBoxes(event)
        }}
      >
        {form ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 overflow-y-auto p-3">{view({ leave: () => setOpen(false), frame: bare })}</div>
        ) : (
          view({ leave: () => setOpen(false), frame: bare })
        )}
      </DropdownViewsContent>
    </DropdownViews>
  )
}

/**
 * Everything about the open trip that can be changed, each saving by itself.
 * The number of days changes on the Board, a day at a time, or with End date
 * here, many at once (Travel features 6, part 13).
 */
export function useTripFields() {
  const { page, openActivity } = useTrip()
  const { trip } = page
  const save = useSaveTrip()
  const repeats = eachRepeat(page)
  const hasAmounts = trip.budgetCents !== null || [...page.activities, ...repeats].some(({ costCents }) => costCents !== null)
  const zone = trip.timeZone ?? WHERE_I_AM
  const zones = useZoneRows(zone, PINNED_ZONES)
  const hours = readTripHours(trip)

  const name: TripField = {
    id: "name",
    icon: <TypeIcon />,
    label: "Name",
    value: trip.name,
    form: true,
    view: ({ frame }) =>
      frame(
        <TextField
          id="trip-name"
          label="Name"
          value={trip.name}
          maxLength={TRIP_NAME_MAX}
          onSave={(next) => {
            if (next.trim()) return save({ name: next })
            showErrorToast("Give the trip a name.")
            return Promise.resolve(false)
          }}
        />
      ),
  }
  const destination: TripField = {
    id: "destination",
    icon: <MapPinIcon />,
    label: "Destination",
    value: trip.destination || "None",
    empty: !trip.destination,
    form: true,
    view: ({ frame }) =>
      frame(
        <TextField
          id="trip-destination"
          label="Destination"
          value={trip.destination ?? ""}
          maxLength={120}
          onSave={(next) => save({ destination: next.trim() || null })}
        />
      ),
  }
  const tags: TripField = {
    id: "tags",
    icon: <TagIcon />,
    label: "Tags",
    value: trip.tags.join(", ") || "None",
    empty: trip.tags.length === 0,
    view: ({ frame }) => frame(<TagTicks tags={trip.tags} inUse={page.tagsInUse ?? []} onSave={(next) => save({ tags: next })} />),
  }
  const cover: TripField = {
    id: "cover",
    icon: <ImageIcon />,
    label: "Cover photo",
    value: coverWords(trip.coverUrl),
    empty: trip.coverUrl === null,
    form: true,
    panel: true,
    view: ({ frame }) => <CoverField frame={frame} />,
  }

  const startDate: TripField = {
    id: "start",
    icon: <CalendarDaysIcon />,
    label: "Start date",
    value: trip.startDate ? formatLongDate(trip.startDate) : "None",
    empty: !trip.startDate,
    view: ({ leave, frame }) =>
      frame(
        <Month>
          <DayChoices
            value={trip.startDate}
            clearLabel="Clear"
            onPick={(next) => {
              leave()
              if (next !== trip.startDate) void save({ startDate: next })
            }}
          />
        </Month>
      ),
  }
  // Days have no dates before the trip does, so there is no end to set (Travel features 6, part 13).
  const endDate: TripField | null = trip.startDate
    ? {
        id: "end",
        icon: <CalendarCheckIcon />,
        label: "End date",
        value: formatLongDate(lastDate(trip.startDate, trip.days)!),
        view: ({ leave, frame }) => <EndDate startDate={trip.startDate!} onLeave={leave} frame={frame} />,
      }
    : null
  const timeZone: TripField = {
    id: "zone",
    icon: <GlobeIcon />,
    label: "Time zone",
    value: trip.timeZone?.replaceAll("_", " ") ?? "Where I am",
    view: ({ leave, frame }) =>
      frame(
        <ZoneChoices
          rows={zones}
          value={zone}
          onPick={(next) => {
            leave()
            if (next !== zone) void save({ timeZone: next || null })
          }}
        />
      ),
  }

  const available: TripField = {
    id: "hours",
    icon: <Clock3Icon />,
    label: "Available time",
    value: formatHours(hours),
    form: true,
    view: ({ frame }) => frame(<HoursFields id="trip-hours" value={hours} onPick={(picked) => void save({ hours: picked })} />),
  }
  const { weekend } = hours
  // A trip with no dates has no Saturday, so its weekends aren't asked for.
  const weekends: TripField | null = trip.startDate
    ? {
        id: "weekends",
        icon: <CalendarClockIcon />,
        label: "Weekends",
        value: weekend ? formatHours(weekend) : "Same as other days",
        empty: !weekend,
        form: true,
        view: ({ frame }) =>
          frame(
            <>
              <Label htmlFor="trip-weekends" className="font-normal">
                <Checkbox
                  id="trip-weekends"
                  checked={weekend !== null}
                  onCheckedChange={(on) => void save({ hours: { weekend: on === true ? { from: hours.from, to: hours.to } : null } })}
                />
                Weekends have their own
              </Label>
              {weekend ? (
                <HoursFields id="trip-weekend" value={weekend} onPick={(picked) => void save({ hours: { weekend: { ...weekend, ...picked } } })} />
              ) : null}
            </>
          ),
      }
    : null
  const step: TripField = {
    id: "step",
    icon: <TimerIcon />,
    label: "Show times every",
    value: `${hours.step} minutes`,
    choices: {
      selected: String(hours.step),
      options: TIME_STEPS.map((each) => ({ value: String(each), label: `${each} minutes` })),
      onPick: (next) => void save({ hours: { step: Number(next) as TripHours["step"] } }),
    },
  }
  const gap: TripField = {
    id: "gap",
    icon: <HourglassIcon />,
    label: "Time between activities",
    value: gapWords(hours.gap),
    empty: !hours.gap,
    choices: {
      selected: String(hours.gap),
      options: TIME_GAPS.map((each) => ({ value: String(each), label: gapWords(each) })),
      onPick: (next) => void save({ hours: { gap: Number(next) as TripHours["gap"] } }),
    },
  }

  const status: TripField = {
    id: "status",
    icon: <CircleDotIcon />,
    label: "Status",
    value: TRIP_STATUS_LABEL[trip.status],
    drawn: <StatusWords status={trip.status} />,
    choices: {
      selected: trip.status,
      options: STATUS_CHOICES,
      onPick: (next) => void save({ status: next as TripStatus }),
    },
  }
  const currency: TripField = {
    id: "currency",
    icon: <BanknoteIcon />,
    label: "Currency",
    value: trip.currency,
    view: ({ leave, frame }) =>
      frame(
        <>
          <CurrencyChoices
            value={trip.currency}
            onPick={(next) => {
              leave()
              if (next !== trip.currency) void save({ currency: next })
            }}
          />
          {hasAmounts ? (
            <p className="shrink-0 border-t px-3 py-2 text-xs text-muted-foreground">Amounts stay the same. Only the currency sign changes.</p>
          ) : null}
        </>
      ),
  }
  const travelMode: TripField = {
    id: "travel",
    icon: <RouteIcon />,
    label: "Getting around",
    value: TRAVEL_MODE_LABEL[trip.travelMode],
    choices: {
      selected: trip.travelMode,
      options: TRAVEL_MODES.map((mode) => ({ value: mode, label: TRAVEL_MODE_LABEL[mode] })),
      onPick: (next) => void save({ travelMode: next as TravelMode }),
    },
  }
  /** `onOpen` runs before a repeat opens, such as to shut the menu it was picked from. */
  const repeatsField = (onOpen?: () => void): TripField | null =>
    repeats.length
      ? {
          id: "repeats",
          icon: <RepeatIcon />,
          label: "Repeats",
          value: String(repeats.length),
          panel: true,
          view: ({ leave, frame }) =>
            frame(
              <RepeatsList
                repeats={repeats}
                onOpen={(id) => {
                  leave()
                  onOpen?.()
                  void openActivity(id)
                }}
              />
            ),
        }
      : null

  return {
    name,
    destination,
    tags,
    cover,
    dates: [startDate, endDate, timeZone].filter((field) => field !== null),
    hours: [available, weekends, step, gap].filter((field) => field !== null),
    status,
    currency,
    travelMode,
    repeats: repeatsField,
  }
}

const gapWords = (minutes: number) => (minutes ? `${minutes} minutes` : "None")

/** A status with its coloured dot, wherever one is shown or picked (Travel trips 4, part 20). */
export function StatusWords({ status }: { status: TripStatus }) {
  return (
    <DotWords dot={TRIP_STATUS_DOT[status]}>{TRIP_STATUS_LABEL[status]}</DotWords>
  )
}

/** Every status to pick from, for a row, a line or a table's cell. */
export const STATUS_CHOICES = TRIP_STATUSES.map((status) => ({ value: status as string, label: <StatusWords status={status} /> }))

function TextField({ label, ...props }: { label: string } & React.ComponentProps<typeof SavingInput>) {
  return (
    <>
      <Label htmlFor={props.id} className="sr-only">
        {label}
      </Label>
      <SavingInput {...props} autoFocus />
    </>
  )
}

/** The cover's tiles, with Add a photo handed over as the footer. */
function CoverField({ frame }: { frame: Frame }) {
  const { tiles, add } = useTripCover()
  return frame(tiles, add)
}

/** A month in the middle of a dropdown wider than it is. */
function Month({ children }: { children: React.ReactNode }) {
  return <div className="grid [&>[data-slot=calendar]]:mx-auto">{children}</div>
}

/** The last day. An earlier one asks first when the days it takes off hold activities, in the month's place. */
function EndDate({
  startDate,
  onLeave,
  frame,
}: {
  startDate: string
  onLeave: () => void
  frame: Frame
}) {
  const { trip } = useTrip().page
  const last = lastDate(startDate, trip.days)
  const end = useTripEnd()
  const [asking, setAsking] = React.useState<string | null>(null)
  if (asking) {
    return (
      <div className="flex min-h-0 w-[20.4rem] max-w-full flex-1 flex-col">
        <RemoveDaysView {...end.question(asking)} onLeave={() => setAsking(null)} onDone={onLeave} />
      </div>
    )
  }
  return frame(
    <Month>
      <DayChoices
        value={last}
        from={startDate}
        to={lastDate(startDate, MAX_TRIP_DAYS)!}
        onPick={(next) => {
          if (!next || next === last) return onLeave()
          if (end.lost(next)) return setAsking(next)
          onLeave()
          void end.save(next, "ideas")
        }}
      />
    </Month>
  )
}

/** Moving the trip's last day: what goes with the days it takes off, the question about it, and the save. */
function useTripEnd() {
  const { page, refreshTrip } = useTrip()
  const { trip } = page
  const [run] = useTripAction(getTravelErrorMessage)
  const daysTo = (endDate: string) => daysBetween(trip.startDate!, endDate) + 1
  const save = (endDate: string, cards: LostCards) =>
    run(async () => {
      await saveTripEnd(trip.id, endDate, cards)
      await refreshTrip()
    })
  /** How many activities are on the days that go. */
  const lost = (endDate: string) => page.activities.filter((activity) => activity.day !== null && activity.day > daysTo(endDate)).length
  return {
    save,
    lost,
    question: (endDate: string) => {
      const [from, count] = [daysTo(endDate) + 1, lost(endDate)]
      return {
        title: `End the trip on ${formatLongDate(endDate)}?`,
        count,
        description: daysThatGo(from, trip.days, count),
        onRemove: (cards: LostCards) => save(endDate, cards),
      }
    },
  }
}
