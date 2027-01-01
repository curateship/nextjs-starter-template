import { StoreIcon } from "lucide-react"

import { EmptyRecord } from "@/components/crm/record-frame"
import { CategoriesCell, categoryFilter } from "@/components/directory/categories-cell"
import { filledFilter } from "@/components/directory/filled-filter"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import type { ListingsLoaded } from "@/components/directory/listings-dashboard/load-section"
import { NewListingDropdown } from "@/components/directory/listings-dashboard/new-listing-dropdown"
import { ListingRecord } from "@/components/directory/listings-dashboard/records/listing-record"
import type { SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { listingsGoWith, useListingActions, useListingWork } from "@/components/directory/listings-dashboard/use-listing-actions"
import { viewsFilter, viewsHeading } from "@/components/directory/listings-dashboard/views-filter"
import { categoryBulk, deleteBulk, publishBulk, typeBulk } from "@/components/directory/record-bulk"
import { typeChange, typeFilter, TypeValue } from "@/components/directory/type-choices"
import { oneName } from "@/components/shared/rename-box"
import { NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { changeOne } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { saveNewListingType } from "@/lib/api/directory/listing-types"
import {
  changeListings,
  getListingErrorMessage,
  type ListingSummary,
  loadListingFilterCounts,
  loadMatchingListings,
  removeListings,
  saveListing,
} from "@/lib/api/directory/listings"
import { ALL_TAB } from "@/lib/directory/all-tab"
import { LISTING_TITLE_MAX } from "@/lib/directory/field-lengths"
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
const NO_FILTERS = { days: undefined, category: undefined, type: undefined, people: undefined, gap: undefined, filled: undefined, page: undefined } satisfies ListingsSearch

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
  const status = statusIn(search.status, [...DIRECTORY_LISTING_STATUSES, ALL_TAB]) ?? "published"
  const viewDays = search.days ?? "all"
  const sort = statusIn(search.sort, LISTING_SORT_COLUMNS) ?? "created"
  const direction = search.direction ?? "desc"
  const toggleSort = useListSort<ListingSortColumn>({ sort, direction }, listingSortDirection)

  const rows = page.listings
  const openId = search.open
  const filterKey = [q, status, search.category, search.type, search.people, search.gap, search.filled, viewDays].join("|")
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
  const { ticked } = list
  const { actionsOf, newsletters } = useListingActions({
    work,
    list,
    onCopied: (id) => setListSearch({ status: "draft", open: id, page: undefined }),
  })

  const found = {
    search: search.q,
    status,
    categoryId: search.category,
    typeId: search.type,
    nobodyLinked: search.people === "none" || undefined,
    gap: search.gap,
    filled: search.filled,
  }
  const pickFilter = (patch: ListingsSearch) => setListSearch({ ...patch, page: undefined })
  const filterCount = [search.days, search.category, search.type, search.people, search.gap, search.filled].filter(Boolean).length
  const narrowed = Boolean(q.trim() || filterCount)
  const anyListings = DIRECTORY_LISTING_STATUSES.some((each) => page.statusCounts[each] > 0)

  const middle = (
    <RecordsList<ListingSummary, ListingSortColumn>
      name="listings"
      list={list}
      rows={rows}
      tabs={<ListTabs value={status} counts={{ ...page.statusCounts, [ALL_TAB]: page.total }} />}
      search={{ value: q, label: "Search listings by name, address or category" }}
      filters={{
        filters: [
          categoryFilter(categories, search.category, (category) => pickFilter({ category })),
          typeFilter("type", types, search.type, (type) => pickFilter({ type })),
          {
            id: "people",
            label: "People",
            all: "All listings",
            value: search.people,
            options: [{ value: "none", label: "Nobody linked" }],
            onPick: (people) => pickFilter({ people: people ? "none" : undefined }),
          },
          {
            id: "gap",
            label: "Needs work",
            all: "All listings",
            value: search.gap,
            options: NEEDS_WORK_PICKS.map((gap) => ({ value: gap, label: gap === "any" ? "Anything missing" : NEEDS_WORK_GAP_LABELS[gap] })),
            onPick: (gap) => pickFilter({ gap: gap as ListingsSearch["gap"] }),
          },
          ...filledFilter(data.customSections, search.filled, (filled) => pickFilter({ filled })),
          viewsFilter("days", viewDays === "all" ? undefined : viewDays, (days) => pickFilter({ days })),
        ],
        onClear: () => setListSearch(NO_FILTERS),
        counts: () => loadListingFilterCounts(found),
      }}
      primary={<NewListingDropdown types={types} categories={categories} filtered={search} />}
      main={{
        key: "title",
        label: "Listing",
        cell: (listing) => ({
          lead: <RowThumbnail url={listing.featuredImage} icon={StoreIcon} />,
          name: listing.title,
          // What it is missing, while Filter asks for that.
          line: (status === ALL_TAB ? `${DIRECTORY_LISTING_STATUS_LABELS[listing.status]} · ` : "") + ((search.gap && listing.gaps.map((gap) => NEEDS_WORK_GAP_LABELS[gap]).join(", ")) || listing.categories.join(", ") || "No category"),
          // Its column says the same, except what Filter asked for.
          lineFor: search.gap && listing.gaps.length ? undefined : "categories",
        }),
      }}
      columns={[
        {
          key: "type",
          label: "Type",
          width: 150,
          sortable: false,
          cell: (listing) => <TypeValue type={types.find((type) => type.id === listing.typeId)} />,
          change: (listing) =>
            typeChange({
              of: listing.title,
              kindId: listing.typeId,
              kinds: types,
              onPick: (typeId) => work.saves(listing.id, () => changeOne(changeListings([listing.id], { kind: "type", typeId }))),
              onMake: (name) =>
                work.saves(listing.id, async () => {
                  const type = await saveNewListingType({ name, color: "slate" })
                  await changeOne(changeListings([listing.id], { kind: "type", typeId: type.id }))
                }),
            }),
        },
        {
          key: "categories",
          label: "Categories",
          width: 180,
          sortable: false,
          cell: (listing) => (
            <CategoriesCell
              of={listing.title}
              categories={categories}
              ids={listing.categoryIds}
              primaryId={listing.primaryCategoryId}
              hasPrimary
              missing={listing.gaps.includes("category")}
              hint="Where visitors find it when browsing. The starred one is the primary, the category its breadcrumb names."
              onSave={({ ids, primaryId }) =>
                work.saves(listing.id, () => saveListing({ id: listing.id, categoryIds: ids, primaryCategoryId: primaryId }))
              }
            />
          ),
        },
        {
          key: "views",
          label: viewsHeading(viewDays),
          width: 120,
          cellClassName: "tabular-nums",
          cell: (listing) => listing.views.toLocaleString(),
        },
        { key: "updated", label: "Updated", width: 120, cell: (listing) => (listing.updatedAt ? formatDate(listing.updatedAt) : <NoneCell />) },
        { key: "created", label: "Created", width: 120, cell: (listing) => formatDate(listing.createdAt) },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      usualSort={{ sort: "created", direction: "desc" }}
      rename={(listing) => oneName(listing.title, LISTING_TITLE_MAX, (title) => work.saves(listing.id, () => saveListing({ id: listing.id, title })))}
      actions={actionsOf}
      bulk={{
        picks: [
          categoryBulk(list, categories, getListingErrorMessage, (ids, change) => changeListings(ids, { kind: "category", ...change })),
          typeBulk(list, types, (ids, typeId) => changeListings(ids, { kind: "type", typeId })),
          newsletters.pick(ticked),
        ],
        actions: [
          ...publishBulk(list, (ids, next) => changeListings(ids, { kind: "status", status: next })),
          deleteBulk(list, listingsGoWith(ticked, null), () => removeListings(ticked)),
        ],
        matching: () => loadMatchingListings(found),
      }}
      empty={
        narrowed ? (
          <NoMatches words={q} noun="listings" onClear={() => setListSearch({ q: undefined, ...NO_FILTERS })} />
        ) : anyListings ? (
          status === ALL_TAB ? "No listings." : `No ${DIRECTORY_LISTING_STATUS_LABELS[status].toLowerCase()} listings.`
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
