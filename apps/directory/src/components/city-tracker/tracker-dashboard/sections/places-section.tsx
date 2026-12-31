import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { Building2Icon, CopyIcon, MapIcon, ShapesIcon, Trash2Icon } from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import type { TrackerLoaded, TrackerSectionProps } from "@/components/city-tracker/tracker-dashboard/load-section"
import { NewPlaceDropdown } from "@/components/city-tracker/tracker-dashboard/new-place-dropdown"
import { PlaceRecord } from "@/components/city-tracker/tracker-dashboard/place-record"
import { TipRecord } from "@/components/city-tracker/tracker-dashboard/tip-record"
import { TrackerPhoto } from "@/components/city-tracker/tracker-photo"
import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, OpenBar } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { useKeptNotes } from "@/components/directory/listings-dashboard/queue-parts"
import {
  ListPager,
  makeRecordCache,
  NO_MATCH_LINE,
  NoMatches,
  prefetchHandlers,
  PrefetchMark,
  useOpenFirstRow,
} from "@/components/directory/listings-dashboard/section-parts"
import { NewsletterMenuRow, useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow, SelectedMenuSeparator } from "@/components/shared/mass-select"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import {
  changeManyPlaces,
  copyTrackerPlace,
  getTrackerErrorMessage,
  loadTrackerPlace,
  removeTrackerPlaces,
  type TrackerArea,
  type TrackerBulkChange,
  type TrackerListRow,
} from "@/lib/api/city-tracker/places"
import { trackerTabSearch, type TrackerGapFilter, type TrackerSearch } from "@/lib/city-tracker/tracker-dashboard-search"
import {
  readTrackerStage,
  readTrackerStatus,
  standingLabel,
  TRACKER_GAP_LABELS,
  TRACKER_GAPS,
  TRACKER_STAGE_LABELS,
  TRACKER_STAGES,
  TRACKER_STATUS_LABELS,
  TRACKER_STATUSES,
  type TrackerKind,
} from "@/lib/city-tracker/tracker-fields"
import type { TrackerNeed } from "@/lib/city-tracker/tracker-needs"
import {
  isTrackerListTab,
  TRACKER_TAB_LABELS,
  TRACKER_TABS,
  trackerSortDirection,
  type TrackerSortColumn,
  type TrackerTab,
} from "@/lib/city-tracker/tracker-sort"
import { standingDateText } from "@/lib/city-tracker/tracker-timeline"
import { LISTING_VIEW_RANGE_LABELS, LISTING_VIEW_RANGES, readListingViewRange } from "@/lib/directory/listing-sort"
import { waitedText, waitedTooLong } from "@/lib/directory/listings-dashboard-page"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useBulkChange } from "@/lib/hooks/use-bulk-change"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useListSort, useOpenRecord } from "@/lib/nav/list-search"

type Data = Extract<TrackerLoaded, { section: "places" }>

/** One read per place, shared by a hover and the open, and dropped when the row is left. */
const placeCache = makeRecordCache((id: string) => loadTrackerPlace(id))

/** What Clear empties: the filters, and never the tab or the sort. */
const NO_FILTERS = {
  status: undefined,
  stage: undefined,
  kind: undefined,
  neighbourhood: undefined,
  gap: undefined,
  days: undefined,
  page: undefined,
} satisfies TrackerSearch

/** A change waiting for a yes. */
type Ask = { kind: "delete"; ids: string[]; name: string | null } | { kind: "change"; change: TrackerBulkChange; name: string }

/**
 * The Places row (task city-tracker/01, Part 1): the site's places behind
 * their tabs, searched, sorted and paged on the server.
 *
 * - **Published and Draft** list places. Select sets a kind or a
 *   neighbourhood, publishes, unpublishes and deletes. A status is changed one
 *   place at a time, because each change needs its date.
 * - **Needs you and Tips** list what waits for an answer: what, why, and
 *   since when, amber from three days.
 * - **Right:** the open place, saving itself (`place-record.tsx`), or a tip.
 */
