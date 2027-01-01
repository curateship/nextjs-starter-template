import {
  createFileRoute,
  Link,
  notFound,
  useNavigate,
} from "@tanstack/react-router"

import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { DirectoryPagination } from "@/components/directory/public/directory-pagination"
import {
  LineTabDivider,
  LineTabRow,
} from "@/components/directory/public/line-tabs"
import {
  EventCategoryMenu,
  EventDateFilters,
  EventDateRangeNote,
  EventTimeTabs,
} from "@/components/events/public/event-filters"
import { EventList } from "@/components/events/public/event-list"
import { EventMap } from "@/components/events/public/event-map"
import { EventsHero } from "@/components/events/public/events-hero"
import { SuggestEventButton } from "@/components/events/public/suggest-event-button"
import { SubscribeMenu } from "@/components/events/public/calendar-menus"
import { EventMonth } from "@/components/events/public/event-month"
import { EventViewSwitch } from "@/components/events/public/event-view-switch"
import { PageSignUpBox } from "@/components/newsletter/page-sign-up-box"
import { Button } from "@/components/ui/button"
import { requirePageVisible } from "@/lib/api/content/pages"
import { loadEventsPage } from "@/lib/api/events/public"
import {
  directoryDescription,
  directoryHead,
  directoryTitle,
} from "@/lib/directory/public-seo"
import { DEFAULT_DIRECTORY_NEAR_RADIUS_KM } from "@/lib/directory/public-search"
import { formatMonthLabel, parseYearMonth, toMonthString } from "@/lib/events/calendar-grid"
import {
  eventDateFilterText,
  eventNearText,
  eventsListHref,
  readEventsSearch,
  type EventDateSearch,
  type EventsPageSearch,
} from "@/lib/events/events-page"
import { formatEventDay } from "@/lib/events/event-time"
import { focusRing } from "@/lib/layout/focus-ring"
import { pageGutter } from "@/lib/layout/shell-gutter"

/**
 * The Events page: what is coming up, as a list or a month. It opens on the
 * list. The view, the month, a chosen day and the filters all live in the
 * address, so a shared link opens the same view.
 */
export const Route = createFileRoute("/events")({
  validateSearch: readEventsSearch,
  // Read again, because the router keeps address words the reader dropped,
  // like `?when=someday`, beside the ones it returned. Passed on as they are,
  // the endpoint refuses them and the visitor gets an error page.
  loaderDeps: ({ search }) => readEventsSearch(search),
  loader: async ({ deps }) => {
    const [, data] = await Promise.all([
      requirePageVisible("/events"),
      loadEventsPage(deps),
    ])
    if (!data) throw notFound()
    return data
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    // A month and the past list each say which they are, so two tabs or two
    // bookmarks can be told apart. Every other view is the page's own title.
    const name =
      loaderData.view === "month"
        ? `${formatMonthLabel(loaderData.month)} events`
        : loaderData.view === "list" && loaderData.past
          ? "Past events"
          : loaderData.words.title
    return directoryHead(
      directoryTitle(name, loaderData.site.name),
      directoryDescription(`What is on at ${loaderData.site.name}.`)
    )
  },
  component: EventsRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
})

