import * as React from "react"
import { createPortal } from "react-dom"
import { Link, useNavigate } from "@tanstack/react-router"
import { BookmarkIcon, CalendarPlusIcon, MapPinIcon, ShapesIcon, Trash2Icon, Undo2Icon } from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmWideRow } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { FilterPopover } from "@/components/shared/filter-popover"
import type { RecordAction } from "@/components/shared/record-footer"
import { type BulkPick, BulkPickRows, type ListColumn, RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { AddManyToTrip, addToTripAction } from "@/components/travel/add-to-trip"
import { RenameCell, TypeCell } from "@/components/travel/cells"
import { HoldRows, holdMark } from "@/components/shared/hold-rows"
import { BinGoesLine } from "@/components/travel/local-day"
import { NewPlace } from "@/components/travel/new-place"
import { NoMatchLine } from "@/components/travel/no-match-line"
import { goingPlace } from "@/components/travel/place-actions"
import { AddressCell, BeenCell, BeenMark, PlaceRatingCell, usePlaceRows, VisitCell } from "@/components/travel/place-cells"
import { PicturesHeading, PlacePictures } from "@/components/travel/place-pictures"
import { reachActions } from "@/components/travel/place-reach"
import { PlaceRecord } from "@/components/travel/place-record"
import { PlacesMap, PlaceViewSwitch } from "@/components/travel/places-map"
import { SectionTabs } from "@/components/shared/section-tabs"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useOpenNext } from "@/components/travel/use-open-next"
import { useRememberedFolds } from "@/components/travel/use-remembered-folds"
import { useTravelOffline } from "@/components/travel/use-travel-offline"
import { useTypesRound } from "@/components/travel/use-types-round"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { changeSavedPlaceList, changeSavedPlacesType, editSavedPlace, loadSavedPlaces, type SavedPlace } from "@/lib/api/travel/saved-places"
import { loadTripPlaces, type TripPlace } from "@/lib/api/travel/trips-dashboard"
import { loadTrip, type TripListRow } from "@/lib/api/travel/trips"
import { getActivityTypes, type ActivityType } from "@/lib/api/travel/types"
import { describeBulkResult } from "@/lib/format/bulk-result"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useLoad } from "@/lib/hooks/use-load"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { cityOf, whereIs } from "@/lib/travel/city"
import { flagAndName } from "@/lib/travel/countries"
import { formatTripDates } from "@/lib/travel/dates"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { PLACES_FOLDS_KEY, PLACES_VIEW_KEY } from "@/lib/travel/panel-keys"
import { beenTo, placesOfTrip, tripsToFilterBy } from "@/lib/travel/places-filter"
import { ACTIVITY_NAME_MAX } from "@/lib/travel/rules"
import { TRIP_BIN_DAYS } from "@/lib/travel/trip-bin"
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
  type PlaceRow,
} from "@/lib/travel/trips-lists"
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

/** "newest" is no column: newest first shows no column as sorted. */
type PlaceColumn = "name" | "went" | "where" | "type" | "stars" | "been" | "newest"

/** One fold of the list; By country's hold a fold per city, whose rows are also in `rows`. */
type Fold = { key: string; label: string | null; rows: PlaceRow[]; cities?: Fold[] }

/** By trip's fold for places ticked Been here. */
const BEFORE = "before"
const NO_TYPE = "none"
const ANY = "any"

/** What a tab with no match says when another tab has one, before what was typed. */
const NO_MATCH: Record<PlaceTab, string> = {
  saved: "No saved places match",
  again: "No Go again places match",
  been: "No places you've been to match",
  bin: "No places in the Bin match",
}

