import * as React from "react"
import { Link, useNavigate, useRouter } from "@tanstack/react-router"
import { ArrowUpRightIcon, CalendarDaysIcon, ChevronRightIcon, ImagesIcon, InfoIcon, NotebookPenIcon, PinIcon, PlaneTakeoffIcon } from "lucide-react"

import type { RowMenuItem } from "@/components/crm/crm-row"
import { FoldingMenu, MenuAction, MenuLine } from "@/components/shared/folding-menu"
import { PanelCard } from "@/components/shared/panel-card"
import { SidePanelCollapseButton } from "@/components/shared/three-panels"
import { RepeatMark } from "@/components/travel/activity-card"
import { RatingValue, STAR_ON } from "@/components/travel/stars"
import { BinGoesLine } from "@/components/travel/local-day"
import { CoverImage } from "@/components/travel/cover-image"
import { NameInPlace } from "@/components/travel/saving-fields"
import { useSaveTrip } from "@/components/travel/trip-budget-card"
import { TripProvider, typeOf, useTrip, type TripContextValue } from "@/components/travel/trip-context"
import { TripMenu } from "@/components/travel/trip-menu"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useTravelOffline } from "@/components/travel/use-travel-offline"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { loadTrip, type TripListRow, type TripPage } from "@/lib/api/travel/trips"
import { useLoad } from "@/lib/hooks/use-load"
import { boardColumns, columnKey, formatTime } from "@/lib/travel/board"
import { readDayInfo } from "@/lib/travel/trip-days"
import { countdown, dateOfDay, formatDayDate, formatTripDates, todaysDay } from "@/lib/travel/dates"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { noteFirstLine } from "@/lib/travel/notes"
import { eachRepeat, openSearch, repeatsOf } from "@/lib/travel/repeat-cards"
import { repeatLine } from "@/lib/travel/repeat-words"
import { seriesOf } from "@/lib/travel/repeats"
import { DAY_PART_LABEL, TRIP_NAME_MAX, TRIP_STATUS_DOT, TRIP_STATUS_LABEL } from "@/lib/travel/rules"
import type { ActivityType } from "@/lib/travel/activity-types"
import { smallPhoto } from "@/lib/travel/trip-photos"
import type { TripSearch } from "@/lib/travel/trip-search"
import { PANEL_FOOTER_PADDING, PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { cn } from "@/lib/utils"

const NO_WEATHER: TripContextValue["weather"] = { forecast: [], typical: [], holidays: [] }

const NO_TYPES: TripContextValue["typesById"] = new Map()

/**
 * The trip picked on the Trips dashboard, in the right panel, drawn from
 * Tyler's picture of 12 Nov 2026 ("redesign the right trip panel").
 *
 * - **Header:** a soft sky band with the trip's cover as a small rounded
 *   picture, its name, which is written in place, and destination, then its
 *   ⋮ and the collapse button.
 *   The ⋮ is the trip page's Trip settings, so the trip changes here without
 *   opening it, with Copy and Archive added above Rate the trip.
 * - **Cards:** the standard side panel card, one under the next, each folding
 *   from its heading (Tyler, 19 Dec 2026: "the blocks for the right panel trip
 *   should use the standard block ui"). Details holds the dates, status, tags
 *   and rating; Itinerary each day with how many activities; then Photos and
 *   Notes. They took the place of a row of tabs. A day folds open its
 *   activities in place; an activity, Open day plan, a photo or a note opens
 *   the trip there.
 * - **Foot:** Open trip, a button across the panel that goes to the trip.
 *
 * A trip in the Bin doesn't open until it is put back, so it shows its Details
 * with no foot, and its ⋮ holds Put back and Delete for good.
 */
export function TripRecord({
  trip,
  actions,
  busy,
  readFor = "",
}: {
  trip: TripListRow
  /** The table's own: Open trip, Copy, Archive and Delete, or Put back and Delete for good. */
  actions: RowMenuItem[]
  busy: boolean
  /** Every tag in use. The trip is read again when they change, or its Trip settings would offer a tag just renamed. */
  readFor?: string
}) {
  const router = useRouter()
  const navigate = useNavigate()
  const readOnly = useTravelOffline()
  const binned = trip.deletedAt !== null
  // A trip opened before starts from its last read and reads again behind it (Travel polish 7, part 19). One in
  // the Bin starts from nothing, or its cards would show there for a moment.
  const read = useLoad(() => (binned ? Promise.resolve(null) : loadTrip(trip.id)), getTravelErrorMessage, {
    keys: [trip.id, binned, readFor],
    remember: binned ? undefined : `trip-record:${trip.id}`,
  })
  const page = binned ? null : read.data
  const { retry, setData } = read

  const refresh = React.useCallback(async () => {
    setData(await loadTrip(trip.id))
    // The table beside it shows the name, dates, status and tags too.
    await router.invalidate()
  }, [router, setData, trip.id])

  const openAt = React.useCallback(
    (search: Pick<TripSearch, "open" | "on" | "note" | "day" | "view">) =>
      void navigate({ to: "/trips/$tripId", params: { tripId: trip.id }, search }),
    [navigate, trip.id]
  )

  const context = React.useMemo<TripContextValue | null>(() => {
    if (!page) return null
    return {
      page,
      typesById: new Map(page.types.map((type) => [type.id, type])),
      refresh,
      openActivity: (activityId) => openAt(openSearch(activityId)),
      openActivityId: undefined,
      readOnly,
      weather: NO_WEATHER,
      openTripNote: (noteId) => openAt(noteId ? { note: noteId } : {}),
      noteRequest: null,
    }
  }, [openAt, page, readOnly, refresh])

  const contents = React.useMemo(() => (page ? tripContents(page) : null), [page])
  const today = page ? todaysDay(page.trip) : null
  const typesById = context?.typesById ?? NO_TYPES
  const cover = page?.trip.coverUrl ?? trip.coverUrl
  const name = page?.trip.name ?? trip.name
  const [binMenuOpen, setBinMenuOpen] = React.useState(false)
  const runFromBinMenu = (action: RowMenuItem) => () => {
    setBinMenuOpen(false)
    action.onSelect()
  }

  const menu = readOnly ? null : binned ? (
    <FoldingMenu label={`More for ${name}`} fit busy={busy} open={binMenuOpen} onOpenChange={setBinMenuOpen}>
      {actions
        .filter((action) => !action.destructive)
        .map((action) => (
          <MenuAction key={action.label} icon={action.icon} onClick={runFromBinMenu(action)}>
            {action.label}
          </MenuAction>
        ))}
      <MenuLine />
      {actions
        .filter((action) => action.destructive)
        .map((action) => (
          <MenuAction key={action.label} icon={action.icon} destructive onClick={runFromBinMenu(action)}>
            {action.label}
          </MenuAction>
        ))}
    </FoldingMenu>
  ) : context ? (
    // Delete is Trip settings' own Delete trip, and Open trip is the foot's
    // button, so both of the table's are left out here.
    <TripMenu actions={actions.filter((action) => !action.destructive && action.label !== "Open trip")} />
  ) : null

  const panel = (
    <div className="relative isolate flex h-full min-h-0 flex-col overflow-hidden bg-card">
      {/* The picture's soft sky behind the header, with no line under it,
          fading out behind the first card (Tyler, 12 Nov 2026: "remove the
          border here and make that part transparent so we can see the sky
          background blended in"). */}
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 -z-10 h-56 bg-gradient-to-b from-sky-100 via-sky-50/70 to-card dark:from-sky-950/50 dark:via-sky-950/20"
      />
      <div className="flex shrink-0 items-center gap-3 py-4 pr-3 pl-4">
        <CoverImage
          url={cover}
          className="size-11 shrink-0 rounded-lg object-cover"
          fallback={
            <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-card/70 text-muted-foreground">
              <PlaneTakeoffIcon className="size-5" aria-hidden />
            </span>
          }
        />
        <span className="grid min-w-0 flex-1 leading-tight">
          {context && !readOnly ? (
            <TripName />
          ) : (
            <h2 className="font-heading truncate text-[0.825rem] font-semibold">{name}</h2>
          )}
          {trip.destination ? <span className="truncate text-xs text-muted-foreground">{trip.destination}</span> : null}
        </span>
        <span className="flex shrink-0 items-center">
          {menu}
          <SidePanelCollapseButton side="right" label="Hide the trip" />
        </span>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div data-side-panel-body="" className={cn("grid grid-cols-[minmax(0,1fr)] content-start", PANEL_GUTTER)}>
          <PanelCard icon={<InfoIcon />} storageId="trip-record-details" title="Details">
            <TripDetails trip={trip} />
          </PanelCard>
          {read.error && !binned ? <ErrorRow message={read.error} onRetry={retry} className="p-4" /> : null}
          {contents ? (
            <>
              <PanelCard icon={<CalendarDaysIcon />} storageId="trip-record-itinerary" title="Itinerary" meta={contents.days.length}>
                {/* Drawn afresh when today's day changes, so the last read's dates never leave another day unfolded. */}
                <RepeatRows />
                <Itinerary key={today} days={contents.days} today={today} cardPhoto={contents.cardPhoto} typesById={typesById} onOpen={openAt} />
              </PanelCard>
              <PanelCard icon={<ImagesIcon />} storageId="trip-record-photos" title="Photos" meta={contents.photos.length}>
                <Photos photos={contents.photos} typesById={typesById} onOpen={openAt} />
              </PanelCard>
              <PanelCard icon={<NotebookPenIcon />} storageId="trip-record-notes" title="Notes" meta={contents.notes.length}>
                <Notes notes={contents.notes} onOpen={openAt} />
              </PanelCard>
            </>
          ) : binned || read.error ? null : (
            <LoadingRow label="Loading the trip…" />
          )}
        </div>
      </ScrollArea>
      {binned ? null : (
        // Open trip, at the foot (Tyler, 12 Nov 2026: "add a footer button link to the trip").
        <div className={cn("shrink-0 border-t", PANEL_FOOTER_PADDING)}>
          <Button asChild className="w-full">
            <Link to="/trips/$tripId" params={{ tripId: trip.id }}>
              <ArrowUpRightIcon className="size-4" />
              Open trip
            </Link>
          </Button>
        </div>
      )}
    </div>
  )
  return context ? <TripProvider value={context}>{panel}</TripProvider> : panel
}

/** The trip's name, written in place in the header as it is on the trip's own page (Travel polish 7, part 21). */
function TripName() {
  const { page } = useTrip()
  const save = useSaveTrip()
  return (
    // Its words line up with the destination under them, and it keeps the header's height.
    <h2 className="font-heading -ml-1.5 flex min-w-0 text-[0.825rem] font-semibold [&>input]:h-6">
      <NameInPlace value={page.trip.name} maxLength={TRIP_NAME_MAX} readOnly={false} onSave={(name) => save({ name })} />
    </h2>
  )
}

/** One line of Details, as every record's card draws one: the name grey on the left, what it holds on the right. */
function DetailRow({ label, value, under }: { label: string; value: React.ReactNode; under?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-4 gap-y-0.5">
      <dt className="min-w-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="ml-auto grid max-w-full min-w-0 justify-items-end text-right text-sm font-medium">
        <span className="max-w-full">{value}</span>
        {under ? <span className="text-xs font-normal text-muted-foreground">{under}</span> : null}
      </dd>
    </div>
  )
}

/** The trip's dates with the countdown, its status, tags and rating. In the Bin, when it goes and how to bring it back. */
function TripDetails({ trip }: { trip: TripListRow }) {
  const under = trip.deletedAt ? <BinGoesLine deletedAt={trip.deletedAt} /> : trip.startDate ? countdown(trip) : null
  return (
    <>
      {trip.deletedAt ? (
        <p className="text-sm text-muted-foreground">In the Bin. Put it back from the ⋮ to open it again.</p>
      ) : null}
      <dl className="grid gap-2">
        <DetailRow label="Dates" value={formatTripDates(trip.startDate, trip.days) ?? "No dates yet"} under={under} />
        <DetailRow
          label="Status"
          value={
            <span className="flex items-center gap-2">
              <span aria-hidden className={cn("size-2 shrink-0 rounded-full", TRIP_STATUS_DOT[trip.status])} />
              {TRIP_STATUS_LABEL[trip.status]}
            </span>
          }
        />
        <DetailRow label="Tags" value={trip.tags.length ? trip.tags.join(", ") : "None"} />
        <DetailRow label="Rating" value={<RatingValue rating={trip.rating} />} />
      </dl>
    </>
  )
}

type Contents = ReturnType<typeof tripContents>

/** The trip's days with their cards, its photos (each picture once) and its notes, pinned first. */
function tripContents(page: TripPage) {
  const columns = boardColumns(page.trip.days, page.activities)
  const info = readDayInfo(page.trip)
  const days = Array.from({ length: page.trip.days }, (_, index) => {
    const date = dateOfDay(page.trip.startDate, index + 1)
    return {
      day: index + 1,
      date: date ? formatDayDate(date) : null,
      // The day's own description, written in its heading on the board.
      note: info[index]?.note.trim() ?? "",
      cards: columns.get(columnKey(index + 1)) ?? [],
    }
  })
  const byActivity = new Map<string, string[]>()
  for (const photo of page.photos) byActivity.set(photo.activityId, [...(byActivity.get(photo.activityId) ?? []), photo.url])
  const photos = new Map<string, { url: string; activityId: string; title: string; typeId: string | null }>()
  for (const activity of page.activities) {
    for (const url of [activity.photoUrl, ...(byActivity.get(activity.id) ?? [])]) {
      if (url && !photos.has(url)) photos.set(url, { url, activityId: activity.id, title: activity.title, typeId: activity.typeId })
    }
  }
  for (const { repeat } of eachRepeat(page)) {
    for (const url of [repeat.photoUrl, ...repeat.photos.map((photo) => photo.url)]) {
      if (url && !photos.has(url)) photos.set(url, { url, activityId: repeat.id, title: repeat.title, typeId: repeat.typeId })
    }
  }
  // Each card's own picture, or its first other photo, for its row in the Itinerary.
  const cardPhoto = new Map<string, string>()
  for (const activity of page.activities) {
    const url = activity.photoUrl ?? byActivity.get(activity.id)?.[0]
    if (url) cardPhoto.set(activity.id, url)
  }
  return { days, photos: [...photos.values()], notes: page.notes, cardPhoto }
}

/** A row across its card, over the card's own 16px at the sides. */
const ROW = "flex w-full min-w-0 items-center gap-3 px-4 py-2 text-left text-sm hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"

/** The trip's repeats over its days, each once with its days and time (Travel features 9, part 33). */
function RepeatRows() {
  const { page, typesById, openActivity } = useTrip()
  const repeats = eachRepeat(page)
  if (!repeats.length) return null
  return (
    <ul className="-mx-4 grid grid-cols-[minmax(0,1fr)]" aria-label="Repeats">
      {repeats.map((card) => (
        <li key={card.id}>
          <button type="button" className={ROW} onClick={() => openActivity(card.id)}>
            <span className="grid size-8 shrink-0 place-content-center rounded-md bg-muted">
              <ActivityTypeIcon type={typeOf(card, typesById)} />
            </span>
            <span className="grid min-w-0 flex-1">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate">{card.title}</span>
                <RepeatMark card={card} />
              </span>
              <span className="truncate text-xs text-muted-foreground">{repeatLine(seriesOf(repeatsOf(page), card.repeat))}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

/**
 * Each day: a tile with its number, its date, how many activities and an
 * arrow. Pressing a day folds open its activities in place, never leaving for
 * the trip page (Tyler, 12 Nov 2026: "dont link the days to the trip page.
 * Just open a toggle to show the title of the activities, its icon and time
 * of day"), drawn from his picture ("style it like this"): the open day is a
 * grey band to the card's edges with its tile in blue, each activity has its photo (its own
 * picture, else its first other photo, else its type's icon), its name and its time, and "Open day plan" at the
 * band's foot. An activity opens on the trip page ("clicking on the activity
 * links to the activity page"), as does Open day plan, on the day's first
 * card. The time is a timed card's start, or the part of the day it is set to.
 */
function Itinerary({
  days,
  today,
  cardPhoto,
  typesById,
  onOpen,
}: {
  days: Contents["days"]
  /** Today's day of a trip that is on now, marked and starting unfolded (Travel polish 6, part 6). */
  today: number | null
  cardPhoto: Contents["cardPhoto"]
  typesById: ReadonlyMap<string, ActivityType>
  onOpen: (search: Pick<TripSearch, "open" | "day" | "view">) => void
}) {
  const [open, setOpen] = React.useState<ReadonlySet<number>>(() => new Set(today === null ? [] : [today]))
  const toggle = (day: number) =>
    setOpen((was) => {
      const next = new Set(was)
      if (next.has(day)) next.delete(day)
      else next.add(day)
      return next
    })
  return (
    <ul className="-mx-4 grid grid-cols-[minmax(0,1fr)]">
      {days.map(({ day, date, note, cards }) => {
        const shown = open.has(day)
        return (
          // Open, the day is a grey band running to the card's edges, with no
          // margin or rounded corners round it (Tyler, 12 Nov 2026: "dont make
          // the toggle open into a card with outer paddings like that").
          <li key={day} className={cn(shown && "bg-muted/60 pb-1")}>
            <button
              type="button"
              className={cn(ROW, shown && "hover:bg-transparent focus-visible:bg-transparent")}
              aria-expanded={shown}
              onClick={() => toggle(day)}
            >
              {/* 32px, 20 out of 100 smaller than the first 40px, its words with it
                  (Tyler, 12 Nov 2026: "reduce the calender icon by 20%"); blue while open. */}
              <span
                className={cn(
                  "grid size-8 shrink-0 place-content-center rounded-md text-center leading-none",
                  shown ? "bg-sky-100 dark:bg-sky-950/60" : "bg-muted"
                )}
              >
                <span
                  className={cn(
                    "text-[0.5rem] font-medium tracking-wide uppercase",
                    shown ? "text-sky-700/70 dark:text-sky-300/70" : "text-muted-foreground"
                  )}
                >
                  Day
                </span>
                <span className="text-xs font-semibold">{day}</span>
              </span>
              {/* The day's description under its date (Tyler, 12 Nov 2026: "add trip discription here"),
                  and how many activities beside the date as a chip ("move the activities here and style it in a chip"). */}
              <span className="grid min-w-0 flex-1">
                {/* The date always shows whole; at the panel's narrowest the chip drops under it
                    rather than squeezing the date to its first letter (Travel polish part 4). */}
                <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <span className="whitespace-nowrap">
                    {date ?? `Day ${day}`}
                    {day === today ? " · Today" : null}
                  </span>
                  {/* A filled chip, as the tabs' counts are; white on an open day's grey band. */}
                  <span
                    className={cn(
                      "shrink-0 rounded-md px-1.5 py-0.5 text-xs leading-none whitespace-nowrap text-muted-foreground",
                      shown ? "bg-card" : "bg-muted"
                    )}
                  >
                    {cards.length ? `${cards.length} ${cards.length === 1 ? "activity" : "activities"}` : "Free"}
                  </span>
                </span>
                {note ? <span className="truncate text-xs text-muted-foreground">{note}</span> : null}
              </span>
              <ChevronRightIcon
                className={cn("size-4 shrink-0 text-muted-foreground transition-transform", shown && "rotate-90")}
                aria-hidden
              />
            </button>
            {shown ? (
              <div className="grid grid-cols-[minmax(0,1fr)] px-3">
                {cards.length ? (
                  <ul className="grid grid-cols-[minmax(0,1fr)]" aria-label={`Day ${day}'s activities`}>
                    {cards.map((card) => {
                      const photo = cardPhoto.get(card.id)
                      const when = card.startTime
                        ? formatTime(card.startTime)
                        : card.dayPart
                          ? DAY_PART_LABEL[card.dayPart]
                          : null
                      return (
                        <li key={card.id}>
                          <button
                            type="button"
                            className="flex w-full min-w-0 items-center gap-3 rounded-lg px-1 py-1.5 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                            onClick={() => onOpen({ open: card.id })}
                          >
                            <CoverImage
                              url={photo ? smallPhoto(photo) : null}
                              lazy
                              className="size-7 shrink-0 rounded-md object-cover"
                              fallback={
                                <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-card">
                                  <ActivityTypeIcon type={card.typeId ? typesById.get(card.typeId) : null} />
                                </span>
                              }
                            />
                            <span className="min-w-0 flex-1 truncate">{card.title}</span>
                            {when ? <span className="shrink-0 text-xs text-muted-foreground">{when}</span> : null}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <p className="px-1 py-1.5 text-xs text-muted-foreground">Nothing planned on this day.</p>
                )}
                <button
                  type="button"
                  className="justify-self-start rounded-md px-1 py-1.5 text-xs font-medium text-sky-700 hover:underline focus-visible:underline focus-visible:outline-none dark:text-sky-300"
                  onClick={() => onOpen({ day, view: "board", open: cards[0]?.id })}
                >
                  Open day plan
                </button>
              </div>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

/** The trip's photos; one opens the trip on its card. */
function Photos({
  photos,
  typesById,
  onOpen,
}: {
  photos: Contents["photos"]
  typesById: ReadonlyMap<string, ActivityType>
  onOpen: (search: { open?: string }) => void
}) {
  if (photos.length === 0) return <p className="text-sm text-muted-foreground">No photos on this trip yet.</p>
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-1.5 [&>*]:min-w-0">
      {photos.map((photo) => (
        <button
          key={photo.url}
          type="button"
          aria-label={`Open ${photo.title}`}
          className="aspect-square overflow-hidden rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          onClick={() => onOpen({ open: photo.activityId })}
        >
          <CoverImage
            url={smallPhoto(photo.url)}
            lazy
            className="size-full object-cover"
            fallback={
              <span className="flex size-full items-center justify-center bg-muted">
                <ActivityTypeIcon type={photo.typeId ? typesById.get(photo.typeId) : null} />
              </span>
            }
          />
        </button>
      ))}
    </div>
  )
}

/** The trip's notes, pinned first as the trip keeps them; one opens in the trip's left panel. */
function Notes({ notes, onOpen }: { notes: TripPage["notes"]; onOpen: (search: { note?: string }) => void }) {
  if (notes.length === 0) return <p className="text-sm text-muted-foreground">No notes on this trip yet.</p>
  return (
    <ul className="-mx-4 grid grid-cols-[minmax(0,1fr)]">
      {notes.map((note) => (
        <li key={note.id}>
          <button type="button" className={ROW} onClick={() => onOpen({ note: note.id })}>
            {note.pinned ? <PinIcon className={cn("size-4 shrink-0", STAR_ON)} aria-label="Pinned" /> : null}
            <span className="min-w-0 flex-1 truncate">{noteFirstLine(note.body)}</span>
            <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  )
}
