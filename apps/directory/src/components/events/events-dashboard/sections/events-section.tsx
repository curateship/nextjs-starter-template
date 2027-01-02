import * as React from "react"
import { CalendarIcon, TentIcon } from "lucide-react"

import { EmptyRecord } from "@/components/crm/record-frame"
import { filledFilter } from "@/components/directory/filled-filter"
import { categoryBulk, deleteBulk, featureBulk, publishBulk } from "@/components/directory/record-bulk"
import { type ActionEvent, EventRecord } from "@/components/events/events-dashboard/event-record"
import type { EventsLoaded, EventsSectionProps } from "@/components/events/events-dashboard/load-section"
import { EventDateCell } from "@/components/events/events-dashboard/event-date-cell"
import { NewEventDropdown } from "@/components/events/events-dashboard/new-event-dropdown"
import { CategoriesCell, categoryFilter } from "@/components/directory/categories-cell"
import { viewsFilter, viewsHeading } from "@/components/directory/listings-dashboard/views-filter"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { useJoinFestival } from "@/components/events/events-dashboard/use-join-festival"
import { useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import type { SelectedMenuControls } from "@/components/shared/mass-select"
import type { RecordAction } from "@/components/shared/record-footer"
import { oneName } from "@/components/shared/rename-box"
import { NoneCell } from "@/components/shared/table-cells"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { makeRecordCache, NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, duplicateAction, pageAction, publishAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { type BulkPick, BulkPickRows, RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  changeEvents,
  copyEvent,
  type EventInList,
  type EventSummary,
  getEventErrorMessage,
  loadEventDeleteImpact,
  loadEventFilterCounts,
  loadEventForEdit,
  loadMatchingEvents,
  removeEvents,
  saveEvent,
} from "@/lib/api/events/events"
import { getFestivalErrorMessage, leaveFestival, loadFestivalChoices } from "@/lib/api/events/festivals"
import { ALL_TAB, oneTab, type OrAll } from "@/lib/directory/all-tab"
import { describeRepeat } from "@/lib/events/event-repeat"
import {
  DEFAULT_EVENT_SORT,
  EVENT_SORT_COLUMNS,
  type EventSortColumn,
  eventSortDirection,
} from "@/lib/events/event-sort"
import { EVENT_TAB_LABELS, EVENT_TABS, type EventsSearch, type EventTab } from "@/lib/events/events-dashboard-search"
import { EVENT_TITLE_MAX } from "@/lib/events/field-lengths"
import { EVENT_VISIBILITIES, EVENT_VISIBILITY_LABELS, type EventVisibility } from "@/lib/events/visibility"
import { peopleNotTold } from "@/lib/events/people-on-the-list"
import { SCHEDULE_STATUS_LABELS } from "@/lib/events/schedule-status"
import { formatDate } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { readOneOf, useListSearchNavigate, useListSort } from "@/lib/nav/list-search"

type Data = Extract<EventsLoaded, { section: "events" }>

const NOUN = { one: "event", many: "events" }

/** One read per event, shared by a hover and the open, and dropped when the row is left. */
const eventCache = makeRecordCache((id: string) => loadEventForEdit(id))

const NO_FESTIVAL = "none"
const VISIBILITY_OPTIONS = EVENT_VISIBILITIES.map((value) => ({ value, label: EVENT_VISIBILITY_LABELS[value] }))

/** What Clear empties: the filters, and never the tab or the sort. */
const NO_FILTERS = { days: undefined, category: undefined, festival: undefined, visibility: undefined, filled: undefined, page: undefined } satisfies EventsSearch

/**
 * The Events row: the site's events, a repeating one once, behind Upcoming,
 * Past and Draft tabs, each with its count, searched, sorted and paged on the
 * server. Upcoming starts with the event that is soonest.
 *
 * - **Select** sets a category, adds to a festival, publishes, features, puts
 *   in a newsletter and deletes.
 * - **Filter** has a category, a festival, who can find it, and the range the Views column counts.
 * - **Right:** the open event, which saves itself (`event-record.tsx`).
 */
export function EventsSection({ data, search, frame, onChanged }: EventsSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const { page, categories, festivals: festivalChoices, sections } = data
  const q = search.q ?? ""
  const tab: OrAll<EventTab> = search.tab ?? "upcoming"
  const viewDays = search.days ?? "all"
  const startsWith = (column: EventSortColumn) => eventSortDirection(column, oneTab(tab))
  const sort = readOneOf(search.sort, EVENT_SORT_COLUMNS) ?? DEFAULT_EVENT_SORT
  const direction = search.direction ?? startsWith(sort)
  const toggleSort = useListSort<EventSortColumn>({ sort, direction }, startsWith)

  const rows = page.events
  const festivalOptions = festivalChoices.map(({ id, title }) => ({ value: id, label: title }))
  const openId = search.open
  const filterKey = [tab, q, search.category, search.festival, search.visibility, search.filled, viewDays].join("|")
  const work = useRecordWork({
    describeError: getEventErrorMessage,
    refresh: () => {
      eventCache.forget()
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
    describeError: getEventErrorMessage,
  })
  const { ticked } = list
  const newsletters = useNewsletterPicks("events")
  React.useEffect(() => () => eventCache.forget(), [])

  const festivals = useJoinFestival({
    fromSelect: true,
    onJoined: async (_festivalId, leftOut) => {
      await work.readAgain(ticked)
      // A repeating event that was left out stays ticked, as any refused row does.
      list.keepTicked(leftOut)
    },
  })

  // A cell's own: one event, and its question when it would leave another festival.
  const putting = useJoinFestival({ onJoined: () => work.readAgain([]) })

  const actionsOf = ({ id, title, slug, status, laterDates }: ActionEvent): RecordAction[] => {
    const published = status === "published"
    return [
      pageAction({ word: "event", path: `/events/${slug}`, published }),
      publishAction(published, () => work.act(id, () => saveEvent({ id, status: published ? "draft" : "published" }))),
      // A draft copy, opened at once so the admin can change the day.
      duplicateAction(
        () =>
          void work.run(async () => {
            const made = await work.many([id], () => copyEvent(id))
            await work.refresh()
            setListSearch({ tab: "draft", open: made.id, sort: undefined, direction: undefined, page: undefined })
          })
      ),
      ...newsletters.actions(id),
      deleteAction({
        title: `Delete ${title}?`,
        description: () => goesWith([id], laterDates),
        describeError: getEventErrorMessage,
        work: () => list.deleteMany(() => removeEvents([id])),
      }),
    ]
  }

  const found = {
    search: search.q,
    tab,
    categoryId: search.category,
    festivalId: search.festival,
    visibility: search.visibility,
    filled: search.filled,
  }
  const pickFilter = (patch: EventsSearch) => setListSearch({ ...patch, page: undefined })

  const bulk = {
    picks: [
      categoryBulk(list, categories, getEventErrorMessage, (ids, change) => changeEvents(ids, { kind: "category", ...change })),
      {
        key: "festival",
        label: "Add to a festival",
        icon: TentIcon,
        content: (menu) => <FestivalRows menu={menu} onPick={(festivalId) => festivals.join(festivalId, ticked)} />,
      } satisfies BulkPick,
      newsletters.pick(ticked),
    ],
    actions: [
      ...publishBulk(list, (ids, status) => changeEvents(ids, { kind: "status", status })),
      ...featureBulk(list, "the Events page", (ids, featured) => changeEvents(ids, { kind: "featured", featured })),
      deleteBulk(
        list,
        () => goesWith(ticked, rows.filter((event) => ticked.includes(event.id)).reduce((sum, event) => sum + event.seriesDates.total, 0)),
        () => removeEvents(ticked)
      ),
    ],
    matching: () => loadMatchingEvents(found),
  }

  const narrowed = Boolean(q.trim() || search.category || search.festival || search.visibility || search.filled)
  const anyEvents = EVENT_TABS.some((each) => page.tabCounts[each] > 0)
  const middle = (
    <RecordsList<EventInList, EventSortColumn>
      name="events"
      list={list}
      rows={rows}
      tabs={<ListTabs value={tab} counts={{ ...page.tabCounts, [ALL_TAB]: page.total }} />}
      search={{ value: q, label: "Search events by title, address or place" }}
      filters={{
        filters: [
          categoryFilter(categories, search.category, (category) => pickFilter({ category })),
          ...(festivalChoices.length
            ? [
                {
                  id: "festival",
                  label: "Festival",
                  all: "All events",
                  value: search.festival,
                  options: festivalOptions,
                  onPick: (festival: string | undefined) => pickFilter({ festival }),
                },
              ]
            : []),
          {
            id: "visibility",
            label: "Who can find it",
            all: "All events",
            value: search.visibility,
            options: VISIBILITY_OPTIONS,
            onPick: (visibility) => pickFilter({ visibility: visibility as EventVisibility | undefined }),
          },
          ...filledFilter(sections, search.filled, (filled) => pickFilter({ filled })),
          viewsFilter("days", search.days, (days) => pickFilter({ days })),
        ],
        onClear: () => setListSearch(NO_FILTERS),
        counts: () => loadEventFilterCounts(found),
      }}
      primary={<NewEventDropdown categories={categories} festivals={festivalChoices} filtered={search} />}
      main={{
        key: "title",
        label: "Event",
        cell: (event) => ({
          lead: <RowThumbnail url={event.coverImage} icon={CalendarIcon} />,
          name: event.title,
          line: tab === ALL_TAB ? [EVENT_TAB_LABELS[event.tab], rowLine(event)].filter(Boolean).join(" · ") : rowLine(event),
        }),
      }}
      columns={[
        {
          key: "date",
          label: "Starts",
          width: 170,
          narrow: true,
          cell: (event) => (
            <EventDateCell event={event} today={page.today} timeZone={page.timeZone} onSave={(job) => work.saves(event.id, job)} />
          ),
        },
        {
          key: "festival",
          label: "Festival",
          width: 150,
          sortable: false,
          change: (event) => ({
            label: `Festival of ${event.title}`,
            value: event.festivalId ?? NO_FESTIVAL,
            options: [...festivalOptions, { value: NO_FESTIVAL, label: "No festival" }],
            onPick: (next) => work.saves(event.id, () => (next === NO_FESTIVAL ? leaveFestival(event.id) : putting.put(next, event.id))),
            children: (shown) =>
              shown === NO_FESTIVAL ? (
                <NoneCell />
              ) : (
                <span className="truncate">
                  {festivalChoices.find((festival) => festival.id === shown)?.title}
                  {event.repeat ? <span className="text-muted-foreground"> · first date only</span> : null}
                </span>
              ),
          }),
        },
        {
          key: "categories",
          label: "Categories",
          width: 160,
          sortable: false,
          cell: (event) => (
            <CategoriesCell
              of={event.title}
              categories={categories}
              ids={event.categoryIds}
              missing={false}
              hint="Where visitors find it on the Events page."
              onSave={({ ids }) => work.saves(event.id, () => saveEvent({ id: event.id, categoryIds: ids }))}
            />
          ),
        },
        {
          key: "visibility",
          label: "Who can find it",
          width: 150,
          sortable: false,
          change: (event) => ({
            label: `Who can find ${event.title}`,
            value: event.visibility,
            options: VISIBILITY_OPTIONS,
            onPick: (next) => work.saves(event.id, () => saveEvent({ id: event.id, visibility: next as EventVisibility })),
            children: (shown) => EVENT_VISIBILITY_LABELS[shown as EventVisibility],
          }),
        },
        {
          key: "views",
          label: viewsHeading(viewDays),
          width: 110,
          cellClassName: "tabular-nums",
          cell: (event) => event.views.toLocaleString(),
        },
        { key: "updated", label: "Updated", width: 120, cell: (event) => formatDate(event.updatedAt) },
      ]}
      rename={(event) => oneName(event.title, EVENT_TITLE_MAX, (title) => work.saves(event.id, () => saveEvent({ id: event.id, title })))}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      usualSort={{ sort: DEFAULT_EVENT_SORT, direction: startsWith(DEFAULT_EVENT_SORT) }}
      actions={(event) => actionsOf({ ...event, laterDates: event.seriesDates.total })}
      bulk={bulk}
      empty={
        narrowed ? (
          <NoMatches words={q} noun="events" onClear={() => setListSearch({ q: undefined, ...NO_FILTERS })} />
        ) : !anyEvents ? (
          "No events yet. Make the first one with New event."
        ) : tab === ALL_TAB ? (
          "No events."
        ) : tab === "upcoming" ? (
          "Nothing is coming up."
        ) : (
          `No ${EVENT_TAB_LABELS[tab].toLowerCase()} events.`
        )
      }
      pager={page}
      prefetch={(id) => eventCache.prefetch(id)}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Event",
      showLabel: "Show the event",
      content: openId ? (
        <EventRecord
          key={openId}
          eventId={openId}
          title={rows.find((event) => event.id === openId)?.title ?? "Event"}
          read={eventCache.get.bind(eventCache)}
          categories={categories}
          work={work}
          actionsOf={actionsOf}
          onSaved={() => {
            eventCache.forget(openId)
            void onChanged()
          }}
          onOpenEvent={list.open}
          onGone={list.skip}
        />
      ) : (
        <EmptyRecord
          title="Event"
          icon={<CalendarIcon aria-hidden />}
          line={narrowed ? NO_MATCH_LINE : "Make an event with New event to see it here."}
          hideLabel="Hide the event"
        />
      ),
    },
    windows: (
      <>
        {festivals.question}
        {putting.question}
      </>
    ),
  })
}

/** The site's festivals to pick from, read when the menu steps into them. */
function FestivalRows({ menu, onPick }: { menu: SelectedMenuControls; onPick: (festivalId: string) => void }) {
  const read = useLoad(loadFestivalChoices, getFestivalErrorMessage)
  if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} />
  if (!read.data) return <LoadingRow label="Reading the festivals…" />
  return (
    <BulkPickRows
      menu={menu}
      none="Make a festival in the Festivals row first."
      rows={read.data.map((festival) => ({
        key: festival.id,
        label: <span className="min-w-0 truncate">{festival.title}</span>,
        value: festival.id,
      }))}
      onPick={onPick}
    />
  )
}

