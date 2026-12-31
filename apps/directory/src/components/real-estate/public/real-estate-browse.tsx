import type * as React from "react"
import { Link } from "@tanstack/react-router"
import { CalendarIcon, LayoutGridIcon, MapIcon, PlusIcon } from "lucide-react"

import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { DirectoryPagination } from "@/components/directory/public/directory-pagination"
import { filterChipClass } from "@/components/directory/public/filter-chip"
import { LineTabRow } from "@/components/directory/public/line-tabs"
import { PageSignUpBox } from "@/components/newsletter/page-sign-up-box"
import { OpenHousesSubscribeMenu } from "@/components/real-estate/public/open-house-lines"
import {
  RealEstateCards,
  RealEstateDealTabs,
  RealEstateHero,
  type RealEstateListLink,
} from "@/components/real-estate/public/real-estate-cards"
import { EmailMeNewOnes } from "@/components/real-estate/public/email-me-new-ones"
import { CompareBar } from "@/components/real-estate/public/real-estate-compare"
import { RealEstateFiltersPanel } from "@/components/real-estate/public/real-estate-filters-panel"
import { RealEstateMap } from "@/components/real-estate/public/real-estate-map"
import { RecentlyViewedRealEstate } from "@/components/real-estate/public/recently-viewed-real-estate"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { OpenRealEstatePage } from "@/lib/api/real-estate/public"
import { focusRing } from "@/lib/layout/focus-ring"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { alertSearchOf, leftOutOfAlert, type RealEstateAlertSearch } from "@/lib/real-estate/real-estate-alerts"
import { DEAL_LABELS } from "@/lib/real-estate/real-estate-fields"
import {
  REAL_ESTATE_PUBLIC_SORT_LABELS,
  REAL_ESTATE_PUBLIC_SORTS,
  realEstateIsNarrowed,
  realEstateListHref,
  withoutPanelFilters,
  type RealEstatePageSearch,
  type RealEstatePublicSort,
} from "@/lib/real-estate/real-estate-page"
import { cn } from "@/lib/utils"

/**
 * The Real estate page's whole body, shared by `/real-estate` and a
 * neighbourhood's own page (task real-estate/01, Parts 15 to 18): the band
 * with its search bar, the two tabs with Filters, the order and the map
 * switch beside them, the "Open house this weekend" chip while any property
 * has one (Part 35), then the cards or the map.
 *
 * Every control writes to the address and starts the list at its first page
 * again, because page 3 of the old list is nowhere in the new one.
 */