function EventsRoute() {
  const data = Route.useLoaderData()
  const search = Route.useLoaderDeps()
  // What the server found, not what was typed: a category or a place that is
  // not here is left out of every link, the same as it is left out of the list.
  // Every key is named in one order, because a link's address is written in
  // its keys' order, and an order taken from the address can differ between
  // the server and the browser, which then disagree about every chip's link.
  const listOrMap = data.view !== "month" ? data : null
  const current: EventsPageSearch = {
    view: search.view,
    list: data.view === "list" && data.past ? "past" : undefined,
    month: search.month,
    day: search.day,
    page: search.page,
    place: listOrMap?.place?.slug,
    q: listOrMap ? search.q : undefined,
    category: data.category?.slug,
    when: search.when,
    from: search.from,
    to: search.to,
    near: listOrMap?.nearby.near,
    radius: listOrMap?.nearby.radius,
    area: listOrMap?.nearby.area,
  }
  // What the list and the map share, so switching between them keeps it.
  const shared: EventsPageSearch = {
    place: current.place,
    q: current.q,
    when: current.when,
    from: current.from,
    to: current.to,
    near: current.near,
    radius: current.radius,
    area: current.area,
  }
  const onMap = data.view === "map"
  const categoryName = data.category?.name
  const navigate = useNavigate()
  // A box in the band writes to the address and starts the list again, because
  // page 3 of the old list is nowhere in the new one.
  const setSearch = (patch: Partial<EventsPageSearch>) =>
    void navigate({
      to: "/events",
      search: { ...current, page: undefined, ...patch },
    })

  // The row over the list: Upcoming and Past on the upcoming list and Past,
  // the dates there and on the map, and the category on every view.
  const hasTabs = data.view === "list" && !data.day && Boolean(data.dateCounts)
  const dateMenu =
    data.view === "list" && !data.day && !data.past && data.dateCounts ? (
      <EventDateFilters current={current} counts={data.dateCounts} />
    ) : data.view === "map" ? (
      <EventDateFilters current={current} counts={data.dateCounts} />
    ) : null
  const categoryMenu = data.categories.length ? (
    <EventCategoryMenu
      categories={data.categories}
      current={current.category}
      // A category works on every view, so this one keeps the view it is on,
      // the month it is showing and the day it is narrowed to.
      onChange={(category) => setSearch({ category })}
    />
  ) : null

  // "All upcoming events" leaves a day or a place but keeps what the visitor
  // narrowed by: a category filter comes along everywhere.
  const keptFilters: EventsPageSearch = {
    category: current.category,
    q: current.q,
  }
  // Past keeps only the category, the words and the place; the upcoming list
  // is narrowed by dates and distance as well.
  const listNarrowed = Boolean(
    current.category ||
      current.q ||
      current.place ||
      (!current.list &&
        (current.when || current.from || current.to || current.near))
  )

  const switcher = (
    <EventViewSwitch
      current={data.view}
      hasMap={data.hasMap}
      month={
        data.view === "list" && data.day
          ? toMonthString(parseYearMonth(data.day)!)
          : undefined
      }
      category={current.category}
      filters={current.list === "past" ? { place: current.place, q: current.q } : shared}
    />
  )

  return (
    <DirectoryFrame
      hero={
        <EventsHero
          crumbs={
            <DirectoryBreadcrumbs
              inBand
              crumbs={[
                { label: data.site.name, home: true },
                { label: data.words.title },
              ]}
            />
          }
          title={data.words.title}
          intro={[data.words.intro, `All times are ${data.zone}.`].filter(Boolean)}
          actions={
            <>
              {data.canSuggest ? <SuggestEventButton /> : null}
              {data.calendarFeedUrl ? (
                <SubscribeMenu feedUrl={data.calendarFeedUrl} />
              ) : null}
            </>
          }
          current={current}
          radius={current.radius ?? DEFAULT_DIRECTORY_NEAR_RADIUS_KM}
          // The typed words narrow the upcoming list, so searching from the
          // month opens the list, the same as a distance does.
          onSearchChange={(value) =>
            void navigate({
              to: "/events",
              search: {
                view: onMap ? "map" : undefined,
                list: current.list,
                place: current.place,
                category: current.category,
                q: value || undefined,
                when: current.when,
                from: current.from,
                to: current.to,
                near: current.near,
                radius: current.radius,
                area: current.area,
              },
            })
          }
          // A distance belongs to the upcoming list, so it leaves Past.
          onNearChange={(near, area, radius) =>
            setSearch({
              near,
              radius,
              area,
              view: onMap ? "map" : undefined,
              day: undefined,
              list: undefined,
            })
          }
          onRadiusChange={(radius) => setSearch({ radius })}
          onNearClear={() =>
            setSearch({ near: undefined, radius: undefined, area: undefined })
          }
        />
      }
    >
      {/*
       * The underlined row over the list (Tyler's drawing of 25 Nov 2026):
       * Upcoming and Past, then the dates and the category, at the start;
       * List, Month and Map at the end. It sits the same distance from the rows under it as from
       * the band over it. The band's distance is the site's own spacing from
       * Settings → Styling, so this reads the same number and takes off the
       * 12px the page column already puts between every two blocks.
       */}
      <div
        className="flex flex-col gap-3"
        style={{ marginBottom: `calc(${pageGutter} - 0.75rem)` }}
      >
        <LineTabRow
          start={
            data.view === "list" && !data.day && data.dateCounts ? (
              <EventTimeTabs current={current} counts={data.dateCounts} />
            ) : null
          }
          menus={
            dateMenu || categoryMenu ? (
              <>
                {/* Between the tabs and the menus, so only with both. */}
                {hasTabs ? <LineTabDivider /> : null}
                {dateMenu}
                {categoryMenu}
              </>
            ) : null
          }
          end={switcher}
        />
        {dateMenu ? <EventDateRangeNote current={current} /> : null}
      </div>

      {data.view === "map" ? (
        <EventMap
          apiKey={data.mapKey}
          pins={data.pins}
          total={data.total}
          unplaced={data.unplaced}
        />
      ) : data.view === "month" ? (
        <EventMonth
          month={data.month}
          events={data.events}
          festivals={data.festivals}
          today={data.today}
          category={data.category}
        />
      ) : data.day ? (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold">
              {formatEventDay(data.day)}
            </h2>
            <Link
              to="/events"
              search={keptFilters}
              className={`rounded-sm text-sm text-muted-foreground hover:text-foreground hover:underline ${focusRing}`}
            >
              All upcoming events
            </Link>
          </div>
          <EventList
            byMonths={false}
            lines={data.lines}
            today={data.today}
            emptyMessage={
              categoryName
                ? `Nothing in ${categoryName} is on that day.`
                : "Nothing is on that day."
            }
          />
        </>
      ) : (
        <>
          {data.place ? (
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold">
                At{" "}
                {data.place.linked ? (
                  <Link
                    to="/directory/$slug"
                    params={{ slug: data.place.slug }}
                    search={{}}
                    className={`rounded-sm hover:underline ${focusRing}`}
                  >
                    {data.place.title}
                  </Link>
                ) : (
                  data.place.title
                )}
              </h2>
              <Link
                to="/events"
                search={keptFilters}
                className={`rounded-sm text-sm text-muted-foreground hover:text-foreground hover:underline ${focusRing}`}
              >
                All upcoming events
              </Link>
            </div>
          ) : null}
          <EventList
            lines={data.lines}
            today={data.today}
            emptyMessage={
              // Past the last page is not the same as nothing coming up.
              data.total
                ? "There are no events on this page."
                : data.past
                  ? nothingHappened(categoryName, data.place?.title, current.q)
                  : nothingComingUp(
                    data.dates,
                    categoryName,
                    data.place?.title,
                    eventNearText(data.nearby),
                    current.q
                  )
            }
            emptyAction={
              !data.total && listNarrowed ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setSearch({
                      place: undefined,
                      q: undefined,
                      category: undefined,
                      when: undefined,
                      from: undefined,
                      to: undefined,
                      near: undefined,
                      radius: undefined,
                      area: undefined,
                    })
                  }
                >
                  Clear all
                </Button>
              ) : null
            }
          />
          <DirectoryPagination
            page={data.page}
            pageSize={data.pageSize}
            total={data.total}
            hrefForPage={(next) =>
              eventsListHref({
                list: current.list,
                place: current.place,
                category: current.category,
                q: current.q,
                ...data.dates,
                ...data.nearby,
                page: next,
              })
            }
            label="Event pages"
          />
        </>
      )}
      <PageSignUpBox place="events" />
    </DirectoryFrame>
  )
}