/** The line under a title: a repeat says so, otherwise its place or its categories. */
function rowLine(event: EventSummary): string {
  const { total, upcoming } = event.seriesDates
  const parts: string[] = []
  if (event.repeat) parts.push(`${describeRepeat(event.repeat)}, ${upcoming} more ${upcoming === 1 ? "date" : "dates"} coming`)
  else if (total) parts.push(`No longer repeats, ${total} later ${total === 1 ? "date" : "dates"}`)
  if (event.visibility === "private") parts.push("Private")
  if (event.featuredNow) parts.push("Featured")
  if (!parts.length) parts.push(event.placeName || (event.categories.length ? event.categories.join(", ") : `/events/${event.slug}`))
  // Cancelled or postponed goes first, so it is never cut off (task events/27).
  if (event.scheduleStatus !== "scheduled") parts.unshift(SCHEDULE_STATUS_LABELS[event.scheduleStatus])
  return parts.join(" · ")
}

/** What goes with these events, read before the question is asked: their later dates, and who loses their place. */
async function goesWith(ids: string[], laterDates: number) {
  const people = peopleNotTold(await loadEventDeleteImpact(ids))
  const one = ids.length === 1
  const dates = laterDates ? `${one ? "Its" : "Their"} ${laterDates} later ${laterDates === 1 ? "date goes" : "dates go"} too.` : ""
  return [
    one ? "Its page stops opening." : "Their pages stop opening.",
    dates,
    `The listings and categories ${one ? "it points" : "they point"} at stay.`,
    people,
    "This can't be undone.",
  ]
    .filter(Boolean)
    .join(" ")
}
