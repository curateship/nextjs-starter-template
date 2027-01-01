import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowUpRightIcon,
  CopyIcon,
  PlaneTakeoffIcon,
  PlusIcon,
  Trash2Icon,
  Undo2Icon,
} from "lucide-react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmListHeader, CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { Chip, CrmGroupRow, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { PanelReopenButton, useShutRightPanel } from "@/components/shared/three-panels"
import { RatingValue } from "@/components/travel/stars"
import { CoverImage } from "@/components/travel/cover-image"
import { CountryFlag } from "@/components/travel/country-flag"
import { CopyTripDialog } from "@/components/travel/copy-trip-dialog"
import { BinGoesLine } from "@/components/travel/local-day"
import { NewTripDialog } from "@/components/travel/new-trip-dialog"
import { NoMatchLine } from "@/components/travel/no-match-line"
import { SectionTabs } from "@/components/travel/section-tabs"
import { TripRecord } from "@/components/travel/trip-record"
import { useOpenNext } from "@/components/travel/use-open-next"
import { useRememberedFolds } from "@/components/travel/use-remembered-folds"
import { useTripBin } from "@/components/travel/use-trip-bin"
import { useTravelOffline } from "@/components/travel/use-travel-offline"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import { archiveTrip } from "@/lib/api/travel/trip-admin"
import { purgeTripById, restoreTripById, type TripListRow } from "@/lib/api/travel/trips"
import { describeBulkResult } from "@/lib/format/bulk-result"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useSelection } from "@/lib/hooks/use-selection"
import { recordShowsBesideList, useWideScreen } from "@/lib/layout/wide-screen"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { countdown, formatTripDates } from "@/lib/travel/dates"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { TRIP_STATUS_DOT, TRIP_STATUS_LABEL } from "@/lib/travel/rules"
import { TRIP_BIN_DAYS } from "@/lib/travel/trip-bin"
import { countryName } from "@/lib/travel/countries"
import { tripsFoldsKey } from "@/lib/travel/panel-keys"
import { MONTH_GROUPS, monthGroupOf, NO_TAGS_LINE, tabOf, tripCountryGroupsOf, usualCurrency, yearGroupsOf } from "@/lib/travel/trips-lists"
import { TRIP_TABS, type TripTab, type TripsSearch } from "@/lib/travel/trips-search"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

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
  dates: "w-px max-w-none min-w-44",
  countdown: "w-px max-w-none hidden pl-0 md:hidden @xl:table-cell",
  status: "hidden md:hidden @2xl:table-cell",
  days: "hidden md:hidden @min-[47rem]:table-cell",
  rating: "hidden md:hidden @min-[53rem]:table-cell",
}

/** What a tab with no match says when another tab has one. */
const NO_MATCH: Record<TripTab, string> = {
  upcoming: "No upcoming trips match.",
  past: "No past trips match.",
  archived: "No archived trips match.",
  bin: "No trips in the Bin match.",
}

/** Hands the table whether the right panel is shut, which only what is drawn inside the frame can read. */
function InsideFrame({ children }: { children: (rightShut: boolean) => React.ReactNode }) {
  return children(useShutRightPanel() !== null)
}

