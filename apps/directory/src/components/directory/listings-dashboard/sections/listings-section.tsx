import * as React from "react"
import { CopyIcon, ShapesIcon, StoreIcon, TagIcon, Trash2Icon } from "lucide-react"

import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { ListingsTabs } from "@/components/directory/listings-dashboard/listings-tabs"
import { ListingThumbnail } from "@/components/directory/listings-dashboard/listing-thumbnail"
import { EmptyRecord } from "@/components/crm/record-frame"
import type { ListingsLoaded } from "@/components/directory/listings-dashboard/load-section"
import { NewListingDropdown } from "@/components/directory/listings-dashboard/new-listing-dropdown"
import { deleteWords, type DeleteImpact } from "@/components/directory/listings-dashboard/delete-words"
import { ListingRecord } from "@/components/directory/listings-dashboard/records/listing-record"
import {
  ListPager,
  NoMatches,
  PrefetchMark,
  prefetchHandlers,
  useOpenFirstRow,
  type SectionProps,
} from "@/components/directory/listings-dashboard/section-parts"
import { NewsletterMenuRow, useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import { useBulkChangeAsk } from "@/components/shared/bulk-change-menu"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow, SelectedMenuSeparator } from "@/components/shared/mass-select"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import {
  changeListings,
  copyListing,
  getListingErrorMessage,
  loadListingDeleteImpact,
  removeListings,
  type ListingSummary,
} from "@/lib/api/directory/listings"
import { forgetListings, prefetchListing } from "@/lib/directory/listing-cache"
import {
  LISTING_SORT_COLUMNS,
  LISTING_VIEW_RANGES,
  LISTING_VIEW_RANGE_LABELS,
  listingSortDirection,
  type ListingSortColumn,
} from "@/lib/directory/listing-sort"
import {
  DIRECTORY_LISTING_STATUSES,
  DIRECTORY_LISTING_STATUS_LABELS,
} from "@/lib/directory/listing-status"
import { statusIn } from "@/lib/directory/listings-dashboard-search"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useBulkChange } from "@/lib/hooks/use-bulk-change"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useListSearchNavigate, useListSort, useOpenRecord } from "@/lib/nav/list-search"

type Data = Extract<ListingsLoaded, { section: "listings" }>

/**
 * The Listings row: every listing on the site, searched, filtered, sorted and
 * paged on the server, one status at a time behind the header's Published,
 * Draft and Closed tabs, each with its count (Tyler, 18 Nov 2026: "Add tabs
 * to the listing in the header seperated by Published, Draft and Closed").
 * It was the Listings page, a table whose rows opened a window; folding
 * status headings came between, and were dropped for the tabs.
 *
 * - **Header:** the tabs, the "N selected" menu (Set a category, Set a type,
 *   Publish, Unpublish, Delete), the search box (names, address parts, street
 *   addresses and category names), Select, Filter (the range the Views
 *   column counts, listings with nobody linked, and a category picked in the Categories block), and New
 *   listing.
 * - **Rows:** Duplicate, the cog and the bin; a right-click menu of Mass
 *   select, Duplicate and Delete (Tyler, 18 Nov 2026: "Make sure right click
 *   is enabled for mass select, duplicates and delete").
 * - **Right:** the open listing, which saves itself (`listing-record.tsx`).
 */