/** What a tab with nothing in it says. */
const NOTHING_HERE: Record<PlaceTab, string> = {
  saved: "No saved places yet.",
  again: "No places ticked Would go again yet.",
  been: "No places you've been to yet.",
  bin: `The Bin is empty. A deleted place waits here for ${TRIP_BIN_DAYS} days.`,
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
 * - **The list** is the shell's (`RecordsList`, Travel trips 4, part 9), with
 *   Mass select on Saved and the Bin. Every value changes in its cell, and one
 *   a trip decides opens that trip (`place-cells.tsx`).
 * - **Filter:** one type, one trip, been or not on Saved, folds by trip, by
 *   type or by country with its cities inside, and the order. A fold left shut
 *   stays shut in this browser. With a trip picked the folds are what is on it
 *   and what isn't yet, in every view (Travel features 11, part 27).
 * - **Saved** says Been, with his latest stars, on the ones he has been to
 *   (Travel features 11, part 28).
 * - **Right-click** on a row, a picture or a line under the map has what its
 *   right panel has (Travel polish 7, part 23).
 * - **Pictures** (Travel features 11, part 20) and **Map** (Travel features 5,
 *   part 2): the same rows as cards or pins, on every tab but the Bin,
 *   remembered in this browser.
 * - **Right:** the place picked (`PlaceRecord`).
 */
export function PlacesSection({
  trips,
  search,
  frame,
  addSpot = null,
  onSavedCount,
}: {
  trips: readonly TripListRow[]
  search: TripsSearch
  frame: CrmFrame
  /** Where the left panel's + goes. */
  addSpot?: HTMLElement | null
  /** How many saved places there are, for the Dashboards block's count. */
  onSavedCount: (count: number) => void
}) {
  const setListSearch = useListSearchNavigate()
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
  const beenFilter = tab === "saved" ? search.been : undefined
  // The trip's two groups take the place of any other. The one picked comes back when the trip is cleared.
  const group: PlaceGroup | undefined = forTrip || (search.group === "trip" && !fromTrips) ? undefined : search.group
  const sort: PlaceSort | "newest" = fromTrips || search.sort === "name" ? (search.sort ?? "newest") : "newest"
  const folds = useRememberedFolds(PLACES_FOLDS_KEY)
  const [view, setView] = useRememberedChoice(PLACES_VIEW_KEY, "list", PLACE_VIEWS)
  // The Bin is always a list: its places wait to be put back or deleted, not visited.
  const showMap = view === "map" && tab !== "bin"
  const showPictures = view === "pictures" && tab !== "bin"
  const [purging, setPurging] = React.useState<SavedPlace[] | null>(null)
  const closingPurging = useLastValue(purging)
  const shownPurging = purging ?? closingPurging
  const [run, busy] = useAsyncAction(getTravelErrorMessage)

  // Every list is read at once, so each tab shows its count before it is picked, and again after a change.
  const [round, setRound] = React.useState(0)
  const reread = () => setRound((count) => count + 1)
  // A type removed in the left ⋮ moves its places to another, so they are read again with the types.
  const typesRound = useTypesRound()
  const saved = useLoad(() => loadSavedPlaces(), getTravelErrorMessage, {
    keys: [round, typesRound],
    remember: "trips-saved-places",
  })
  const binned = useLoad(() => loadSavedPlaces({ inBin: true }), getTravelErrorMessage, {
    keys: [round, typesRound],
    remember: "trips-binned-places",
  })
  const cards = useLoad(() => loadTripPlaces(), getTravelErrorMessage, {
    keys: [round, typesRound],
    remember: "trips-trip-places",
  })
  const tripId = forTrip?.id
  const tripRead = useLoad(async () => (tripId ? loadTrip(tripId) : null), getTravelErrorMessage, {
    keys: [tripId, round, typesRound],
  })
  // The page of the trip picked before is no answer for this one.
  const tripPage = tripRead.data?.trip.id === tripId ? tripRead.data : null
  const ofTrip = React.useMemo(() => (tripPage ? placesOfTrip(tripPage) : null), [tripPage])
  const been = React.useMemo(() => (saved.data && cards.data ? beenTo(saved.data, cards.data) : null), [cards.data, saved.data])
  const types = useLoad(getActivityTypes, getTravelErrorMessage, {
    keys: [typesRound],
    remember: "trips-activity-types",
  })
  // Until the types are read no place is said to be of a type: only one whose type was removed is Other (Travel
  // polish 7, part 26).
  const typesRead = types.data !== null
  const typeList: readonly ActivityType[] = types.data ?? []
  const typeOf = (typeId: string | null) => typeList.find((type) => type.id === typeId) ?? null
  const typeName = (typeId: string | null) => (typeId ? (typeOf(typeId)?.name ?? "Other") : "No type")

  const savedCount = saved.data?.length
  React.useEffect(() => {
    if (savedCount !== undefined) onSavedCount(savedCount)
  }, [onSavedCount, savedCount])

  const source =
    tripId && tripRead.error
      ? tripRead
      : tab === "saved"
        ? beenFilter && cards.error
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
  const filterRead = (!tripId || ofTrip !== null) && (!beenFilter || been !== null)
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

  /** Saved's Been row in Filter. */
  const fitsBeen = (row: PlaceRow) => !search.been || Boolean(been?.has(row.id)) === (search.been === "yes")
  const rows = React.useMemo(() => {
    const list = (all ?? []).filter((row) => matches(row) && (!beenFilter || Boolean(been?.has(row.id)) === (beenFilter === "yes")))
    const went = (row: PlaceRow) => (row.kind === "trip" ? row.card.tripStart : null)
    return [...list].sort((a, b) => {
      if (sort === "name") return placeFacts(a).title.localeCompare(placeFacts(b).title)
      if (sort === "stars") return (rowRating(b) ?? -1) - (rowRating(a) ?? -1) || placeFacts(a).title.localeCompare(placeFacts(b).title)
      if (sort === "last") return (went(b) ?? "").localeCompare(went(a) ?? "") || placeFacts(a).title.localeCompare(placeFacts(b).title)
      // Newest: as the server listed them.
      return 0
    })
  }, [all, been, beenFilter, matches, sort])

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
  const listed = groups.flatMap((fold) => fold.rows)
  const openNext = useOpenNext(
    listed.map((row) => row.id),
    ids
  )
  // The visit in the address may be an older one, or under another trip's fold.
  const openRow =
    (all ?? []).find((row) => row.id === search.open) ?? (all ?? []).find((row) => rowHolds(row, search.open)) ?? null

  // With no signal every change is off (Travel features part 10).
  const readOnly = useTravelOffline()
  // The map and the pictures have no rows to tick.
  const canMassSelect = !readOnly && !showMap && !showPictures && (tab === "saved" || tab === "bin")
  const listShown = `${tab}|${q}|${typeFilter}|${tripId ?? ""}|${beenFilter ?? ""}`
  const work = useRecordWork({ describeError: getTravelErrorMessage, refresh: async () => reread() })
  // A place just made opens before the list has read it again, so it waits for it.
  const [madeId, setMadeId] = React.useState<string>()
  const list = useRecordsList({
    noun: { one: "place", many: "places" },
    rows: listed.map((row) => ({ id: row.id, name: placeFacts(row).title })),
    // Select all ticks the rows in view, never those under a shut heading.
    tickable: ids,
    // One that has left the tab has nothing to draw on the right, so its row goes too.
    openId: openRow?.id ?? (search.open === madeId ? madeId : undefined),
    filterKey: listShown,
    // The kept copy may hold a place deleted since, so the order starts again once all three are read.
    listKey: `${listShown}|${group ?? ""}|${sort}|${saved.fresh && binned.fresh && cards.fresh}`,
    work: { ...work, busy },
    describeError: getTravelErrorMessage,
  })
  const { selection, setMenuAt } = list
  // In the order they are listed, which is the order Add to a trip copies them in.
  const selectedSaved = listed.flatMap((row) => (row.kind === "saved" && selection.selected.has(row.id) ? [row.saved] : []))
  const stopSelecting = () => {
    if (list.selecting) list.toggleSelecting()
  }

  // The right panel is never left empty: once the tab's list is read, a tab,
  // filter or search that leaves the open place out opens the first row.
  const firstId = listed[0]?.id
  const openInList = Boolean(search.open && openRow && rows.includes(openRow))
  const [awaiting, setAwaiting] = React.useState<string>()
  if (awaiting && (all ?? []).some((row) => row.id === awaiting)) setAwaiting(undefined)
  const listRead = all !== null && !awaiting
  React.useEffect(() => {
    if (listRead && firstId && !openInList) setListSearch({ open: firstId })
  }, [firstId, listRead, openInList, setListSearch])

  const { setData: setSaved } = saved
  const changeSaved = React.useCallback(
    (id: string, change: Partial<SavedPlace>) =>
      setSaved((current) => current?.map((place) => (place.id === id ? { ...place, ...change } : place)) ?? current),
    [setSaved]
  )
  const placeRows = usePlaceRows({
    onSavedChange: changeSaved,
    onCardChange: (id, change) => cards.setData((current) => current?.map((card) => (card.id === id ? { ...card, ...change } : card)) ?? current),
    onCopied: reread,
  })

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
            verb: how === "bin" ? "moved to the Bin" : how === "restore" ? "put back" : "deleted for good",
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
    changeSaved(place.id, { title })
    return answer?.onTrips ?? null
  }

  /** What can be done to a place, for its panel's foot and its row's right-click. */
  const actionsOf = (row: PlaceRow): RecordAction[] => {
    if (readOnly) return []
    if (row.kind === "saved" && row.saved.deletedAt) {
      return [
        { tick: "restore", label: "Put back", icon: Undo2Icon, primary: true, act: () => void change([row.saved], "restore") },
        { tick: "purge", label: "Delete for good", short: "Delete", icon: Trash2Icon, destructive: true, act: () => setPurging([row.saved]) },
      ]
    }
    const going = goingPlace(row)
    return [
      ...(going ? [addToTripAction(trips, going)] : []),
      ...(row.kind === "saved"
        ? [{ tick: "delete", label: "Delete", icon: Trash2Icon, destructive: true, act: () => void change([row.saved], "bin") }]
        : []),
    ]
  }

  /** A row's right-click menu: how to reach the place, then what its panel's foot has. The Bin keeps to its own two. */
  const menuFor = (row: PlaceRow): RecordAction[] => [...(tab === "bin" ? [] : reachActions(placeFacts(row))), ...actionsOf(row)]

  /** A new place opens on Saved, whichever tab the left panel's + was clicked on. */
  async function openMade(id: string) {
    setAwaiting(id)
    setMadeId(id)
    reread()
    await navigate({ to: ".", search: (was: Record<string, unknown>) => ({ ...was, tab: undefined, open: id }) })
  }

  const showTab = (next: string) => {
    stopSelecting()
    setListSearch({ tab: next === "saved" ? undefined : next })
  }
  // The other tabs the same search and type find something on.
  const elsewhere = PLACE_TABS.filter((value) => value !== tab)
    .map((value) => ({
      label: PLACE_TAB_LABELS[value],
      count: value === "bin" && ofTrip ? 0 : (lists[value]?.filter((row) => matches(row) && (value !== "saved" || fitsBeen(row))).length ?? 0),
      onOpen: () => showTab(value),
    }))
    .filter((other) => other.count > 0)

  // The list's loading, failed and empty lines, which the map shows too.
  const typed = q.trim()
  const emptyState =
    all === null ? (
      source.error ? (
        <ErrorRow message={source.error} onRetry={source.retry} className="py-0" />
      ) : (
        <LoadingRow label="Loading the places…" className="py-0" />
      )
    ) : rows.length > 0 ? null : q || typeFilter || beenFilter || (forTrip && ofTrip?.hasCity) ? (
      <NoMatchLine elsewhere={elsewhere} onClear={() => setListSearch({ q: undefined, type: undefined, trip: undefined, been: undefined })}>
        {typed
          ? `${elsewhere.length ? NO_MATCH[tab] : "No places match"} "${typed}".`
          : elsewhere.length
            ? `${NO_MATCH[tab]}.`
            : typeFilter
              ? "No places have that type."
              : beenFilter === "no"
                ? "You've been to every place here."
                : beenFilter === "yes"
                  ? "You haven't been to any place here."
                  : `No places here are on ${tripName} or in its cities.`}
      </NoMatchLine>
    ) : forTrip ? (
      <NoCityLine trip={forTrip} />
    ) : (
      // It wraps onto more lines on a phone instead of running off the edge.
      <span className="block whitespace-normal">{NOTHING_HERE[tab]}</span>
    )

  // A failed reload keeps the old places and says so over them (Travel polish 8, part 20). A first load that fails
  // says so in the list itself, and one error is enough.
  const stale = all === null ? null : source.error ? source : types.error ? types : null

  const noCity = forTrip && ofTrip && !ofTrip.hasCity && rows.length ? forTrip : null

  /** In the Bin and with no signal every cell only reads. */
  const reads = readOnly || tab === "bin"
  const columns: ListColumn<PlaceRow, PlaceColumn>[] = [
    fromTrips
      ? { key: "went", label: "Trip", column: "preview", className: "table-cell", cell: (row) => <VisitCell row={row} readOnly={reads} /> }
      : {
          key: "where",
          label: tab === "bin" ? "Deleted" : "Address",
          column: "preview",
          className: "table-cell",
          sortable: false,
          cell: (row) =>
            row.kind !== "saved" ? null : row.saved.deletedAt ? (
              <BinGoesLine deletedAt={row.saved.deletedAt} />
            ) : (
              <AddressCell place={row.saved} rows={placeRows} readOnly={reads} />
            ),
        },
    {
      key: "type",
      label: "Type",
      column: "preview",
      className: "hidden md:hidden @xl:table-cell",
      sortable: false,
      cell: (row) => {
        if (!typesRead) return null
        const { title, typeId } = placeFacts(row)
        const type = typeOf(typeId)
        return (
          <TypeCell
            title={title}
            type={type}
            types={typeList}
            removed={typeId !== null && !type}
            readOnly={reads}
            onPick={(next) => placeRows.save(row, { typeId: next })}
          />
        )
      },
    },
    ...(fromTrips
      ? [
          {
            key: "stars" as const,
            label: "Rating",
            className: "hidden md:hidden @2xl:table-cell",
            cell: (row: PlaceRow) => <PlaceRatingCell row={row} rows={placeRows} readOnly={reads} />,
          },
        ]
      : tab === "saved"
        ? [
            {
              key: "been" as const,
              label: "Been",
              className: "hidden md:hidden @lg:table-cell",
              sortable: false,
              // Which ones he has been to is read from his trips, so nothing is said until it is.
              cell: (row: PlaceRow) =>
                been && row.kind === "saved" ? <BeenCell place={row.saved} been={been.get(row.id)} rows={placeRows} readOnly={reads} /> : null,
            },
          ]
        : []),
  ]

  const picks: (BulkPick | RecordAction)[] = [
    {
      key: "trip",
      label: "Add to a trip",
      icon: CalendarPlusIcon,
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
    {
      key: "type",
      label: "Change type",
      icon: ShapesIcon,
      content: (menu) => (
        <BulkPickRows
          menu={menu}
          rows={[null, ...typeList].map((type) => ({
            key: type?.id ?? NO_TYPE,
            value: type?.id ?? null,
            label: (
              <>
                <ActivityTypeIcon type={type} />
                <span className="truncate">{type?.name ?? "None"}</span>
              </>
            ),
          }))}
          onPick={(typeId) => void changeType(selectedSaved, typeId)}
        />
      ),
    },
  ]
  const bulk =
    tab === "bin"
      ? {
          actions: [
            { tick: "restore", label: "Put back", icon: Undo2Icon, act: () => void change(selectedSaved, "restore") },
            { tick: "purge", label: "Delete for good", icon: Trash2Icon, destructive: true, act: () => setPurging(selectedSaved) },
          ],
        }
      : { picks, actions: [{ tick: "delete", label: "Delete", icon: Trash2Icon, destructive: true, act: () => void change(selectedSaved, "bin") }] }

  const staleLine = stale ? <ErrorRow message={stale.error} onRetry={stale.retry} className="py-0" /> : null
  /** Over the pictures and the map, where the list has them as its first rows. */
  const over = (
    <>
      {staleLine ? <div className="shrink-0 border-b p-3">{staleLine}</div> : null}
      {noCity ? (
        <div className="shrink-0 border-b px-4 py-2 text-sm text-muted-foreground">
          <NoCityLine trip={noCity} />
        </div>
      ) : null}
    </>
  )
  const body = showMap ? (
    <>
      {over}
      <PlacesMap
        rows={rows}
        types={typeList}
        openId={openRow?.id}
        empty={emptyState}
        narrowed={Boolean(all?.length)}
        onPick={list.open}
        onRightClick={setMenuAt}
      />
    </>
  ) : showPictures ? (
    <>
      {over}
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
                  type: typeOf(facts.typeId),
                  line: cityOf(facts)?.name ?? null,
                  rating: row.kind === "saved" ? (been?.get(row.id)?.rating ?? null) : rowRating(row),
                }
              })}
              openId={openRow?.id}
              onPick={list.open}
              onRightClick={setMenuAt}
            />
          </section>
        ))}
      </ScrollArea>
    </>
  ) : undefined

  const listGroup = (fold: Fold) => ({ key: fold.key, label: fold.label ?? "", has: (row: PlaceRow) => fold.rows.some((each) => each.id === row.id) })
  const middle = (
    <HoldRows onHold={setMenuAt}>
      <RecordsList<PlaceRow, PlaceColumn>
        name="travel-places"
        list={list}
        rows={listed}
        tabs={
          <SectionTabs
            label="Which places"
            wideAt="5xl"
            value={tab}
            onValueChange={showTab}
            tabs={PLACE_TABS.map((value) => ({ value, label: PLACE_TAB_LABELS[value], count: lists[value]?.length }))}
          />
        }
        search={{ value: q, label: "Search places by name, address or trip" }}
        filter={
          <FilterPopover
            count={(typeFilter ? 1 : 0) + (forTrip ? 1 : 0) + (beenFilter ? 1 : 0) + (group ? 1 : 0) + (sort === "newest" ? 0 : 1)}
            onClear={() =>
              setListSearch({
                type: undefined,
                ...(forTrip ? { trip: undefined } : {}),
                ...(beenFilter ? { been: undefined } : {}),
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
                  <SelectItem value={ANY}>All types</SelectItem>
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
                    <SelectValue>{tripName ?? "All trips"}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ANY}>All trips</SelectItem>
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
            {tab === "saved" ? (
              <FilterRow id="places-been" label="Been">
                <Select value={beenFilter ?? ANY} onValueChange={(value) => setListSearch({ been: value === ANY ? undefined : value })}>
                  <SelectTrigger id="places-been" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ANY}>Been or not</SelectItem>
                    <SelectItem value="no">Not been yet</SelectItem>
                    <SelectItem value="yes">Been</SelectItem>
                  </SelectContent>
                </Select>
              </FilterRow>
            ) : null}
            {forTrip ? null : (
              <FilterRow id="places-group" label="Group">
                <Select value={group ?? "none"} onValueChange={(value) => setListSearch({ group: value === "none" ? undefined : value })}>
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
          </FilterPopover>
        }
        view={
          tab === "bin" ? null : (
            <PlaceViewSwitch
              value={view}
              onChange={(next) => {
                if (next !== "list") stopSelecting()
                setView(next)
              }}
            />
          )
        }
        primary={tab === "saved" && !readOnly ? <NewPlace types={typeList} onAdded={reread} onMade={openMade} /> : null}
        main={{
          label: "Place",
          key: "name",
          cell: (row) => {
            const { title, typeId } = placeFacts(row)
            return {
              name: title,
              line: noteLine(row) ?? undefined,
              lead: <ActivityTypeIcon type={typeOf(typeId)} />,
              children: (
                <>
                  {/* Where there is no room for the Been column, as on a phone. */}
                  {tab === "saved" ? (
                    <BeenMark been={been?.get(row.id)} className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground @lg:hidden" />
                  ) : null}
                  {reads ? null : <RenameCell name={title} maxLength={ACTIVITY_NAME_MAX} onSave={(name) => void placeRows.save(row, { title: name })} />}
                  <span hidden {...holdMark(row.id)} />
                </>
              ),
            }
          },
        }}
        columns={columns}
        sort={sort === "stars" ? "stars" : sort === "last" ? "went" : sort === "name" ? "name" : "newest"}
        direction={sort === "name" ? "asc" : "desc"}
        onSort={(column) => {
          const next: PlaceSort = column === "stars" ? "stars" : column === "went" ? "last" : "name"
          // Pressing the column already sorting goes back to newest first.
          setListSearch({ sort: next === sort ? undefined : next })
        }}
        onSortReset={() => setListSearch({ sort: undefined })}
        groups={groups.some((fold) => fold.label) ? groups.map((fold) => ({ ...listGroup(fold), groups: fold.cities?.map(listGroup) })) : undefined}
        folds={folds}
        above={
          body === undefined && (staleLine || noCity) ? (
            <>
              {staleLine ? <CrmWideRow>{staleLine}</CrmWideRow> : null}
              {noCity ? (
                <CrmWideRow>
                  <NoCityLine trip={noCity} />
                </CrmWideRow>
              ) : null}
              {emptyState ? <CrmWideRow>{emptyState}</CrmWideRow> : null}
            </>
          ) : undefined
        }
        actions={menuFor}
        rowButtons={false}
        bulk={canMassSelect ? bulk : null}
        empty={emptyState}
        body={body}
      />
      {addSpot && !readOnly ? createPortal(<NewPlace left types={typeList} onAdded={reread} onMade={openMade} />, addSpot) : null}
    </HoldRows>
  )

  return frame({
    ids,
    // Until the tab's list is read, its rows are not known, so nothing opens by itself.
    showMiddleFor: listShown,
    showRightFor: list.showRightFor ?? (madeId && madeId === search.open ? madeId : undefined),
    middle,
    right: {
      label: "Place",
      showLabel: "Show the place",
      content: openRow ? (
        <PlaceRecord
          row={openRow}
          types={typeList}
          actions={actionsOf(openRow)}
          onSavedChange={(id: string, change: Partial<SavedPlace>) =>
            void keep(id, tab === "been" && change.been === false, () => changeSaved(id, change))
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
          line={all && all.length === 0 ? "No places here yet." : "No place is open."}
          hideLabel="Hide the place"
        />
      ),
    },
    windows: (
      <>
        {placeRows.question}
        <QuestionDropdown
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
      </>
    ),
  })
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
