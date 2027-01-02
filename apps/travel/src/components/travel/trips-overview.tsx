import * as React from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { ArrowUpRightIcon, PlaneTakeoffIcon } from "lucide-react"

import { WidgetCard } from "@/components/shared/widgets/widget-card"
import { WidgetGrid } from "@/components/shared/widgets/widget-grid"
import { WidgetMenu } from "@/components/shared/widgets/widget-menus"
import { CrmRowMenu } from "@/components/crm/crm-row"
import { useRowActions } from "@/components/shared/three-panel/row-actions"
import { CoverImage } from "@/components/travel/cover-image"
import { DateBox } from "@/components/travel/date-box"
import { DayWeatherLine, TypicalWeatherLine, useTripWeatherRead } from "@/components/travel/day-weather"
import { HoldRows } from "@/components/shared/hold-rows"
import { NewTrip } from "@/components/travel/new-trip"
import { RatingValue } from "@/components/travel/stars"
import { TodayChip } from "@/components/shared/today-chip"
import { useTripActions, useTripWork } from "@/components/travel/trip-actions"
import { useTripRows } from "@/components/travel/trip-cells"
import { TripsMap } from "@/components/travel/trips-map"
import { TripsYearView } from "@/components/travel/trips-year-view"
import { TodaysRepeatRows } from "@/components/travel/todays-repeats-widget"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useTravelOffline } from "@/components/travel/use-travel-offline"
import { useTypesRound } from "@/components/travel/use-types-round"
import { WorldMap } from "@/components/travel/world-map"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { Meter } from "@/components/ui/meter"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import {
  loadOverviewPlaces,
  loadTodaysRepeats,
  loadTripsOverviewFigures,
  type OverviewCard,
  type OverviewPlaces,
  type TodaysRepeats,
  type TripsOverview as OverviewFigures,
} from "@/lib/api/travel/trips-dashboard"
import { loadCountryMarks, markCountry } from "@/lib/api/travel/country-marks"
import type { TripListRow } from "@/lib/api/travel/trips"
import { useLoad } from "@/lib/hooks/use-load"
import { countdown, dateOfDay, formatDayDate, formatTripDates, todayIn, todaysDay } from "@/lib/travel/dates"
import { flagAndName, type CountryMark } from "@/lib/travel/countries"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { formatMoney } from "@/lib/travel/rules"
import { showErrorToast } from "@/lib/toast/error-toast"
import { dayOfTripLine, mapStatesOf, nextTripOf, OVERVIEW_LIST_MAX, tabOf, undatedTripOf, usualCurrency, withMarkedBeen } from "@/lib/travel/trips-lists"
import type { TripSearch } from "@/lib/travel/trip-search"
import { sectionSearch } from "@/lib/travel/trips-search"
import { findTripsWidget, TRIPS_WIDGET_OFFER, type TripsWidgetId } from "@/lib/travel/trips-widgets"

/** The most rows a list widget shows; the rest are a scroll away in their section. */
const LIST_MAX = OVERVIEW_LIST_MAX

/**
 * The Trips dashboard's Overview (Tyler, 12 Nov 2026): the person's own
 * widgets in the shell's grid, straight on the dashboard beside the left
 * page, each in the shell's widget card with its ⋮. The layout is held by the
 * dashboard, since the left page's ⋮ sets it too; this draws it.
 */
