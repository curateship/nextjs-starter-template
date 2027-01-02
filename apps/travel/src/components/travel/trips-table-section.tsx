import * as React from "react"
import { PlaneTakeoffIcon, StarIcon } from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { Chip } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { FilterPopover } from "@/components/shared/filter-popover"
import { type ListColumn, type ListGroup, RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RenameCell } from "@/components/travel/cells"
import { CountryFlag } from "@/components/travel/country-flag"
import { CoverImage } from "@/components/travel/cover-image"
import { BinGoesLine } from "@/components/travel/local-day"
import { NewTrip } from "@/components/travel/new-trip"
import { NoMatchLine } from "@/components/travel/no-match-line"
import { SectionTabs } from "@/components/shared/section-tabs"
import { useTripActions, useTripWork } from "@/components/travel/trip-actions"
import { CountdownCell, DatesCell, DaysCell, RateTripOf, RatingCell, StatusCell, useTripRows } from "@/components/travel/trip-cells"
import { TripRecord } from "@/components/travel/trip-record"
import { useOpenNext } from "@/components/travel/use-open-next"
import { useRememberedFolds } from "@/components/travel/use-remembered-folds"
import { useTravelOffline } from "@/components/travel/use-travel-offline"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { TripListRow } from "@/lib/api/travel/trips"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { countryName } from "@/lib/travel/countries"
import { countdown } from "@/lib/travel/dates"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { tripsFoldsKey } from "@/lib/travel/panel-keys"
import { TRIP_NAME_MAX } from "@/lib/travel/rules"
import { TRIP_BIN_DAYS } from "@/lib/travel/trip-bin"
import { MONTH_GROUPS, monthGroupOf, NO_TAGS_LINE, tabOf, tripCountryGroupsOf, usualCurrency, yearGroupsOf } from "@/lib/travel/trips-lists"
import { TRIP_TABS, type TripTab, type TripsSearch } from "@/lib/travel/trips-search"

/** "deleted" is no column: the Bin starts on the trip deleted last, which shows no column as sorted. */
type Column = "name" | "start" | "days" | "status" | "rating" | "deleted"
const STATUS_RANK = { planning: 0, booked: 1, done: 2 } as const

const TAB_LABELS: Record<TripTab, string> = { upcoming: "Upcoming", past: "Past", archived: "Archived", bin: "Bin" }

/**
 * The columns after Trip, and from which width each shows, so the table never slides sideways: every one is as wide as
 * its longest words, over a Trip of 160px. Countdown has a column of its own beside the dates (Tyler, 28 Dec 2026:
 * "this should be its own col").
 */
const COLUMN = {
  dates: "w-px max-w-none min-w-44 table-cell",
  countdown: "w-px max-w-none hidden pl-0 md:hidden @xl:table-cell",
  status: "hidden md:hidden @2xl:table-cell",
  days: "hidden md:hidden @min-[47rem]:table-cell",
  rating: "hidden md:hidden @min-[53rem]:table-cell",
}

/** What a tab with no match says when another tab has one, before what was typed. */
const NO_MATCH: Record<TripTab, string> = {
  upcoming: "No upcoming trips match",
  past: "No past trips match",
  archived: "No archived trips match",
  bin: "No trips in the Bin match",
}

/**
 * The Trips section (Tyler, 12 Nov 2026): every trip of the person signed
 * in, drawn by the shell's list (`RecordsList`, Travel trips 4, part 9).
 *
 * - **Header:** Upcoming, Past, Archived and Bin as tabs with their counts;
 *   then search, Mass select and Filter (one tag, and on Past how it folds)
 *   as buttons of their own,
 *   never in a ⋮ (Tyler: "Search and mass select as well as bin is no longer
 *   goes into the dropdown"), and New trip.
 * - **Table:** each trip's cover, name, destination and tags, its dates, the
 *   countdown, days, status and the average of its stars. Upcoming folds
 *   into This month, Next month, Later and No dates, and Past by year
 *   (Travel features 6, part 16) or by country, where a trip through two has a
 *   row under each (Travel features 8, part 2). Every value changes in its
 *   cell, and one that is worked out opens what decides it
 *   (`trip-cells.tsx`). Pressing the trip already on the right opens its page
 *   (Tyler, 18 Dec 2026: "When a trip is selected, clicking on it again opens
 *   up the trip page"); one in the Bin has none.
 * - **Right:** the picked trip (`TripRecord`), with what can be done to it at
 *   its foot, so a row has no buttons of its own.
 */
