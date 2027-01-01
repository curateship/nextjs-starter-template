import * as React from "react"
import { ArrowLeftIcon, BookmarkMinusIcon, BookmarkPlusIcon, CalendarPlusIcon, PlusIcon, SparklesIcon, Trash2Icon } from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { CrmTable, CrmGroupRow, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { dashboardCardHeadingClassName } from "@/components/shared/dashboard-card-header"
import { FilterPopover } from "@/components/shared/filter-popover"
import { FoldingMenu, MenuAction } from "@/components/shared/folding-menu"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import type { RecordAction } from "@/components/shared/record-footer"
import { useRowActions } from "@/components/shared/three-panel/row-actions"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { AddToDay, addToDayAction } from "@/components/travel/add-to-day"
import { addToAnotherTripAction } from "@/components/travel/add-to-trip"
import { useBoardActions } from "@/components/travel/board-actions"
import { RenameCell } from "@/components/travel/cells"
import { HoldRows, holdMark } from "@/components/travel/hold-rows"
import { NewPlace } from "@/components/travel/new-place"
import { NoMatchLine } from "@/components/travel/no-match-line"
import { NoSignalLine } from "@/components/travel/no-signal-line"
import { goingCard } from "@/components/travel/place-actions"
import { dayWords, PlaceDay, TAKE_OFF } from "@/components/travel/place-day"
import { usePlaceRows } from "@/components/travel/place-cells"
import { PicturesHeading, PlacePictures } from "@/components/travel/place-pictures"
import { reachActions } from "@/components/travel/place-reach"
import { PlaceViewSwitch } from "@/components/travel/places-map"
import { RatingValue } from "@/components/travel/stars"
import { SuggestPlaces } from "@/components/travel/suggest-places"
import { useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useAddPlaces } from "@/components/travel/use-add-places"
import { usePlaceList } from "@/components/travel/use-place-list"
import { useRememberedFolds } from "@/components/travel/use-remembered-folds"
import { useTripAction } from "@/components/travel/use-trip-action"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell, TableRow } from "@/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { changeSavedPlaceList } from "@/lib/api/travel/saved-places"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { bareNightsLine } from "@/lib/travel/hotel-nights"
import { TRIP_PLACES_FOLDS_KEY, TRIP_PLACES_VIEW_KEY } from "@/lib/travel/panel-keys"
import { cityKey, listName, listWords } from "@/lib/travel/place-lists"
import { openOnDay } from "@/lib/travel/repeat-cards"
import { findSamePlace, placeFinder } from "@/lib/travel/same-place"
import { ALL_PLACES, NOT_PLACES, type OnTripItem, type PlaceItem, type YourItem } from "@/lib/travel/trip-places"
import { ACTIVITY_NAME_MAX } from "@/lib/travel/rules"
import { wentLine } from "@/lib/travel/trips-lists"
import { cn } from "@/lib/utils"

const VIEWS = ["list", "pictures"] as const
const EVERY_CITY = "every"
const COLUMNS = [
  { key: "place", label: "Place", column: "main" as const, className: "min-w-40", sortable: false },
  { key: "day", label: "Day", column: "meta" as const, className: "text-right", sortable: false },
]

const isOnTrip = (item: PlaceItem): item is OnTripItem => item.kind === "card" || item.kind === "repeat"

/** "Kyoto · Get the black garlic one · Went in March 2025" */
function lineOf(item: PlaceItem) {
  const went = !isOnTrip(item) && item.visits.length ? wentLine(item.visits[0]) : null
  return [item.city?.name, item.line, went].filter(Boolean).join(" · ") || undefined
}

/**
 * A list of the trip's places, in the middle in place of the Board (Travel
 * features 11, part 12; Tyler, 30 Dec 2026: "On the trip, then saved ones"):
 * All places, or one type's.
 *
 * - **On this trip:** by day, then the repeats, then Ideas. The button at the
 *   end changes the day, and the one after a name renames it (Travel trips 4,
 *   part 9).
 * - **Saved, not on this trip yet:** his saved places in the trip's cities and
 *   the ones he went to on other trips, each with "+ Add to a day".
 * - **Under them:** the saved ones with no city, and with a search that finds
 *   nothing here, how many it finds in other cities. Show lists them.
 * - **Header:** back to the Board, search, Select (the second group's, to add
 *   several to a day), Filter by city, List or Pictures, New place, and a ⋮ with
 *   Suggest more with AI on one type's list, and Save every place on the trip.
 */