export function TripsOverview({
  trips,
  layout,
  onChange,
}: {
  trips: readonly TripListRow[]
  layout: WidgetLayout
  onChange: (layout: WidgetLayout) => void
}) {
  const shown = new Set([...layout.top.spots, ...(layout.bottom.columns ? layout.bottom.spots : [])])
  const wants = (...ids: TripsWidgetId[]) => ids.some((id) => shown.has(id))
  // Read only when a widget that needs them is on Overview.
  const needsFigures = wants("must-do", "ideas", "money", "next-money")
  const needsPlaces = wants("best-rated", "countries", "world-map")
  // Their rows draw each type's icon, which the left ⋮ beside them changes.
  const typesRound = useTypesRound()
  const figures = useLoad(
    () => (needsFigures ? loadTripsOverviewFigures() : Promise.resolve(null)),
    getTravelErrorMessage,
    { keys: [needsFigures, typesRound], remember: "trips-overview-figures" }
  )
  // The best rated places and the countries been to, worked out on the server: a list of 50 and a few countries,
  // where every place done on any trip and every saved place used to be sent for them.
  // A trip put in the bin, or back, changes both, so they are read again then. What shows stays until they land.
  const outOfBin = trips.flatMap((trip) => (tabOf(trip) === "bin" ? [] : [trip.id])).join(" ")
  const places = useLoad(() => (needsPlaces ? loadOverviewPlaces() : Promise.resolve(null)), getTravelErrorMessage, {
    keys: [needsPlaces, outOfBin, typesRound],
    remember: "trips-overview-places",
  })
  // The World map and Countries count the same countries from the same two reads.
  const needsMarks = wants("countries", "world-map")
  const marks = useLoad(() => (needsMarks ? loadCountryMarks() : Promise.resolve(null)), getTravelErrorMessage, {
    keys: [needsMarks],
    remember: "trips-country-marks",
  })
  const needsRepeats = wants("todays-repeats")
  const todaysRepeats = useLoad(() => (needsRepeats ? loadTodaysRepeats() : Promise.resolve(null)), getTravelErrorMessage, {
    keys: [needsRepeats],
    remember: "trips-todays-repeats",
  })
  const readOnly = useTravelOffline()
  // The colour changes at once, and goes back with the reason if it can't be saved.
  const markOne = (country: string, mark: CountryMark["mark"] | null) => {
    const put = (next: CountryMark["mark"] | null | undefined) =>
      marks.setData((current) => [...(current ?? []).filter((each) => each.country !== country), ...(next ? [{ country, mark: next }] : [])])
    const was = marks.data?.find((each) => each.country === country)?.mark
    put(mark)
    markCountry(country, mark).catch((error: unknown) => {
      put(was)
      showErrorToast(getTravelErrorMessage(error))
    })
  }
  const nextTrip = React.useMemo(() => nextTripOf(trips), [trips])
  // With no dated trip to come, the widgets about the next trip name one that only needs its dates
  // (Travel polish 7, part 12). It is for their words alone: nothing is read for it.
  const undated = React.useMemo(() => (nextTrip ? null : undatedTripOf(trips)), [nextTrip, trips])
  const noTrip = undated ? `${undated.name} needs a start date.` : "No trip coming up."
  // One reading for both widgets, taken only when one of them shows.
  const needsWeather = wants("weather", "holidays")
  const weather = useTripWeatherRead({
    id: nextTrip?.id ?? "",
    startDate: needsWeather ? (nextTrip?.startDate ?? null) : null,
    destination: nextTrip?.destination ?? null,
  })

  const draw = (id: TripsWidgetId) => {
    switch (id) {
      case "next-trip":
        return <NextTripWidget trip={nextTrip} undated={undated} trips={trips} />
      case "map":
        return <TripsMap />
      case "world-map":
        return (
          <WorldMapWidget places={places} marks={marks} trips={trips} onMark={readOnly ? null : markOne} />
        )
      case "year":
        return <YearWidget trips={trips} readOnly={readOnly} />
      case "must-do":
        return (
          <CardsWidget
            read={figures}
            name="Must do"
            seeAll={
              nextTrip &&
              ((words) => (
                <Link to="/trips/$tripId" params={{ tripId: nextTrip.id }} search={{ view: "list", must: "yes" }}>
                  {words}
                </Link>
              ))
            }
            pick={(read) => read.mustDo.filter((card) => card.tripId === nextTrip?.id)}
            // Every row is on the next trip, so the line says the day and not the trip's name again.
            line={(card) => dayLine(card.day, nextTrip?.startDate ?? null)}
            empty={nextTrip ? `Nothing on ${nextTrip.name} is marked Must do and still to do.` : noTrip}
          />
        )
      case "ideas":
        return (
          <CardsWidget
            read={figures}
            name="your ideas"
            pick={(read) => upcomingIdeas(read, trips)}
            line={(card) => card.tripName}
            empty="No ideas waiting on an upcoming trip."
          />
        )
      case "weather":
        return <WeatherWidget trip={nextTrip} noTrip={noTrip} read={weather} />
      case "holidays":
        return <HolidaysWidget trip={nextTrip} noTrip={noTrip} read={weather} />
      case "best-rated":
        return <BestRatedWidget read={places} />
      case "countries":
        return <CountriesWidget places={places} marks={marks} />
      case "money":
        return <MoneyThisYearWidget read={figures} trips={trips} />
      case "next-money":
        return <NextMoneyWidget read={figures} trip={nextTrip} noTrip={noTrip} />
      case "todays-repeats":
        return <TodaysRepeatsWidget read={todaysRepeats} readOnly={readOnly} />
    }
  }

  return (
    <WidgetGrid
      offer={TRIPS_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      drawWidget={(id) => {
        const widget = findTripsWidget(id)
        if (!widget) return null
        const Icon = widget.icon
        return (
          <WidgetCard title={widget.label} icon={<Icon />} menu={<WidgetMenu title={widget.label} />}>
            {draw(widget.id)}
          </WidgetCard>
        )
      }}
    />
  )
}

type Read<T> = { data: T | null; error: string | null; retry: () => void }

/** A widget's list that scrolls inside its card. */
function Scroll({ children }: { children: React.ReactNode }) {
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid p-1.5">{children}</div>
    </ScrollArea>
  )
}

