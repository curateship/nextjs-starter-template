import * as React from "react"
import { Building2Icon, CircleDotIcon, MapIcon } from "lucide-react"

import type { TrackerLoaded, TrackerSectionProps } from "@/components/city-tracker/tracker-dashboard/load-section"
import { NewPlaceDropdown } from "@/components/city-tracker/tracker-dashboard/new-place-dropdown"
import { placeCache, usePlaceActions } from "@/components/city-tracker/tracker-dashboard/place-actions"
import { LastDayBox } from "@/components/city-tracker/tracker-dashboard/place-lines"
import { PlaceRecord } from "@/components/city-tracker/tracker-dashboard/place-record"
import { PlacesTabs } from "@/components/city-tracker/tracker-dashboard/places-tabs"
import { StandingForm } from "@/components/city-tracker/tracker-dashboard/standing-form"
import { TrackerPhoto } from "@/components/city-tracker/tracker-photo"
import { EmptyRecord } from "@/components/crm/record-frame"
import { filledFilter } from "@/components/directory/filled-filter"
import { viewsFilter, viewsHeading } from "@/components/directory/listings-dashboard/views-filter"
import { choiceBulk, deleteBulk, publishBulk, typeBulk } from "@/components/directory/record-bulk"
import { typeChange, typeChoices, TypeValue } from "@/components/directory/type-choices"
import { useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import { oneName } from "@/components/shared/rename-box"
import { StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { BoxCell, ChoiceCell, MissingCell, NoneCell, OpenCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { changeOne, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { type BulkPick, BulkPickRows, RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import {
  changeManyPlaces,
  getTrackerErrorMessage,
  loadMatchingPlaces,
  loadPlaceFilterCounts,
  removeTrackerPlaces,
  saveTrackerPlace,
  saveTrackerStanding,
  type TrackerListRow,
} from "@/lib/api/city-tracker/places"
import { saveNewTrackerKind } from "@/lib/api/city-tracker/kinds"
import { type TrackerGapFilter, type TrackerSearch } from "@/lib/city-tracker/tracker-dashboard-search"
import {
  readTrackerStage,
  readTrackerStatus,
  TRACKER_GAP_LABELS,
  TRACKER_GAPS,
  TRACKER_STAGE_LABELS,
  TRACKER_STAGES,
  TRACKER_STATUS_LABELS,
  TRACKER_NAME_MAX,
  TRACKER_STATUSES,
  type TrackerStatus,
} from "@/lib/city-tracker/tracker-fields"
import {
  TRACKER_SORT_COLUMNS,
  type TrackerListTab,
  type TrackerSortColumn,
  trackerSortDirection,
  TRACKER_TAB_LABELS,
} from "@/lib/city-tracker/tracker-sort"
import { standingInList } from "@/lib/city-tracker/tracker-timeline"
import { ALL_TAB, type OrAll } from "@/lib/directory/all-tab"
import { NO_KIND } from "@/lib/directory/listing-types"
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
  filled: undefined,
  days: undefined,
  page: undefined,
} satisfies TrackerSearch

const NOUN = { one: "place", many: "places" }

/**
 * The Places row (task city-tracker/01, Part 1): the site's places behind
 * their tabs, searched, sorted and paged on the server.
 *
 * - **Published and Draft** list places. Select sets a status with its date, a
 *   type or a neighbourhood, publishes, unpublishes and deletes.
 * - **Needs you and Tips** are `place-needs-section.tsx`.
 * - **Right:** the open place, saving itself (`place-record.tsx`).
 */
export function PlacesSection({ data, search, frame, onChanged }: TrackerSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const q = search.q ?? ""
  const tab = (search.tab ?? "published") as OrAll<TrackerListTab>
  const viewDays = search.days ?? "all"
  const sort = TRACKER_SORT_COLUMNS.find((each) => each === search.sort) ?? "changed"
  const direction = search.direction ?? trackerSortDirection(sort)
  const toggleSort = useListSort<TrackerSortColumn>({ sort, direction }, trackerSortDirection)

  const { places, tabCounts, neighbourhoods, today } = data.page
  const openId = search.open
  const filterKey = [tab, q, search.status, search.stage, search.kind, search.neighbourhood, search.gap, search.filled].join("|")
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
  /** A status picked in the table or in Select, waiting for its date. */
  const [standing, setStanding] = React.useState<{ places: TrackerListRow | string[]; to: TrackerStatus } | null>(null)
  React.useEffect(() => () => placeCache.forget(), [])

  const pickFilter = (patch: TrackerSearch) => setListSearch({ ...patch, page: undefined })
  const openName = places.find((place) => place.id === openId)?.name

  const actionsOf = usePlaceActions({ work, list, newsletters })

  const found = {
    tab,
    q: search.q,
    status: search.status,
    stage: search.stage,
    kindId: search.kind,
    neighbourhoodId: search.neighbourhood,
    gap: search.gap,
    filled: search.filled,
  }
  const bulk = {
    picks: [
      {
        key: "status",
        label: "Set a status",
        icon: CircleDotIcon,
        // Its date is asked for next, and that box is the question too.
        content: (menu) => (
          <BulkPickRows menu={menu} rows={STATUS_CHOICES.map((choice) => ({ key: choice.value, label: choice.label, value: choice.value }))} onPick={(to) => setStanding({ places: ticked, to })} />
        ),
      } satisfies BulkPick,
      typeBulk(list, data.kinds, (ids, kindId) => changeManyPlaces(ids, { kind: "kind", kindId })),
      ...(neighbourhoods.length
        ? [
            choiceBulk(list, {
              key: "neighbourhood",
              label: "Set a neighbourhood",
              icon: MapIcon,
              options: [...neighbourhoods.map((area) => ({ value: area.id, label: area.name })), { value: "none", label: "No neighbourhood" }],
              description: "It takes the place of the neighbourhood each has now.",
              send: (ids, area) => changeManyPlaces(ids, { kind: "neighbourhood", neighbourhoodId: area === "none" ? null : area }),
            }),
          ]
        : []),
      newsletters.pick(ticked),
    ],
    actions: [
      ...publishBulk(
        list,
        (ids, state) => changeManyPlaces(ids, { kind: "state", state }),
        "Visitors can see each of them at once. One with no status or no address stays a draft, and is named."
      ),
      deleteBulk(list, "They go for good, with their timelines, and their pages stop existing. Their listings stay.", () =>
        removeTrackerPlaces(ticked)
      ),
    ],
    matching: () => loadMatchingPlaces(found),
  }

  const filterCount = [search.status, search.stage, search.kind, search.neighbourhood, search.gap, search.filled, search.days].filter(Boolean).length
  const narrowed = Boolean(q.trim() || filterCount)
  const anyPlaces = tabCounts.published + tabCounts.draft > 0
  const empty = narrowed ? (
    <NoMatches words={q} noun="places" onClear={() => setListSearch({ q: undefined, ...NO_FILTERS })} />
  ) : anyPlaces ? (
    tab === ALL_TAB ? "No places." : EMPTY_TAB[tab]
  ) : (
    "No places yet. Add the first one with New place."
  )
  const frameProps = {
    list,
    tabs: <PlacesTabs value={tab} counts={tabCounts} total={data.page.total} q={search.q} />,
    search: { value: q, label: "Search places by name or address" },
    primary: <NewPlaceDropdown kinds={data.kinds} filtered={search} />,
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
      usualSort={{ sort: "changed", direction: trackerSortDirection("changed") }}
      filters={{
        filters: [
          {
            id: "status",
            label: "Status",
            all: "All statuses",
            value: search.status,
            options: STATUS_CHOICES,
            // A stage belongs to Under construction, so another status takes it off.
            onPick: (status) => pickFilter({ status: readTrackerStatus(status) ?? undefined, ...(status === "building" ? {} : { stage: undefined }) }),
          },
          {
            id: "stage",
            label: "Stage",
            all: "All stages",
            value: search.stage,
            options: TRACKER_STAGES.map((stage) => ({ value: stage, label: TRACKER_STAGE_LABELS[stage] })),
            onPick: (stage) => pickFilter({ stage: readTrackerStage(stage) ?? undefined, ...(stage ? { status: "building" } : {}) }),
          },
          {
            id: "kind",
            label: "Type",
            all: "All types",
            value: search.kind,
            options: [...typeChoices(data.kinds), { value: "none", label: NO_KIND }],
            onPick: (kind) => pickFilter({ kind }),
          },
          ...(neighbourhoods.length
            ? [
                {
                  id: "neighbourhood",
                  label: "Neighbourhood",
                  all: "All neighbourhoods",
                  value: search.neighbourhood,
                  options: neighbourhoods.map((area) => ({ value: area.id, label: area.name })),
                  onPick: (neighbourhood: string | undefined) => pickFilter({ neighbourhood }),
                },
              ]
            : []),
          {
            id: "gap",
            label: "Needs work",
            all: "All places",
            value: search.gap,
            options: [{ value: "any", label: "Anything missing" }, ...TRACKER_GAPS.map((gap) => ({ value: gap, label: TRACKER_GAP_LABELS[gap] }))],
            onPick: (gap) => pickFilter({ gap: gap as TrackerGapFilter | undefined }),
          },
          ...filledFilter(data.sections, search.filled, (filled) => pickFilter({ filled })),
          viewsFilter("days", search.days, (days) => pickFilter({ days })),
        ],
        onClear: () => setListSearch(NO_FILTERS),
        counts: () => loadPlaceFilterCounts(found),
      }}
      rename={(place) => oneName(place.name, TRACKER_NAME_MAX, (name) => work.saves(place.id, () => saveTrackerPlace(place.id, { name })))}
      main={{
        key: "name",
        label: "Place",
        cell: (place) => ({
          lead: <TrackerPhoto place={place} sizes="28px" iconClassName="size-4" className="size-7 rounded-md" />,
          name: place.name,
          line: [tab === ALL_TAB ? TRACKER_TAB_LABELS[place.state] : "", place.neighbourhood].filter(Boolean).join(" · ") || undefined,
        }),
      }}
      columns={[
        {
          key: "status",
          label: "Status",
          width: 180,
          narrow: true,
          cell: (place) => {
            const { label, date } = standingInList(place, today)
            return (
              <span className="grid justify-items-start in-data-row-line:flex in-data-row-line:items-center in-data-row-line:gap-1">
                <ChoiceCell
                  label={`Status of ${place.name}`}
                  value={place.status ?? ""}
                  options={STATUS_CHOICES}
                  onPick={(next) => {
                    const to = readTrackerStatus(next)
                    if (to) setStanding({ places: place, to })
                  }}
                >
                  {() => <StatusLabel tone={place.status ? STATUS_TONES[place.status] : "quiet"}>{label}</StatusLabel>}
                </ChoiceCell>
                {date && place.status ? (
                  // The day has its own click (Tyler's polish pick, 1 Jan 2027), in the box Details changes it in.
                  place.lastDay ? (
                    <BoxCell
                      label={`Last day of ${place.name}`}
                      className={DAY}
                      box={<LastDayBox lastDay={place.lastDay} busy={work.busy} onPick={(lastDay) => work.act(place.id, () => saveTrackerStanding(place.id, { lastDay }))} />}
                    >
                      {date}
                    </BoxCell>
                  ) : (
                    <OpenCell label={`Date of ${place.name}: ${date}`} className={DAY} onOpen={() => setStanding({ places: place, to: place.status! })}>
                      {date}
                    </OpenCell>
                  )
                ) : null}
              </span>
            )
          },
        },
        {
          key: "kind",
          label: "Type",
          width: 150,
          cell: (place) => <TypeValue type={place.kind} />,
          change: (place) =>
            typeChange({
              of: place.name,
              kindId: place.kind?.id ?? null,
              kinds: data.kinds,
              onPick: (kindId) => work.saves(place.id, () => changeOne(changeManyPlaces([place.id], { kind: "kind", kindId }))),
              onMake: (name) =>
                work.saves(place.id, async () => {
                  const kind = await saveNewTrackerKind({ name, icon: "building", color: "slate" })
                  await changeOne(changeManyPlaces([place.id], { kind: "kind", kindId: kind.id }))
                }),
            }),
        },
        {
          key: "neighbourhood",
          label: "Neighbourhood",
          width: 170,
          change: (place) => {
            // Its own area may be a district no longer offered; the name still shows.
            const current = neighbourhoods.find((area) => area.name === place.neighbourhood)
            return {
              label: `Neighbourhood of ${place.name}`,
              value: current?.id ?? "",
              options: [{ value: "", label: "None" }, ...neighbourhoods.map((area) => ({ value: area.id, label: area.name }))],
              onPick: (id) => work.saves(place.id, () => changeOne(changeManyPlaces([place.id], { kind: "neighbourhood", neighbourhoodId: id || null }))),
              children: (id) => {
                const shown = id === (current?.id ?? "") ? place.neighbourhood : neighbourhoods.find((area) => area.id === id)?.name
                if (shown) return <span className="truncate">{shown}</span>
                // The same rule as Details: a published place lacks one, if the site has any to give.
                return place.state === "published" && neighbourhoods.length ? <MissingCell /> : <NoneCell />
              },
            }
          },
        },
        {
          key: "views",
          label: viewsHeading(viewDays),
          width: 120,
          cellClassName: "tabular-nums",
          cell: (place) => place.views.toLocaleString(),
        },
        { key: "changed", label: "Updated", width: 120, cell: (place) => formatDate(place.updatedAt) },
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
        {...(Array.isArray(standing.places) ? { many: list.these } : { place: standing.places })}
        today={today}
        busy={work.busy || list.busy}
        onClose={() => setStanding(null)}
        onSave={(next) => {
          const { places, to } = standing
          if (Array.isArray(places)) {
            setStanding(null)
            void list.changeMany(places, (ids) => changeManyPlaces(ids, { kind: "standing", standing: { ...next, status: to } }))
          } else
            work.act(places.id, async () => {
              await saveTrackerStanding(places.id, next)
              setStanding(null)
            })
        }}
      />
    ) : null,
  })
}

const STATUS_CHOICES = TRACKER_STATUSES.map((status) => ({ value: status, label: TRACKER_STATUS_LABELS[status] }))

/** The day under the status: smaller words, and its own click. */
const DAY = "min-h-6 text-xs text-muted-foreground"

const STATUS_TONES: Record<TrackerStatus, StatusTone> = { soon: "coming", building: "waiting", open: "live", closed: "quiet" }

const EMPTY_TAB: Record<TrackerListTab, string> = {
  published: "No places are on the site yet.",
  draft: "No drafts.",
}
