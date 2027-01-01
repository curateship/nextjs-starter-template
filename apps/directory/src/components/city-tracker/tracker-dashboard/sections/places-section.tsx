import * as React from "react"
import { Building2Icon, MapIcon, ShapesIcon } from "lucide-react"

import type { TrackerLoaded, TrackerSectionProps } from "@/components/city-tracker/tracker-dashboard/load-section"
import { NewPlaceDropdown } from "@/components/city-tracker/tracker-dashboard/new-place-dropdown"
import { placeCache, usePlaceActions } from "@/components/city-tracker/tracker-dashboard/place-actions"
import { PlaceRecord } from "@/components/city-tracker/tracker-dashboard/place-record"
import { PlacesTabs } from "@/components/city-tracker/tracker-dashboard/places-tabs"
import { StandingForm } from "@/components/city-tracker/tracker-dashboard/standing-form"
import { TrackerPhoto } from "@/components/city-tracker/tracker-photo"
import { EmptyRecord } from "@/components/crm/record-frame"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { ViewsFilter, viewsHeading } from "@/components/directory/listings-dashboard/views-filter"
import { deleteBulk, publishBulk } from "@/components/directory/record-bulk"
import { useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import { FilterChoice } from "@/components/shared/filter-choice"
import { FilterPopover } from "@/components/shared/filter-popover"
import { StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { ChoiceCell, NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { changeOne, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { type BulkPick, BulkPickRows, RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import {
  changeManyPlaces,
  getTrackerErrorMessage,
  removeTrackerPlaces,
  saveTrackerStanding,
  type TrackerArea,
  type TrackerBulkChange,
  type TrackerListRow,
} from "@/lib/api/city-tracker/places"
import { type TrackerGapFilter, type TrackerSearch } from "@/lib/city-tracker/tracker-dashboard-search"
import {
  readTrackerStage,
  readTrackerStatus,
  TRACKER_GAP_LABELS,
  TRACKER_GAPS,
  TRACKER_STAGE_LABELS,
  TRACKER_STAGES,
  TRACKER_STATUS_LABELS,
  TRACKER_STATUSES,
  type TrackerKind,
  type TrackerStatus,
} from "@/lib/city-tracker/tracker-fields"
import {
  TRACKER_SORT_COLUMNS,
  type TrackerListTab,
  type TrackerSortColumn,
  trackerSortDirection,
} from "@/lib/city-tracker/tracker-sort"
import { standingInList, standingLine } from "@/lib/city-tracker/tracker-timeline"
import { formatDate } from "@/lib/format/format-time"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"

type Data = Extract<TrackerLoaded, { section: "places" }>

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

const NOUN = { one: "place", many: "places" }

/**
 * The Places row (task city-tracker/01, Part 1): the site's places behind
 * their tabs, searched, sorted and paged on the server.
 *
 * - **Published and Draft** list places. Select sets a type or a
 *   neighbourhood, publishes, unpublishes and deletes. A status is changed one
 *   place at a time, because each change needs its date.
 * - **Needs you and Tips** are `place-needs-section.tsx`.
 * - **Right:** the open place, saving itself (`place-record.tsx`).
 */
export function PlacesSection({ data, search, frame, onChanged }: TrackerSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const q = search.q ?? ""
  const tab = (search.tab ?? "published") as TrackerListTab
  const viewDays = search.days ?? "all"
  const sort = TRACKER_SORT_COLUMNS.find((each) => each === search.sort) ?? "changed"
  const direction = search.direction ?? trackerSortDirection(sort)
  const toggleSort = useListSort<TrackerSortColumn>({ sort, direction }, trackerSortDirection)

  const { places, tabCounts, neighbourhoods, today } = data.page
  const openId = search.open
  const filterKey = [tab, q, search.status, search.stage, search.kind, search.neighbourhood, search.gap].join("|")
  const work = useRecordWork({
    describeError: getTrackerErrorMessage,
    refresh: () => {
      placeCache.forget()
      return onChanged()
    },
  })
  const list = useRecordsList({
    noun: NOUN,
    rows: places,
    openId,
    filterKey,
    listKey: [filterKey, sort, direction, viewDays, data.page.page, data.page.pageSize].join("|"),
    work,
    describeError: getTrackerErrorMessage,
  })
  const { ticked } = list
  const newsletters = useNewsletterPicks("tracker")
  /** A status picked in the table, waiting for its date. */
  const [standing, setStanding] = React.useState<{ place: TrackerListRow; to: TrackerStatus } | null>(null)
  React.useEffect(() => () => placeCache.forget(), [])

  const openName = places.find((place) => place.id === openId)?.name

  const actionsOf = usePlaceActions({ work, list, newsletters })

  const change = (next: TrackerBulkChange) => list.changeMany(ticked, () => changeManyPlaces(ticked, next))
  /** A field set on every ticked place, once it is confirmed. */
  const setField = (field: string, name: string, description: string, next: TrackerBulkChange) =>
    list.rowActions.start(
      list.ask({
        tick: field,
        label: `Set a ${field}`,
        icon: ShapesIcon,
        title: `Set ${list.these} to ${name}?`,
        description,
        confirmLabel: `Set ${list.these}`,
        job: () => change(next),
      })
    )
  const bulk = {
    picks: [
      {
        key: "kind",
        label: "Set a type",
        icon: ShapesIcon,
        content: (menu) => (
          <BulkPickRows
            menu={menu}
            none="Make a type first, under Place types on the left."
            rows={data.kinds.length ? [...data.kinds, null].map((kind) => ({ key: kind?.id ?? "none", label: kind?.name ?? NO_TYPE, value: kind })) : []}
            onPick={(kind) =>
              setField("type", kind?.name ?? NO_TYPE, "The answers to another type's fields are kept, and hidden.", {
                kind: "kind",
                kindId: kind?.id ?? null,
              })
            }
          />
        ),
      },
      ...(neighbourhoods.length
        ? [
            {
              key: "neighbourhood",
              label: "Set a neighbourhood",
              icon: MapIcon,
              content: (menu) => (
                <BulkPickRows
                  menu={menu}
                  rows={[...neighbourhoods, null].map((area) => ({ key: area?.id ?? "none", label: area?.name ?? "No neighbourhood", value: area }))}
                  onPick={(area) =>
                    setField("neighbourhood", area?.name ?? "no neighbourhood", "It takes the place of the neighbourhood each has now.", {
                      kind: "neighbourhood",
                      neighbourhoodId: area?.id ?? null,
                    })
                  }
                />
              ),
            } satisfies BulkPick,
          ]
        : []),
      newsletters.pick(ticked),
    ] satisfies BulkPick[],
    actions: [
      ...publishBulk(
        list,
        (state) => changeManyPlaces(ticked, { kind: "state", state }),
        "Visitors can see each of them at once. One with no status or no address stays a draft, and is named."
      ),
      deleteBulk(list, "They go for good, with their timelines, and their pages stop existing. Their listings stay.", () =>
        removeTrackerPlaces(ticked)
      ),
    ],
  }

  const filterCount = [search.status, search.stage, search.kind, search.neighbourhood, search.gap, search.days].filter(Boolean).length
  const narrowed = Boolean(q.trim() || filterCount)
  const anyPlaces = tabCounts.published + tabCounts.draft > 0
  const empty = narrowed ? (
    <NoMatches words={q} noun="places" onClear={() => setListSearch({ q: undefined, ...NO_FILTERS })} />
  ) : anyPlaces ? (
    EMPTY_TAB[tab]
  ) : (
    "No places yet. Add the first one with New place."
  )
  const frameProps = {
    list,
    tabs: <PlacesTabs value={tab} counts={tabCounts} q={search.q} />,
    search: { value: q, label: "Search places by name or address" },
    primary: <NewPlaceDropdown />,
    empty,
    pager: data.page,
    prefetch: (id: string) => placeCache.prefetch(id),
  }

  const middle = (
    <RecordsList<TrackerListRow, TrackerSortColumn>
      {...frameProps}
      name="tracker-places"
      rows={places}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      filter={
        <PlacesFilter
          search={search}
          kinds={data.kinds}
          neighbourhoods={neighbourhoods}
          count={filterCount}
          onPick={(patch) => setListSearch({ ...patch, page: undefined })}
        />
      }
      main={{
        key: "name",
        label: "Place",
        cell: (place) => ({
          lead: <TrackerPhoto place={place} sizes="28px" iconClassName="size-4" className="size-7 rounded-md" />,
          name: place.name,
          narrow: standingLine(place, today),
          line: place.neighbourhood || undefined,
        }),
      }}
      columns={[
        {
          key: "status",
          label: "Status",
          className: "hidden md:hidden @md:table-cell",
          cell: (place) => {
            const { label, date } = standingInList(place, today)
            return (
              <ChoiceCell
                label={`Status of ${place.name}`}
                value={place.status ?? ""}
                options={TRACKER_STATUSES.map((status) => ({ value: status, label: TRACKER_STATUS_LABELS[status] }))}
                onPick={(next) => {
                  const to = readTrackerStatus(next)
                  if (to) setStanding({ place, to })
                }}
              >
                {() => (
                  <span className="grid justify-items-start gap-0.5 leading-tight">
                    <StatusLabel tone={place.status ? STATUS_TONES[place.status] : "quiet"}>{label}</StatusLabel>
                    {date ? <span className="px-2 text-xs text-muted-foreground">{date}</span> : null}
                  </span>
                )}
              </ChoiceCell>
            )
          },
        },
        {
          key: "kind",
          label: "Type",
          className: "hidden md:hidden @2xl:table-cell",
          cell: (place) => (
            <ChoiceCell
              label={`Type of ${place.name}`}
              value={place.kind?.id ?? ""}
              options={data.kinds.length ? [{ value: "", label: "None" }, ...data.kinds.map((kind) => ({ value: kind.id, label: kind.name }))] : []}
              empty="Make a type first, under Place types on the left."
              onPick={(kindId) => work.saves(place.id, () => changeOne(changeManyPlaces([place.id], { kind: "kind", kindId: kindId || null })))}
            >
              {(kindId) => {
                const kind = data.kinds.find((each) => each.id === kindId)
                return kind ? <ListingTypeChip small type={kind} /> : <NoneCell />
              }}
            </ChoiceCell>
          ),
        },
        {
          key: "neighbourhood",
          label: "Neighbourhood",
          className: "hidden md:hidden @5xl:table-cell",
          cellClassName: "max-w-44",
          cell: (place) => {
            // Its own area may be a district no longer offered; the name still shows.
            const current = neighbourhoods.find((area) => area.name === place.neighbourhood)
            return (
              <ChoiceCell
                label={`Neighbourhood of ${place.name}`}
                value={current?.id ?? ""}
                options={[{ value: "", label: "None" }, ...neighbourhoods.map((area) => ({ value: area.id, label: area.name }))]}
                onPick={(id) =>
                  work.saves(place.id, () => changeOne(changeManyPlaces([place.id], { kind: "neighbourhood", neighbourhoodId: id || null })))
                }
              >
                {(id) => {
                  const shown = id === (current?.id ?? "") ? place.neighbourhood : neighbourhoods.find((area) => area.id === id)?.name
                  return shown ? <span className="truncate">{shown}</span> : <NoneCell />
                }}
              </ChoiceCell>
            )
          },
        },
        {
          key: "views",
          label: viewsHeading(viewDays),
          className: "hidden md:hidden @min-[52rem]:table-cell",
          cellClassName: "tabular-nums",
          cell: (place) => place.views.toLocaleString(),
        },
        { key: "changed", label: "Updated", className: "hidden md:hidden @6xl:table-cell", cell: (place) => formatDate(place.updatedAt) },
      ]}
      actions={(place) => actionsOf({ ...place, published: place.state === "published" })}
      bulk={bulk}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Place",
      showLabel: "Show the place",
      content: openId ? (
        <PlaceRecord
          key={openId}
          placeId={openId}
          name={openName ?? "Place"}
          read={placeCache.get.bind(placeCache)}
          kinds={data.kinds}
          work={work}
          actionsOf={actionsOf}
          onSaved={() => {
            placeCache.forget(openId)
            void onChanged()
          }}
          onGone={list.skip}
        />
      ) : (
        <EmptyRecord
          title="Place"
          icon={<Building2Icon aria-hidden />}
          line={
            list.ids.length
              ? "Click a place to see it here."
              : narrowed
                ? NO_MATCH_LINE
                : "Add one with New place to see it here."
          }
          hideLabel="Hide the place"
        />
      ),
    },
    windows: standing ? (
      <StandingForm
        to={standing.to}
        place={standing.place}
        today={today}
        busy={work.busy}
        onClose={() => setStanding(null)}
        onSave={(next) =>
          work.act(standing.place.id, async () => {
            await saveTrackerStanding(standing.place.id, next)
            setStanding(null)
          })
        }
      />
    ) : null,
  })
}

const NO_TYPE = "No type"

const STATUS_TONES: Record<TrackerStatus, StatusTone> = { soon: "coming", building: "waiting", open: "live", closed: "quiet" }

const EMPTY_TAB: Record<TrackerListTab, string> = {
  published: "No places are on the site yet.",
  draft: "No drafts.",
}

/** Status, stage, type, neighbourhood, Needs work, and the days Views are counted over. */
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
        all="All statuses"
        options={TRACKER_STATUSES.map((status) => ({ value: status, label: TRACKER_STATUS_LABELS[status] }))}
        // A stage belongs to Under construction, so another status takes it off.
        onPick={(status) => onPick({ status: readTrackerStatus(status) ?? undefined, ...(status === "building" ? {} : { stage: undefined }) })}
      />
      <FilterChoice
        id="places-stage"
        label="Stage"
        value={search.stage}
        all="All stages"
        options={TRACKER_STAGES.map((stage) => ({ value: stage, label: TRACKER_STAGE_LABELS[stage] }))}
        onPick={(stage) => onPick({ stage: readTrackerStage(stage) ?? undefined, ...(stage ? { status: "building" } : {}) })}
      />
      <FilterChoice
        id="places-kind"
        label="Type"
        value={search.kind}
        all="All types"
        options={[...kinds.map((kind) => ({ value: kind.id, label: kind.name })), { value: "none", label: NO_TYPE }]}
        onPick={(kind) => onPick({ kind })}
      />
      {neighbourhoods.length ? (
        <FilterChoice
          id="places-neighbourhood"
          label="Neighbourhood"
          value={search.neighbourhood}
          all="All neighbourhoods"
          options={neighbourhoods.map((area) => ({ value: area.id, label: area.name }))}
          onPick={(neighbourhood) => onPick({ neighbourhood })}
        />
      ) : null}
      <FilterChoice
        id="places-gap"
        label="Needs work"
        value={search.gap}
        all="All places"
        options={[{ value: "any", label: "Anything missing" }, ...TRACKER_GAPS.map((gap) => ({ value: gap, label: TRACKER_GAP_LABELS[gap] }))]}
        onPick={(gap) => onPick({ gap: gap as TrackerGapFilter | undefined })}
      />
      <ViewsFilter id="places-views" days={search.days} onPick={(days) => onPick({ days })} />
    </FilterPopover>
  )
}
