import type * as React from "react"
import { Link } from "@tanstack/react-router"
import { MegaphoneIcon, SearchIcon, XIcon } from "lucide-react"

import { RecentlyViewedPlaces } from "@/components/city-tracker/public/recently-viewed-places"
import { TrackerCards } from "@/components/city-tracker/public/tracker-cards"
import { TrackerFiltersPanel } from "@/components/city-tracker/public/tracker-filters-panel"
import { TrackerNumbers } from "@/components/city-tracker/public/tracker-numbers"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { DirectoryPagination } from "@/components/directory/public/directory-pagination"
import { filterChipClass } from "@/components/directory/public/filter-chip"
import { LineTabRow } from "@/components/directory/public/line-tabs"
import { NewsletterBox } from "@/components/newsletter/newsletter-box"
import { PublicHeroBand, PublicHeroBar } from "@/components/shared/public-hero-band"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { TrackerGroup, TrackerPageLoad } from "@/lib/api/city-tracker/public"
import {
  TRACKER_GROUP_LABELS,
  TRACKER_PUBLIC_SORT_LABELS,
  TRACKER_PUBLIC_SORTS,
  TRACKER_STATUS_PAGES,
  trackerIsNarrowed,
  trackerListHref,
  type TrackerPageSearch,
  type TrackerPublicSort,
} from "@/lib/city-tracker/city-tracker-page"
import { trackerPlacesText, type PublicTrackerCard, type TrackerCardList } from "@/lib/city-tracker/tracker-card"
import { isUpcoming, type TrackerStatus } from "@/lib/city-tracker/tracker-fields"
import { monthText } from "@/lib/city-tracker/tracker-numbers"
import { useSearchBoxText } from "@/lib/nav/list-search"
import { focusRing } from "@/lib/layout/focus-ring"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { cn } from "@/lib/utils"

/** A link that stays on the page the list is on, with a new address. Each route gives its own. */
export type TrackerListLink = React.ComponentType<{ search: TrackerPageSearch } & Omit<React.ComponentProps<"a">, "href">>

/**
 * The City tracker page's whole body, shared by `/city-tracker`, a status's
 * page and a kind's (task city-tracker/01, Parts 33 to 40): the band with its
 * numbers and its search bar, the count with Filters and the order beside it,
 * then the groups or the list.
 *
 * Every control writes to the address and starts the list at its first page
 * again, because page 3 of the old list is nowhere in the new one.
 */