/**
 * The Trips section (Tyler, 12 Nov 2026): every trip of the person signed
 * in, in the dashboard's one header and table shape.
 *
 * - **Header:** Upcoming, Past, Archived and Bin as tabs with their counts;
 *   then search, Mass select and Filter (one tag, and on Past how it folds)
 *   as buttons of their own,
 *   never in a ⋮ (Tyler: "Search and mass select as well as bin is no longer
 *   goes into the dropdown"), and New trip, which opens the New trip window.
 * - **Table:** each trip's cover, name, destination and tags, its dates, the
 *   countdown, days, status and the average of its stars. Upcoming folds
 *   into This month, Next month, Later and No dates, and Past by year
 *   (Travel features 6, part 16) or by country, where a trip through two has a
 *   row under each (Travel features 8, part 2). Pressing the trip
 *   already on the right opens its page.
 * - **Right:** the picked trip (`TripRecord`), with Copy, Archive and Delete
 *   at its foot, so the table has no actions column.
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
  const router = useRouter()
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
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
  const [creating, setCreating] = React.useState(false)
  const [copying, setCopying] = React.useState<TripListRow | null>(null)
  // Delete for good, from the Bin: the one delete that asks first.
  const [purging, setPurging] = React.useState<TripListRow[] | null>(null)
  const closingPurging = useLastValue(purging)
  const shownPurging = purging ?? closingPurging
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [run, running] = useAsyncAction(getTravelErrorMessage)
  const tripBin = useTripBin()
  const busy = running || tripBin.busy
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
  const ids = idsOf(groups.filter((group) => !folds.folded(group.key)))
  const openNext = useOpenNext(idsOf(groups), ids)
  const openId = search.open
  const openTrip = trips.find((trip) => trip.id === openId) ?? null

  // The right panel is never left empty: a tab, tag or search that leaves the
  // open trip out of the list opens the list's first row instead.
  const firstId = groups[0]?.rows[0]?.id
  const openInList = Boolean(openId && rows.some((trip) => trip.id === openId))
  React.useEffect(() => {
    if (firstId && !openInList) setListSearch({ open: firstId })
  }, [firstId, openInList, setListSearch])
  // Only a row pressed brings the right panel to the front on a phone; one
  // opened by itself waits behind its pill.
  const [pressedId, setPressedId] = React.useState<string>()
  const pick = (id: string) => {
    setPressedId(id)
    setOpen(id)
  }

  const openTripPage = (trip: TripListRow) => void navigate({ to: "/trips/$tripId", params: { tripId: trip.id } })

  // Where one panel shows at a time, a trip opened by itself hasn't been seen on the right yet.
  const wide = useWideScreen()
  /**
   * A press on a trip's row: the first shows it on the right, and one on the
   * trip already there opens its page (Tyler, 18 Dec 2026: "When a trip is
   * selected, clicking on it again opens up the trip page"). With the right
   * panel shut, a press on that trip shows it first (the frame opens the
   * panel; Tyler, 27 Dec 2026), and the next opens its page. A trip in the Bin
   * has no page. Where one panel shows at a time, under 1000px, a trip picked
   * by itself has not been seen yet, so its first press shows it too.
   */
  const pressTrip = (trip: TripListRow, rightShut: boolean) => {
    if (trip.id !== openId) pick(trip.id)
    else if (rightShut || (!wide && !recordShowsBesideList() && pressedId !== trip.id)) setPressedId(trip.id)
    else if (!trip.deletedAt) openTripPage(trip)
  }

  useClearSelectionOnListChange(selection.setSelected, `${tab}|${q}|${tag}`)
  const selected = trips.filter((trip) => selection.selected.has(trip.id))
  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  async function binTrips(list: TripListRow[]) {
    if (await tripBin.binTrips(list, { onGone: openNext })) selection.clear()
  }

  /**
   * Runs one change on each picked trip, carrying on past a trip that fails, then
   * says how many didn't go through (UI standard, tables: describeBulkResult).
   * True when every trip went (Travel polish part 8). Each of these takes its
   * trips off the tab, so the row after them opens.
   */
  async function eachTrip(list: TripListRow[], change: (trip: TripListRow) => Promise<unknown>, verb: string) {
    const done: string[] = []
    let failed = 0
    const ok = await run(async () => {
      for (const trip of list) {
        try {
          await change(trip)
          done.push(trip.id)
        } catch (error) {
          // One trip on its own says why it failed, not "0 of 1".
          if (list.length === 1) throw error
          failed += 1
        }
      }
    })
    if (!ok) return false
    if (failed) showErrorToast(describeBulkResult({ done: done.length, kept: failed, one: "trip", many: "trips", verb }))
    selection.clear()
    await openNext(done)
    await router.invalidate()
    return failed === 0
  }

  /** Put back from the Bin, to the tab each came from. */
  const restoreTrips = (list: TripListRow[]) => eachTrip(list, (trip) => restoreTripById(trip.id), "put back")

  /** Delete for good, from the Bin, after the confirm. */
  async function purgeTrips(list: TripListRow[]) {
    // The window stays open, its button working, until every trip has gone.
    await eachTrip(list, (trip) => purgeTripById(trip.id), "deleted for good")
    setPurging(null)
  }

  const setArchived = (list: TripListRow[], archived: boolean) =>
    eachTrip(list, (trip) => archiveTrip(trip.id, archived), archived ? "archived" : "brought back")

  /** What a trip can do, for its right-click menu and the right panel's foot. */
  const actionsFor = (trip: TripListRow): RowMenuItem[] =>
    trip.deletedAt
      ? [
          { label: "Put back", icon: <Undo2Icon className="size-4" />, onSelect: () => void restoreTrips([trip]) },
          { label: "Delete for good", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setPurging([trip]) },
        ]
      : [
          { label: "Open trip", icon: <ArrowUpRightIcon className="size-4" />, onSelect: () => openTripPage(trip) },
          { label: "Copy", icon: <CopyIcon className="size-4" />, onSelect: () => setCopying(trip) },
          trip.archived
            ? { label: "Bring back", icon: <ArchiveRestoreIcon className="size-4" />, onSelect: () => void setArchived([trip], false) }
            : { label: "Archive", icon: <ArchiveIcon className="size-4" />, onSelect: () => void setArchived([trip], true) },
          { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => void binTrips([trip]) },
        ]

  const middle = (rightShut: boolean) => (
    <div
      className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card"
      // A press leaves the cursor on the row, so Enter there is a second press; with the right panel shut it goes in.
      // Taken on the way down to the row: the shell's row answers Enter too, and the trip would be pressed twice.
      onKeyDownCapture={(event) => {
        if (event.key !== "Enter" || massSelect || !openTrip) return
        if (!(event.target instanceof HTMLTableRowElement) || event.target.getAttribute("aria-current") !== "true") return
        event.preventDefault()
        event.stopPropagation()
        if (rightShut && !openTrip.deletedAt) openTripPage(openTrip)
        else pressTrip(openTrip, rightShut)
      }}
    >
      <CrmListHeader
        tabs={
          <>
            <PanelReopenButton side="left" label="Show the page" />
            <SectionTabs
              label="Which trips"
              value={tab}
              onValueChange={showTab}
              tabs={TRIP_TABS.map((value) => ({
                value,
                label: TAB_LABELS[value],
                count: counts[value],
              }))}
            />
          </>
        }
        end={<PanelReopenButton side="right" label="Show the trip" />}
        selected={
          massSelect && selected.length ? (
            <SelectedMenu
              count={selected.length}
              busy={busy}
              onClear={selection.clear}
              pages={{}}
              main={(menu) =>
                tab === "bin" ? (
                  <>
                    <SelectedMenuRow onClick={() => {
                      menu.close()
                      void restoreTrips(selected)
                    }}>
                      <Undo2Icon className="size-4 text-muted-foreground" />
                      Put back
                    </SelectedMenuRow>
                    <SelectedMenuRow onClick={() => {
                      menu.close()
                      setPurging(selected)
                    }} className="text-destructive">
                      <Trash2Icon className="size-4" />
                      Delete for good
                    </SelectedMenuRow>
                  </>
                ) : (
                  <>
                    <SelectedMenuRow onClick={() => {
                      menu.close()
                      void setArchived(selected, tab !== "archived")
                    }}>
                      {tab === "archived" ? (
                        <ArchiveRestoreIcon className="size-4 text-muted-foreground" />
                      ) : (
                        <ArchiveIcon className="size-4 text-muted-foreground" />
                      )}
                      {tab === "archived" ? "Bring back" : "Archive"}
                    </SelectedMenuRow>
                    <SelectedMenuRow onClick={() => {
                      menu.close()
                      void binTrips(selected)
                    }} className="text-destructive">
                      <Trash2Icon className="size-4" />
                      Delete
                    </SelectedMenuRow>
                  </>
                )
              }
            />
          ) : null
        }
        menuLabel="More for trips"
        search={{
          name: "trip-search",
          label: "Search trips by name, destination, country or tag",
          placeholder: "Search trips",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={readOnly ? null : { on: massSelect, onToggle: () => toggleMassSelect() }}
        filter={
          <FilterPopover
            count={(tag ? 1 : 0) + (byCountry ? 1 : 0)}
            onClear={() => setListSearch({ tag: undefined, ...(byCountry ? { group: undefined } : {}) })}
            save={null}
            contentClassName="w-60"
          >
            {allTags.length === 0 && !tag ? (
              // A dropdown holding "Every tag" alone filters nothing, so the Tags block's own line shows (Travel polish 4, part 28).
              <p className="text-sm text-muted-foreground">{NO_TAGS_LINE}</p>
            ) : (
              <FilterRow id="trips-tag" label="Tag">
                <Select value={tag || "all"} onValueChange={(value) => setListSearch({ tag: value === "all" ? undefined : value })}>
                  <SelectTrigger id="trips-tag" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Every tag</SelectItem>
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
        primary={
          readOnly ? null : (
            <DashboardToolbarButton type="button" onClick={() => setCreating(true)}>
              <PlusIcon className="size-4" />
              <span className="@max-3xl:sr-only">New trip</span>
            </DashboardToolbarButton>
          )
        }
      />
      <CrmTable<Column>
        columns={[
          { key: "name", label: "Trip", column: "main", className: "min-w-40" },
          // As wide as its longest dates, so none is cut short.
          { key: "start", label: "Dates", column: "preview", className: COLUMN.dates },
          // Its order is the Dates', so its heading sorts nothing.
          { key: "countdown", label: "Countdown", column: "preview", sortable: false, className: COLUMN.countdown },
          { key: "days", label: "Days", column: "meta", className: COLUMN.days },
          { key: "status", label: "Status", column: "preview", className: COLUMN.status },
          { key: "rating", label: "Rating", column: "meta", className: COLUMN.rating },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        actions={false}
        select={
          massSelect
            ? {
                noun: "trips",
                disabled: ids.length === 0,
                checked: selection.selectAllState(ids),
                onToggle: () => selection.toggleVisible(ids),
              }
            : null
        }
        empty={
          rows.length > 0
            ? null
            : q || tag
              ? (
                  <NoMatchLine elsewhere={elsewhere} onClear={() => setListSearch({ q: undefined, tag: undefined })}>
                    {elsewhere.length ? NO_MATCH[tab] : q ? "No trips match that search." : "No trips have that tag."}
                  </NoMatchLine>
                )
              : tab === "bin"
                ? `The bin is empty. A deleted trip waits here for ${TRIP_BIN_DAYS} days.`
                : tab === "archived"
                  ? "No archived trips."
                  : tab === "past"
                    ? "No past trips yet."
                    : trips.length > 0
                      ? "No upcoming trips."
                      : "No trips yet. Make one with New trip."
        }
      >
        {groups.map((group) => (
          <React.Fragment key={group.key}>
            {group.label ? (
              <CrmGroupRow
                label={group.label}
                count={group.rows.length}
                folded={folds.folded(group.key)}
                onToggle={() => folds.toggle(group.key)}
              />
            ) : null}
            {group.label && folds.folded(group.key)
              ? null
              : group.rows.map((trip) => (
                  <CrmTableRow
                    key={trip.id}
                    open={trip.id === openId}
                    label={trip.name}
                    tick={{ shown: massSelect, ticked: selection.selected.has(trip.id), onToggle: () => selection.toggle(trip.id) }}
                    onOpen={() => pressTrip(trip, rightShut)}
                    onRightClick={readOnly ? undefined : (x, y) => setRightClick({ id: trip.id, x, y })}
                  >
                    <MainCell
                      name={trip.name}
                      lead={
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
                      }
                    >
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
                    </MainCell>
                    <TableCell column="preview" className={COLUMN.dates}>
                      {formatTripDates(trip.startDate, trip.days) ?? "No dates"}
                    </TableCell>
                    <TableCell column="preview" className={COLUMN.countdown}>
                      {trip.deletedAt ? (
                        <BinGoesLine deletedAt={trip.deletedAt} />
                      ) : trip.startDate ? (
                        <span className={cn(countdown(trip) === "on now" && "font-medium text-foreground")}>{countdown(trip)}</span>
                      ) : null}
                    </TableCell>
                    <TableCell column="mutedMeta" className={cn("tabular-nums", COLUMN.days)}>
                      {trip.days}
                    </TableCell>
                    <TableCell column="preview" className={COLUMN.status}>
                      <Chip muted>
                        <span className="inline-flex items-center gap-1.5">
                          <span aria-hidden className={cn("size-2 shrink-0 rounded-full", TRIP_STATUS_DOT[trip.status])} />
                          {TRIP_STATUS_LABEL[trip.status]}
                        </span>
                      </Chip>
                    </TableCell>
                    <TableCell column="mutedMeta" className={COLUMN.rating}>
                      <RatingValue rating={trip.rating} />
                    </TableCell>
                  </CrmTableRow>
                ))}
          </React.Fragment>
        ))}
      </CrmTable>
      {rightClick ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={(() => {
            const trip = trips.find((each) => each.id === rightClick.id)
            return trip ? actionsFor(trip) : []
          })()}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  return frame({
    ids,
    showMiddleFor: `${tab}|${q}|${tag}`,
    showRightFor: pressedId && pressedId === search.open ? pressedId : undefined,
    middle: <InsideFrame>{middle}</InsideFrame>,
    right: {
      label: "Trip",
      showLabel: "Show the trip",
      content: openTrip ? (
        <TripRecord key={openTrip.id} trip={openTrip} busy={busy} actions={actionsFor(openTrip)} readFor={allTags.join("\n")} />
      ) : (
        <EmptyRecord
          title="Trip"
          icon={<PlaneTakeoffIcon aria-hidden />}
          line={trips.length ? "Click a trip to see it here." : "Make a trip with New trip to see it here."}
          hideLabel="Hide the trip"
        />
      ),
    },
    windows: (
      <>
        <NewTripDialog open={creating} usualCurrency={usualCurrency(trips)} onClose={() => setCreating(false)} />
        <CopyTripDialog trip={copying} onClose={() => setCopying(null)} />
        <ConfirmDialog
          open={purging !== null}
          onOpenChange={(open) => {
            if (!open) setPurging(null)
          }}
          title={
            shownPurging && shownPurging.length === 1
              ? `Delete ${shownPurging[0].name} for good?`
              : `Delete ${shownPurging?.length ?? 0} trips for good?`
          }
          description={
            shownPurging && shownPurging.length > 1
              ? "They go at once, with every activity and note on them, and can't be put back."
              : "It goes at once, with every activity and note on it, and can't be put back."
          }
          confirmLabel="Delete for good"
          destructive
          loading={busy}
          onConfirm={() => {
            if (purging) void purgeTrips(purging)
          }}
        />
      </>
    ),
  })
}
