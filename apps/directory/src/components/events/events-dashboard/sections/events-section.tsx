import * as React from "react"
import { CalendarIcon, TentIcon } from "lucide-react"

import { EmptyRecord } from "@/components/crm/record-frame"
import { categoryBulk, deleteBulk, featureBulk, publishBulk } from "@/components/directory/record-bulk"
import { type ActionEvent, EventRecord } from "@/components/events/events-dashboard/event-record"
import type { EventsLoaded, EventsSectionProps } from "@/components/events/events-dashboard/load-section"
import { NewEventDropdown } from "@/components/events/events-dashboard/new-event-dropdown"
import { ViewsFilter, viewsHeading } from "@/components/directory/listings-dashboard/views-filter"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { useJoinFestival } from "@/components/events/events-dashboard/use-join-festival"
import { useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import { FilterChoice } from "@/components/shared/filter-choice"
import { FilterPopover } from "@/components/shared/filter-popover"
import type { SelectedMenuControls } from "@/components/shared/mass-select"
import type { RecordAction } from "@/components/shared/record-footer"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { makeRecordCache, NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, duplicateAction, pageAction, publishAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { type BulkPick, BulkPickRows, RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  changeEvents,
  copyEvent,
  type EventSummary,
  getEventErrorMessage,
  loadEventDeleteImpact,
  loadEventForEdit,
  removeEvents,
  saveEvent,
} from "@/lib/api/events/events"
import { getFestivalErrorMessage, loadFestivalChoices } from "@/lib/api/events/festivals"
import { categoryTreeOrder } from "@/lib/directory/category-tree"
import { describeRepeat } from "@/lib/events/event-repeat"
import {
  DEFAULT_EVENT_SORT,
  EVENT_SORT_COLUMNS,
  type EventSortColumn,
  eventSortDirection,
} from "@/lib/events/event-sort"
import { wallClockWithYear } from "@/lib/events/event-time"
import { EVENT_TAB_LABELS, EVENT_TABS, type EventsSearch, type EventTab } from "@/lib/events/events-dashboard-search"
import { peopleNotTold } from "@/lib/events/people-on-the-list"
import { SCHEDULE_STATUS_LABELS } from "@/lib/events/schedule-status"
import { formatDate } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { readOneOf, useListSearchNavigate, useListSort } from "@/lib/nav/list-search"

type Data = Extract<EventsLoaded, { section: "events" }>

const NOUN = { one: "event", many: "events" }

/** One read per event, shared by a hover and the open, and dropped when the row is left. */
const eventCache = makeRecordCache((id: string) => loadEventForEdit(id))

/** What Clear empties: the filters, and never the tab or the sort. */
const NO_FILTERS = { days: undefined, category: undefined, page: undefined } satisfies EventsSearch

/**
 * The Events row: the site's events, a repeating one once, behind Upcoming,
 * Past and Draft tabs, each with its count, searched, sorted and paged on the
 * server. Upcoming starts with the event that is soonest.
 *
 * - **Select** sets a category, adds to a festival, publishes, features, puts
 *   in a newsletter and deletes.
 * - **Filter** has a category, and the range the Views column counts.
 * - **Right:** the open event, which saves itself (`event-record.tsx`).
 */
export function EventsSection({ data, search, frame, onChanged }: EventsSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const { page, categories } = data
  const q = search.q ?? ""
  const tab: EventTab = search.tab ?? "upcoming"
  const viewDays = search.days ?? "all"
  const startsWith = (column: EventSortColumn) => eventSortDirection(column, tab)
  const sort = readOneOf(search.sort, EVENT_SORT_COLUMNS) ?? DEFAULT_EVENT_SORT
  const direction = search.direction ?? startsWith(sort)
  const toggleSort = useListSort<EventSortColumn>({ sort, direction }, startsWith)

  const rows = page.events
  const openId = search.open
  const filterKey = [tab, q, search.category, viewDays].join("|")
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

  const bulk = {
    picks: [
      categoryBulk(list, categories, getEventErrorMessage, (change) => changeEvents(ticked, { kind: "category", ...change })),
      {
        key: "festival",
        label: "Add to a festival",
        icon: TentIcon,
        content: (menu) => <FestivalRows menu={menu} onPick={(festivalId) => festivals.join(festivalId, ticked)} />,
      } satisfies BulkPick,
      newsletters.pick(ticked),
    ],
    actions: [
      ...publishBulk(list, (status) => changeEvents(ticked, { kind: "status", status })),
      ...featureBulk(list, "the Events page", (featured) => changeEvents(ticked, { kind: "featured", featured })),
      deleteBulk(
        list,
        () => goesWith(ticked, rows.filter((event) => ticked.includes(event.id)).reduce((sum, event) => sum + event.seriesDates.total, 0)),
        () => removeEvents(ticked)
      ),
    ],
  }

  const filterCount = (viewDays !== "all" ? 1 : 0) + (search.category ? 1 : 0)
  const narrowed = Boolean(q.trim() || search.category)
  const anyEvents = EVENT_TABS.some((each) => page.tabCounts[each] > 0)
  const dateOf = (event: EventSummary) => wallClockWithYear(event.nextStart, page.today)

  const middle = (
    <RecordsList<EventSummary, EventSortColumn>
      name="events"
      list={list}
      rows={rows}
      tabs={<ListTabs value={tab} counts={page.tabCounts} />}
      search={{ value: q, label: "Search events by title, address or place" }}
      filter={
        <FilterPopover contentClassName="w-60" count={filterCount} onClear={() => setListSearch(NO_FILTERS)} save={null}>
          <FilterChoice
            id="events-category"
            label="Category"
            value={search.category}
            all="All categories"
            options={categoryTreeOrder(categories).map(({ category }) => ({ value: category.id, label: category.name }))}
            onPick={(category) => setListSearch({ category, page: undefined })}
          />
          <ViewsFilter id="events-views" days={search.days} onPick={(days) => setListSearch({ days, page: undefined })} />
        </FilterPopover>
      }
      primary={<NewEventDropdown />}
      main={{
        key: "title",
        label: "Event",
        cell: (event) => ({
          lead: <RowThumbnail url={event.coverImage} icon={CalendarIcon} />,
          name: event.title,
          narrow: dateOf(event),
          line: rowLine(event),
        }),
      }}
      columns={[
        { key: "date", label: "Date", className: "hidden md:hidden @lg:table-cell", cell: dateOf },
        {
          key: "views",
          label: viewsHeading(viewDays),
          className: "hidden md:hidden @2xl:table-cell",
          cellClassName: "tabular-nums",
          cell: (event) => event.views.toLocaleString(),
        },
        { key: "updated", label: "Updated", className: "hidden md:hidden @4xl:table-cell", cell: (event) => formatDate(event.updatedAt) },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      actions={(event) => actionsOf({ ...event, laterDates: event.seriesDates.total })}
      bulk={bulk}
      empty={
        narrowed ? (
          <NoMatches words={q} noun="events" onClear={() => setListSearch({ q: undefined, ...NO_FILTERS })} />
        ) : !anyEvents ? (
          "No events yet. Make the first one with New event."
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
    windows: festivals.question,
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
  // A repeating event's festival is its first date's alone, so its row does not claim it.
  if (event.festival && !event.repeat && !total) parts.push(event.festival)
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
