import type * as React from "react"
import { Link } from "@tanstack/react-router"
import { LayoutGridIcon, MapIcon, XIcon } from "lucide-react"

import { PeopleFiltersPanel } from "@/components/directory-people/public/people-filters-panel"
import { PeopleHero } from "@/components/directory-people/public/people-hero"
import { PeopleMap } from "@/components/directory-people/public/people-map"
import { PersonCards } from "@/components/directory-people/public/person-cards"
import { RecentlyViewedPeople } from "@/components/directory-people/public/recently-viewed-people"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { DirectoryPagination } from "@/components/directory/public/directory-pagination"
import { filterChipClass } from "@/components/directory/public/filter-chip"
import { LineTabRow } from "@/components/directory/public/line-tabs"
import { PageSignUpBox } from "@/components/newsletter/page-sign-up-box"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { PeopleGroup, PublicPeoplePage } from "@/lib/api/directory-people/public"
import {
  PEOPLE_PUBLIC_SORT_LABELS,
  PEOPLE_PUBLIC_SORTS,
  peopleAreNarrowed,
  peopleListHref,
  peopleSortOf,
  type PeoplePageSearch,
  type PeoplePublicSort,
} from "@/lib/directory-people/people-page"
import { lowerFirst, peopleCountText } from "@/lib/directory-people/person-card"
import { focusRing } from "@/lib/layout/focus-ring"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { cn } from "@/lib/utils"

/** A link that stays on the page the list is on, with a new address. Each route gives its own. */
export type PeopleListLink = React.ComponentType<{ search: PeoplePageSearch } & Omit<React.ComponentProps<"a">, "href">>

/**
 * The People page's whole body, shared by `/people` and a role's own page
 * (task people/01, Parts 24 to 28): the band with its search bar, the count
 * with Filters, the order and the map switch beside it, then the groups, the
 * list or the map.
 *
 * Every control writes to the address and starts the list at its first page
 * again, because page 3 of the old list is nowhere in the new one.
 */