export function TripPlacesPanel() {
  const { page, places, yours, repeats, typesById, list, refresh, readOnly, openActivity } = useTrip()
  const { key, q, cities, city, narrowed, found, shown } = usePlaceList()
  const { hotels } = useAddPlaces()
  const actions = useBoardActions()
  const [run] = useTripAction(getTravelErrorMessage)
  const folds = useRememberedFolds(TRIP_PLACES_FOLDS_KEY)
  const [view, setView] = useRememberedChoice(TRIP_PLACES_VIEW_KEY, "list", VIEWS)
  const [selecting, setSelecting] = React.useState(false)
  const selection = useSelection()
  const [menuAt, setMenuAt] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [menuOpen, setMenuOpen] = React.useState(false)
  const [suggesting, setSuggesting] = React.useState(false)
  const rowActions = useRowActions()
  const { trip, types } = page
  const words = (count?: number) => listWords(key, types, count)

  // Show, for this list and this search alone.
  const here = `${key}|${q}|${city ? cityKey(city) : ""}`
  const [showing, setShowing] = React.useState<{ of: string; noCity?: boolean; elsewhere?: boolean }>({ of: here })
  const extra = showing.of === here ? showing : { of: here }
  const foundNothing = Boolean(q.trim()) && !found.onTrip.length && !found.yours.length
  const others = foundNothing ? found.elsewhere : []
  const second: YourItem[] = [...found.yours, ...(extra.noCity ? found.noCity : []), ...(extra.elsewhere ? others : [])]

  const pictures = view === "pictures"
  const ticking = selecting && !readOnly && !pictures
  useClearSelectionOnListChange(selection.setSelected, here)
  const picked = second.filter((item) => selection.selected.has(item.id))
  const toggleSelecting = (tickId?: string) => {
    if (selecting) selection.clear()
    else if (tickId) selection.setSelected(new Set([tickId]))
    setSelecting(!selecting)
  }

  const open = (item: PlaceItem) => {
    if (item.kind === "repeat") void openActivity(openOnDay(repeats, item.id))
    else if (item.kind === "card") void openActivity(item.id)
    else list?.change({ listOpen: item.id }, { history: true })
  }
  /** The place now on the trip stays open, as the card it became. Any other one is left as it is. */
  const added = (item: YourItem) => (id: string) => (shown === item ? list?.change({ listOpen: id }) : undefined)

  // Every place on the list that isn't in Places yet, each once.
  const unsaved = React.useMemo(() => {
    const isSaved = placeFinder(yours?.saved ?? [], (place) => place)
    return found.onTrip.reduce<OnTripItem[]>((kept, item) => {
      if (item.place && !isSaved(item.card) && !findSamePlace(item.card, kept.map((each) => each.card))) kept.push(item)
      return kept
    }, [])
  }, [found.onTrip, yours?.saved])

  /** A place's right-click: how to reach it, then what its panel's foot has. One with no place on a map has Delete alone. */
  function menuFor(item: PlaceItem): RecordAction[] {
    const reach = reachActions(item)
    if (readOnly) return reach
    if (isOnTrip(item)) {
      const going = yours?.otherTrips ? [addToAnotherTripAction(trip.id, goingCard({ ...item.card, id: item.id }))] : []
      if (item.kind === "repeat") return [...reach, ...going]
      return [
        ...reach,
        ...going,
        item.place
          ? { tick: "off", label: TAKE_OFF.label, icon: BookmarkMinusIcon, act: () => void actions.takeOff(item.card) }
          : { tick: "delete", label: "Delete", icon: Trash2Icon, destructive: true, act: () => void actions.remove([item.id]) },
      ]
    }
    const add = addToDayAction([item], added(item))
    if (item.kind !== "saved") return [...reach, add]
    return [
      ...reach,
      add,
      {
        tick: "delete",
        label: "Delete",
        icon: Trash2Icon,
        destructive: true,
        act: () =>
          void run(async () => {
            await changeSavedPlaceList([item.id], "bin")
            await refresh()
          }),
      },
    ]
  }

  const placeRows = usePlaceRows({ onSavedChange: () => void refresh(), onCardChange: () => void refresh(), onCopied: () => void refresh() })
  /** The name on the trip's own card, in Places, or on the trip he last went there on. */
  const rename = (item: PlaceItem, title: string) => {
    if (item.kind === "saved") return placeRows.savePlace(item, { title })
    if (item.kind === "past") return placeRows.saveCard(item.visits[0], { title }, item.id)
    return placeRows.saveCard({ id: item.id, repeat: item.kind === "repeat" }, { title })
  }

  const nights = types.find((type) => type.id === key)?.builtin === "hotel" ? bareNightsLine(hotels) : null
  const clear = () => list?.change({ listQ: undefined, listCity: undefined })
  const name = listName(key, types)
  const colSpan = COLUMNS.length + (ticking ? 1 : 0)
  const secondLabel = places.cities.cities.length ? "Saved, not on this trip yet" : "Your saved places, not on this trip yet"
  const empty = !found.onTrip.length && !second.length

  /** The lines a list ends with, each about the saved ones it doesn't show. */
  const lines = (
    <>
      {empty && !narrowed ? <Line>{yours === null ? "Your saved places could not be read." : `No ${words()} on this trip yet, and none saved in its cities.`}</Line> : null}
      {empty && narrowed && !others.length ? (
        <NoMatchLine onClear={clear}>{q ? `No ${words()} match "${q}".` : `No ${words()} in ${city?.name}.`}</NoMatchLine>
      ) : null}
      {others.length && !extra.elsewhere ? (
        <Line action="Show" onAction={() => setShowing({ ...extra, elsewhere: true })}>
          {others.length} more in other cities
        </Line>
      ) : null}
      {found.noCity.length && !extra.noCity && !city ? (
        <Line action="Show" onAction={() => setShowing({ ...extra, noCity: true })}>
          {found.noCity.length} saved {words(found.noCity.length)} {found.noCity.length === 1 ? "has" : "have"} no city yet
        </Line>
      ) : null}
    </>
  )
  const noCities = places.cities.cities.length || !second.length ? null : "Add a destination or a hotel, and only places there will show."

  const mainCell = (item: PlaceItem) => (
    <MainCell name={item.title} line={lineOf(item)} lead={<ActivityTypeIcon type={typesById.get(item.typeId ?? "")} />}>
      {item.rating === null ? null : <RatingValue rating={item.rating} className="shrink-0 text-xs" />}
      {readOnly ? null : <RenameCell name={item.title} maxLength={ACTIVITY_NAME_MAX} onSave={(title) => void rename(item, title)} />}
      <span hidden {...holdMark(item.id)} />
    </MainCell>
  )
  const group = (id: string, label: string, items: readonly PlaceItem[], drawn: () => React.ReactNode) => {
    if (!items.length) return null
    return (
      <React.Fragment key={id}>
        <CrmGroupRow label={label} count={items.length} folded={folds.folded(id)} onToggle={() => folds.toggle(id)} />
        {folds.folded(id) ? null : drawn()}
      </React.Fragment>
    )
  }
  const pictureOf = (item: PlaceItem) => ({
    id: item.id,
    title: item.title,
    photoUrl: item.photoUrl,
    type: typesById.get(item.typeId ?? ""),
    line: item.kind === "card" ? dayWords(item.card, trip.days) : item.kind === "repeat" ? "Repeats" : (item.city?.name ?? null),
    rating: item.rating,
  })
  const pictureGroup = (label: string, items: readonly PlaceItem[]) =>
    items.length ? (
      <section aria-label={label}>
        <PicturesHeading label={label} count={items.length} />
        <PlacePictures items={items.map(pictureOf)} openId={shown?.id} onPick={(id) => open(items.find((item) => item.id === id)!)} onRightClick={setMenuAt} />
      </section>
    ) : null

  const menuItem = menuAt ? [...found.onTrip, ...second].find((item) => item.id === menuAt.id) : undefined
  // All places is of no one type, and a flight or a day's work is no place to suggest.
  const suggestType = types.find((type) => type.id === key && !NOT_PLACES.includes(type.builtin))
  const canTick = menuItem !== undefined && !isOnTrip(menuItem) && !readOnly && !pictures
  return (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <CrmListHeader
        tabs={
          <span className="flex min-w-0 items-center gap-2">
            <PanelReopenButton side="left" label="Show the trip details" />
            {/* The same arrow the trip's own header has (Tyler, 1 Jan 2027: "this should just be an arrow back"). */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button type="button" variant="ghost" size="icon" aria-label="Back to the trip" className="-ml-1 shrink-0 rounded-lg" onClick={() => list?.show(null)}>
                  <ArrowLeftIcon className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Back to the trip</TooltipContent>
            </Tooltip>
            <h2 className={cn(dashboardCardHeadingClassName, "truncate")}>{name}</h2>
          </span>
        }
        end={<PanelReopenButton side="right" label="Show the place" />}
        selected={
          ticking && picked.length ? (
            <SelectedMenu
              count={picked.length}
              onClear={selection.clear}
              pages={{}}
              main={(menu) => (
                <SelectedMenuRow
                  onClick={() => {
                    menu.close()
                    rowActions.start(
                      addToDayAction(picked, (id) => {
                        selection.clear()
                        if (shown && picked.some((item) => item === shown)) list?.change({ listOpen: id })
                      })
                    )
                  }}
                >
                  <CalendarPlusIcon className="size-4" />
                  Add to a day
                </SelectedMenuRow>
              )}
            />
          ) : null
        }
        menuLabel={`More for ${name.toLowerCase()}`}
        search={{
          name: "trip-place-search",
          label: "Search by name, address, city or country",
          placeholder: `Search ${words()}`,
          value: q,
          onChange: (text) => list?.change({ listQ: text.trim() ? text : undefined }),
        }}
        massSelect={readOnly || pictures || !second.length ? null : { on: selecting, onToggle: () => toggleSelecting() }}
        filter={
          <FilterPopover count={city ? 1 : 0} onClear={() => list?.change({ listCity: undefined })} save={null} contentClassName="w-64">
            <FilterRow id="trip-places-city" label="City">
              <Select value={city ? cityKey(city) : EVERY_CITY} onValueChange={(value) => list?.change({ listCity: value === EVERY_CITY ? undefined : value })}>
                <SelectTrigger id="trip-places-city" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={EVERY_CITY}>All cities</SelectItem>
                  {cities.map((each) => (
                    <SelectItem key={cityKey(each)} value={cityKey(each)}>
                      {each.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterRow>
          </FilterPopover>
        }
        view={
          <PlaceViewSwitch
            value={view}
            views={VIEWS}
            onChange={(next) => {
              if (next === "pictures" && selecting) toggleSelecting()
              setView(next)
            }}
          />
        }
        primary={
          readOnly ? null : (
            <>
              <NewPlace
                types={types}
                startType={key === ALL_PLACES ? null : key}
                inCities={{ cities: places.cities.cities, start: city ?? (places.cities.cities.length === 1 ? places.cities.cities[0] : null) }}
                onAdded={() => void refresh()}
                onMade={async (id) => {
                  await refresh()
                  list?.change({ listOpen: id }, { history: true })
                }}
              />
              {suggestType || (yours && unsaved.length) ? (
                <FoldingMenu label={`More for ${name.toLowerCase()}`} fit open={menuOpen} onOpenChange={setMenuOpen}>
                  {suggestType ? (
                    <MenuAction
                      icon={<SparklesIcon className="size-4" />}
                      onClick={() => {
                        setMenuOpen(false)
                        setSuggesting(true)
                      }}
                    >
                      Suggest more with AI
                    </MenuAction>
                  ) : null}
                  {/* With his places not read, nobody can say which are saved. */}
                  {yours && unsaved.length ? (
                    <MenuAction
                      icon={<BookmarkPlusIcon className="size-4" />}
                      onClick={() => {
                        setMenuOpen(false)
                        void actions.savePlaces(unsaved.map((item) => item.id))
                      }}
                    >
                      Save every place on the trip
                      <span className="ml-auto text-muted-foreground tabular-nums">{unsaved.length}</span>
                    </MenuAction>
                  ) : null}
                </FoldingMenu>
              ) : null}
            </>
          )
        }
      />
      {readOnly ? <NoSignalLine /> : null}
      {nights ? <p className="border-b px-4 py-2 text-sm">{nights}</p> : null}
      <HoldRows onHold={setMenuAt}>
        {pictures ? (
          <ScrollArea className="min-h-0 flex-1" viewportClassName="h-full">
            {pictureGroup("On this trip", found.onTrip)}
            {noCities ? <p className="px-4 pt-3 text-sm text-muted-foreground">{noCities}</p> : null}
            {pictureGroup(secondLabel, second)}
            <div className="grid gap-2 px-4 py-3">{lines}</div>
          </ScrollArea>
        ) : (
          <CrmTable
            columns={COLUMNS}
            sort="none"
            direction="asc"
            onSort={() => undefined}
            actions={false}
            select={
              ticking
                ? {
                    noun: "saved places",
                    disabled: !second.length,
                    checked: selection.selectAllState(second.map((item) => item.id)),
                    onToggle: () => selection.toggleVisible(second.map((item) => item.id)),
                  }
                : null
            }
          >
            {group("on-trip", "On this trip", found.onTrip, () =>
              found.onTrip.map((item) => (
                <CrmTableRow
                  key={item.id}
                  open={item === shown}
                  label={item.title}
                  tick={ticking ? { shown: true, ticked: false, onToggle: () => undefined, none: true } : null}
                  onOpen={() => open(item)}
                  onRightClick={(x, y) => setMenuAt({ id: item.id, x, y })}
                >
                  {mainCell(item)}
                  <TableCell column="actions" className="[&>div]:justify-end">
                    {item.kind === "card" ? (
                      <PlaceDay card={item.card} />
                    ) : (
                      <Button type="button" variant="outline" size="sm" aria-label={`Open ${item.title}, which repeats`} onClick={() => open(item)}>
                        Repeats
                      </Button>
                    )}
                  </TableCell>
                </CrmTableRow>
              ))
            )}
            {noCities ? (
              <TableRow>
                <TableCell colSpan={colSpan} className="pt-3 whitespace-normal text-muted-foreground">
                  {noCities}
                </TableCell>
              </TableRow>
            ) : null}
            {group("yours", secondLabel, second, () =>
              second.map((item) => (
                <CrmTableRow
                  key={item.id}
                  open={item === shown}
                  label={item.title}
                  tick={readOnly ? null : { shown: ticking, ticked: selection.selected.has(item.id), onToggle: () => selection.toggle(item.id) }}
                  onOpen={() => open(item)}
                  onRightClick={(x, y) => setMenuAt({ id: item.id, x, y })}
                >
                  {mainCell(item)}
                  <TableCell column="actions" className="[&>div]:justify-end">
                    {readOnly ? null : (
                      <AddToDay items={[item]} onAdded={added(item)}>
                        <Button type="button" variant="outline" size="sm" aria-label={`Add ${item.title} to a day`}>
                          <PlusIcon className="size-3.5" aria-hidden />
                          Add to a day
                        </Button>
                      </AddToDay>
                    )}
                  </TableCell>
                </CrmTableRow>
              ))
            )}
            <TableRow>
              <TableCell colSpan={colSpan} className="whitespace-normal">
                <div className="grid gap-2 py-1">{lines}</div>
              </TableCell>
            </TableRow>
          </CrmTable>
        )}
      </HoldRows>
      {menuAt && menuItem ? (
        <CrmRowMenu
          key={`${menuAt.id}-${menuAt.x}-${menuAt.y}`}
          at={menuAt}
          massSelect={canTick ? { on: selecting, onToggle: () => toggleSelecting(menuItem.id) } : null}
          items={rowActions.items(menuFor(menuItem))}
          onClose={() => setMenuAt(null)}
        />
      ) : null}
      {suggestType ? (
        <SuggestPlaces
          key={`suggest-${suggestType.id}`}
          open={suggesting}
          tripId={trip.id}
          type={suggestType}
          words={words()}
          city={city}
          cities={places.cities.cities}
          onClose={() => setSuggesting(false)}
          onSaved={refresh}
        />
      ) : null}
      {placeRows.question}
      {rowActions.asked}
    </div>
  )
}

/** A muted line, with a button for what it says when there is something to do about it. */
function Line({ action, onAction, children }: { action?: string; onAction?: () => void; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
      <p>{children}</p>
      {action ? (
        <Button type="button" variant="outline" size="sm" onClick={onAction}>
          {action}
        </Button>
      ) : null}
    </div>
  )
}