export function PlacesSection({ data, search, frame, onChanged }: TrackerSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const navigate = useNavigate()
  const q = search.q ?? ""
  const tab: TrackerTab = search.tab ?? "published"
  const listing = isTrackerListTab(tab)
  const viewDays = search.days ?? "all"
  const sort: TrackerSortColumn = search.sort ?? "changed"
  const direction = search.direction ?? trackerSortDirection(sort)
  const toggleSort = useListSort<TrackerSortColumn>({ sort, direction }, trackerSortDirection)

  const [selecting, setSelecting] = React.useState(false)
  const massSelect = selecting && listing
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const newsletters = useNewsletterPicks("tracker")
  const [ask, setAsk] = React.useState<Ask | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastAsk = useLastValue(ask)
  const [run, busy] = useAsyncAction(getTrackerErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()
  /** Bumped when something outside the open place's lines changed it, so it is read again. */
  const [recordRead, setRecordRead] = React.useState(0)

  const { places: rows, needs, tabCounts, neighbourhoods, today } = data.page
  const filterKey = `${q}|${search.status ?? ""}|${search.stage ?? ""}|${search.kind ?? ""}|${search.neighbourhood ?? ""}|${search.gap ?? ""}`
  const listKey = `${filterKey}|${tab}|${sort}|${direction}|${viewDays}|${data.page.page}|${data.page.pageSize}`
  useClearSelectionOnListChange(selection.setSelected, listKey)

  const notes = useKeptNotes()
  const ids = listing ? rows.map((place) => place.id) : needs.map((need) => need.id)
  const openId = search.open
  useOpenFirstRow(ids, openId, listKey)
  const openNeed = needs.find((need) => need.id === openId)
  const openName = rows.find((place) => place.id === openId)?.name ?? openNeed?.name
  React.useEffect(() => () => placeCache.forget(), [])

  const refresh = async () => {
    placeCache.forget()
    await onChanged()
  }
  const readOpenAgain = async () => {
    await refresh()
    setRecordRead((count) => count + 1)
  }

  const bulk = useBulkChange<TrackerBulkChange>({
    one: "place",
    rows: rows.map((place) => ({ id: place.id, title: place.name })),
    send: changeManyPlaces,
    describeError: getTrackerErrorMessage,
    onChanged: refresh,
    setSelected: selection.setSelected,
  })
  const ticked = [...selection.selected]
  const runBulk = async (next: TrackerBulkChange) => {
    const went = await bulk.run(ticked, next)
    if (openId && ticked.includes(openId)) setRecordRead((count) => count + 1)
    return went
  }
  const duplicate = (id: string) =>
    void run(async () => {
      const made = await copyTrackerPlace(id)
      await refresh()
      setListSearch({ tab: "draft", open: made.id, page: undefined })
    })

  const remove = (list: string[]) =>
    void run(async () => {
      const { done, kept } = await removeTrackerPlaces(list)
      // The list is read again first: moving to another record at the same
      // moment would call that reading off and leave the row there.
      await refresh()
      // The open place gone, the first row opens instead.
      if (openId && done.includes(openId)) setOpen(undefined)
      selection.setSelected(new Set(kept))
      if (done.length === 0) {
        throw new Error("Nothing was deleted. It may already be gone, and the list has been read again.")
      }
      setAsk(null)
    })

  const answer = () => {
    if (!ask) return
    if (ask.kind === "delete") remove(ask.ids)
    else {
      void runBulk(ask.change).then((went) => {
        if (went) setAsk(null)
      })
    }
  }

  const toggleMassSelect = (tickId?: string) => {
    if (selecting) {
      selection.clear()
      setSelecting(false)
      return
    }
    setSelecting(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  const filterCount = [search.status, search.stage, search.kind, search.neighbourhood, search.gap, search.days].filter(Boolean).length
  const narrowed = Boolean(q.trim() || (listing && filterCount))
  const clearAll = () => setListSearch({ q: undefined, ...NO_FILTERS })
  const rightClicked = rightClick ? rows.find((place) => place.id === rightClick.id) : undefined
  const anyPlaces = tabCounts.published + tabCounts.draft > 0
  const open = (id: string) => {
    setPressedId(id)
    setOpen(id)
  }
  const askToDelete = (list: string[], name: string | null) => setAsk({ kind: "delete", ids: list, name })
  const step = (then: () => void) => (menu: { close: () => void }) => () => {
    menu.close()
    then()
  }
  const empty =
    ids.length > 0 ? null : narrowed ? (
      <NoMatches words={q} noun="places" onClear={clearAll} />
    ) : anyPlaces || !listing ? (
      EMPTY_TAB[tab]
    ) : (
      "No places yet. Add the first one with New place."
    )

  const middle = (
    <div
      className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card"
      {...prefetchHandlers((id) => placeCache.prefetch(id))}
    >
      <CrmListHeader
        tabs={
          <>
            <PanelReopenButton side="left" label="Show the page" />
            <DashboardTabs
              value={tab}
              onValueChange={(next) => void navigate({ to: "/admin/city-tracker", search: trackerTabSearch(next as TrackerTab) })}
              tabs={TRACKER_TABS.map((each) => ({ value: each, label: TRACKER_TAB_LABELS[each], count: tabCounts[each] }))}
            />
          </>
        }
        end={<PanelReopenButton side="right" label="Show the place" />}
        selected={
          massSelect && ticked.length ? (
            <SelectedMenu
              count={ticked.length}
              busy={busy || bulk.busy}
              onClear={selection.clear}
              pages={{
                newsletters: newsletters.page(ticked),
                kind: {
                  title: "Set a kind",
                  content: (menu) => (
                    <PickRows
                      rows={[...data.kinds.map(({ id, name }) => ({ id, name })), { id: null, name: "No kind" }]}
                      none={data.kinds.length ? null : "Make a kind first, in the ⋮ beside City tracker on the left."}
                      onPick={({ id, name }) => {
                        menu.close()
                        setAsk({ kind: "change", change: { kind: "kind", kindId: id }, name })
                      }}
                    />
                  ),
                },
                neighbourhood: {
                  title: "Set a neighbourhood",
                  content: (menu) => (
                    <PickRows
                      rows={[...neighbourhoods.map(({ id, name }) => ({ id, name })), { id: null, name: "No neighbourhood" }]}
                      none={null}
                      onPick={({ id, name }) => {
                        menu.close()
                        setAsk({ kind: "change", change: { kind: "neighbourhood", neighbourhoodId: id }, name })
                      }}
                    />
                  ),
                },
              }}
              main={(menu) => (
                <>
                  <SelectedMenuRow page="kind" onClick={() => menu.step("kind")}>
                    <ShapesIcon className="size-4" />
                    Set a kind
                  </SelectedMenuRow>
                  {neighbourhoods.length ? (
                    <SelectedMenuRow page="neighbourhood" onClick={() => menu.step("neighbourhood")}>
                      <MapIcon className="size-4" />
                      Set a neighbourhood
                    </SelectedMenuRow>
                  ) : null}
                  <SelectedMenuRow
                    onClick={step(() => setAsk({ kind: "change", change: { kind: "state", state: "published" }, name: "Published" }))(menu)}
                  >
                    Publish
                  </SelectedMenuRow>
                  <SelectedMenuRow
                    onClick={step(() => setAsk({ kind: "change", change: { kind: "state", state: "draft" }, name: "Draft" }))(menu)}
                  >
                    Unpublish
                  </SelectedMenuRow>
                  <NewsletterMenuRow menu={menu} />
                  <SelectedMenuSeparator />
                  <SelectedMenuRow className="text-destructive" onClick={step(() => askToDelete(ticked, null))(menu)}>
                    <Trash2Icon className="size-4" />
                    Delete
                  </SelectedMenuRow>
                </>
              )}
            />
          ) : null
        }
        menuLabel="More for places"
        search={{
          name: "places-search",
          label: "Search places by name or address",
          placeholder: "Search places",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
        }}
        massSelect={listing ? { on: massSelect, onToggle: () => toggleMassSelect() } : null}
        filter={
          listing ? (
            <PlacesFilter
              search={search}
              kinds={data.kinds}
              neighbourhoods={neighbourhoods}
              count={filterCount}
              onPick={(patch) => setListSearch({ ...patch, page: undefined })}
            />
          ) : undefined
        }
        primary={<NewPlaceDropdown />}
      />
      {listing ? (
        <CrmTable<TrackerSortColumn>
          columns={[
            { key: "name", label: "Name", column: "main", className: "min-w-40" },
            { key: "status", label: "Status", column: "meta", className: "hidden md:hidden @md:table-cell" },
            { key: "kind", label: "Kind", column: "meta", className: "hidden md:hidden @2xl:table-cell" },
            { key: "neighbourhood", label: "Neighbourhood", column: "meta", className: "hidden md:hidden @5xl:table-cell" },
            {
              key: "views",
              label: viewDays === "all" ? "Views" : viewDays === 365 ? "Views this year" : `${viewDays}-day views`,
              column: "meta",
              className: "hidden md:hidden @min-[52rem]:table-cell",
            },
            { key: "changed", label: "Changed", column: "meta", className: "hidden md:hidden @6xl:table-cell" },
          ]}
          sort={sort}
          direction={direction}
          onSort={toggleSort}
          select={
            massSelect
              ? {
                  noun: "places",
                  disabled: ids.length === 0,
                  checked: selection.selectAllState(ids),
                  onToggle: () => selection.toggleVisible(ids),
                }
              : null
          }
          empty={empty}
        >
          {rows.map((place) => (
            <CrmTableRow
              key={place.id}
              open={place.id === openId}
              label={place.name}
              tick={{ shown: massSelect, ticked: selection.selected.has(place.id), onToggle: () => selection.toggle(place.id) }}
              onOpen={() => open(place.id)}
              buttons={[
                { label: `Duplicate ${place.name}`, icon: <CopyIcon className="size-4" />, onPress: () => duplicate(place.id) },
              ]}
              onDelete={() => askToDelete([place.id], place.name)}
              onRightClick={(x, y) => setRightClick({ id: place.id, x, y })}
            >
              <PlaceCell place={place} today={today} />
              <TableCell column="meta" className="hidden md:hidden @md:table-cell">
                <span className="grid leading-tight whitespace-nowrap">
                  {standingLabel(place)}
                  <span className="text-xs text-muted-foreground">{standingDateText(place, today)}</span>
                </span>
              </TableCell>
              <TableCell column="meta" className="hidden md:hidden @2xl:table-cell">
                {place.kind ? <ListingTypeChip small type={place.kind} /> : <span className="text-muted-foreground">No kind</span>}
              </TableCell>
              <TableCell column="mutedMeta" className="hidden max-w-44 truncate md:hidden @5xl:table-cell">
                {place.neighbourhood || "-"}
              </TableCell>
              <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @min-[52rem]:table-cell">
                {place.views.toLocaleString()}
              </TableCell>
              <TableCell column="mutedMeta" className="hidden md:hidden @6xl:table-cell">
                {formatDate(place.updatedAt)}
              </TableCell>
            </CrmTableRow>
          ))}
        </CrmTable>
      ) : (
        <NeedsTable needs={needs} openId={openId} empty={empty} onOpen={open} />
      )}
      <ListPager page={data.page.page} pageSize={data.page.pageSize} total={data.page.total} />
      {rightClick && rightClicked ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={[
            { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => duplicate(rightClicked.id) },
            ...newsletters.items(rightClicked.id),
            {
              label: "Delete",
              icon: <Trash2Icon className="size-4" />,
              destructive: true,
              onSelect: () => askToDelete([rightClicked.id], rightClicked.name),
            },
          ]}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  const words = lastAsk ? askWords(lastAsk, ticked.length) : null
  return frame({
    ids,
    showMiddleFor: listKey,
    showRightFor: pressedId && pressedId === openId ? pressedId : undefined,
    middle,
    right: {
      label: "Place",
      showLabel: "Show the place",
      content: openNeed?.kind === "tip" ? (
        <TipRecord
          key={openNeed.id}
          id={openNeed.id}
          name={openNeed.name}
          {...notes.noteFor(openNeed.id)}
          onDecided={(draftId) => {
            notes.drop([openNeed.id])
            void refresh().then(() => (draftId ? setListSearch({ tab: "draft", open: draftId, q: undefined, page: undefined }) : setOpen(undefined)))
          }}
        />
      ) : openId ? (
        <PlaceRecord
          key={openId}
          placeId={openId}
          version={recordRead}
          name={openName ?? "Place"}
          read={placeCache.get.bind(placeCache)}
          kinds={data.kinds}
          actions={{
            busy,
            duplicate: () => duplicate(openId),
            remove: () => askToDelete([openId], openName ?? null),
          }}
          onSaved={() => {
            placeCache.forget(openId)
            void onChanged()
          }}
          onReadAgain={readOpenAgain}
        />
      ) : (
        <EmptyRecord
          title="Place"
          icon={<Building2Icon aria-hidden />}
          line={
            ids.length
              ? "Click a place to see it here."
              : narrowed
                ? NO_MATCH_LINE
                : listing
                  ? "Add one with New place to see it here."
                  : "What waits for your answer shows here."
          }
          hideLabel="Hide the place"
        />
      ),
    },
    windows: (
      <>
        <ConfirmDialog
          open={ask !== null}
          onOpenChange={(next) => {
            if (!next) setAsk(null)
          }}
          title={words?.title ?? ""}
          description={words?.description ?? null}
          confirmLabel={words?.label ?? ""}
          destructive={lastAsk?.kind === "delete"}
          loading={busy || bulk.busy}
          onConfirm={answer}
        />
      </>
    ),
  })
}

const EMPTY_TAB: Record<TrackerTab, string> = {
  published: "No places are on the site yet.",
  needs: "Nothing needs you.",
  tips: "No tips are waiting.",
  draft: "No drafts.",
}

/** The photo and the name, and under it what the columns beside it have no room for. */
function PlaceCell({ place, today }: { place: TrackerListRow; today: string }) {
  return (
    <TableCell column="main" className="min-w-40">
      <span className="flex min-w-0 items-center gap-2">
        <OpenBar />
        <TrackerPhoto place={place} sizes="28px" iconClassName="size-4" className="size-7 rounded-md" />
        <span className="grid min-w-0 leading-tight">
          <span data-row-name="" className="line-clamp-1 min-w-0 font-medium break-all whitespace-normal">
            {place.name}
          </span>
          <span className="line-clamp-1 min-w-0 text-xs whitespace-normal text-muted-foreground @md:hidden">
            {[standingLabel(place), standingDateText(place, today)].filter(Boolean).join(" · ")}
          </span>
          <span className="line-clamp-1 hidden min-w-0 text-xs whitespace-normal text-muted-foreground @md:block @5xl:hidden">
            {place.neighbourhood}
          </span>
        </span>
        <PrefetchMark id={place.id} />
      </span>
    </TableCell>
  )
}

/** Needs you and Tips: what, why, and how long. Their order is by urgency, so the headings don't sort. */
function NeedsTable({
  needs,
  openId,
  empty,
  onOpen,
}: {
  needs: TrackerNeed[]
  openId: string | undefined
  empty: React.ReactNode
  onOpen: (id: string) => void
}) {
  return (
    <CrmTable<"name">
      columns={[
        { key: "name", label: "Name", column: "main", className: "min-w-40", sortable: false },
        { key: "waited", label: "Waiting", column: "meta", sortable: false },
      ]}
      sort="name"
      direction="asc"
      onSort={() => undefined}
      select={null}
      empty={empty}
    >
      {needs.map((need) => {
        return (
          <CrmTableRow key={`${need.kind}-${need.id}`} open={need.id === openId} label={need.name} onOpen={() => onOpen(need.id)}>
            <TableCell column="main" className="min-w-40">
              <span className="flex min-w-0 items-center gap-2">
                <OpenBar />
                <TrackerPhoto place={need.face} sizes="28px" iconClassName="size-4" className="size-7 rounded-md" />
                <span className="grid min-w-0 leading-tight">
                  <span data-row-name="" className="line-clamp-1 min-w-0 font-medium break-all whitespace-normal">
                    {need.name}
                  </span>
                  <span className="line-clamp-2 min-w-0 text-xs wrap-anywhere whitespace-normal text-muted-foreground">{need.why}</span>
                </span>
              </span>
            </TableCell>
            <TableCell column="mutedMeta">
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                {waitedTooLong(need.waitingSince) ? <span aria-hidden className="size-1.5 rounded-full bg-amber-500" /> : null}
                {waitedText(need.waitingSince)}
              </span>
            </TableCell>
          </CrmTableRow>
        )
      })}
    </CrmTable>
  )
}

/** Status, stage, kind, neighbourhood, Needs work, and the days Views are counted over. */
function PlacesFilter({
  search,
  kinds,
  neighbourhoods,
  count,
  onPick,
}: {
  search: TrackerSearch
  kinds: TrackerKind[]
  neighbourhoods: TrackerArea[]
  count: number
  onPick: (patch: Pick<TrackerSearch, "status" | "stage" | "kind" | "neighbourhood" | "gap" | "days">) => void
}) {
  return (
    <FilterPopover contentClassName="w-64" count={count} onClear={() => onPick(NO_FILTERS)} save={null}>
      <FilterChoice
        id="places-status"
        label="Status"
        value={search.status}
        all="Every status"
        options={TRACKER_STATUSES.map((status) => ({ value: status, label: TRACKER_STATUS_LABELS[status] }))}
        // A stage belongs to Under construction, so another status takes it off.
        onPick={(status) => onPick({ status: readTrackerStatus(status) ?? undefined, ...(status === "building" ? {} : { stage: undefined }) })}
      />
      <FilterChoice
        id="places-stage"
        label="Stage"
        value={search.stage}
        all="Every stage"
        options={TRACKER_STAGES.map((stage) => ({ value: stage, label: TRACKER_STAGE_LABELS[stage] }))}
        onPick={(stage) => onPick({ stage: readTrackerStage(stage) ?? undefined, ...(stage ? { status: "building" } : {}) })}
      />
      <FilterChoice
        id="places-kind"
        label="Kind"
        value={search.kind}
        all="Every kind"
        options={[...kinds.map((kind) => ({ value: kind.id, label: kind.name })), { value: "none", label: "No kind" }]}
        onPick={(kind) => onPick({ kind })}
      />
      {neighbourhoods.length ? (
        <FilterChoice
          id="places-neighbourhood"
          label="Neighbourhood"
          value={search.neighbourhood}
          all="Every neighbourhood"
          options={neighbourhoods.map((area) => ({ value: area.id, label: area.name }))}
          onPick={(neighbourhood) => onPick({ neighbourhood })}
        />
      ) : null}
      <FilterChoice
        id="places-gap"
        label="Needs work"
        value={search.gap}
        all="Every place"
        options={[{ value: "any", label: "Anything missing" }, ...TRACKER_GAPS.map((gap) => ({ value: gap, label: TRACKER_GAP_LABELS[gap] }))]}
        onPick={(gap) => onPick({ gap: gap as TrackerGapFilter | undefined })}
      />
      <FilterRow id="places-views" label="Views counted over">
        <Select
          value={String(search.days ?? "all")}
          onValueChange={(value) => {
            const days = readListingViewRange(value)
            onPick({ days: days === "all" ? undefined : days })
          }}
        >
          <SelectTrigger id="places-views" className="h-8 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LISTING_VIEW_RANGES.map((days) => (
              <SelectItem key={days} value={String(days)}>
                {LISTING_VIEW_RANGE_LABELS[days]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterRow>
    </FilterPopover>
  )
}

function FilterChoice({
  id,
  label,
  value,
  all,
  options,
  onPick,
}: {
  id: string
  label: string
  value: string | undefined
  /** The words for no filter. */
  all: string
  options: { value: string; label: string }[]
  onPick: (value: string | undefined) => void
}) {
  return (
    <FilterRow id={id} label={label}>
      <Select value={value ?? "all"} onValueChange={(next) => onPick(next === "all" ? undefined : next)}>
        <SelectTrigger id={id} className="h-8 w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{all}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FilterRow>
  )
}

type PickRow = { id: string | null; name: string }

function PickRows({ rows, none, onPick }: { rows: PickRow[]; /** Said when there is nothing to pick. */ none: string | null; onPick: (row: PickRow) => void }) {
  if (none) return <p className="px-1.5 py-1 text-sm text-muted-foreground">{none}</p>
  return (
    <ScrollArea viewportClassName="max-h-64">
      {rows.map((row) => (
        <SelectedMenuRow key={row.id ?? "none"} onClick={() => onPick(row)}>
          {row.name}
        </SelectedMenuRow>
      ))}
    </ScrollArea>
  )
}

function askWords(ask: Ask, ticked: number): { title: string; description: string; label: string } {
  if (ask.kind === "change") {
    const these = `${ticked} ${plural(ticked, "place", "places")}`
    if (ask.change.kind === "state") {
      return ask.change.state === "published"
        ? {
            title: `Publish ${these}?`,
            description: "Visitors can see each of them at once. One with no status or no address stays a draft, and is named.",
            label: `Publish ${these}`,
          }
        : { title: `Unpublish ${these}?`, description: "Each goes back to a draft, and its page stops opening.", label: `Unpublish ${these}` }
    }
    return {
      title: `Set ${these} to ${ask.name}?`,
      description: ask.change.kind === "kind" ? "The answers to another kind's fields are kept, and hidden." : "It takes the place of the neighbourhood each has now.",
      label: `Set ${these} to ${ask.name}`,
    }
  }
  if (ask.ids.length > 1) {
    return {
      title: `Delete ${ask.ids.length} places?`,
      description: `${ask.ids.length} places go for good, with their timelines, and their pages stop existing. Their listings stay.`,
      label: `Delete ${ask.ids.length} places`,
    }
  }
  return {
    title: "Delete this place?",
    description: `${ask.name ?? "The place"} goes for good, with its timeline, and its page stops existing. Its listing stays.`,
    label: "Delete place",
  }
}
