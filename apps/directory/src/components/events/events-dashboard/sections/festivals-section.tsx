import * as React from "react"
import { TentIcon } from "lucide-react"

import { EmptyRecord } from "@/components/crm/record-frame"
import { deleteBulk, publishBulk } from "@/components/directory/record-bulk"
import { type ActionFestival, FestivalRecord } from "@/components/events/events-dashboard/festival-record"
import type { EventsLoaded, EventsSectionProps } from "@/components/events/events-dashboard/load-section"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { FilterChoice } from "@/components/shared/filter-choice"
import { FilterPopover } from "@/components/shared/filter-popover"
import type { RecordAction } from "@/components/shared/record-footer"
import { StatusLabel } from "@/components/shared/status-label"
import { ChoiceCell } from "@/components/shared/table-cells"
import { makeRecordCache, NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import {
  changeOne,
  deleteAction,
  duplicateAction,
  pageAction,
  publishAction,
  useRecordWork,
} from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import {
  changeFestivalsStatus,
  copyFestival,
  type FestivalSummary,
  getFestivalErrorMessage,
  loadFestivalForEdit,
  removeFestivals,
  saveNewFestival,
} from "@/lib/api/events/festivals"
import type { EventsSearch } from "@/lib/events/events-dashboard-search"
import {
  FESTIVAL_SORT_COLUMNS,
  FESTIVAL_STATUS_LABELS,
  festivalDeleteWords,
  festivalShownText,
  type FestivalSortColumn,
  festivalSortDirection,
  type FestivalStatus,
  MAX_FESTIVAL_TITLE,
} from "@/lib/events/festivals"
import { readOneOf, useListSearchNavigate, useListSort } from "@/lib/nav/list-search"

type Data = Extract<EventsLoaded, { section: "festivals" }>

const NOUN = { one: "festival", many: "festivals" }

/** One read per festival, shared by a hover and the open, and dropped when Festivals is left. */
const festivalCache = makeRecordCache((id: string) => loadFestivalForEdit(id))

/** What Clear empties. */
const NO_FILTERS = { status: undefined, page: undefined } satisfies EventsSearch

/**
 * The Festivals row (task events/38, Part 1): each festival is one page for
 * many events. Select publishes, unpublishes and deletes. The open one saves
 * itself (`festival-record.tsx`).
 */
export function FestivalsSection({ data, search, frame, onChanged }: EventsSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const { page } = data
  const q = search.q ?? ""
  const { status } = search
  const sort = readOneOf(search.sort, FESTIVAL_SORT_COLUMNS) ?? "dates"
  const direction = search.direction ?? festivalSortDirection(sort)
  const toggleSort = useListSort<FestivalSortColumn>({ sort, direction }, festivalSortDirection)
  const rows = page.festivals
  const openId = search.open
  const filterKey = [q, status].join("|")
  const work = useRecordWork({
    describeError: getFestivalErrorMessage,
    refresh: () => {
      festivalCache.forget()
      return onChanged()
    },
  })
  const list = useRecordsList({
    noun: NOUN,
    rows: rows.map(({ id, title }) => ({ id, name: title })),
    openId,
    filterKey,
    listKey: [filterKey, sort, direction, page.page, page.pageSize].join("|"),
    work,
    describeError: getFestivalErrorMessage,
  })
  const { ticked } = list
  const narrowed = Boolean(q.trim() || status)
  // A festival keeps its events' titles and statuses, and those change under Events.
  React.useEffect(() => () => festivalCache.forget(), [])

  const setStatus = (id: string, next: FestivalStatus) => changeOne(changeFestivalsStatus([id], next))
  const actionsOf = ({ id, title, slug, status: now, events }: ActionFestival): RecordAction[] => {
    const published = now === "published"
    return [
      pageAction({ word: "festival", path: `/festivals/${slug}`, published }),
      publishAction(published, () => work.act(id, () => setStatus(id, published ? "draft" : "published"))),
      // Next year's to start from: the same words and cover, a draft with no events. It opens on the right.
      duplicateAction(
        () =>
          void work.run(async () => {
            const made = await work.many([id], () => copyFestival(id))
            await work.refresh()
            setListSearch({ open: made.id })
          })
      ),
      deleteAction({
        title: `Delete ${title}?`,
        description: festivalDeleteWords([{ title, events }]),
        describeError: getFestivalErrorMessage,
        work: () => list.deleteMany(() => removeFestivals([id])),
      }),
    ]
  }

  const middle = (
    <RecordsList<FestivalSummary, FestivalSortColumn>
      name="festivals"
      list={list}
      rows={rows}
      heading={{ icon: TentIcon, label: "Festivals" }}
      search={{ value: q, label: "Search festivals by title or address" }}
      filter={
        <FilterPopover contentClassName="w-60" count={status ? 1 : 0} onClear={() => setListSearch(NO_FILTERS)} save={null}>
          <FilterChoice
            id="festivals-status"
            label="Status"
            value={status}
            all="All statuses"
            options={STATUS_OPTIONS}
            onPick={(next) => setListSearch({ status: next, page: undefined })}
          />
        </FilterPopover>
      }
      primary={
        <NewFestivalDropdown
          onCreated={async (id) => {
            await work.refresh()
            setListSearch({ open: id })
          }}
        />
      }
      main={{
        key: "title",
        label: "Festival",
        cell: (festival) => ({
          lead: <RowThumbnail url={festival.coverImage} icon={TentIcon} />,
          name: festival.title,
          narrow: festival.dates ?? "No dates yet",
          line: `${festival.featured ? "Featured · " : ""}/festivals/${festival.slug}`,
        }),
      }}
      columns={[
        { key: "dates", label: "Dates", className: "hidden md:hidden @lg:table-cell", cell: (festival) => festival.dates ?? "No dates yet" },
        {
          key: "events",
          label: "Events",
          className: "hidden md:hidden @xl:table-cell",
          cellClassName: "tabular-nums",
          cell: (festival) => festivalShownText(festival.shown, festival.events),
        },
        {
          key: "status",
          label: "Status",
          className: "hidden md:hidden @2xl:table-cell",
          cell: (festival) => (
            <ChoiceCell
              label={`Status of ${festival.title}`}
              value={festival.status}
              options={STATUS_OPTIONS}
              onPick={(next) => work.saves(festival.id, () => setStatus(festival.id, next))}
            >
              {(shown) => <StatusLabel tone={shown === "published" ? "live" : "quiet"}>{FESTIVAL_STATUS_LABELS[shown]}</StatusLabel>}
            </ChoiceCell>
          ),
        },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      actions={actionsOf}
      bulk={{
        actions: [
          ...publishBulk(
            list,
            (next) => changeFestivalsStatus(ticked, next),
            "Visitors can see each of them at once. One with no event that is published and public stays a draft, and is named."
          ),
          deleteBulk(list, festivalDeleteWords(rows.filter((festival) => ticked.includes(festival.id))), () => removeFestivals(ticked)),
        ],
      }}
      empty={
        narrowed ? (
          <NoMatches words={q} noun="festivals" onClear={() => setListSearch({ q: undefined, ...NO_FILTERS })} />
        ) : (
          "No festivals yet. A festival is one page for many events. Make one with New festival."
        )
      }
      pager={page}
      prefetch={(id) => festivalCache.prefetch(id)}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Festival",
      showLabel: "Show the festival",
      content: openId ? (
        <FestivalRecord
          key={openId}
          festivalId={openId}
          title={rows.find((festival) => festival.id === openId)?.title ?? "Festival"}
          read={festivalCache.get.bind(festivalCache)}
          work={work}
          actionsOf={actionsOf}
          onSaved={() => {
            festivalCache.forget(openId)
            void onChanged()
          }}
          onGone={list.skip}
        />
      ) : (
        <EmptyRecord
          title="Festival"
          icon={<TentIcon aria-hidden />}
          line={narrowed ? NO_MATCH_LINE : "Make a festival with New festival to see it here."}
          hideLabel="Hide the festival"
        />
      ),
    },
  })
}

const STATUS_OPTIONS = (["published", "draft"] as const).map((value) => ({ value, label: FESTIVAL_STATUS_LABELS[value] }))

/** New festival: a title, as a dropdown under its button. It starts as a draft and opens on the right. */
function NewFestivalDropdown({ onCreated }: { onCreated: (id: string) => Promise<void> }) {
  return (
    <NewRecord
      noun="festival"
      empty={{ title: "" }}
      missing={({ title }) => ({ title: title.trim() ? undefined : "Give the festival a title." })}
      describeError={getFestivalErrorMessage}
      create={({ title }) => saveNewFestival({ title: title.trim() })}
      onCreated={(made) => onCreated(made.id)}
    >
      {(form) => (
        <NewText
          form={form}
          name="title"
          label="Title"
          hint="It starts as a draft."
          max={MAX_FESTIVAL_TITLE}
          example="Summerlicious"
          autoFocus
        />
      )}
    </NewRecord>
  )
}
