import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import {
  CalendarDaysIcon,
  ChevronRightIcon,
  CircleDotIcon,
  FolderOpenIcon,
  HourglassIcon,
  LockIcon,
  LockOpenIcon,
  MapPinIcon,
  PinIcon,
  PlaneTakeoffIcon,
  StarIcon,
  TagIcon,
  Trash2Icon,
} from "lucide-react"

import { RecordCollapseAll, RecordCollapseAllButton } from "@/components/shared/collapse-all"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { RecordStatusDot, RecordStatusProvider } from "@/components/shared/record-status"
import { RecordTabs } from "@/components/shared/record-tabs"
import { SidePanelCollapseButton } from "@/components/shared/three-panels"
import { RepeatMark } from "@/components/travel/activity-card"
import { RatingValue, STAR_ON } from "@/components/travel/stars"
import { FewRows } from "@/components/travel/few-rows"
import { holdMark } from "@/components/shared/hold-rows"
import { BinGoesLine } from "@/components/travel/local-day"
import { CoverImage } from "@/components/travel/cover-image"
import { RateTrip } from "@/components/travel/rate-trip"
import { NoteRowsMenu } from "@/components/travel/note-menu"
import { NameInPlace } from "@/components/travel/saving-fields"
import { useSaveTrip } from "@/components/travel/trip-budget-card"
import { TripProvider, typeOf, useTrip, type TripContextValue } from "@/components/travel/trip-context"
import { FieldLine, StatusWords, useTripFields } from "@/components/travel/trip-fields"
import { TripItinerary } from "@/components/travel/trip-itinerary"
import { useLockBlocks } from "@/components/travel/trip-menu"
import { TripPlaceRows, useTripPlaceLines } from "@/components/travel/trip-places-card"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useTravelOffline } from "@/components/travel/use-travel-offline"
import { useTypesRound } from "@/components/travel/use-types-round"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { loadYourPlaces } from "@/lib/api/travel/saved-places"
import { loadTrip, type TripListRow, type TripPage } from "@/lib/api/travel/trips"
import { useLoad } from "@/lib/hooks/use-load"
import { boardColumns, columnKey } from "@/lib/travel/board"
import { readDayInfo } from "@/lib/travel/trip-days"
import { countdown, formatTripDates, todaysDay } from "@/lib/travel/dates"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { noteFirstLine } from "@/lib/travel/notes"
import { eachRepeat, openSearch, repeatsOf } from "@/lib/travel/repeat-cards"
import { repeatLine } from "@/lib/travel/repeat-words"
import { seriesOf } from "@/lib/travel/repeats"
import { TRIP_NAME_MAX, TRIP_STATUS_DOT, TRIP_STATUS_LABEL } from "@/lib/travel/rules"
import type { ActivityType } from "@/lib/travel/activity-types"
import { smallPhoto } from "@/lib/travel/trip-photos"
import type { TripSearch } from "@/lib/travel/trip-search"
import { PANEL_FOOTER_PADDING, PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { cn } from "@/lib/utils"

const NO_WEATHER: TripContextValue["weather"] = { forecast: [], typical: [], holidays: [] }

const NO_TYPES: TripContextValue["typesById"] = new Map()

/**
 * The trip picked on the Trips dashboard, in the right panel (Tyler's picture
 * of 12 Nov 2026, "redesign the right trip panel", then the 3 panel design,
 * Travel trips 4, part 4).
 *
 * - **Header:** a soft sky with the trip's cover as a small rounded picture,
 *   its name, which is written in place, the dot that says its status, and its
 *   destination, then the two buttons every record has. It is Travel's own, for
 *   the sky and the picture, so it brings what `RecordFrame` would.
 * - **Cards:** Details holds everything Trip settings does, a line each, which
 *   changes there, under three tabs: General, Dates and Hours. Then Itinerary,
 *   a week at a time (`trip-itinerary.tsx`), and On this trip, whose tabs are
 *   Places, Photos and Notes. An activity, Open day plan, a photo or a note
 *   opens the trip there.
 * - **Foot:** the shell's: Open trip, and a ⋮ with everything else.
 *
 * A trip in the Bin doesn't open until it is put back, so it shows its Details
 * alone, and its foot holds Put back and Delete for good.
 */
export function TripRecord({
  trip,
  actions,
  readFor = "",
}: {
  trip: TripListRow
  /** What the table can do with it, its right-click menu's own. */
  actions: RecordAction[]
  /** Every tag in use. The trip is read again when they change, or its Tags would offer one just renamed. */
  readFor?: string
}) {
  const router = useRouter()
  const navigate = useNavigate()
  const readOnly = useTravelOffline()
  const binned = trip.deletedAt !== null
  // Its cards draw the types the left ⋮ changes.
  const typesRound = useTypesRound()
  // A trip opened before starts from its last read and reads again behind it (Travel polish 7, part 19). One in
  // the Bin starts from nothing, or its cards would show there for a moment.
  const read = useLoad(() => (binned ? Promise.resolve(null) : loadTrip(trip.id)), getTravelErrorMessage, {
    keys: [trip.id, binned, readFor, typesRound],
    remember: binned ? undefined : `trip-record:${trip.id}`,
  })
  // Beside it, for the Places card. The trip shows whether or not they can be read.
  const yours = useLoad(() => (binned ? Promise.resolve(null) : loadYourPlaces(trip.id)), getTravelErrorMessage, {
    keys: [trip.id, binned],
    remember: binned ? undefined : `trip-record-places:${trip.id}`,
  })
  const page = binned ? null : read.data
  const { retry, setData } = read

  const refresh = React.useCallback(async () => {
    setData(await loadTrip(trip.id))
    // The table beside it shows the name, dates, status and tags too.
    await router.invalidate()
  }, [router, setData, trip.id])

  const openAt = React.useCallback(
    (search: Pick<TripSearch, "open" | "on" | "note" | "day" | "view" | "list">) =>
      void navigate({ to: "/trips/$tripId", params: { tripId: trip.id }, search }),
    [navigate, trip.id]
  )

  const context = React.useMemo<TripContextValue | null>(() => {
    if (!page) return null
    return {
      page,
      yours: yours.data,
      typesById: new Map(page.types.map((type) => [type.id, type])),
      refresh,
      openActivity: (activityId) => openAt(openSearch(activityId)),
      openActivityId: undefined,
      onDashboard: true,
      readOnly,
      weather: NO_WEATHER,
      openTripNote: (noteId) => openAt(noteId ? { note: noteId } : {}),
      noteRequest: null,
    }
  }, [openAt, page, readOnly, refresh, yours.data])

  const contents = React.useMemo(() => (page ? tripContents(page) : null), [page])
  const today = page ? todaysDay(page.trip) : null
  const typesById = context?.typesById ?? NO_TYPES
  const cover = page?.trip.coverUrl ?? trip.coverUrl
  const name = page?.trip.name ?? trip.name

  const status = page?.trip.status ?? trip.status
  const destination = page ? page.trip.destination : trip.destination
  const foot = readOnly ? actions.filter((action) => action.tick === "open") : actions

  const panel = (
    <RecordCollapseAll>
      <RecordStatusProvider>
        <div className="relative isolate flex h-full min-h-0 flex-col overflow-hidden bg-card">
          {/* The picture's soft sky behind the header, with no line under it,
              fading out behind the first card (Tyler, 12 Nov 2026: "remove the
              border here and make that part transparent so we can see the sky
              background blended in"). */}
          <div
            aria-hidden
            className="absolute inset-x-0 top-0 -z-10 h-56 bg-gradient-to-b from-sky-100 via-sky-50/70 to-card dark:from-sky-950/50 dark:via-sky-950/20"
          />
          <div className="@container">
          <div className="flex shrink-0 items-center gap-3 py-4 pr-3 pl-4 @max-[12.5rem]:gap-2">
            <CoverImage
              url={cover}
              small
              className="size-11 shrink-0 rounded-lg object-cover @max-[12.5rem]:size-8"
              fallback={
                <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-card/70 text-muted-foreground @max-[12.5rem]:size-8">
                  <PlaneTakeoffIcon className="size-5" aria-hidden />
                </span>
              }
            />
            <span className="grid min-w-0 flex-1 leading-tight">
              <span className="flex min-w-0 items-center gap-1">
                {context && !readOnly ? (
                  <TripName />
                ) : (
                  <h2 className="font-heading truncate text-[0.825rem] font-semibold">{name}</h2>
                )}
                <RecordStatusDot status={{ label: TRIP_STATUS_LABEL[status], dot: TRIP_STATUS_DOT[status] }} />
              </span>
              {destination ? <span className="truncate text-xs text-muted-foreground">{destination}</span> : null}
            </span>
            <span className="flex shrink-0 items-center">
              {/* First to go where the name needs the room, as on every record. */}
              <span className="contents @max-[12.5rem]:hidden">
                <RecordCollapseAllButton />
              </span>
              <SidePanelCollapseButton side="right" label="Hide the trip" />
            </span>
          </div>
          </div>

          <ScrollArea className="min-h-0 flex-1">
            <div data-side-panel-body="" className={cn("grid grid-cols-[minmax(0,1fr)] content-start", PANEL_GUTTER)}>
              {context && !readOnly ? <TripLines rating={trip.rating} /> : <TripFacts trip={trip} />}
              {read.error && !binned ? <ErrorRow message={read.error} onRetry={retry} className="p-4" /> : null}
              {contents ? (
                <>
                  <PanelCard
                    className="@container/card"
                    icon={<CalendarDaysIcon />}
                    storageId="trip-record-itinerary"
                    title="Itinerary"
                    badge={
                      // Left off where it would cut the title short.
                      <span className="hidden text-sm text-muted-foreground @[11.5rem]/card:inline">
                        {contents.days.length} {contents.days.length === 1 ? "day" : "days"}
                      </span>
                    }
                  >
                    <RepeatRows />
                    {/* Drawn afresh when today's day changes, so the last read's dates never leave another day picked. */}
                    <TripItinerary key={today} days={contents.days} startDate={contents.startDate} today={today} onOpen={openAt} />
                  </PanelCard>
                  {/* His places come a moment after the trip, and a number that is about to change is no answer. */}
                  <OnTheTrip contents={contents} typesById={typesById} places={Boolean(yours.data || yours.error)} onOpen={openAt} />
                </>
              ) : binned || read.error ? null : (
                <LoadingRow label="Loading the trip…" />
              )}
            </div>
          </ScrollArea>
          {foot.length ? (
            <div className={cn("shrink-0 border-t bg-muted/50", PANEL_FOOTER_PADDING)}>
              {context && !readOnly ? <TripFooter actions={foot} /> : <Footer actions={foot} />}
            </div>
          ) : null}
        </div>
      </RecordStatusProvider>
    </RecordCollapseAll>
  )
  return context ? <TripProvider value={context}>{panel}</TripProvider> : panel
}

/** The foot's buttons. Put back and Delete for good are both out for a trip in the Bin; otherwise Open trip is. */
const Footer = ({ actions }: { actions: RecordAction[] }) => (
  <RecordFooter kind="travel-trip" defaults={["open", "restore", "purge"]} label="More for this trip" actions={actions} />
)

/** The same with what needs the whole trip read: Rate the trip and Lock blocks, over Delete. */
function TripFooter({ actions }: { actions: RecordAction[] }) {
  const lock = useLockBlocks()
  return (
    <Footer
      actions={[
        ...actions.filter((action) => !action.destructive),
        { tick: "rate", label: "Rate the trip", short: "Rate", icon: StarIcon, width: "20.4rem", view: (dropdown) => <RateTrip {...dropdown} /> },
        {
          tick: "lock",
          label: lock.locked ? "Unlock blocks" : "Lock blocks",
          short: lock.locked ? "Unlock" : "Lock",
          icon: lock.locked ? LockOpenIcon : LockIcon,
          busy: lock.busy,
          act: () => lock.set(!lock.locked),
        },
        ...actions.filter((action) => action.destructive),
      ]}
    />
  )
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

/**
 * Everything about the trip that can be changed, a line each, in one Details block whose tabs are the groups Trip
 * settings folds them in (Tyler, 1 Jan 2027: "Combine relevant blocks into one big block with horizontal tabs").
 */
function TripLines({ rating }: { rating: number | null }) {
  const { trip } = useTrip().page
  const fields = useTripFields()
  const repeats = fields.repeats()
  return (
    <RecordDetails
      storageId="trip-record-details"
      tabs={[
        {
          key: "general",
          name: "General",
          lines: (
            <PropertyRows>
              {[fields.status, fields.destination, fields.tags, fields.currency, fields.travelMode, ...(repeats ? [repeats] : [])].map((field) => (
                <FieldLine key={field.id} field={field} />
              ))}
              <RatingLine rating={rating} />
              <FieldLine field={fields.cover} />
            </PropertyRows>
          ),
        },
        {
          key: "dates",
          name: "Dates",
          lines: (
            <PropertyRows>
              {fields.dates.map((field) => (
                <FieldLine key={field.id} field={field} />
              ))}
              {trip.startDate ? <PropertyFact icon={<HourglassIcon />} label="Countdown" value={countdown(trip) ?? "None"} /> : null}
            </PropertyRows>
          ),
        },
        {
          key: "hours",
          name: "Hours",
          lines: (
            <PropertyRows>
              {fields.hours.map((field) => (
                <FieldLine key={field.id} field={field} />
              ))}
            </PropertyRows>
          ),
        },
      ]}
    />
  )
}

/** The same trip where it only reads: in the Bin, with no signal, and until the whole trip is read. */
function TripFacts({ trip }: { trip: TripListRow }) {
  const dates = formatTripDates(trip.startDate, trip.days)
  return (
    <RecordDetails storageId="trip-record-details">
      <PropertyRows>
        <PropertyFact icon={<CircleDotIcon />} label="Status" value={<StatusWords status={trip.status} />} />
        <PropertyFact icon={<MapPinIcon />} label="Destination" value={trip.destination || "None"} tone={trip.destination ? "plain" : "empty"} />
        <PropertyFact icon={<TagIcon />} label="Tags" value={trip.tags.join(", ") || "None"} tone={trip.tags.length ? "plain" : "empty"} />
        <PropertyFact icon={<CalendarDaysIcon />} label="Dates" value={dates ?? "None"} tone={dates ? "plain" : "empty"} />
        {trip.deletedAt ? (
          <PropertyFact icon={<Trash2Icon />} label="Bin" value={<BinGoesLine deletedAt={trip.deletedAt} />} />
        ) : trip.startDate ? (
          <PropertyFact icon={<HourglassIcon />} label="Countdown" value={countdown(trip) ?? "None"} />
        ) : null}
        <RatingLine rating={trip.rating} />
      </PropertyRows>
    </RecordDetails>
  )
}

/** The average of the stars on its activities, so there is nothing here to change. */
const RatingLine = ({ rating }: { rating: number | null }) => (
  <PropertyFact icon={<StarIcon />} label="Rating" value={<RatingValue rating={rating} />} tone={rating === null ? "empty" : "plain"} />
)

type Contents = ReturnType<typeof tripContents>

/** The trip's days with their cards, its photos (each picture once) and its notes, pinned first. */
function tripContents(page: TripPage) {
  const columns = boardColumns(page.trip.days, page.activities)
  const info = readDayInfo(page.trip)
  const days = Array.from({ length: page.trip.days }, (_, index) => ({
    day: index + 1,
    // The day's own description, written in its heading on the board.
    note: info[index]?.note.trim() ?? "",
    cards: columns.get(columnKey(index + 1)) ?? [],
  }))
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
  return { days, startDate: page.trip.startDate, photos: [...photos.values()], notes: page.notes }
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
            <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  )
}

/**
 * What the trip holds, as one block with a tab each: its places by type, its photos and its notes (Tyler,
 * 1 Jan 2027: "Consolidate them into as one blocks with 3 tabs that make sense"). Photos and Notes say how many
 * after their names, as their own cards did. Places is left out until his places are read, and on a trip with none.
 */
function OnTheTrip({
  contents,
  typesById,
  places,
  onOpen,
}: {
  contents: Contents
  typesById: ReadonlyMap<string, ActivityType>
  places: boolean
  onOpen: (search: Pick<TripSearch, "open" | "note" | "list">) => void
}) {
  const lines = useTripPlaceLines()
  return (
    <RecordTabs
      icon={<FolderOpenIcon />}
      storageId="trip-record-on-the-trip"
      title="On this trip"
      tabs={[
        places && lines.length ? { key: "places", name: "Places", lines: <TripPlaceRows lines={lines} row={ROW} onOpen={(list) => onOpen({ list })} /> } : null,
        { key: "photos", name: "Photos", count: contents.photos.length, lines: <Photos photos={contents.photos} typesById={typesById} onOpen={onOpen} /> },
        { key: "notes", name: "Notes", count: contents.notes.length, lines: <Notes notes={contents.notes} onOpen={onOpen} /> },
      ]}
    />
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
    <FewRows rows={photos} few={6}>
      {(shown) => (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-1.5 [&>*]:min-w-0">
          {shown.map((photo) => (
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
      )}
    </FewRows>
  )
}

/** The trip's notes, pinned first as the trip keeps them; one opens in the trip's left panel, and a right-click has its menu. */
function Notes({ notes, onOpen }: { notes: TripPage["notes"]; onOpen: (search: { note?: string }) => void }) {
  if (notes.length === 0) return <p className="text-sm text-muted-foreground">No notes on this trip yet.</p>
  return (
    <NoteRowsMenu>
      <FewRows rows={notes} few={5}>
        {(shown) => (
          <ul className="-mx-4 grid grid-cols-[minmax(0,1fr)]">
            {shown.map((note) => (
              <li key={note.id}>
                <button type="button" className={ROW} onClick={() => onOpen({ note: note.id })}>
                  {note.pinned ? <PinIcon className={cn("size-4 shrink-0", STAR_ON)} aria-label="Pinned" /> : null}
                  <span {...holdMark(note.id)} className="min-w-0 flex-1 truncate">
                    {noteFirstLine(note.body)}
                  </span>
                  <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </FewRows>
    </NoteRowsMenu>
  )
}
