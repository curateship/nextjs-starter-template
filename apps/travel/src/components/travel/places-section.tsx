import * as React from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { BookmarkIcon, CalendarPlusIcon, ChevronDownIcon, MapPinIcon, ShapesIcon, Trash2Icon, Undo2Icon } from "lucide-react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmListHeader, CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { Chip, CrmGroupRow, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { AddManyToTrip, AddToTripAt } from "@/components/travel/add-to-trip"
import { HoldRows, holdMark } from "@/components/travel/hold-rows"
import { NewPlace } from "@/components/travel/new-place"
import { RatingValue } from "@/components/travel/stars"
import { BinGoesLine } from "@/components/travel/local-day"
import { NoMatchLine } from "@/components/travel/no-match-line"
import { goingPlace } from "@/components/travel/place-actions"
import { PicturesHeading, PlacePictures } from "@/components/travel/place-pictures"
import { reachItems } from "@/components/travel/place-reach"
import { PlaceRecord } from "@/components/travel/place-record"
import { PlacesMap, PlaceViewSwitch } from "@/components/travel/places-map"
import { SectionTabs } from "@/components/travel/section-tabs"
import {
  beenRows,
  BEFORE_TRAVEL,
  cardRow,
  countryGroupsOf,
  noteLine,
  placeFacts,
  rowHolds,
  rowRating,
  savedRow,
  visitCount,
  visitLine,
  type PlaceRow,
} from "@/lib/travel/trips-lists"
import { ActivityTypeIcon, TypeChip } from "@/components/travel/type-icon"
import { useOpenNext } from "@/components/travel/use-open-next"
import { useRememberedFolds } from "@/components/travel/use-remembered-folds"
import { useTravelOffline } from "@/components/travel/use-travel-offline"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell, TableGroupRow } from "@/components/ui/table"
import { changeSavedPlaceList, changeSavedPlacesType, editSavedPlace, loadSavedPlaces, type SavedPlace } from "@/lib/api/travel/saved-places"
import { loadTripPlaces, type TripPlace } from "@/lib/api/travel/trips-dashboard"
import { loadTrip, type TripListRow } from "@/lib/api/travel/trips"
import { getActivityTypes, type ActivityType } from "@/lib/api/travel/types"
import { describeBulkResult } from "@/lib/format/bulk-result"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useLoad } from "@/lib/hooks/use-load"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { PLACES_FOLDS_KEY, PLACES_VIEW_KEY } from "@/lib/travel/panel-keys"
import { cityOf, whereIs } from "@/lib/travel/city"
import { flagAndName } from "@/lib/travel/countries"
import { formatTripDates } from "@/lib/travel/dates"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { beenTo, placesOfTrip, tripsToFilterBy } from "@/lib/travel/places-filter"
import { TRIP_BIN_DAYS } from "@/lib/travel/trip-bin"
import {
  PLACE_SORT_LABELS,
  PLACE_TAB_LABELS,
  PLACE_TABS,
  PLACE_VIEWS,
  type PlaceGroup,
  type PlaceSort,
  type PlaceTab,
  type TripsSearch,
} from "@/lib/travel/trips-search"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** "newest" is no column: newest first shows no column as sorted. */
type PlaceColumn = "name" | "went" | "stars" | "been" | "newest"

/** One fold of the list; By country's hold a fold per city, whose rows are also in `rows`. */
type Fold = { key: string; label: string | null; rows: PlaceRow[]; cities?: Fold[] }

/** By trip's fold for places ticked Been here. */
const BEFORE = "before"
const NO_TYPE = "none"
const ANY = "any"

/** What a tab with no match says when another tab has one. */
const NO_MATCH: Record<PlaceTab, string> = {
  saved: "No saved places match.",
  again: "No Go again places match.",
  been: "No places you've been to match.",
  bin: "No places in the Bin match.",
}

/**
 * The Places section (Tyler, 12 Nov 2026): the person's places in one list,
 * where they were a window behind a button and a switch on a map.
 *
 * - **Tabs:** Saved (the saved places), Go again (every card ticked Would go
 *   again), Been (one row per place marked Done, with how many visits, since
 *   Travel features 6, part 15, and one per saved place ticked Been here,
 *   since Travel features 7, part 4) and Bin (saved places deleted in the
 *   last 30 days).
 * - **Header:** search, Mass select on Saved and the Bin, Filter (one type,
 *   one trip, Not been yet on Saved, folds by trip, by type or by country with
 *   its cities inside, and the order), List or Map, and New place on Saved. A
 *   fold left shut stays shut in this browser. With a trip picked the folds are
 *   what is on it and what isn't yet, in every view (Travel features 11, part 27).
 * - **Saved** says Been, with his latest stars, on the ones he has been to
 *   (Travel features 11, part 28).
 * - **Right-click** on a row has what its right panel has (Travel polish 7,
 *   part 23), with Mass select first on Saved and the Bin.
 * - **Pictures** (Travel features 11, part 20) and **Map** (Travel features 5,
 *   part 2): the same rows as cards or pins, on every tab but the Bin,
 *   remembered in this browser.
 * - **Right:** the place picked (`PlaceRecord`).
 */