export function TripsTableSection({
  trips,
  search,
  frame,
}: {
  trips: TripListRow[]
  search: TripsSearch
  frame: CrmFrame
}) {
  const setListSearch = useListSearchNavigate()
  const tab: TripTab = search.show ?? "upcoming"
  const q = search.q ?? ""
  const tag = search.tag ?? ""
  // Past alone folds by country; Places keeps its own Group in the same key (Travel features 8, part 2).
  const byCountry = tab === "past" && search.group === "country"
  // A sort picked lives in the address, so a reload or coming back keeps it. With none there, each tab has its own
  // order: Past the latest trip first and the Bin the last one deleted (Travel polish 7, part 20).
  const naturalDirection = (column: Column) => (column === "rating" || column === "days" ? "desc" : "asc")
  const sort: Column = search.order ?? (tab === "bin" ? "deleted" : "start")
  const direction = search.direction ?? (!search.order && tab === "past" ? "desc" : naturalDirection(sort))
  const toggleSort = (column: Column) =>
    setListSearch({
      order: column,
      direction: column === sort ? (direction === "asc" ? "desc" : "asc") : naturalDirection(column),
    })
  const showTab = (next: string) => setListSearch({ show: next === "upcoming" ? undefined : next })
  // Each tab's own, kept in this browser (Travel polish 8, part 24).
  const folds = useRememberedFolds(tripsFoldsKey(tab))
  const tripWork = useTripWork()
  const tripRows = useTripRows()
  // Kept to open with no signal, then read only (Travel features part 10).
  const readOnly = useTravelOffline()

  const allTags = React.useMemo(() => [...new Set(trips.flatMap((trip) => trip.tags))].sort((a, b) => a.localeCompare(b)), [trips])
  const counts = React.useMemo(() => {
    const result: Record<TripTab, number> = { upcoming: 0, past: 0, archived: 0, bin: 0 }
    for (const trip of trips) result[tabOf(trip)] += 1
    return result
  }, [trips])

  // What the search and the tag find, on every tab, so one with no match can say where there is one.
  const found = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    return trips
      .filter((trip) => !needle || [trip.name, trip.destination, ...trip.countries.map(countryName), ...trip.tags].join(" ").toLowerCase().includes(needle))
      .filter((trip) => !tag || trip.tags.includes(tag))
  }, [q, tag, trips])
  const elsewhere = TRIP_TABS.filter((value) => value !== tab)
    .map((value) => ({
      label: TAB_LABELS[value],
      count: found.filter((trip) => tabOf(trip) === value).length,
      onOpen: () => showTab(value),
    }))
    .filter((other) => other.count > 0)

  const rows = React.useMemo(() => {
    const sign = direction === "asc" ? 1 : -1
    return found
      .filter((trip) => tabOf(trip) === tab)
      .sort((a, b) => {
        if (sort === "deleted") return (b.deletedAt ?? "").localeCompare(a.deletedAt ?? "")
        if (sort === "name") return a.name.localeCompare(b.name) * sign
        if (sort === "days") return (a.days - b.days) * sign || a.name.localeCompare(b.name)
        if (sort === "status") return (STATUS_RANK[a.status] - STATUS_RANK[b.status]) * sign || a.name.localeCompare(b.name)
        if (sort === "rating") {
          // Unrated trips sort last, whichever way.
          if (a.rating === b.rating) return a.name.localeCompare(b.name)
          if (a.rating === null) return 1
          if (b.rating === null) return -1
          return (a.rating - b.rating) * sign
        }
        // No dates sorts after every dated trip, whichever way.
        if (a.startDate === b.startDate) return a.name.localeCompare(b.name)
        if (!a.startDate) return 1
        if (!b.startDate) return -1
        return a.startDate.localeCompare(b.startDate) * sign
      })
  }, [direction, found, sort, tab])

  // Upcoming folds by month and Past by year or by country; every other tab is one list.
  const groups: { key: string; label: string | null; rows: TripListRow[] }[] = byCountry
    ? tripCountryGroupsOf(rows)
    : tab === "upcoming"
      ? MONTH_GROUPS.map((label) => ({ key: label, label, rows: rows.filter((trip) => monthGroupOf(trip) === label) })).filter(
          (group) => group.rows.length > 0
        )
      : tab === "past"
        ? yearGroupsOf(rows).map((group) => ({ key: group.label, ...group }))
        : [{ key: "all", label: null, rows }]
  // By country, a trip can have two rows, and is still one trip to tick, count and step past.
  const idsOf = (held: typeof groups) => [...new Set(held.flatMap((group) => group.rows).map((trip) => trip.id))]
  const all = idsOf(groups)
  const ids = idsOf(groups.filter((group) => !folds.folded(group.key)))
  const openNext = useOpenNext(all, ids)
  const openId = search.open
  const openTrip = trips.find((trip) => trip.id === openId) ?? null
  const byId = new Map(trips.map((trip) => [trip.id, trip]))

  const work = useRecordWork({ describeError: getTravelErrorMessage, refresh: tripRows.readAgain })
  const filterKey = `${tab}|${q}|${tag}`
  const list = useRecordsList({
    noun: { one: "trip", many: "trips" },
    rows: all.map((id) => ({ id, name: byId.get(id)?.name ?? "" })),
    // Select all ticks the rows in view, never those under a shut heading.
    tickable: ids,
    openId,
    filterKey,
    listKey: `${filterKey}|${sort}|${direction}|${byCountry}`,
    work: { ...work, busy: tripWork.busy },
    describeError: getTravelErrorMessage,
  })
  const selected = list.ticked.flatMap((id) => byId.get(id) ?? [])

  // A trip in the address that is on no row, such as one remembered that has gone, gives way to the first. The list
  // does the rest: it opens the first when nothing is open, or when a tab, tag or search leaves the open one out.
  const firstId = all[0]
  const openElsewhere = Boolean(openId && firstId && !all.includes(openId))
  React.useEffect(() => {
    if (openElsewhere) setListSearch({ open: firstId })
  }, [firstId, openElsewhere, setListSearch])

  const tripActions = useTripActions(tripWork, async (gone) => {
    list.selection.clear()
    await openNext(gone)
  })
  const { start } = list.rowActions
  const rate = (trip: TripListRow) =>
    start({
      tick: "rate",
      label: "Rate the trip",
      icon: StarIcon,
      width: "20.4rem",
      view: (dropdown) => <RateTripOf {...dropdown} tripId={trip.id} onSaved={tripRows.readAgain} />,
    })

  /** In the Bin and with no signal every cell only reads. */
  const reads = (trip: TripListRow) => readOnly || trip.deletedAt !== null
  const columns: ListColumn<TripListRow, Column>[] = [
    // As wide as its longest dates, so none is cut short.
    {
      key: "start",
      label: "Dates",
      column: "preview",
      className: COLUMN.dates,
      cell: (trip) => <DatesCell trip={trip} rows={tripRows} readOnly={reads(trip)} />,
    },
    {
      // Its order is the Dates', so its heading sorts nothing.
      key: "countdown",
      label: "Countdown",
      column: "preview",
      sortable: false,
      className: COLUMN.countdown,
      cell: (trip) => {
        if (trip.deletedAt) return <BinGoesLine deletedAt={trip.deletedAt} />
        const words = trip.startDate ? countdown(trip) : null
        if (readOnly) return words
        return <CountdownCell trip={trip} rows={tripRows} words={words ?? "None"} />
      },
    },
    { key: "days", label: "Days", className: COLUMN.days, cellClassName: "tabular-nums", cell: (trip) => <DaysCell trip={trip} rows={tripRows} readOnly={reads(trip)} /> },
    { key: "status", label: "Status", column: "preview", className: COLUMN.status, cell: (trip) => <StatusCell trip={trip} rows={tripRows} readOnly={reads(trip)} /> },
    { key: "rating", label: "Rating", className: COLUMN.rating, cell: (trip) => <RatingCell trip={trip} readOnly={reads(trip)} onRate={() => rate(trip)} /> },
  ]

  // Each row under every heading that holds it: a trip through two countries has one under each.
  const listGroups: ListGroup<TripListRow>[] | undefined = groups.some((group) => group.label)
    ? groups.map((group) => ({ key: group.key, label: group.label!, has: (trip) => group.rows.some((each) => each.id === trip.id) }))
    : undefined

  const typed = q.trim()
  const empty =
    q || tag ? (
      <NoMatchLine elsewhere={elsewhere} onClear={() => setListSearch({ q: undefined, tag: undefined })}>
        {typed ? `${elsewhere.length ? NO_MATCH[tab] : "No trips match"} "${typed}".` : elsewhere.length ? `${NO_MATCH[tab]}.` : "No trips have that tag."}
      </NoMatchLine>
    ) : tab === "bin" ? (
      `The Bin is empty. A deleted trip waits here for ${TRIP_BIN_DAYS} days.`
    ) : tab === "archived" ? (
      "No archived trips."
    ) : tab === "past" ? (
      "No past trips yet."
    ) : trips.length > 0 ? (
      "No upcoming trips."
    ) : (
      "No trips yet."
    )

  const middle = (
    <RecordsList<TripListRow, Column>
      name="travel-trips"
      list={list}
      rows={rows}
      tabs={
        <SectionTabs
          label="Which trips"
          value={tab}
          onValueChange={showTab}
          tabs={TRIP_TABS.map((value) => ({ value, label: TAB_LABELS[value], count: counts[value] }))}
        />
      }
      search={{ value: q, label: "Search trips by name, destination, country or tag" }}
      filter={
        <FilterPopover
          count={(tag ? 1 : 0) + (byCountry ? 1 : 0)}
          onClear={() => setListSearch({ tag: undefined, ...(byCountry ? { group: undefined } : {}) })}
          save={null}
          contentClassName="w-60"
        >
          {allTags.length === 0 && !tag ? (
            // A dropdown holding "All tags" alone filters nothing, so the Tags block's own line shows (Travel polish 4, part 28).
            <p className="text-sm text-muted-foreground">{NO_TAGS_LINE}</p>
          ) : (
            <FilterRow id="trips-tag" label="Tag">
              <Select value={tag || "all"} onValueChange={(value) => setListSearch({ tag: value === "all" ? undefined : value })}>
                <SelectTrigger id="trips-tag" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All tags</SelectItem>
                  {allTags.map((each) => (
                    <SelectItem key={each} value={each}>
                      {each}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterRow>
          )}
          {tab === "past" ? (
            <FilterRow id="trips-group" label="Group">
              <Select
                value={byCountry ? "country" : "year"}
                onValueChange={(value) => setListSearch({ group: value === "country" ? "country" : undefined })}
              >
                <SelectTrigger id="trips-group" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="year">By year</SelectItem>
                  <SelectItem value="country">By country</SelectItem>
                </SelectContent>
              </Select>
            </FilterRow>
          ) : null}
        </FilterPopover>
      }
      primary={readOnly ? null : <NewTrip usualCurrency={usualCurrency(trips)} />}
      main={{
        label: "Trip",
        key: "name",
        cell: (trip) => ({
          name: trip.name,
          lead: (
            <CoverImage
              url={trip.coverUrl}
              small
              className="size-7 shrink-0 rounded-md object-cover"
              fallback={
                <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                  <PlaneTakeoffIcon className="size-3.5" aria-hidden />
                </span>
              }
            />
          ),
          children: (
            <>
              {trip.country ? <CountryFlag code={trip.country} /> : null}
              {trip.destination ? (
                // Only where it takes nothing from the name.
                <span className="hidden min-w-0 truncate text-xs text-muted-foreground @5xl:inline">{trip.destination}</span>
              ) : null}
              {trip.tags.map((each) => (
                <Chip key={each} muted className="hidden shrink-0 @5xl:inline-flex">
                  {each}
                </Chip>
              ))}
              {reads(trip) ? null : <RenameCell name={trip.name} maxLength={TRIP_NAME_MAX} onSave={(name) => void tripRows.save(trip, { name })} />}
            </>
          ),
        }),
      }}
      columns={columns}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      onSortReset={() => setListSearch({ order: undefined, direction: undefined })}
      groups={listGroups}
      repeats={byCountry}
      folds={folds}
      actions={readOnly ? undefined : tripActions.actionsOf}
      rowButtons={false}
      onOpenAgain={(trip) => (trip.deletedAt ? undefined : tripActions.open(trip))}
      bulk={readOnly ? null : { actions: tripActions.bulk(selected, { bin: tab === "bin", archived: tab === "archived" }) }}
      empty={empty}
    />
  )

  return frame({
    ids,
    showMiddleFor: filterKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Trip",
      showLabel: "Show the trip",
      content: openTrip ? (
        <TripRecord key={openTrip.id} trip={openTrip} actions={tripActions.actionsOf(openTrip)} readFor={`${tripRows.version}\n${allTags.join("\n")}`} />
      ) : (
        <EmptyRecord
          title="Trip"
          icon={<PlaneTakeoffIcon aria-hidden />}
          line={trips.length ? "No trip is open." : "No trips yet."}
          hideLabel="Hide the trip"
        />
      ),
    },
    windows: (
      <>
        {tripRows.question}
        {tripActions.questions}
      </>
    ),
  })
}