export function TrackerBrowse({
  data,
  search,
  path,
  title,
  intro,
  crumbs,
  status,
  ownPage = false,
  ListLink,
  onSearch,
}: {
  data: TrackerPageLoad
  /** The address as it stands. A status's page holds no `status`, and a kind's no `kind`. */
  search: TrackerPageSearch
  /** "/city-tracker", or the status's or kind's own page, for the page links. */
  path: string
  title: string
  intro: string
  crumbs: React.ReactNode
  /** The status whose own page this is. */
  status?: TrackerStatus
  /** A status's or a kind's page, which has no numbers and nothing under its list. */
  ownPage?: boolean
  ListLink: TrackerListLink
  onSearch: (next: TrackerPageSearch) => void
}) {
  const { site, clock, groups, places, total, page, pageSize, cardStyle, choices, category, line, more, signUp } = data
  const change = (patch: Partial<TrackerPageSearch>) => onSearch({ ...search, page: undefined, ...patch })
  const narrowed = trackerIsNarrowed(search)
  const nothing = narrowed ? "No places match. Try fewer filters or other words." : "Nothing is tracked here yet."
  const sendATip = data.takesTips ? <SendATip /> : null

  return (
    <DirectoryFrame
      hero={
        <PublicHeroBand>
          {crumbs}
          <div className="flex min-w-0 flex-col gap-2">
            <h1 className="text-4xl font-bold tracking-tight wrap-anywhere md:text-5xl">{title}</h1>
            {intro ? <p className="text-base text-muted-foreground">{intro}</p> : null}
            {line ? <TrackerNumbers line={line} today={clock.today} /> : null}
          </div>
          <SearchBar label={ownPage ? `Search ${title}` : "Search places"} words={search.q ?? ""} onSearch={(q) => change({ q: q || undefined })} />
        </PublicHeroBand>
      }
    >
      <div style={{ marginBottom: `calc(${pageGutter} - 0.75rem)` }}>
        <LineTabRow
          menusAt="end"
          start={
            <div className="flex h-9 items-center gap-2">
              <p role="status" className="text-sm font-medium">
                {trackerPlacesText(total)}
              </p>
              {/* Takes everything off, which brings the groups back (Part 33). */}
              {narrowed || (search.sort && !ownPage) ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => onSearch({})}>
                  Clear all
                </Button>
              ) : null}
            </div>
          }
          menus={
            <>
              <TrackerFiltersPanel search={search} choices={choices} onChange={change} />
              <SortBy search={search} status={status} grouped={groups !== null} onChange={(sort) => change({ sort })} />
            </>
          }
        />
      </div>

      {/* What another link asked for. Neither is a choice in the panel, so each has its own way off. */}
      {search.built || category ? (
        <div className="flex flex-wrap items-center gap-2">
          {[
            search.built ? { name: "Being built now", label: "Show every place", without: { built: undefined } } : null,
            category ? { name: category.name, label: `Show places outside ${category.name} too`, without: { category: undefined } } : null,
          ].map((chip) =>
            chip ? (
              <ListLink
                key={chip.name}
                search={{ ...search, ...chip.without, page: undefined }}
                aria-label={chip.label}
                className={cn(filterChipClass(true), "gap-1.5")}
              >
                {chip.name}
                <XIcon aria-hidden="true" className="size-4" />
              </ListLink>
            ) : null
          )}
        </div>
      ) : null}

      {groups?.length ? (
        groups.map((group) => <Group key={group.status} group={group} style={cardStyle} clock={clock} />)
      ) : places.length ? (
        <List places={places} style={cardStyle} clock={clock} closing={status === "closed" && !search.sort} />
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-6">
            <p role="status" className="text-center text-sm text-muted-foreground">
              {/* Past the last page is not the same as nothing at all. */}
              {total ? "There are no places on this page." : nothing}
            </p>
            {total ? (
              <Button type="button" variant="outline" size="sm" onClick={() => change({})}>
                Go to the first page
              </Button>
            ) : null}
            {ownPage && !total && !narrowed ? sendATip : null}
          </CardContent>
        </Card>
      )}

      {groups ? null : (
        <DirectoryPagination
          page={page}
          pageSize={pageSize}
          total={total}
          hrefForPage={(next) => trackerListHref({ ...search, page: next }, path)}
          label="City tracker pages"
        />
      )}

      {ownPage ? null : (
        <>
          <More more={more} thisYear={clock.today.slice(0, 4)} tip={sendATip} />
          {signUp ? (
            <NewsletterBox
              siteName={site.name}
              heading="Get city news by email"
              source="City tracker"
              humanCheckSiteKey={signUp.humanCheckSiteKey}
            />
          ) : null}
          <RecentlyViewedPlaces />
        </>
      )}
    </DirectoryFrame>
  )
}

/** One bar to search by name, address and words. The typed words are handed over straight away on Enter. */
function SearchBar({ label, words, onSearch }: { label: string; words: string; onSearch: (words: string) => void }) {
  const [text, setText] = useSearchBoxText(words, onSearch)
  return (
    <PublicHeroBar onSubmit={() => onSearch(text)}>
      <div className="relative min-w-0 flex-1">
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={label}
          aria-label={label}
          className="border-0 pl-9 text-base shadow-none focus-visible:ring-0"
        />
      </div>
      <Button type="submit">Search</Button>
    </PublicHeroBar>
  )
}

/**
 * The four orders (Part 36). A status's page starts in its own order, which is
 * the soonest first for a place that hasn't opened and the newest first for
 * one that has, and picking that one again takes the order off the address.
 */