export function PeopleBrowse({
  data,
  search,
  path,
  title,
  intro,
  crumbs,
  rolePage = false,
  actions,
  ListLink,
  onSearch,
}: {
  data: PublicPeoplePage
  /** The address as it stands. On a role's page it holds no `role`: the page is the role. */
  search: PeoplePageSearch
  /** "/people", or the role's own page, for the page links. */
  path: string
  title: string
  intro: string
  crumbs: React.ReactNode
  rolePage?: boolean
  /** Suggest a person, once the site takes suggestions (Part 52). */
  actions?: React.ReactNode
  ListLink: PeopleListLink
  onSearch: (next: PeoplePageSearch) => void
}) {
  const { role, groups, people, total, page, pageSize, cardStyle, choices, category, listing, mapAvailable, map } = data
  const change = (patch: Partial<PeoplePageSearch>) => onSearch({ ...search, page: undefined, ...patch })
  const narrowed = peopleAreNarrowed(search)
  const who = role ? lowerFirst(role.pluralName) : "people"
  const nothing = narrowed ? `No ${who} match. Try fewer filters or other words.` : `No ${who} are listed yet.`
  const sort = peopleSortOf(search)
  // On a role's page and in a plain list the order is by name until somebody picks another.
  const shownSort = sort ?? (groups ? undefined : "name")
  // The place has a Clear of its own under the search bar.
  const clearAll = () => onSearch({ view: search.view, near: search.near, place: search.place })

  return (
    <DirectoryFrame
      hero={
        <PeopleHero
          crumbs={crumbs}
          title={title}
          intro={intro}
          searchLabel={rolePage ? `Search ${who}` : "Search people"}
          actions={actions}
          current={search}
          onSearchChange={(q) => change({ q: q || undefined })}
          onNearChange={(near, place) => change({ near, place, sort: undefined })}
          onNearClear={() => change({ near: undefined, place: undefined })}
        />
      }
    >
      <div style={{ marginBottom: `calc(${pageGutter} - 0.75rem)` }}>
        <LineTabRow
          menusAt="end"
          start={
            <div className="flex h-9 items-center gap-2">
              <p role="status" className="text-sm font-medium">
                {peopleCountText(total, role)}
              </p>
              {/* Takes everything off, which brings the groups back (Part 24). */}
              {narrowed || (search.sort && !rolePage) ? (
                <Button type="button" variant="ghost" size="sm" onClick={clearAll}>
                  Clear all
                </Button>
              ) : null}
            </div>
          }
          menus={
            <>
              <PeopleFiltersPanel search={search} choices={choices} onChange={change} />
              <div className="shrink-0">
                <Select
                  value={shownSort ?? ""}
                  onValueChange={(value) =>
                    // With a place picked the list is nearest first without saying so in the address.
                    change({ sort: value === "nearest" ? undefined : (value as PeoplePublicSort) })
                  }
                >
                  <SelectTrigger
                    aria-label="Order people by"
                    className="mt-[3px] h-8 border-0 bg-transparent px-0 shadow-none hover:bg-transparent dark:bg-transparent dark:hover:bg-transparent"
                  >
                    <span className="text-muted-foreground">Sort by</span>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {/* Nearest is offered once there is somewhere to measure from. */}
                    {PEOPLE_PUBLIC_SORTS.filter((option) => option !== "nearest" || search.near).map((option) => (
                      <SelectItem key={option} value={option}>
                        {PEOPLE_PUBLIC_SORT_LABELS[option]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {mapAvailable ? <ViewSwitch search={search} ListLink={ListLink} /> : null}
            </>
          }
        />
      </div>

      {/* What another page's link asked for. Neither is a choice in the panel, so each has its own way off. */}
      {category || listing ? (
        <div className="flex flex-wrap items-center gap-2">
          {[
            category ? { ...category, without: { category: undefined } } : null,
            listing ? { ...listing, without: { at: undefined } } : null,
          ].map((chip) =>
            chip ? (
              <ListLink
                key={chip.name}
                search={{ ...search, ...chip.without, page: undefined }}
                aria-label={`Show people outside ${chip.name} too`}
                className={cn(filterChipClass(true), "gap-1.5")}
              >
                {chip.name}
                <XIcon aria-hidden="true" className="size-4" />
              </ListLink>
            ) : null
          )}
        </div>
      ) : null}

      {map ? (
        <PeopleMap map={map} noMatchText={nothing} />
      ) : groups ? (
        groups.map((group) => <Group key={group.role?.slug ?? ""} group={group} />)
      ) : people.length ? (
        <PersonCards people={people} style={cardStyle} showRole={!role} />
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-6">
            <p role="status" className="text-center text-sm text-muted-foreground">
              {/* Past the last page is not the same as nobody at all. */}
              {total ? `There are no ${who} on this page.` : nothing}
            </p>
            {total ? (
              <Button type="button" variant="outline" size="sm" onClick={() => change({})}>
                Go to the first page
              </Button>
            ) : null}
            {!total && !narrowed ? actions : null}
          </CardContent>
        </Card>
      )}

      {map || groups ? null : (
        <DirectoryPagination
          page={page}
          pageSize={pageSize}
          total={total}
          hrefForPage={(next) => peopleListHref({ ...search, page: next }, path)}
          label="People pages"
        />
      )}

      {rolePage ? null : <PageSignUpBox place="people" />}
      {rolePage ? null : <RecentlyViewedPeople />}
    </DirectoryFrame>
  )
}

/** One role's heading with its first people, and the way to the rest (Part 24). */
function Group({ group }: { group: PeopleGroup }) {
  const { role, people, total, cardStyle } = group
  const id = `people-${role?.slug ?? "more"}`
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={id} className="text-2xl font-semibold tracking-tight wrap-anywhere">
          {role?.pluralName ?? "More people"}
        </h2>
        {/* Somebody shows under their main role only, so the role's page can hold more than its group does. */}
        {role && total > people.length ? (
          <Link
            to="/people/role/$slug"
            params={{ slug: role.slug }}
            search={{}}
            className={cn("rounded-sm text-sm font-medium underline underline-offset-4", focusRing)}
          >
            See all {total} {lowerFirst(role.pluralName)}
          </Link>
        ) : null}
      </div>
      <PersonCards people={people} style={cardStyle} />
    </section>
  )
}

/** Cards or map, as Real estate's own switch draws it. Both are links, so a map somebody sends opens as a map. */
function ViewSwitch({ search, ListLink }: { search: PeoplePageSearch; ListLink: PeopleListLink }) {
  const active = search.view === "map" ? "map" : "cards"
  const options = [
    { key: "cards", label: "Cards", Icon: LayoutGridIcon, view: undefined },
    { key: "map", label: "Map", Icon: MapIcon, view: "map" as const },
  ]
  return (
    <div
      role="group"
      aria-label="Show people as"
      className="mt-[3px] inline-flex h-8 w-fit shrink-0 items-center justify-center rounded-lg bg-muted p-0.5 text-muted-foreground"
    >
      {options.map(({ key, label, Icon, view }) => (
        <ListLink
          key={key}
          // The map has no pages, so the page number goes when the drawing changes.
          search={{ ...search, view, page: undefined }}
          aria-current={key === active ? "page" : undefined}
          className={cn(
            "inline-flex h-7 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors",
            focusRing,
            key === active ? "bg-background text-foreground shadow-sm" : "hover:text-foreground"
          )}
        >
          <Icon aria-hidden="true" className="size-4" />
          {label}
        </ListLink>
      ))}
    </div>
  )
}
