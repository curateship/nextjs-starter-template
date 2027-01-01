import { ShapesIcon, StoreIcon } from "lucide-react"

import { EmptyRecord } from "@/components/crm/record-frame"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import type { ListingsLoaded } from "@/components/directory/listings-dashboard/load-section"
import { NewListingDropdown } from "@/components/directory/listings-dashboard/new-listing-dropdown"
import { ListingRecord } from "@/components/directory/listings-dashboard/records/listing-record"
import type { SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { listingsGoWith, useListingActions, useListingWork } from "@/components/directory/listings-dashboard/use-listing-actions"
import { ViewsFilter, viewsHeading } from "@/components/directory/listings-dashboard/views-filter"
import { categoryBulk, deleteBulk, publishBulk } from "@/components/directory/record-bulk"
import { FilterChoice } from "@/components/shared/filter-choice"
import { FilterPopover } from "@/components/shared/filter-popover"
import { NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { type BulkPick, BulkPickRows, RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { changeListings, getListingErrorMessage, type ListingSummary, removeListings } from "@/lib/api/directory/listings"
import { categoryTreeOrder } from "@/lib/directory/category-tree"
import { prefetchListing } from "@/lib/directory/listing-cache"
import { LISTING_SORT_COLUMNS, listingSortDirection, type ListingSortColumn } from "@/lib/directory/listing-sort"
import { DIRECTORY_LISTING_STATUSES, DIRECTORY_LISTING_STATUS_LABELS } from "@/lib/directory/listing-status"
import { type ListingsSearch, statusIn } from "@/lib/directory/listings-dashboard-search"
import { NEEDS_WORK_GAP_LABELS, NEEDS_WORK_PICKS } from "@/lib/directory/needs-work"
import { formatDate } from "@/lib/format/format-time"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"

type Data = Extract<ListingsLoaded, { section: "listings" }>

const NOUN = { one: "listing", many: "listings" }

/** What Clear empties: the filters, and never the tab or the sort. */
const NO_FILTERS = { days: undefined, category: undefined, type: undefined, people: undefined, gap: undefined, page: undefined } satisfies ListingsSearch

/**
 * The Listings row: every listing on the site, searched, filtered, sorted and
 * paged on the server, one status at a time behind the header's tabs, each
 * with its count (Tyler, 18 Nov 2026: "Add tabs to the listing in the header
 * seperated by Published, Draft and Closed").
 *
 * - **Select** sets a category and a type, publishes, puts in a newsletter and
 *   deletes.
 * - **Right:** the open listing, which saves itself (`listing-record.tsx`).
 */
export function ListingsSection({ data, search, frame, onChanged }: SectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const { page, types, categories } = data
  const q = search.q ?? ""
  const status = statusIn(search.status, DIRECTORY_LISTING_STATUSES) ?? "published"
  const viewDays = search.days ?? "all"
  const sort = statusIn(search.sort, LISTING_SORT_COLUMNS) ?? "created"
  const direction = search.direction ?? "desc"
  const toggleSort = useListSort<ListingSortColumn>({ sort, direction }, listingSortDirection)

  const rows = page.listings
  const openId = search.open
  const filterKey = [q, status, search.category, search.type, search.people, search.gap, viewDays].join("|")
  const work = useListingWork(onChanged)
  const list = useRecordsList({
    noun: NOUN,
    rows: rows.map(({ id, title }) => ({ id, name: title })),
    openId,
    filterKey,
    listKey: [filterKey, sort, direction, page.page, page.pageSize].join("|"),
    work,
    describeError: getListingErrorMessage,
  })
  const { ticked, these } = list
  const { actionsOf, newsletters } = useListingActions({
    work,
    list,
    onCopied: (id) => setListSearch({ status: "draft", open: id, page: undefined }),
  })

  const setType = {
    key: "type",
    label: "Set a type",
    icon: ShapesIcon,
    content: (menu) => (
      <BulkPickRows
        menu={menu}
        none="Make a type first, under Listing types on the left."
        rows={
          types.length
            ? [...types, null].map((type) => ({ key: type?.id ?? "none", label: type ? <ListingTypeChip type={type} /> : "None", value: type }))
            : []
        }
        onPick={(type) =>
          list.rowActions.start(
            list.ask({
              tick: "type",
              label: "Set a type",
              icon: ShapesIcon,
              title: `Set ${these} to ${type?.name ?? "None"}?`,
              description: type ? "It takes the place of the type each has now." : "Each is left with no type.",
              confirmLabel: `Set ${these}`,
              job: () => list.changeMany(ticked, () => changeListings(ticked, { kind: "type", typeId: type?.id ?? null })),
            })
          )
        }
      />
    ),
  } satisfies BulkPick

  const filterCount = [search.days, search.category, search.type, search.people, search.gap].filter(Boolean).length
  const narrowed = Boolean(q.trim() || filterCount)
  const anyListings = DIRECTORY_LISTING_STATUSES.some((each) => page.statusCounts[each] > 0)

  const middle = (
    <RecordsList<ListingSummary, ListingSortColumn>
      name="listings"
      list={list}
      rows={rows}
      tabs={<ListTabs value={status} counts={page.statusCounts} />}
      search={{ value: q, label: "Search listings by name, address or category" }}
      filter={
        <FilterPopover contentClassName="w-64" count={filterCount} onClear={() => setListSearch(NO_FILTERS)} save={null}>
          <FilterChoice
            id="listings-category"
            label="Category"
            all="All categories"
            value={search.category}
            options={categoryTreeOrder(categories).map(({ category }) => ({ value: category.id, label: category.name }))}
            onPick={(category) => setListSearch({ category, page: undefined })}
          />
          <FilterChoice
            id="listings-type"
            label="Type"
            all="All types"
            value={search.type}
            options={types.map((type) => ({ value: type.id, label: type.name }))}
            onPick={(type) => setListSearch({ type, page: undefined })}
          />
          <FilterChoice
            id="listings-people"
            label="People"
            all="All listings"
            value={search.people}
            options={[{ value: "none", label: "Nobody linked" }]}
            onPick={(people) => setListSearch({ people, page: undefined })}
          />
          <FilterChoice
            id="listings-gap"
            label="Needs work"
            all="All listings"
            value={search.gap}
            options={NEEDS_WORK_PICKS.map((gap) => ({ value: gap, label: gap === "any" ? "Anything missing" : NEEDS_WORK_GAP_LABELS[gap] }))}
            onPick={(gap) => setListSearch({ gap, page: undefined })}
          />
          <ViewsFilter id="listings-views" days={viewDays === "all" ? undefined : viewDays} onPick={(days) => setListSearch({ days, page: undefined })} />
        </FilterPopover>
      }
      primary={<NewListingDropdown />}
      main={{
        key: "title",
        label: "Listing",
        cell: (listing) => ({
          lead: <RowThumbnail url={listing.featuredImage} icon={StoreIcon} />,
          name: listing.title,
          // What it is missing, while Filter asks for that.
          line: (search.gap && listing.gaps.map((gap) => NEEDS_WORK_GAP_LABELS[gap]).join(", ")) || listing.categories.join(", ") || "No category",
        }),
      }}
      columns={[
        {
          key: "views",
          label: viewsHeading(viewDays),
          className: "hidden md:hidden @xl:table-cell",
          cellClassName: "tabular-nums",
          cell: (listing) => listing.views.toLocaleString(),
        },
        { key: "created", label: "Created", className: "hidden md:hidden @4xl:table-cell", cell: (listing) => formatDate(listing.createdAt) },
        {
          key: "updated",
          label: "Updated",
          className: "hidden md:hidden @2xl:table-cell",
          cell: (listing) => (listing.updatedAt ? formatDate(listing.updatedAt) : <NoneCell />),
        },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      actions={actionsOf}
      bulk={{
        picks: [
          categoryBulk(list, categories, getListingErrorMessage, (change) => changeListings(ticked, { kind: "category", ...change })),
          setType,
          newsletters.pick(ticked),
        ],
        actions: [
          ...publishBulk(list, (next) => changeListings(ticked, { kind: "status", status: next })),
          deleteBulk(list, listingsGoWith(ticked, null), () => removeListings(ticked)),
        ],
      }}
      empty={
        narrowed ? (
          <NoMatches words={q} noun="listings" onClear={() => setListSearch({ q: undefined, ...NO_FILTERS })} />
        ) : anyListings ? (
          `No ${DIRECTORY_LISTING_STATUS_LABELS[status].toLowerCase()} listings.`
        ) : (
          "No listings yet. Make the first one with New listing."
        )
      }
      pager={page}
      prefetch={prefetchListing}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Listing",
      showLabel: "Show the listing",
      content: openId ? (
        <ListingRecord
          key={openId}
          listingId={openId}
          title={rows.find((listing) => listing.id === openId)?.title ?? "Listing"}
          categories={categories}
          types={types}
          customSections={data.customSections}
          work={work}
          actionsOf={actionsOf}
          onSaved={() => void onChanged()}
          onGone={list.skip}
        />
      ) : (
        <EmptyRecord
          title="Listing"
          icon={<StoreIcon aria-hidden />}
          line={narrowed ? NO_MATCH_LINE : "Make a listing with New listing to see it here."}
          hideLabel="Hide the listing"
        />
      ),
    },
  })
}