/**
 * The Past list's empty card, naming what it was narrowed by the way the
 * upcoming list's does: "Nothing in Live music at The Rex has happened yet."
 */
function nothingHappened(
  categoryName: string | undefined,
  placeTitle: string | undefined,
  typed: string | undefined
): string {
  if (!categoryName && !placeTitle && !typed) return "Nothing has happened here yet."
  return [
    "Nothing",
    typed ? ` matching "${typed}"` : "",
    categoryName ? ` in ${categoryName}` : "",
    placeTitle ? ` at ${placeTitle}` : "",
    " has happened yet.",
  ].join("")
}

/**
 * The upcoming list's empty card, naming what it was narrowed by:
 * "Nothing is on this weekend in Live music at The Rex within 5 km of
 * Toronto.", or "Nothing is coming up yet." with no filter at all.
 */
function nothingComingUp(
  dates: EventDateSearch,
  categoryName: string | undefined,
  placeTitle: string | undefined,
  nearText: string,
  typed: string | undefined
): string {
  const when = eventDateFilterText(dates)
  const filtered = when || categoryName || placeTitle || nearText || typed
  return [
    when ? `Nothing is on ${when}` : "Nothing is coming up",
    typed ? ` matching "${typed}"` : "",
    categoryName ? ` in ${categoryName}` : "",
    placeTitle ? ` at ${placeTitle}` : "",
    nearText ? ` ${nearText}` : "",
    filtered ? "." : " yet.",
  ].join("")
}