export function ListingsSection({ data, search, frame, onChanged }: SectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const page = data.page
  const q = search.q ?? ""
  const status = statusIn(search.status, DIRECTORY_LISTING_STATUSES) ?? "published"
  const viewDays = search.days ?? "all"
  const sort = statusIn(search.sort, LISTING_SORT_COLUMNS) ?? "created"
  const direction = search.direction ?? "desc"
  const toggleSort = useListSort<ListingSortColumn>({ sort, direction }, listingSortDirection)
  const categoryName = search.category ? data.categories.find((category) => category.id === search.category)?.name : undefined

  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const newsletters = useNewsletterPicks("listings")
  const [confirm, setConfirm] = React.useState<DeleteImpact | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastConfirm = useLastValue(confirm)
  const [run, busy] = useAsyncAction(getListingErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()
  /** Bumped when a bulk change reaches the open listing, so its record is read again. */
  const [recordRead, setRecordRead] = React.useState(0)

  const refresh = React.useCallback(async () => {
    forgetListings()
    await onChanged()
  }, [onChanged])

  const listKey = `${q}|${status}|${search.category ?? ""}|${search.people ?? ""}|${sort}|${direction}|${page.page}|${page.pageSize}`
  useClearSelectionOnListChange(selection.setSelected, listKey)

  const rows = page.listings
  const ids = rows.map((listing) => listing.id)
  const openId = search.open
  useOpenFirstRow(ids, openId, listKey)
  const openRow = rows.find((listing) => listing.id === openId) ?? null

  const bulk = useBulkChange({
    one: "listing",
    rows,
    send: changeListings,
    describeError: getListingErrorMessage,
    onChanged: refresh,
    setSelected: selection.setSelected,
  })
  const ticked = [...selection.selected]
  const change = useBulkChangeAsk({
    count: ticked.length,
    one: "listing",
    many: "listings",
    busy: bulk.busy,
    categories: data.categories,
    types: data.types,
    onRun: async (next) => {
      const went = await bulk.run(ticked, next)
      // The open listing's form holds its fields as it opened, and its next
      // save sends all of them, so a bulk Publish, category or type change to it
      // would be undone by the next keystroke. It is read again instead.
      if (openId && ticked.includes(openId)) setRecordRead((count) => count + 1)
      return went
    },
  })

  /** A copy to start from: the same words, a free address, always a draft. It opens on the right, ready to rename. */
  const duplicate = (listing: ListingSummary) =>
    void run(async () => {
      const copy = await copyListing(listing.id)
      await refresh()
      setOpen(copy.id)
    })

  /** The question says what goes before anything does, so the impact is read first. */
  const askToDelete = (list: string[], title: string | null) =>
    void run(async () => {
      const impact = await loadListingDeleteImpact(list)
      setConfirm({ ...impact, ids: list, title })
    })

  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  const filterCount = (viewDays !== "all" ? 1 : 0) + (search.category ? 1 : 0) + (search.people ? 1 : 0)
  const viewsLabel = viewDays === "all" ? "Views" : viewDays === 365 ? "Year views" : `${viewDays}-day views`

  const rightClicked = rightClick ? rows.find((listing) => listing.id === rightClick.id) : undefined

  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card" {...prefetchHandlers(prefetchListing)}>
      <CrmListHeader
        tabs={
          <ListingsTabs
            value={status}
            statusCounts={page.statusCounts}
            onStatus={(value) => setListSearch({ status: value === "published" ? undefined : value, page: undefined })}
          />
        }
        end={<PanelReopenButton side="right" label="Show the listing" />}
        selected={
          massSelect && ticked.length ? (
            <SelectedMenu
              count={ticked.length}
              busy={busy || bulk.busy}
              onClear={selection.clear}
              pages={{ newsletters: newsletters.page(ticked) }}
              main={(menu) => (
                <>
                  <SelectedMenuRow
                    onClick={() => {
                      menu.close()
                      change.ask.category()
                    }}
                  >
                    <TagIcon className="size-4" />
                    Set a category
                  </SelectedMenuRow>
                  <SelectedMenuRow
                    onClick={() => {
                      menu.close()
                      change.ask.type()
                    }}
                  >
                    <ShapesIcon className="size-4" />
                    Set a type
                  </SelectedMenuRow>
                  <SelectedMenuRow
                    onClick={() => {
                      menu.close()
                      change.ask.status("published")
                    }}
                  >
                    Publish
                  </SelectedMenuRow>
                  <SelectedMenuRow
                    onClick={() => {
                      menu.close()
                      change.ask.status("draft")
                    }}
                  >
                    Unpublish
                  </SelectedMenuRow>
                  <NewsletterMenuRow menu={menu} />
                  <SelectedMenuSeparator />
                  <SelectedMenuRow
                    className="text-destructive"
                    onClick={() => {
                      menu.close()
                      askToDelete(ticked, null)
                    }}
                  >
                    <Trash2Icon className="size-4" />
                    Delete
                  </SelectedMenuRow>
                </>
              )}
            />
          ) : null
        }
        menuLabel="More for listings"
        search={{
          name: "listing-search",
          label: "Search listings by name, address or category",
          placeholder: "Search listings",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        filter={
          <FilterPopover
            contentClassName="w-60"
            count={filterCount}
            onClear={() => setListSearch({ days: undefined, category: undefined, people: undefined, page: undefined })}
            save={null}
          >
            <FilterRow id="listings-views" label="Views counted over">
              <Select
                value={String(viewDays)}
                onValueChange={(value) => setListSearch({ days: value === "all" ? undefined : Number(value), page: undefined })}
              >
                <SelectTrigger id="listings-views" className="h-8 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LISTING_VIEW_RANGES.map((days) => (
                    <SelectItem key={days} value={String(days)}>
                      {LISTING_VIEW_RANGE_LABELS[days]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterRow>
            <FilterRow id="listings-people" label="People">
              <Select
                value={search.people ?? "any"}
                onValueChange={(value) => setListSearch({ people: value === "none" ? "none" : undefined, page: undefined })}
              >
                <SelectTrigger id="listings-people" className="h-8 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Any</SelectItem>
                  <SelectItem value="none">Nobody linked</SelectItem>
                </SelectContent>
              </Select>
            </FilterRow>
            {categoryName ? (
              <p className="text-sm text-muted-foreground">Only listings in {categoryName}, picked in the Categories block.</p>
            ) : null}
          </FilterPopover>
        }
        primary={<NewListingDropdown />}
      />
      <CrmTable<ListingSortColumn>
        columns={[
          { key: "title", label: "Listing", column: "main", className: "min-w-40" },
          { key: "views", label: viewsLabel, column: "meta", className: "hidden md:hidden @xl:table-cell" },
          { key: "created", label: "Created", column: "meta", className: "hidden md:hidden @4xl:table-cell" },
          { key: "updated", label: "Updated", column: "meta", className: "hidden md:hidden @2xl:table-cell" },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        select={
          massSelect
            ? {
                noun: "listings",
                disabled: ids.length === 0,
                checked: selection.selectAllState(ids),
                onToggle: () => selection.toggleVisible(ids),
              }
            : null
        }
        empty={
          page.listings.length > 0 ? null : q.trim() || filterCount ? (
            <NoMatches
              words={q}
              noun="listings"
              onClear={() => setListSearch({ q: undefined, days: undefined, category: undefined, people: undefined, page: undefined })}
            />
          ) : page.statusCounts.published + page.statusCounts.draft + page.statusCounts.closed > 0 ? (
            `No ${DIRECTORY_LISTING_STATUS_LABELS[status].toLowerCase()} listings.`
          ) : (
            "No listings yet. Make the first one with New listing."
          )
        }
      >
        {rows.map((listing) => (
          <CrmTableRow
            key={listing.id}
            open={listing.id === openId}
            label={listing.title}
            tick={{ shown: massSelect, ticked: selection.selected.has(listing.id), onToggle: () => selection.toggle(listing.id) }}
            onOpen={() => {
              setPressedId(listing.id)
              setOpen(listing.id)
            }}
            buttons={[{ label: `Duplicate ${listing.title}`, icon: <CopyIcon className="size-4" />, onPress: () => duplicate(listing) }]}
            onDelete={() => askToDelete([listing.id], listing.title)}
            onRightClick={(x, y) => setRightClick({ id: listing.id, x, y })}
          >
            <MainCell
              lead={<ListingThumbnail url={listing.featuredImage} />}
              name={listing.title}
              line={listing.categories.length ? listing.categories.join(", ") : `/${listing.slug}`}
            >
              <PrefetchMark id={listing.id} />
            </MainCell>
            <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @xl:table-cell">
              {listing.views.toLocaleString()}
            </TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @4xl:table-cell">
              {formatDate(listing.createdAt)}
            </TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @2xl:table-cell">
              {formatDate(listing.updatedAt)}
            </TableCell>
          </CrmTableRow>
        ))}
      </CrmTable>
      <ListPager page={page.page} pageSize={page.pageSize} total={page.total} />
      {rightClick && rightClicked ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={[
            { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => duplicate(rightClicked) },
            ...newsletters.items(rightClicked.id),
            {
              label: "Delete",
              icon: <Trash2Icon className="size-4" />,
              destructive: true,
              onSelect: () => askToDelete([rightClicked.id], rightClicked.title),
            },
          ]}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  return frame({
    ids,
    showMiddleFor: listKey,
    showRightFor: pressedId && pressedId === openId ? pressedId : undefined,
    middle,
    right: {
      label: "Listing",
      showLabel: "Show the listing",
      content: openId ? (
        <ListingRecord
          key={`${openId}:${recordRead}`}
          listingId={openId}
          title={openRow?.title ?? "Listing"}
          categories={data.categories}
          types={data.types}
          customSections={data.customSections}
          actions={{
            busy,
            duplicate: () => openRow && duplicate(openRow),
            remove: () => askToDelete([openId], openRow?.title ?? null),
          }}
          onSaved={() => void onChanged()}
        />
      ) : (
        <EmptyRecord
          title="Listing"
          icon={<StoreIcon aria-hidden />}
          line={page.total ? "Click a listing to see it here." : "Make a listing with New listing to see it here."}
          hideLabel="Hide the listing"
        />
      ),
    },
    windows: (
      <>
        {change.windows}
        <ConfirmDialog
          open={confirm !== null}
          onOpenChange={(open) => {
            if (!open) setConfirm(null)
          }}
          title={lastConfirm && lastConfirm.ids.length === 1 ? "Delete this listing?" : `Delete ${lastConfirm?.ids.length ?? 0} listings?`}
          description={lastConfirm ? deleteWords(lastConfirm) : null}
          confirmLabel={lastConfirm && lastConfirm.ids.length > 1 ? `Delete ${lastConfirm.ids.length} listings` : "Delete listing"}
          destructive
          loading={busy}
          onConfirm={() =>
            void run(async () => {
              if (!confirm) return
              const { done, kept } = await removeListings(confirm.ids)
              // The list is read again first: moving to another record at the same
              // moment would call that reading off and leave the deleted listing there.
              await refresh()
              // The open listing gone, the first row opens in its place.
              if (openId && done.includes(openId)) setOpen(undefined)
              // Anything that would not go stays ticked, so the rows still on
              // screen are the ones the count is talking about.
              selection.setSelected(new Set(kept))
              if (done.length === 0) {
                throw new Error("No listings were deleted. They may already be gone, and the list has been read again.")
              }
              setConfirm(null)
            })
          }
        />
      </>
    ),
  })
}