/** The widget's one line when there is nothing to show. */
function Quiet({ children }: { children: React.ReactNode }) {
  return <p className="p-3 text-sm text-muted-foreground">{children}</p>
}

/** Reading, failed with Try again, or the widget. A failed reload says so above the old figures (Travel polish 8, part 20). */
function Loaded<T>({ read, name, children }: { read: Read<T>; /** What loads, as "Loading your ideas…" says it. */ name: string; children: (data: T) => React.ReactNode }) {
  if (read.data) {
    return (
      <>
        {read.error ? <ErrorRow message={read.error} onRetry={read.retry} className="shrink-0 gap-2 p-3" /> : null}
        {children(read.data)}
      </>
    )
  }
  if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} className="p-3" />
  return <LoadingRow label={`Loading ${name}…`} className="p-3" />
}

/** The next trip's weather reading, as both weather widgets take it. */
type WeatherRead = ReturnType<typeof useTripWeatherRead>

/** Where a click lands on the trip: an activity, or a day of the Board. Nothing opens the trip where it was left. */
type OpensOn = Pick<TripSearch, "open" | "day" | "view">

/** What a widget shows, as a button that opens the trip. */
function OpenButton({ tripId, on = {}, children }: { tripId: string; on?: OpensOn; children: React.ReactNode }) {
  const navigate = useNavigate()
  return (
    <button
      type="button"
      className="flex w-full min-w-0 items-center gap-2 rounded-md px-1.5 py-1.5 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      onClick={() => void navigate({ to: "/trips/$tripId", params: { tripId }, search: on })}
    >
      {children}
    </button>
  )
}

/** A row that opens a trip, or a card or a day on it. */
function OpenRow({
  tripId,
  on,
  icon,
  title,
  line,
  end,
}: {
  tripId: string
  on?: OpensOn
  icon?: React.ReactNode
  title: React.ReactNode
  line?: React.ReactNode
  end?: React.ReactNode
}) {
  return (
    <OpenButton tripId={tripId} on={on}>
      {icon}
      <span className="grid min-w-0 flex-1">
        <span className="truncate">{title}</span>
        {line ? <span className="truncate text-xs text-muted-foreground">{line}</span> : null}
      </span>
      {end}
    </OpenButton>
  )
}