export function RealEstateBrowse({
  data,
  search,
  path,
  title,
  intro,
  crumbs,
  fixedArea = false,
  ListLink,
  onSearch,
}: {
  data: OpenRealEstatePage
  /** The address as it stands. On a neighbourhood's page it holds no `area`: the page is the area. */
  search: RealEstatePageSearch
  /** "/real-estate", or the neighbourhood's own page, for the page links. */
  path: string
  title: string
  intro: string
  crumbs: React.ReactNode
  fixedArea?: boolean
  ListLink: RealEstateListLink
  onSearch: (next: RealEstatePageSearch) => void
}) {
  const { deal, counts, properties, total, page, pageSize, choices, lister, mapAvailable, map, sidePages } = data
  const change = (patch: Partial<RealEstatePageSearch>) => onSearch({ ...search, page: undefined, ...patch })
  const narrowed = realEstateIsNarrowed(search)
  const sort: RealEstatePublicSort = search.sort ?? "newest"
  // What an alert made here keeps: the filters as the list applied them, so a
  // kind the site no longer has is left out and a neighbourhood's own page counts as its neighbourhood.
  const alertSearch: RealEstateAlertSearch = {
    ...alertSearchOf(search),
    kind: choices.kinds.some((kind) => kind.id === search.kind) ? search.kind : undefined,
    area: data.area?.slug,
  }
  const nothing = narrowed
    ? "No properties match. Try fewer filters or a wider distance."
    : `Nothing ${DEAL_LABELS[deal].toLowerCase()} right now.`
  const clearAll = () =>
    onSearch({
      ...withoutPanelFilters(search),
      q: undefined,
      near: undefined,
      radius: undefined,
      place: undefined,
      by: undefined,
      open: undefined,
    })

  return (
    <DirectoryFrame
      hero={
        <RealEstateHero
          crumbs={crumbs}
          title={title}
          intro={intro}
          current={search}
          onSearchChange={(q) => change({ q: q || undefined })}
          onNearChange={(near, place, radius) => change({ near, place, radius })}
          onRadiusChange={(radius) => change({ radius })}
          onNearClear={() =>
            change({
              near: undefined,
              place: undefined,
              radius: undefined,
              // Nearest has nothing to measure from once the place is gone.
              sort: search.sort === "distance" ? undefined : search.sort,
            })
          }
          actions={
            data.takesPosts ? (
              <Button asChild variant="outline">
                <Link to="/post-a-property">
                  <PlusIcon />
                  Post a property
                </Link>
              </Button>
            ) : null
          }
        />
      }
    >
      {/* The underlined row the Deals page has: the tabs at the start, the menus at the end. */}
      <div style={{ marginBottom: `calc(${pageGutter} - 0.75rem)` }}>
        <LineTabRow
          menusAt="end"
          start={<RealEstateDealTabs current={deal} counts={counts} search={search} ListLink={ListLink} />}
          menus={
            <>
              <RealEstateFiltersPanel deal={deal} search={search} choices={choices} fixedArea={fixedArea} onChange={change} />
              <EmailMeNewOnes search={alertSearch} leftOut={leftOutOfAlert(search)} />
              <div className="shrink-0">
                <Select value={sort} onValueChange={(value) => change({ sort: value === "newest" ? undefined : (value as RealEstatePublicSort) })}>
                  <SelectTrigger
                    aria-label="Order properties by"
                    className="mt-[3px] h-8 border-0 bg-transparent px-0 shadow-none hover:bg-transparent dark:bg-transparent dark:hover:bg-transparent"
                  >
                    <span className="text-muted-foreground">Sort by</span>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {/* Nearest is offered once there is somewhere to measure from. */}
                    {REAL_ESTATE_PUBLIC_SORTS.filter((option) => option !== "distance" || search.near).map((option) => (
                      <SelectItem key={option} value={option}>
                        {REAL_ESTATE_PUBLIC_SORT_LABELS[option]}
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

      {/* On both tabs, and kept while it is on so it can be clicked off again. */}
      {data.openHousesThisWeekend || search.open ? (
        <div className="flex flex-wrap items-center gap-2">
          <ListLink
            search={{ ...search, open: search.open ? undefined : "weekend", page: undefined }}
            aria-current={search.open ? "true" : undefined}
            className={cn(filterChipClass(Boolean(search.open)), "gap-1.5")}
          >
            <CalendarIcon aria-hidden="true" className="size-4" />
            Open house this weekend
          </ListLink>
          {data.openHousesFeedUrl ? <OpenHousesSubscribeMenu feedUrl={data.openHousesFeedUrl} /> : null}
        </div>
      ) : null}

      {lister ? (
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>Properties posted by {lister.name}.</span>
          <Button type="button" variant="ghost" size="sm" onClick={() => change({ by: undefined })}>
            Show every property
          </Button>
        </p>
      ) : null}

      {map ? (
        <RealEstateMap map={map} noMatchText={nothing} />
      ) : properties.length ? (
        <RealEstateCards properties={properties} compare />
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-6">
            <p role="status" className="text-center text-sm text-muted-foreground">
              {/* Past the last page is not the same as no properties at all. */}
              {total ? "There are no properties on this page." : nothing}
            </p>
            {!total && narrowed ? (
              <Button type="button" variant="outline" size="sm" onClick={clearAll}>
                Clear all
              </Button>
            ) : null}
          </CardContent>
        </Card>
      )}

      {map ? null : (
        <DirectoryPagination
          page={page}
          pageSize={pageSize}
          total={total}
          hrefForPage={(next) => realEstateListHref({ ...search, page: next }, path)}
          label="Property pages"
        />
      )}

      {/* The two pages beside the list, each only while it holds something. */}
      {sidePages.sold || sidePages.prices ? (
        <nav aria-label="More about real estate" className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
          {sidePages.sold ? (
            <Link to="/real-estate/sold" className={cn("rounded-sm underline-offset-4 hover:underline", focusRing)}>
              Recently sold and rented
            </Link>
          ) : null}
          {sidePages.prices ? (
            <Link to="/real-estate/prices" className={cn("rounded-sm underline-offset-4 hover:underline", focusRing)}>
              Typical prices by area
            </Link>
          ) : null}
        </nav>
      ) : null}

      {fixedArea ? null : <PageSignUpBox place="real-estate" />}
      {fixedArea ? null : <RecentlyViewedRealEstate />}
      <CompareBar />
    </DirectoryFrame>
  )
}

/**
 * Cards or map, as the directory's own switch draws it. Both are links, so a
 * map somebody sends opens as a map, and everything the visitor narrowed to
 * is kept: switching is a change of drawing, not a new search.
 */
function ViewSwitch({ search, ListLink }: { search: RealEstatePageSearch; ListLink: RealEstateListLink }) {
  const active = search.view === "map" ? "map" : "cards"
  const options = [
    { key: "cards", label: "Cards", Icon: LayoutGridIcon, view: undefined },
    { key: "map", label: "Map", Icon: MapIcon, view: "map" as const },
  ]
  return (
    <div
      role="group"
      aria-label="Show properties as"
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