export function PlacesSection({
  trips,
  search,
  frame,
  onSavedCount,
}: {
  trips: readonly TripListRow[]
  search: TripsSearch
  frame: CrmFrame
  /** How many saved places there are, for the Dashboards block's count. */
  onSavedCount: (count: number) => void
}) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const navigate = useNavigate()
  const tab: PlaceTab = search.tab ?? "saved"
  const q = search.q ?? ""
  const typeFilter = search.type ?? ""
  // Saved places come from no trip and have no stars, so Saved and the Bin offer neither. One picked on Go
  // again or Been stays in the address, off here and back on there (Travel polish 3, part 9).
  const fromTrips = tab === "again" || tab === "been"
  // The Bin's places are on no trip. A trip deleted or archived since is no filter.
  const forTrips = tripsToFilterBy(trips)
  const forTrip = tab === "bin" ? undefined : forTrips.find((trip) => trip.id === search.trip)
  const notBeen = tab === "saved" && search.been === "no"
  // The trip's two groups take the place of any other. The one picked comes back when the trip is cleared.
  const group: PlaceGroup | undefined = forTrip || (search.group === "trip" && !fromTrips) ? undefined : search.group
  const sort: PlaceSort | "newest" = fromTrips || search.sort === "name" ? (search.sort ?? "newest") : "newest"
  const folds = useRememberedFolds(PLACES_FOLDS_KEY)
  const [view, setView] = useRememberedChoice(PLACES_VIEW_KEY, "list", PLACE_VIEWS)
  // The Bin is always a list: its places wait to be put back or deleted, not visited.
  const showMap = view === "map" && tab !== "bin"
  const showPictures = view === "pictures" && tab !== "bin"
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  // The row whose menu's Add to a trip was picked, and where its box opens.
  const [adding, setAdding] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [purging, setPurging] = React.useState<SavedPlace[] | null>(null)
  const closingPurging = useLastValue(purging)
  const shownPurging = purging ?? closingPurging
  const [run, busy] = useAsyncAction(getTravelErrorMessage)

  // Every list is read at once, so each tab shows its count before it is picked, and again after a change.
  const [round, setRound] = React.useState(0)
  const reread = () => setRound((count) => count + 1)
  const saved = useLoad(() => loadSavedPlaces(), getTravelErrorMessage, { keys: [round], remember: "trips-saved-places" })
  const binned = useLoad(() => loadSavedPlaces({ inBin: true }), getTravelErrorMessage, {
    keys: [round],
    remember: "trips-binned-places",
  })
  const cards = useLoad(() => loadTripPlaces(), getTravelErrorMessage, { keys: [round], remember: "trips-trip-places" })
  const tripId = forTrip?.id
  const tripRead = useLoad(async () => (tripId ? loadTrip(tripId) : null), getTravelErrorMessage, { keys: [tripId, round] })
  // The page of the trip picked before is no answer for this one.
  const tripPage = tripRead.data?.trip.id === tripId ? tripRead.data : null
  const ofTrip = React.useMemo(() => (tripPage ? placesOfTrip(tripPage) : null), [tripPage])
  const been = React.useMemo(() => (saved.data && cards.data ? beenTo(saved.data, cards.data) : null), [cards.data, saved.data])
  const types = useLoad(getActivityTypes, getTravelErrorMessage, { remember: "trips-activity-types" })
  // Until the types are read no place is said to be of a type: only one whose type was removed is Other (Travel
  // polish 7, part 26).
  const typesRead = types.data !== null
  const typeList: readonly ActivityType[] = types.data ?? []
  const typeName = (typeId: string | null) => (typeId ? (typeList.find((type) => type.id === typeId)?.name ?? "Other") : "No type")

  const savedCount = saved.data?.length
  React.useEffect(() => {
    if (savedCount !== undefined) onSavedCount(savedCount)
  }, [onSavedCount, savedCount])

  const source =
    tripId && tripRead.error
      ? tripRead
      : tab === "saved"
        ? notBeen && cards.error
          ? cards
          : saved
        : tab === "bin"
          ? binned
          : tab === "again"
            ? cards
            : // Been is made of both.
              {
                error: cards.error ?? saved.error,
                retry: () => {
                  cards.retry()
                  saved.retry()
                },
              }
  // Every tab's places, each place once; null while a list is on its way.
  const lists = React.useMemo(() => {
    return {
      saved: saved.data?.map(savedRow) ?? null,
      again: cards.data?.filter((card) => card.goAgain).map(cardRow) ?? null,
      been: cards.data && saved.data ? beenRows(cards.data, saved.data) : null,
      bin: binned.data?.map(savedRow) ?? null,
    } satisfies Record<PlaceTab, PlaceRow[] | null>
  }, [binned.data, cards.data, saved.data])
  // Been by trip has a row under each trip a place was on. The tab still counts it once.
  // A filter that needs one more read waits for it, so nothing shows that is about to go.
  const filterRead = (!tripId || ofTrip !== null) && (!notBeen || been !== null)
  const all: PlaceRow[] | null = React.useMemo(
    () =>
      !filterRead ? null : tab === "been" && group === "trip" && cards.data && saved.data ? beenRows(cards.data, saved.data, true) : lists[tab],
    [cards.data, filterRead, group, lists, saved.data, tab]
  )

  const matches = React.useCallback(
    (row: PlaceRow) => {
      const facts = placeFacts(row)
      if (typeFilter && (typeFilter === NO_TYPE ? facts.typeId !== null : facts.typeId !== typeFilter)) return false
      if (ofTrip && ofTrip.where(row) === null) return false
      const needle = q.trim().toLowerCase()
      if (!needle) return true
      const words = [
        facts.title,
        facts.place?.name,
        facts.place?.address,
        // The country by its English name too, so "Japan" finds an address that says 日本 (Travel polish 8, part 23).
        whereIs(facts)?.name,
        cityOf(facts)?.name,
        ...(row.kind === "trip" ? row.visits.map((visit) => visit.tripName) : []),
      ]
      return words.join(" ").toLowerCase().includes(needle)
    },
    [ofTrip, q, typeFilter]
  )

  const rows = React.useMemo(() => {
    const list = (all ?? []).filter((row) => matches(row) && !(notBeen && been?.has(row.id)))
    const went = (row: PlaceRow) => (row.kind === "trip" ? row.card.tripStart : null)
    return [...list].sort((a, b) => {
      if (sort === "name") return placeFacts(a).title.localeCompare(placeFacts(b).title)
      if (sort === "stars") return (rowRating(b) ?? -1) - (rowRating(a) ?? -1) || placeFacts(a).title.localeCompare(placeFacts(b).title)
      if (sort === "last") return (went(b) ?? "").localeCompare(went(a) ?? "") || placeFacts(a).title.localeCompare(placeFacts(b).title)
      // Newest: as the server listed them.
      return 0
    })
  }, [all, been, matches, notBeen, sort])

  const tripName = forTrip?.name
  const groups = React.useMemo((): Fold[] => {
    if (ofTrip) {
      const on = rows.filter((row) => ofTrip.where(row) === "on")
      const off = rows.filter((row) => ofTrip.where(row) === "off")
      return [
        { key: "on-trip", label: `On ${tripName}`, rows: on },
        { key: "off-trip", label: "Not on it yet", rows: off },
      ].filter((fold) => fold.rows.length)
    }
    if (!group || (group === "type" && !typesRead)) return [{ key: "all", label: null, rows }]
    if (group === "country") {
      return countryGroupsOf(rows).map(({ country, cities }) => {
        const key = country === null ? "country" : `country:${country.name}`
        return {
          key,
          label: country === null ? "No country" : country.code ? flagAndName(country.code) : country.name,
          rows: cities.flatMap((each) => each.rows),
          // With no country there is no city to fold by.
          cities:
            country === null
              ? undefined
              : cities.map((each) => ({
                  key: each.city === null ? `${key}|city` : `${key}|city:${each.city}`,
                  label: each.city ?? "No city",
                  rows: each.rows,
                })),
        }
      })
    }
    const byKey = new Map<string, Fold>()
    for (const row of rows) {
      const [key, label] =
        group === "type"
          ? [placeFacts(row).typeId ?? NO_TYPE, typeName(placeFacts(row).typeId)]
          : row.kind === "trip"
            ? [row.card.tripId, row.card.tripName]
            : [BEFORE, BEFORE_TRAVEL]
      const held = byKey.get(key) ?? { key, label, rows: [] }
      held.rows.push(row)
      byKey.set(key, held)
    }
    // Before Travel is the earliest there is, so it is last whatever the order.
    return [...byKey.values()].sort((one, other) => Number(one.key === BEFORE) - Number(other.key === BEFORE))
    // `typeName` reads `typeList`, which is in the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group, ofTrip, rows, tripName, typeList, typesRead])

  /** The rows a fold shows: none while it is shut, and none of a city's that is shut inside it. */
  const showing = (fold: Fold): PlaceRow[] =>
    fold.label && folds.folded(fold.key) ? [] : (fold.cities?.flatMap(showing) ?? fold.rows)
  const ids = groups.flatMap(showing).map((row) => row.id)
  const openNext = useOpenNext(
    groups.flatMap((fold) => fold.rows).map((row) => row.id),
    ids
  )
  // The visit in the address may be an older one, or under another trip's fold.
  const openRow =
    (all ?? []).find((row) => row.id === search.open) ?? (all ?? []).find((row) => rowHolds(row, search.open)) ?? null

  // The right panel is never left empty: once the tab's list is read, a tab,
  // filter or search that leaves the open place out opens the first row.
  const firstId = (ofTrip ? groups[0]?.rows : rows)?.[0]?.id
  const openInList = Boolean(search.open && rows.some((row) => row === openRow))
  // A place just made opens before the list has read it again, so it waits for it.
  const [awaiting, setAwaiting] = React.useState<string>()
  if (awaiting && (all ?? []).some((row) => row.id === awaiting)) setAwaiting(undefined)
  const listRead = all !== null && !awaiting
  React.useEffect(() => {
    if (listRead && firstId && !openInList) setListSearch({ open: firstId })
  }, [firstId, listRead, openInList, setListSearch])
  // Only a row pressed brings the right panel to the front on a phone.
  const [pressedId, setPressedId] = React.useState<string>()
  const pick = (id: string) => {
    setPressedId(id)
    setOpen(id)
  }

  // With no signal every change is off (Travel features part 10).
  const readOnly = useTravelOffline()
  // The map and the pictures have no rows to tick.
  const canMassSelect = !readOnly && !showMap && !showPictures && (tab === "saved" || tab === "bin")
  const listShown = `${tab}|${q}|${typeFilter}|${tripId ?? ""}|${notBeen}`
  useClearSelectionOnListChange(selection.setSelected, listShown)
  // In the order they are listed, which is the order Add to a trip copies them in.
  const selectedSaved = groups
    .flatMap((fold) => fold.rows)
    .filter((row): row is Extract<PlaceRow, { kind: "saved" }> => row.kind === "saved" && selection.selected.has(row.id))
    .map((row) => row.saved)
  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  /** Into the bin, back out, or gone for good, in one request; the ones refused are said. */
  async function change(places: SavedPlace[], how: "bin" | "restore" | "purge") {
    let gone: string[] = []
    const ok = await run(async () => {
      const { done, skipped } = await changeSavedPlaceList(
        places.map((place) => place.id),
        how
      )
      gone = done
      if (skipped.length) {
        showErrorToast(
          describeBulkResult({
            done: done.length,
            kept: skipped.length,
            one: "place",
            many: "places",
            verb: how === "bin" ? "moved to the bin" : how === "restore" ? "put back" : "deleted for good",
          })
        )
      }
    })
    if (!ok) return
    selection.clear()
    setPurging(null)
    await openNext(gone)
    reread()
  }

  /** Change type, for the ticked places in one request. */
  async function changeType(places: SavedPlace[], typeId: string | null) {
    const ok = await run(async () => {
      const { done, skipped } = await changeSavedPlacesType(
        places.map((place) => place.id),
        typeId
      )
      saved.setData((current) => current?.map((place) => (done.includes(place.id) ? { ...place, typeId } : place)) ?? current)
      if (skipped.length) {
        showErrorToast(describeBulkResult({ done: done.length, kept: skipped.length, one: "place", many: "places", verb: "changed" }))
      }
    })
    if (ok) selection.clear()
  }

  /** A change made in the right panel. One that takes the place off this tab opens the next one first. */
  async function keep(id: string, leaves: boolean, put: () => void) {
    if (leaves) await openNext([id])
    put()
  }

  /** The name written in the right panel's header. It throws once the error is said, which keeps the box open. */
  async function rename(place: SavedPlace, title: string) {
    const answer = await editSavedPlace({ savedPlaceId: place.id, title }).catch((error: unknown) => {
      showErrorToast(getTravelErrorMessage(error))
      throw error
    })
    saved.setData((current) => current?.map((each) => (each.id === place.id ? { ...each, title } : each)) ?? current)
    return answer?.onTrips ?? null
  }

  const actionsFor = (row: PlaceRow): RowMenuItem[] => {
    if (row.kind !== "saved") return []
    if (row.saved.deletedAt) {
      return [
        { label: "Put back", icon: <Undo2Icon className="size-4" />, onSelect: () => void change([row.saved], "restore") },
        { label: "Delete for good", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setPurging([row.saved]) },
      ]
    }
    return [{ label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => void change([row.saved], "bin") }]
  }

  /** A row's right-click menu: what its right panel's foot has. The Bin keeps to its own two. */
  const menuFor = (row: PlaceRow): RowMenuItem[] => {
    return [
      ...(tab === "bin" ? [] : reachItems(placeFacts(row))),
      ...(!readOnly && goingPlace(row)
        ? [{ label: "Add to a trip", icon: <CalendarPlusIcon className="size-4" />, onSelect: () => setAdding(rightClick) }]
        : []),
      ...(readOnly ? [] : actionsFor(row)),
    ]
  }

  const showTab = (next: string) => {
    setMassSelect(false)
    setListSearch({ tab: next === "saved" ? undefined : next })
  }
  // The other tabs the same search and type find something on.
  const elsewhere = PLACE_TABS.filter((value) => value !== tab)
    .map((value) => ({
      label: PLACE_TAB_LABELS[value],
      count: value === "bin" && ofTrip ? 0 : (lists[value]?.filter((row) => matches(row) && !(value === "saved" && search.been === "no" && been?.has(row.id))).length ?? 0),
      onOpen: () => showTab(value),
    }))
    .filter((other) => other.count > 0)

  // The list's loading, failed and empty lines, which the map shows too.
  const emptyState =
    all === null ? (
      source.error ? (
        <ErrorRow message={source.error} onRetry={source.retry} className="py-0" />
      ) : (
        <LoadingRow label="Loading the places…" className="py-0" />
      )
    ) : rows.length > 0 ? null : q || typeFilter || notBeen || (forTrip && ofTrip?.hasCity) ? (
      <NoMatchLine elsewhere={elsewhere} onClear={() => setListSearch({ q: undefined, type: undefined, trip: undefined, been: undefined })}>
        {elsewhere.length
          ? NO_MATCH[tab]
          : q
            ? "No places match that search."
            : typeFilter
              ? "No places have that type."
              : notBeen
                ? "You've been to every place here."
                : `No places here are on ${tripName} or in its cities.`}
      </NoMatchLine>
    ) : forTrip ? (
      <NoCityLine trip={forTrip} />
    ) : tab === "saved" ? (
      <EmptyLine>
        {"No saved places yet. Right-click an activity, or open its ⋮, and pick Save to Places. Or make one with New place."}
      </EmptyLine>
    ) : tab === "again" ? (
      <EmptyLine>{"Nothing here yet. Tick Would go again on an activity you've done."}</EmptyLine>
    ) : tab === "been" ? (
      <EmptyLine>{"Nothing here yet. Mark an activity Done on a trip, or tick Been here on a saved place, to see it here."}</EmptyLine>
    ) : (
      <EmptyLine>{`The bin is empty. A deleted place waits here for ${TRIP_BIN_DAYS} days.`}</EmptyLine>
    )

  // A failed reload keeps the old places and says so over them (Travel polish 8, part 20). A first load that fails
  // says so in the list itself, and one error is enough.
  const stale = all === null ? null : source.error ? source : types.error ? types : null

  const ticking = massSelect && canMassSelect
  const columns: React.ComponentProps<typeof CrmTable<PlaceColumn>>["columns"] = [
    { key: "name", label: "Place", column: "main", className: "min-w-40" },
    fromTrips
      ? { key: "went", label: "Trip", column: "preview" }
      : { key: "where", label: tab === "bin" ? "Deleted" : "Address", column: "preview", sortable: false },
    { key: "type", label: "Type", column: "preview", className: "hidden md:hidden @xl:table-cell", sortable: false },
    ...(fromTrips
      ? [{ key: "stars" as const, label: "Stars", column: "meta" as const, className: "hidden md:hidden @2xl:table-cell" }]
      : tab === "saved"
        ? [{ key: "been" as const, label: "Been", column: "meta" as const, className: "hidden md:hidden @lg:table-cell", sortable: false }]
        : []),
  ]

  /** The list's middle column: the trip and day on Go again and Been, when it goes on the Bin, else the address. */
  const secondLine = (row: PlaceRow) => {
    if (row.kind === "trip") return visitLine(row.card, visitCount(row))
    if (fromTrips) return BEFORE_TRAVEL
    if (row.saved.deletedAt) return <BinGoesLine deletedAt={row.saved.deletedAt} />
    return row.saved.place?.address ?? "No address"
  }

  const drawRow = (row: PlaceRow) => {
    const facts = placeFacts(row)
    const type = facts.typeId ? (typeList.find((one) => one.id === facts.typeId) ?? null) : null
    return (
      <CrmTableRow
        key={row.id}
        open={row === openRow}
        label={facts.title}
        tick={canMassSelect ? { shown: massSelect, ticked: selection.selected.has(row.id), onToggle: () => selection.toggle(row.id) } : null}
        onOpen={() => pick(row.id)}
        onRightClick={canMassSelect || menuFor(row).length ? (x, y) => setRightClick({ id: row.id, x, y }) : undefined}
      >
        <MainCell name={facts.title} line={noteLine(row) ?? undefined} lead={<ActivityTypeIcon type={type} />}>
          {/* Where there is no room for the Been column, as on a phone. */}
          {tab === "saved" ? <BeenMark been={been?.get(row.id)} className="shrink-0 text-xs text-muted-foreground @lg:hidden" /> : null}
          <span hidden {...holdMark(row.id)} />
        </MainCell>
        <TableCell column="preview">
          <span className="block max-w-64 truncate text-muted-foreground">{secondLine(row)}</span>
        </TableCell>
        <TableCell column="preview" className="hidden md:hidden @xl:table-cell">
          {type ? <TypeChip type={type} /> : typesRead ? <Chip muted>{typeName(facts.typeId)}</Chip> : null}
        </TableCell>
        {fromTrips ? (
          <TableCell column="mutedMeta" className="hidden md:hidden @2xl:table-cell">
            <RatingValue rating={rowRating(row)} />
          </TableCell>
        ) : tab === "saved" ? (
          <TableCell column="mutedMeta" className="hidden md:hidden @lg:table-cell">
            <BeenMark been={been?.get(row.id)} />
          </TableCell>
        ) : null}
      </CrmTableRow>
    )
  }

  const addingRow = adding ? (all ?? []).find((row) => row.id === adding.id) : undefined
  const going = addingRow && !readOnly ? goingPlace(addingRow) : null

  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <CrmListHeader
        tabs={
          <>
            <PanelReopenButton side="left" label="Show the page" />
            <SectionTabs
              label="Which places"
              value={tab}
              onValueChange={showTab}
              tabs={PLACE_TABS.map((value) => ({
                value,
                label: PLACE_TAB_LABELS[value],
                count: lists[value]?.length,
              }))}
            />
          </>
        }
        end={<PanelReopenButton side="right" label="Show the place" />}
        selected={
          massSelect && selectedSaved.length ? (
            <SelectedMenu
              count={selectedSaved.length}
              busy={busy}
              onClear={selection.clear}
              pages={{
                type: {
                  title: "Change type",
                  content: (menu) => (
                    <ScrollArea viewportClassName="max-h-72">
                      {[...typeList, null].map((type) => (
                        <SelectedMenuRow
                          key={type?.id ?? NO_TYPE}
                          onClick={() => {
                            menu.close()
                            void changeType(selectedSaved, type?.id ?? null)
                          }}
                        >
                          <ActivityTypeIcon type={type} />
                          <span className="truncate">{type?.name ?? "No type"}</span>
                        </SelectedMenuRow>
                      ))}
                    </ScrollArea>
                  ),
                },
                trip: {
                  title: "Add to a trip",
                  content: (menu) => (
                    <AddManyToTrip
                      trips={trips}
                      places={selectedSaved.flatMap((place) => goingPlace(savedRow(place)) ?? [])}
                      onDone={() => {
                        menu.close()
                        selection.clear()
                      }}
                    />
                  ),
                },
              }}
              main={(menu) =>
                tab === "bin" ? (
                  <>
                    <SelectedMenuRow
                      onClick={() => {
                        menu.close()
                        void change(selectedSaved, "restore")
                      }}
                    >
                      <Undo2Icon className="size-4 text-muted-foreground" />
                      Put back
                    </SelectedMenuRow>
                    <SelectedMenuRow
                      className="text-destructive"
                      onClick={() => {
                        menu.close()
                        setPurging(selectedSaved)
                      }}
                    >
                      <Trash2Icon className="size-4" />
                      Delete for good
                    </SelectedMenuRow>
                  </>
                ) : (
                  <>
                    <SelectedMenuRow page="trip" onClick={() => menu.step("trip")}>
                      <CalendarPlusIcon className="size-4 text-muted-foreground" />
                      Add to a trip
                    </SelectedMenuRow>
                    <SelectedMenuRow page="type" onClick={() => menu.step("type")}>
                      <ShapesIcon className="size-4 text-muted-foreground" />
                      Change type
                    </SelectedMenuRow>
                    <SelectedMenuRow
                      className="text-destructive"
                      onClick={() => {
                        menu.close()
                        void change(selectedSaved, "bin")
                      }}
                    >
                      <Trash2Icon className="size-4" />
                      Delete
                    </SelectedMenuRow>
                  </>
                )
              }
            />
          ) : null
        }
        menuLabel="More for places"
        search={{
          name: "place-search",
          label: "Search places by name, address or trip",
          placeholder: "Search places",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={canMassSelect ? { on: massSelect, onToggle: () => toggleMassSelect() } : null}
        filter={
          <FilterPopover
            count={(typeFilter ? 1 : 0) + (forTrip ? 1 : 0) + (notBeen ? 1 : 0) + (group ? 1 : 0) + (sort === "newest" ? 0 : 1)}
            onClear={() =>
              setListSearch({
                type: undefined,
                ...(forTrip ? { trip: undefined } : {}),
                ...(notBeen ? { been: undefined } : {}),
                ...(group ? { group: undefined } : {}),
                ...(sort === "newest" ? {} : { sort: undefined }),
              })
            }
            save={null}
            contentClassName="w-64"
          >
            <FilterRow id="places-type" label="Type">
              <Select value={typeFilter || ANY} onValueChange={(value) => setListSearch({ type: value === ANY ? undefined : value })}>
                <SelectTrigger id="places-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY}>Every type</SelectItem>
                  {typeList.map((type) => (
                    <SelectItem key={type.id} value={type.id}>
                      <span className="flex items-center gap-2">
                        <ActivityTypeIcon type={type} />
                        {type.name}
                      </span>
                    </SelectItem>
                  ))}
                  <SelectItem value={NO_TYPE}>No type</SelectItem>
                </SelectContent>
              </Select>
            </FilterRow>
            {tab === "bin" || !forTrips.length ? null : (
              <FilterRow id="places-trip" label="Trip">
                <Select value={tripId ?? ANY} onValueChange={(value) => setListSearch({ trip: value === ANY ? undefined : value })}>
                  <SelectTrigger id="places-trip" className="w-full">
                    {/* The list tells two trips of one name apart by their dates; the picked one keeps its name alone. */}
                    <SelectValue>{tripName ?? "Every trip"}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ANY}>Every trip</SelectItem>
                    {forTrips.map((trip) => (
                      <SelectItem key={trip.id} value={trip.id} textValue={trip.name}>
                        <span className="grid min-w-0">
                          <span className="truncate">{trip.name}</span>
                          <span className="truncate text-xs text-muted-foreground">{formatTripDates(trip.startDate, trip.days) ?? "No dates"}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FilterRow>
            )}
            {forTrip ? null : (
              <FilterRow id="places-group" label="Group">
                <Select
                  value={group ?? "none"}
                  onValueChange={(value) => setListSearch({ group: value === "none" ? undefined : value })}
                >
                  <SelectTrigger id="places-group" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No groups</SelectItem>
                    {fromTrips ? <SelectItem value="trip">By trip</SelectItem> : null}
                    <SelectItem value="type">By type</SelectItem>
                    <SelectItem value="country">By country</SelectItem>
                  </SelectContent>
                </Select>
              </FilterRow>
            )}
            <FilterRow id="places-sort" label="Order">
              <Select value={sort} onValueChange={(value) => setListSearch({ sort: value === "newest" ? undefined : value })}>
                <SelectTrigger id="places-sort" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(fromTrips ? (["newest", "name", "stars", "last"] as const) : (["newest", "name"] as const)).map((value) => (
                    <SelectItem key={value} value={value}>
                      {PLACE_SORT_LABELS[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterRow>
            {tab === "saved" ? (
              <div className="flex items-center gap-2">
                <Checkbox id="places-not-been" checked={notBeen} onCheckedChange={(on) => setListSearch({ been: on === true ? "no" : undefined })} />
                <Label htmlFor="places-not-been" className="font-normal">
                  Not been yet
                </Label>
              </div>
            ) : null}
          </FilterPopover>
        }
        view={
          tab === "bin" ? null : (
            <PlaceViewSwitch
              value={view}
              onChange={(next) => {
                if (next !== "list") {
                  selection.clear()
                  setMassSelect(false)
                }
                setView(next)
              }}
            />
          )
        }
        primary={
          tab === "saved" && !readOnly ? (
            <NewPlace
              types={typeList}
              onAdded={reread}
              onMade={async (id) => {
                setAwaiting(id)
                reread()
                setPressedId(id)
                await navigate({ to: ".", search: (was: Record<string, unknown>) => ({ ...was, open: id }) })
              }}
            />
          ) : null
        }
      />
      {stale ? <ErrorRow message={stale.error} onRetry={stale.retry} className="shrink-0 border-b p-3" /> : null}
      {forTrip && ofTrip && !ofTrip.hasCity && rows.length ? (
        <div className="shrink-0 border-b px-4 py-2 text-sm text-muted-foreground">
          <NoCityLine trip={forTrip} />
        </div>
      ) : null}
      {showMap ? (
        <PlacesMap rows={rows} types={typeList} openId={openRow?.id} empty={emptyState} narrowed={Boolean(all?.length)} onPick={pick} />
      ) : showPictures ? (
        <HoldRows onHold={setRightClick}>
          <ScrollArea className="min-h-0 flex-1" viewportClassName="h-full">
            {emptyState ? <div className="p-3 text-sm text-muted-foreground">{emptyState}</div> : null}
            {/* Only a trip's two groups show here; the other folds are the list's. */}
            {(ofTrip ? groups : [{ key: "all", label: null, rows }]).map((fold) => (
              <section key={fold.key} aria-label={fold.label ?? undefined}>
                {fold.label ? <PicturesHeading label={fold.label} count={fold.rows.length} /> : null}
                <PlacePictures
                  items={fold.rows.map((row) => {
                    const facts = placeFacts(row)
                    return {
                      id: row.id,
                      title: facts.title,
                      photoUrl: facts.photoUrl,
                      type: typeList.find((each) => each.id === facts.typeId),
                      line: cityOf(facts)?.name ?? null,
                      rating: row.kind === "saved" ? (been?.get(row.id)?.rating ?? null) : rowRating(row),
                    }
                  })}
                  openId={openRow?.id}
                  onPick={pick}
                  onRightClick={setRightClick}
                />
              </section>
            ))}
          </ScrollArea>
        </HoldRows>
      ) : (
        <HoldRows onHold={setRightClick}>
          <CrmTable<PlaceColumn>
            columns={columns}
            sort={sort === "stars" ? "stars" : sort === "last" ? "went" : sort === "name" ? "name" : "newest"}
            direction={sort === "name" ? "asc" : "desc"}
            onSort={(column) => {
              const next: PlaceSort | undefined = column === "stars" ? "stars" : column === "went" ? "last" : "name"
              // Pressing the column already sorting goes back to newest first.
              setListSearch({ sort: next === sort ? undefined : next })
            }}
            actions={false}
            select={
              ticking
                ? { noun: "places", disabled: ids.length === 0, checked: selection.selectAllState(ids), onToggle: () => selection.toggleVisible(ids) }
                : null
            }
            empty={emptyState}
          >
            {groups.map((each) => {
              const shut = each.label !== null && folds.folded(each.key)
              return (
                <React.Fragment key={each.key}>
                  {each.label ? (
                    <CrmGroupRow label={each.label} count={each.rows.length} folded={shut} onToggle={() => folds.toggle(each.key)} />
                  ) : null}
                  {shut
                    ? null
                    : each.cities
                      ? each.cities.map((city) => (
                          <React.Fragment key={city.key}>
                            <CityRow
                              label={city.label ?? ""}
                              count={city.rows.length}
                              colSpan={columns.length + (ticking ? 1 : 0)}
                              folded={folds.folded(city.key)}
                              onToggle={() => folds.toggle(city.key)}
                            />
                            {showing(city).map(drawRow)}
                          </React.Fragment>
                        ))
                      : each.rows.map(drawRow)}
                </React.Fragment>
              )
            })}
          </CrmTable>
        </HoldRows>
      )}
      {rightClick ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={canMassSelect ? { on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) } : null}
          items={(() => {
            const row = (all ?? []).find((each) => each.id === rightClick.id)
            return row ? menuFor(row) : []
          })()}
          onClose={() => setRightClick(null)}
        />
      ) : null}
      {adding && going ? (
        <AddToTripAt
          // Never the menu's own key: they are side by side, and React then leaves the menu on screen.
          key={`add-${adding.id}-${adding.x}-${adding.y}`}
          at={adding}
          trips={trips}
          place={going}
          onClose={() => setAdding(null)}
        />
      ) : null}
    </div>
  )

  return frame({
    ids,
    // Until the tab's list is read, its rows are not known, so nothing opens by itself.
    showMiddleFor: listShown,
    showRightFor: pressedId && pressedId === search.open ? pressedId : undefined,
    middle,
    right: {
      label: "Place",
      showLabel: "Show the place",
      content: openRow ? (
        <PlaceRecord
          row={openRow}
          types={typeList}
          trips={trips}
          busy={busy}
          actions={actionsFor(openRow)}
          onSavedChange={(id: string, change: Partial<SavedPlace>) =>
            void keep(id, tab === "been" && change.been === false, () =>
              saved.setData((current) => current?.map((place) => (place.id === id ? { ...place, ...change } : place)) ?? current)
            )
          }
          onRename={rename}
          onTripsChanged={reread}
          onCardChange={(next: TripPlace) =>
            void keep(next.id, tab === "again" && !next.goAgain, () =>
              cards.setData((current) => current?.map((card) => (card.id === next.id ? next : card)) ?? current)
            )
          }
        />
      ) : (
        <EmptyRecord
          title="Place"
          icon={tab === "saved" ? <BookmarkIcon aria-hidden /> : <MapPinIcon aria-hidden />}
          loading={all === null && !source.error}
          line={all && all.length === 0 ? "Places show here once there are some." : "Click a place to see it here."}
          hideLabel="Hide the place"
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={purging !== null}
        onOpenChange={(open) => {
          if (!open) setPurging(null)
        }}
        title={
          shownPurging && shownPurging.length === 1
            ? `Delete ${shownPurging[0].title} for good?`
            : `Delete ${shownPurging?.length ?? 0} places for good?`
        }
        description={
          shownPurging && shownPurging.length > 1
            ? "They go at once and can't be put back. Copies already on a trip stay."
            : "It goes at once and can't be put back. Copies already on a trip stay."
        }
        confirmLabel="Delete for good"
        destructive
        loading={busy}
        onConfirm={() => {
          if (purging) void change(purging, "purge")
        }}
      />
    ),
  })
}

/** Saved's mark on a place he has been to: his latest stars after it, when he gave any (Travel features 11, part 28). */
function BeenMark({ been, className }: { been: { rating: number | null } | undefined; className?: string }) {
  if (!been) return null
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      Been
      {been.rating === null ? null : <RatingValue rating={been.rating} />}
    </span>
  )
}

/** A trip picked in Filter that nothing gives a city, so nothing can be said to be in it. */
function NoCityLine({ trip }: { trip: Pick<TripListRow, "id" | "name"> }) {
  return (
    <span className="flex flex-wrap items-center justify-between gap-2">
      <span>{trip.name} has no city yet</span>
      <Button asChild variant="outline" size="sm">
        <Link to="/trips/$tripId" params={{ tripId: trip.id }}>
          Open trip
        </Link>
      </Button>
    </span>
  )
}

/** A city's heading inside its country's fold: the shell's group heading, one step further in. */
function CityRow({
  label,
  count,
  colSpan,
  folded,
  onToggle,
}: {
  label: string
  count: number
  colSpan: number
  folded: boolean
  onToggle: () => void
}) {
  return (
    <TableGroupRow colSpan={colSpan} inset="2rem" label={label} className="cursor-pointer select-none" onClick={onToggle}>
      <span className="text-muted-foreground">{count}</span>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={folded ? `Open ${label}` : `Fold ${label}`}
        aria-expanded={!folded}
        className="opacity-0 group-hover/table-group:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
        onClick={(event) => {
          event.stopPropagation()
          onToggle()
        }}
      >
        <ChevronDownIcon className={cn("size-3.5 transition-transform", folded && "-rotate-90")} />
      </Button>
    </TableGroupRow>
  )
}

/** The table's empty line wraps onto more lines on a phone instead of running off the edge. */
function EmptyLine({ children }: { children: React.ReactNode }) {
  return <span className="block whitespace-normal">{children}</span>
}