function SortBy({
  search,
  status,
  grouped,
  onChange,
}: {
  search: TrackerPageSearch
  status: TrackerStatus | undefined
  grouped: boolean
  onChange: (sort: TrackerPublicSort | undefined) => void
}) {
  const shown = status ?? search.status
  const start: TrackerPublicSort = status && isUpcoming({ status }) ? "soonest" : "latest"
  // Opening soonest has nothing to show among places that have opened.
  const offered = TRACKER_PUBLIC_SORTS.filter((sort) => sort !== "soonest" || !shown || isUpcoming({ status: shown }) || search.sort === sort)
  return (
    <div className="shrink-0">
      <Select
        value={search.sort ?? (grouped ? "" : start)}
        onValueChange={(value) => onChange(status && value === start ? undefined : (value as TrackerPublicSort))}
      >
        <SelectTrigger
          aria-label="Order places by"
          className="mt-[3px] h-8 border-0 bg-transparent px-0 shadow-none hover:bg-transparent dark:bg-transparent dark:hover:bg-transparent"
        >
          <span className="text-muted-foreground">Sort by</span>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {offered.map((sort) => (
            <SelectItem key={sort} value={sort}>
              {TRACKER_PUBLIC_SORT_LABELS[sort]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** One status's heading with its first places, and the way to the rest (Part 33). */
function Group({ group, style, clock }: { group: TrackerGroup } & Pick<TrackerCardList, "style" | "clock">) {
  const { status, places, total } = group
  const id = `tracker-${status}`
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={id} className="text-2xl font-semibold tracking-tight">
          {TRACKER_GROUP_LABELS[status]}
        </h2>
        {total > places.length ? (
          <Link
            to="/city-tracker/status/$slug"
            params={{ slug: TRACKER_STATUS_PAGES[status].slug }}
            search={{}}
            aria-label={`See all ${total}, ${TRACKER_GROUP_LABELS[status]}`}
            className={cn("rounded-sm text-sm font-medium underline underline-offset-4", focusRing)}
          >
            See all {total}
          </Link>
        ) : null}
      </div>
      <TrackerCards places={places} style={style} clock={clock} />
    </section>
  )
}

/** One list. "Recently closed" starts with what is in its last weeks, under a heading of its own (Part 39). */
function List({ places, style, clock, closing }: TrackerCardList & { closing: boolean }) {
  const last = closing ? places.filter((place) => place.lastDay) : []
  if (!last.length) return <TrackerCards places={places} style={style} clock={clock} />
  const parts: [string, PublicTrackerCard[]][] = [
    ["Closing soon", last],
    ["Closed", places.filter((place) => !place.lastDay)],
  ]
  return parts.map(([name, some]) =>
    some.length ? (
      <section key={name} aria-label={name} className="grid gap-3">
        <h2 className="text-2xl font-semibold tracking-tight">{name}</h2>
        <TrackerCards places={some} style={style} clock={clock} />
      </section>
    ) : null
  )
}

/** The way to the form at /send-a-tip (Part 12). */
function SendATip() {
  return (
    <Button asChild variant="outline">
      <Link to="/send-a-tip">
        <MegaphoneIcon /> Send a tip
      </Link>
    </Button>
  )
}

/** The other pages under the cards: the newest month and year with something in them, and the busiest neighbourhoods. */
function More({ more, thisYear, tip }: { more: TrackerPageLoad["more"]; thisYear: string; tip: React.ReactNode }) {
  if (!more.month && !more.year && !more.neighbourhoods && !tip) return null
  return (
    <nav aria-label="More from City tracker" className="flex flex-wrap gap-2">
      {more.month ? (
        <Button asChild variant="outline">
          <Link to="/city-tracker/month/$month" params={{ month: more.month }}>
            {monthText(more.month)}
          </Link>
        </Button>
      ) : null}
      {more.year ? (
        <Button asChild variant="outline">
          <Link to="/city-tracker/year/$year" params={{ year: more.year }}>
            {more.year === thisYear ? `${more.year} so far` : more.year}
          </Link>
        </Button>
      ) : null}
      {more.neighbourhoods ? (
        <Button asChild variant="outline">
          <Link to="/city-tracker/neighbourhoods">Busiest neighbourhoods</Link>
        </Button>
      ) : null}
      {tip}
    </nav>
  )
}