/**
 * Next trip: the one on today, with its day and a way into today on its
 * board, or the soonest still to come with its countdown. With no dated trip
 * to come, it names the first one that needs a start date, with the date's box
 * right there, or offers New trip.
 */
function NextTripWidget({
  trip,
  undated,
  trips,
}: {
  trip: TripListRow | null
  undated: TripListRow | null
  trips: readonly TripListRow[]
}) {
  const navigate = useNavigate()
  const readOnly = useTravelOffline()
  const { save } = useTripRows()
  if (!trip) {
    return (
      <div className="grid justify-items-start gap-2 p-3">
        <p className="line-clamp-3 text-sm break-words text-muted-foreground">
          {undated ? `${undated.name} needs a start date` : "No trip coming up."}
        </p>
        {undated ? (
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {readOnly ? null : (
              <DateBox value={null} placeholder="Add a start date" className="w-fit" onPick={(startDate) => (startDate ? void save(undated, { startDate }) : undefined)} />
            )}
            <Button type="button" onClick={() => void navigate({ to: "/trips/$tripId", params: { tripId: undated.id } })}>
              <ArrowUpRightIcon className="size-4" />
              Open trip
            </Button>
          </div>
        ) : readOnly ? null : (
          // Nothing else is in the widget, so its button keeps its words however narrow it is.
          <div className="[&_button>span]:not-sr-only">
            <NewTrip usualCurrency={usualCurrency(trips)} />
          </div>
        )}
      </div>
    )
  }
  const onDay = dayOfTripLine(trip)
  return (
    <div className="relative flex min-h-0 flex-1 flex-col justify-end overflow-hidden">
      {/* The cover fades into the card behind the words, as a panel's banner does. */}
      <CoverImage url={trip.coverUrl} className="absolute inset-0 size-full object-cover opacity-40" fallback={null} />
      {trip.coverUrl ? <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-transparent via-card/60 to-card" /> : null}
      {/* As tall as the words while they fit, and scrolling once the widget is dragged shorter than they are. */}
      <ScrollArea className="flex min-h-0 flex-col" viewportClassName="h-auto min-h-0">
        <div className="grid gap-1 p-3">
          <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <PlaneTakeoffIcon className="size-3.5" aria-hidden />
            {onDay ? "On now" : countdown(trip)}
          </span>
          {/* Two lines at most, so a long name stays inside the widget (Travel polish part 12). */}
          <span className="line-clamp-2 text-lg leading-tight font-semibold break-words">{trip.name}</span>
          <span className="line-clamp-2 text-sm text-muted-foreground">
            {[trip.destination, formatTripDates(trip.startDate, trip.days), onDay].filter(Boolean).join(" · ")}
          </span>
          <Button
            type="button"
            size="sm"
            className="mt-1 justify-self-start"
            // On now, the board, which opens on today by itself. Saying the tab keeps the last one and its filters away
            // (Travel polish 8, part 1). To come, the trip opens where it was left.
            onClick={() =>
              void navigate({ to: "/trips/$tripId", params: { tripId: trip.id }, search: onDay ? { view: "board" } : {} })
            }
          >
            <ArrowUpRightIcon className="size-4" />
            {onDay ? "Open today" : "Open trip"}
          </Button>
        </div>
      </ScrollArea>
    </div>
  )
}

/** The year's trips. A right-click on one, or a press and hold, has the Trips table's own menu (Travel trips 4, part 24). */
function YearWidget({ trips, readOnly }: { trips: readonly TripListRow[]; readOnly: boolean }) {
  const actions = useTripActions(useTripWork())
  const { items, asked } = useRowActions()
  const [clicked, setClicked] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const trip = clicked ? trips.find((each) => each.id === clicked.id) : undefined
  const kept = React.useMemo(() => trips.filter((trip) => tabOf(trip) !== "bin"), [trips])
  return (
    <>
      <ScrollArea className="min-h-0 flex-1">
        <HoldRows rightClick={!readOnly} onHold={(at) => (readOnly ? undefined : setClicked(at))}>
          <TripsYearView trips={kept} onOpen={actions.open} />
        </HoldRows>
      </ScrollArea>
      {clicked && trip ? (
        <CrmRowMenu
          key={`${clicked.id}-${clicked.x}-${clicked.y}`}
          at={clicked}
          massSelect={null}
          items={items(actions.actionsOf(trip))}
          onClose={() => setClicked(null)}
        />
      ) : null}
      {asked}
      {actions.questions}
    </>
  )
}

/** Ideas on trips still to come, soonest trip first. */
function upcomingIdeas(read: OverviewFigures, trips: readonly TripListRow[]) {
  const upcoming = new Set(trips.filter((trip) => tabOf(trip) === "upcoming").map((trip) => trip.id))
  return read.ideas.filter((card) => upcoming.has(card.tripId))
}

/** "Day 3 · Tue 19 Jan", "Day 3" on a trip with no dates, or "Ideas". */
function dayLine(day: number | null, startDate: string | null) {
  if (day === null) return "Ideas"
  const date = dateOfDay(startDate, day)
  return `Day ${day}${date ? ` · ${formatDayDate(date)}` : ""}`
}

/** A list cut at its first 50 rows says how many it left out, such as "12 more" (Travel polish 4, part 25). */
function MoreLine({ total }: { total: number }) {
  return total > LIST_MAX ? (
    <p className="px-1.5 py-1.5 text-xs text-muted-foreground">{(total - LIST_MAX).toLocaleString()} more</p>
  ) : null
}

/** Under a list, the way to all of it where that is one list elsewhere (Travel trips 4, part 12). */
function SeeAll({ total, link }: { total: number; link: (words: string) => React.ReactElement }) {
  return (
    <Button asChild variant="ghost" size="sm" className="mt-1 w-full text-muted-foreground">
      {link(total > LIST_MAX ? `See all ${total.toLocaleString()}` : "See all")}
    </Button>
  )
}

/** Must do or Ideas: cards, each opening on its trip, with the grey line its widget gives. */
function CardsWidget({
  read,
  name,
  seeAll,
  pick,
  line,
  empty,
}: {
  read: Read<OverviewFigures>
  name: string
  /** Left out for Ideas, which are on several trips and in no one list. */
  seeAll?: ((words: string) => React.ReactElement) | null
  pick: (read: OverviewFigures) => OverviewCard[]
  line: (card: OverviewCard) => string
  empty: string
}) {
  return (
    <Loaded read={read} name={name}>
      {(figures) => {
        const cards = pick(figures)
        if (cards.length === 0) return <Quiet>{empty}</Quiet>
        return (
          <Scroll>
            {cards.slice(0, LIST_MAX).map((card) => (
              <OpenRow
                key={card.activityId}
                tripId={card.tripId}
                on={{ open: card.activityId }}
                icon={<ActivityTypeIcon type={card.type} />}
                title={card.title}
                line={line(card)}
              />
            ))}
            {seeAll ? <SeeAll total={cards.length} link={seeAll} /> : <MoreLine total={cards.length} />}
          </Scroll>
        )
      }}
    </Loaded>
  )
}

/** What repeats today, each with its Done tick. The names open the trip's Board on today with the repeat open. */
function TodaysRepeatsWidget({ read, readOnly }: { read: ReturnType<typeof useLoad<TodaysRepeats | null>>; readOnly: boolean }) {
  return (
    <Loaded read={read} name="today's repeats">
      {({ onTrip, repeats }) => {
        if (!onTrip) return <Quiet>No trip is on today.</Quiet>
        if (!repeats.length) return <Quiet>Nothing repeats today.</Quiet>
        return (
          <Scroll>
            <TodaysRepeatRows
              repeats={repeats}
              readOnly={readOnly}
              onDone={(id, done) =>
                read.setData((was) => was && { ...was, repeats: was.repeats.map((each) => (each.id === id ? { ...each, done } : each)) })
              }
              row={(repeat, line) => (
                <OpenRow tripId={repeat.tripId} on={{ view: "board", open: repeat.id }} title={repeat.title} line={line || undefined} />
              )}
            />
          </Scroll>
        )
      }}
    </Loaded>
  )
}

/**
 * The next trip's forecast for its days in the next 14, and what later days
 * are usually like, from the same reading the trip's board shows. What
 * couldn't be read says so, over the days that could (Travel polish 8, part
 * 18), and a day opens the Board on it (part 19).
 */
function WeatherWidget({ trip, noTrip, read }: { trip: TripListRow | null; noTrip: string; read: WeatherRead }) {
  if (!trip) return <Quiet>{noTrip}</Quiet>
  if (!trip.destination) return <Quiet>{trip.name} has no destination, so there is no weather to show.</Quiet>
  const failed = <ErrorRow message={`The weather for ${trip.destination} didn't load.`} onRetry={read.retry} className="shrink-0 gap-2 p-3" />
  if (read.status === "failed") return failed
  if (read.status === "loading") return <LoadingRow label={`Loading the weather for ${trip.destination}…`} className="p-3" />
  const { weather } = read
  const days = Array.from({ length: trip.days }, (_, index) => index + 1)
    .map((day) => ({
      day,
      date: dateOfDay(trip.startDate, day),
      forecast: weather.forecast.find((each) => each.day === day),
      typical: weather.typical.find((each) => each.day === day),
    }))
    .filter((row) => row.forecast || row.typical)
  if (days.length === 0) return weather.gaps?.weather ? failed : <Quiet>No weather for these dates yet.</Quiet>
  const today = todaysDay(trip)
  return (
    <>
      {weather.gaps?.weather ? failed : null}
      <Scroll>
        {days.map((row) => (
          <OpenRow
            key={row.day}
            tripId={trip.id}
            on={{ day: row.day, view: "board" }}
            title={
              <span className="flex min-w-0 items-center gap-1.5 text-sm">
                <span className="truncate">
                  Day {row.day}
                  {row.date ? <span className="text-muted-foreground"> · {formatDayDate(row.date)}</span> : null}
                </span>
                {row.day === today ? <TodayChip /> : null}
              </span>
            }
            line={row.forecast ? <DayWeatherLine weather={row.forecast} /> : <TypicalWeatherLine typical={row.typical!} />}
          />
        ))}
      </Scroll>
    </>
  )
}

/**
 * Public holidays on the next trip's days, when shops and sights may be shut.
 * During the trip the ones already past are left out (Travel polish 7, part 15).
 * "None" is only for a trip whose countries' lists were all read (Travel polish
 * 8, part 18), and a holiday opens the Board on its day (part 19).
 */
function HolidaysWidget({ trip, noTrip, read }: { trip: TripListRow | null; noTrip: string; read: WeatherRead }) {
  if (!trip) return <Quiet>{noTrip}</Quiet>
  const failed = <ErrorRow message={`The public holidays for ${trip.name} didn't load.`} onRetry={read.retry} className="shrink-0 gap-2 p-3" />
  if (read.status === "failed") return failed
  if (read.status === "loading") return <LoadingRow label="Loading the public holidays…" className="p-3" />
  const { weather } = read
  const { holidays: notRead, noCountry, noHolidayList = [] } = weather.gaps ?? {}
  const noList = noHolidayList.length ? `There's no list of public holidays for ${noHolidayList.join(" or ")}.` : null
  const today = todaysDay(trip)
  const ahead = weather.holidays.filter((holiday) => today === null || holiday.day >= today)
  if (ahead.length === 0) {
    if (notRead) return failed
    if (noList) return <Quiet>{noList}</Quiet>
    if (noCountry) {
      return (
        <Quiet>
          {trip.destination
            ? `No country found for ${trip.destination}, so its public holidays can't be shown.`
            : `${trip.name} has no destination, so there are no public holidays to show.`}
        </Quiet>
      )
    }
    return <Quiet>{weather.holidays.length ? "No more" : "No"} public holidays during {trip.name}.</Quiet>
  }
  return (
    <>
      {notRead ? failed : null}
      <Scroll>
        {noList ? <p className="px-1.5 py-1.5 text-xs text-muted-foreground">{noList}</p> : null}
        {ahead.map((holiday) => {
          const date = dateOfDay(trip.startDate, holiday.day)
          return (
            <OpenRow
              key={`${holiday.day}-${holiday.name}`}
              tripId={trip.id}
              on={{ day: holiday.day, view: "board" }}
              title={<span className="text-sm">{holiday.name}</span>}
              end={holiday.day === today ? <TodayChip className="shrink-0" /> : null}
              line={`Day ${holiday.day}${date ? ` · ${formatDayDate(date)}` : ""}`}
            />
          )
        })}
      </Scroll>
    </>
  )
}

/** The places given the most stars, each opening its card on its trip. */
function BestRatedWidget({ read }: { read: Read<OverviewPlaces> }) {
  return (
    <Loaded read={read} name="the best rated places">
      {({ rated, ratedCount }) => {
        if (rated.length === 0) return <Quiet>No places rated yet. Rate the trip, in a trip's ⋮, gives them stars.</Quiet>
        return (
          <Scroll>
            {rated.map((place) => (
              <OpenRow
                key={place.id}
                tripId={place.tripId}
                on={{ open: place.id }}
                icon={<ActivityTypeIcon type={place.type} />}
                title={place.title}
                line={place.tripName}
                end={
                  <RatingValue rating={place.rating} className="shrink-0 text-xs" />
                }
              />
            ))}
            <SeeAll
              total={ratedCount}
              link={(words) => (
                <Link to="/trips" search={sectionSearch("places", { tab: "been", sort: "stars" })}>
                  {words}
                </Link>
              )}
            />
          </Scroll>
        )
      }}
    </Loaded>
  )
}

/** What the World map and Countries both read, whole once both have come, so a count never grows as the last lands. */
type BeenReads = { places: Read<OverviewPlaces>; marks: Read<CountryMark[]> }

function beenRead({ places, marks }: BeenReads): Read<{ places: OverviewPlaces; marks: CountryMark[] }> {
  return {
    data: places.data && marks.data ? { places: places.data, marks: marks.data } : null,
    error: places.error ?? marks.error,
    retry: () => {
      places.retry()
      marks.retry()
    },
  }
}

/** The World map (Travel features 8, part 3), its Been counted by the Countries widget's own rule. */
function WorldMapWidget({
  trips,
  onMark,
  ...reads
}: BeenReads & { trips: readonly TripListRow[]; onMark: ((country: string, mark: CountryMark["mark"] | null) => void) | null }) {
  return (
    <Loaded read={beenRead(reads)} name="the world map">
      {({ places, marks }) => {
        const been = withMarkedBeen(places.been, marks).countries
        return <WorldMap been={been} states={mapStatesOf(been, trips, marks)} marks={marks} trips={trips} onMark={onMark} />
      }}
    </Loaded>
  )
}

/**
 * The countries and cities been to, from the places marked Done, the saved
 * places ticked Been here (Travel features 7, part 4) and the countries marked
 * Been on the World map (Travel features 8, part 4). A place with no address
 * that says its country isn't counted, and the widget says how many those are
 * rather than guessing.
 */
function CountriesWidget(reads: BeenReads) {
  return (
    <Loaded read={beenRead(reads)} name="the countries">
      {({ places, marks }) => {
        const { countries, unknown } = withMarkedBeen(places.been, marks)
        if (countries.length === 0) return <Quiet>No countries been to yet.</Quiet>
        const cityCount = countries.reduce((sum, country) => sum + country.cities.length, 0)
        return (
          <Scroll>
            <p className="px-1.5 pb-1.5 text-sm">
              {countries.length} {countries.length === 1 ? "country" : "countries"}, {cityCount} {cityCount === 1 ? "city" : "cities"}
            </p>
            {countries.map(({ code, name, cities, places }) => (
              <div key={name} className="grid gap-0.5 px-1.5 py-1.5">
                <span className="truncate text-sm">{code ? flagAndName(code) : name}</span>
                <span className="text-xs text-muted-foreground">{cities.join(", ") || (places ? "No city named" : "Marked by you")}</span>
              </div>
            ))}
            {unknown ? (
              <p className="px-1.5 pt-1.5 text-xs text-muted-foreground">
                {unknown} {unknown === 1 ? "place has" : "places have"} no address to read a country from.
              </p>
            ) : null}
          </Scroll>
        )
      }}
    </Loaded>
  )
}

/**
 * What this year's trips came to: the trips that started this year, each
 * trip's costs on its days as its Budget block adds them, one line per
 * currency. Trips are kept in their own currencies, since the app keeps no
 * exchange rates, so each currency is its own sum.
 */
function MoneyThisYearWidget({ read, trips }: { read: Read<OverviewFigures>; trips: readonly TripListRow[] }) {
  const today = todayIn(null)
  const year = today.slice(0, 4)
  return (
    <Loaded read={read} name="this year's money">
      {(figures) => {
        const started = new Map(
          trips
            .filter((trip) => trip.startDate && trip.startDate.startsWith(year) && trip.startDate <= today && tabOf(trip) !== "bin")
            .map((trip) => [trip.id, trip])
        )
        const byCurrency = new Map<string, { cents: number; trips: number }>()
        for (const money of figures.money) {
          if (!started.has(money.tripId) || money.plannedCents === 0) continue
          const held = byCurrency.get(money.currency) ?? { cents: 0, trips: 0 }
          byCurrency.set(money.currency, { cents: held.cents + money.plannedCents, trips: held.trips + 1 })
        }
        if (byCurrency.size === 0) return <Quiet>No costs on a trip that started in {year} yet.</Quiet>
        return (
          <Scroll>
            {[...byCurrency.entries()].map(([currency, total]) => (
              <div key={currency} className="flex items-baseline justify-between gap-2 px-1.5 py-1.5">
                <span className="text-lg font-semibold tabular-nums">{formatMoney(total.cents, currency)}</span>
                <span className="text-xs text-muted-foreground">
                  {total.trips} {total.trips === 1 ? "trip" : "trips"}
                </span>
              </div>
            ))}
          </Scroll>
        )
      }}
    </Loaded>
  )
}

/** How much of the next trip's budget is planned: "CA$1,200 of CA$3,000". A click opens the trip. */
function NextMoneyWidget({ read, trip, noTrip }: { read: Read<OverviewFigures>; trip: TripListRow | null; noTrip: string }) {
  if (!trip) return <Quiet>{noTrip}</Quiet>
  return (
    <Loaded read={read} name="the trip's money">
      {(figures) => {
        const money = figures.money.find((each) => each.tripId === trip.id)
        const planned = money?.plannedCents ?? 0
        const budget = money?.budgetCents ?? null
        return (
          <Scroll>
            <OpenButton tripId={trip.id}>
              <span className="grid min-w-0 flex-1 gap-2">
                <span className="text-sm text-muted-foreground">{trip.name}</span>
                <span className="text-lg font-semibold tabular-nums">
                  {formatMoney(planned, trip.currency)}
                  {budget ? <span className="text-sm font-normal text-muted-foreground"> of {formatMoney(budget, trip.currency)}</span> : null}
                </span>
                {budget ? (
                  <Meter
                    value={planned}
                    max={budget}
                    label="Budget planned"
                    valueText={`${formatMoney(planned, trip.currency)} of ${formatMoney(budget, trip.currency)}`}
                    tone={planned > budget ? "critical" : "default"}
                  />
                ) : (
                  <span className="text-xs text-muted-foreground">No budget set. The Budget block in the trip's description sets one.</span>
                )}
                {budget && planned > budget ? (
                  <span className="text-xs text-destructive">{formatMoney(planned - budget, trip.currency)} over the budget.</span>
                ) : null}
              </span>
            </OpenButton>
          </Scroll>
        )
      }}
    </Loaded>
  )
}
