import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { CircleXIcon, CopyIcon, HouseIcon, ShapesIcon, Trash2Icon } from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { CrmListHeader, CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { ListingThumbnail } from "@/components/directory/listings-dashboard/listing-thumbnail"
import { WaitedChip } from "@/components/directory/listings-dashboard/queue-parts"
import {
  ListPager,
  NO_MATCH_LINE,
  NoMatches,
  useOpenFirstRow,
} from "@/components/directory/listings-dashboard/section-parts"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import {
  forgetRealEstateLists,
  type RealEstateLoaded,
  type RealEstateSectionProps,
} from "@/components/real-estate/real-estate-dashboard/load-section"
import { NewRealEstateDropdown } from "@/components/real-estate/real-estate-dashboard/new-real-estate-dropdown"
import {
  droppedChangesWords,
  RealEstateRecord,
  TAKEN_DOWN_WORDS,
} from "@/components/real-estate/real-estate-dashboard/real-estate-record"
import { NewsletterMenuRow, useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow, SelectedMenuSeparator } from "@/components/shared/mass-select"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import {
  duplicateRealEstate,
  endRealEstateNow,
  getRealEstateErrorMessage,
  loadChangesDroppedByEnding,
  loadRealEstateDeleteImpact,
  removeRealEstate,
  saveRealEstateKind,
  type SiteRealEstate,
} from "@/lib/api/real-estate/real-estate"
import { describeBulkRefusals, type BulkChange } from "@/lib/bulk-change"
import { NO_KIND } from "@/lib/directory/listing-types"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useListSort, useOpenRecord } from "@/lib/nav/list-search"
import {
  DEAL_LABELS,
  DEALS,
  END_REASON_LABELS,
  fullAddressText,
  priceText,
  readDeal,
  REAL_ESTATE_STATUS_LABELS,
} from "@/lib/real-estate/real-estate-fields"
import {
  REAL_ESTATE_TAB_DATE_LABELS,
  REAL_ESTATE_TAB_LABELS,
  REAL_ESTATE_TABS,
  realEstateSortDirection,
  type RealEstateSortColumn,
  type RealEstateTab,
} from "@/lib/real-estate/real-estate-sort"
import { showErrorToast } from "@/lib/toast/error-toast"

type Data = Extract<RealEstateLoaded, { section: "properties" }>

/** `title` is the property's name when there is only one, so the window can say which. */
type Asked = { ids: string[]; title?: string } & (
  | { what: "delete"; impact: Awaited<ReturnType<typeof loadRealEstateDeleteImpact>> }
  | { what: "end"; droppedChanges: number }
)

const ANY = "any"

/**
 * The Properties row (task real-estate/01, Part 1): the site's properties
 * behind Active, Waiting, Ended and Draft tabs, each with its count,
 * searched, sorted and paged on the server. Waiting also lists the changes
 * posters sent to active properties.
 *
 * - **Header:** the tabs, the "N selected" menu (Set a kind, End, Delete),
 *   the search box, Select, Filter (for sale or for rent, and one kind) and
 *   New property. What waits can only be deleted together: approving stays
 *   one at a time.
 * - **Rows:** Duplicate and the bin; a right-click menu of Mass select,
 *   Duplicate and Delete.
 * - **Right:** the open property, which saves itself
 *   (`real-estate-record.tsx`).
 */
export function RealEstateListSection({ data, search, frame, onChanged }: RealEstateSectionProps<Data>) {
  const router = useRouter()
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const { page, kinds } = data
  const q = search.q ?? ""
  const tab: RealEstateTab = search.tab ?? "active"
  const sort = search.sort ?? "date"
  const startsWith = (column: RealEstateSortColumn) => realEstateSortDirection(column, tab)
  const direction = search.direction ?? startsWith(sort)
  const toggleSort = useListSort<RealEstateSortColumn>({ sort, direction }, startsWith)

  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const newsletters = useNewsletterPicks("real-estate")
  const [asked, setAsked] = React.useState<Asked | null>(null)
  const [run, busy] = useAsyncAction(getRealEstateErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()
  /** Bumped when something other than its own fields changed the open property, so it is read again. */
  const [recordRead, setRecordRead] = React.useState(0)

  const listKey = `${q}|${tab}|${search.kind ?? ""}|${search.deal ?? ""}|${sort}|${direction}|${page.page}|${page.pageSize}`
  useClearSelectionOnListChange(selection.setSelected, listKey)
  const rows = page.properties
  const ids = rows.map((property) => property.id)
  const openId = search.open
  useOpenFirstRow(ids, openId, listKey)
  const openRow = rows.find((property) => property.id === openId) ?? null
  const ticked = [...selection.selected]

  /** One change to the ticked properties, the refused ones named and left ticked. */
  const changeMany = (list: string[], send: () => Promise<BulkChange>) =>
    run(async () => {
      const { done, same, kept } = await send()
      setAsked(null)
      await onChanged()
      if (openId && list.includes(openId)) setRecordRead((count) => count + 1)
      selection.setSelected(new Set(kept.map((each) => each.id)))
      const refusals = describeBulkRefusals(kept, (id) => rows.find((property) => property.id === id)?.title ?? "One property")
      if (!done.length && !same.length) throw new Error(refusals || "Nothing changed. The list has been read again.")
      if (refusals) showErrorToast(refusals)
    })

  const duplicate = (id: string) =>
    void run(async () => {
      const made = await duplicateRealEstate(id)
      await onChanged()
      forgetRealEstateLists(router)
      setListSearch({ tab: "draft", open: made.id, page: undefined })
    })

  const titleOf = (list: string[]) => (list.length === 1 ? rows.find((property) => property.id === list[0])?.title : undefined)
  const askToDelete = (list: string[], title = titleOf(list)) =>
    void run(async () => setAsked({ what: "delete", ids: list, title, impact: await loadRealEstateDeleteImpact(list) }))
  const askToEnd = (list: string[]) =>
    void run(async () =>
      setAsked({ what: "end", ids: list, title: titleOf(list), droppedChanges: await loadChangesDroppedByEnding(list) })
    )

  const actionsFor = (property: SiteRealEstate): RowMenuItem[] => [
    ...(property.status === "waiting"
      ? []
      : [{ label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => duplicate(property.id) }]),
    { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => askToDelete([property.id]) },
  ]

  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  const rightClicked = rightClick ? rows.find((property) => property.id === rightClick.id) : undefined
  const anyRealEstate = REAL_ESTATE_TABS.some((each) => page.tabCounts[each] > 0)
  const narrowed = Boolean(q.trim() || search.kind || search.deal)
  /** Waiting says what was sent, and Ended says why it ended. */
  const whyLabel = tab === "waiting" ? "What" : tab === "ended" ? "Why" : null
  /** Only a property that has, or had, a page on the site has views. */
  const viewed = tab === "active" || tab === "ended"

  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <CrmListHeader
        tabs={
          <>
            <PanelReopenButton side="left" label="Show the page" />
            <DashboardTabs
              value={tab}
              onValueChange={(value) =>
                setListSearch({
                  tab: value === "active" ? undefined : value,
                  sort: undefined,
                  direction: undefined,
                  page: undefined,
                })
              }
              tabs={REAL_ESTATE_TABS.map((each) => ({ value: each, label: REAL_ESTATE_TAB_LABELS[each], count: page.tabCounts[each] }))}
            />
          </>
        }
        end={<PanelReopenButton side="right" label="Show the property" />}
        selected={
          massSelect && ticked.length ? (
            <SelectedMenu
              count={ticked.length}
              busy={busy}
              onClear={selection.clear}
              main={(menu) => (
                <>
                  {tab === "waiting" ? null : (
                    <>
                      <SelectedMenuRow page="kind" onClick={() => menu.step("kind")}>
                        <ShapesIcon className="size-4" />
                        Set a kind
                      </SelectedMenuRow>
                      {tab === "active" ? (
                        <SelectedMenuRow
                          onClick={() => {
                            menu.close()
                            askToEnd(ticked)
                          }}
                        >
                          <CircleXIcon className="size-4" />
                          End
                        </SelectedMenuRow>
                      ) : null}
                      <NewsletterMenuRow menu={menu} />
                      <SelectedMenuSeparator />
                    </>
                  )}
                  <SelectedMenuRow
                    className="text-destructive"
                    onClick={() => {
                      menu.close()
                      askToDelete(ticked)
                    }}
                  >
                    <Trash2Icon className="size-4" />
                    Delete
                  </SelectedMenuRow>
                </>
              )}
              pages={{
                newsletters: newsletters.page(ticked),
                kind: {
                  title: "Set a kind",
                  content: (menu) =>
                    [...kinds, null].map((kind) => (
                      <SelectedMenuRow
                        key={kind?.id ?? "none"}
                        onClick={() => {
                          menu.close()
                          void changeMany(ticked, () => saveRealEstateKind(ticked, kind?.id ?? null))
                        }}
                      >
                        {kind ? <ListingTypeChip type={kind} /> : NO_KIND}
                      </SelectedMenuRow>
                    )),
                },
              }}
            />
          ) : null
        }
        menuLabel="More for properties"
        search={{
          name: "property-search",
          label: "Search properties by title, address or who listed them",
          placeholder: "Search properties",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        filter={
          <FilterPopover
            contentClassName="w-60"
            count={(search.kind ? 1 : 0) + (search.deal ? 1 : 0)}
            onClear={() => setListSearch({ kind: undefined, deal: undefined, page: undefined })}
            save={null}
          >
            <FilterRow id="properties-deal" label="For">
              <Select
                value={search.deal ?? ANY}
                onValueChange={(value) => setListSearch({ deal: value === ANY ? undefined : readDeal(value), page: undefined })}
              >
                <SelectTrigger id="properties-deal" className="h-8 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY}>Sale or rent</SelectItem>
                  {DEALS.map((deal) => (
                    <SelectItem key={deal} value={deal}>
                      {DEAL_LABELS[deal]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterRow>
            <FilterRow id="properties-kind" label="Kind">
              <Select
                value={search.kind ?? ANY}
                onValueChange={(value) => setListSearch({ kind: value === ANY ? undefined : value, page: undefined })}
              >
                <SelectTrigger id="properties-kind" className="h-8 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY}>Any kind</SelectItem>
                  {kinds.map((kind) => (
                    <SelectItem key={kind.id} value={kind.id}>
                      {kind.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterRow>
          </FilterPopover>
        }
        primary={<NewRealEstateDropdown />}
      />
      <CrmTable<RealEstateSortColumn>
        columns={[
          { key: "title", label: "Property", column: "main", className: "min-w-40" },
          { key: "price", label: "Price", column: "meta", className: "hidden md:hidden @xl:table-cell" },
          { key: "kind", label: "Kind", column: "meta", className: "hidden md:hidden @2xl:table-cell" },
          ...(whyLabel
            ? [
                {
                  key: "why" as const,
                  label: whyLabel,
                  column: "meta" as const,
                  sortable: false as const,
                  className: "hidden md:hidden @4xl:table-cell",
                },
              ]
            : []),
          ...(viewed
            ? [
                {
                  key: "views" as const,
                  label: "Views",
                  column: "meta" as const,
                  sortable: false as const,
                  className: "hidden md:hidden @3xl:table-cell",
                },
              ]
            : []),
          { key: "date", label: REAL_ESTATE_TAB_DATE_LABELS[tab], column: "meta", className: "hidden md:hidden @lg:table-cell" },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        select={
          massSelect
            ? {
                noun: "properties",
                disabled: ids.length === 0,
                checked: selection.selectAllState(ids),
                onToggle: () => selection.toggleVisible(ids),
              }
            : null
        }
        empty={
          rows.length > 0 ? null : narrowed ? (
            <NoMatches
              words={q}
              noun="properties"
              onClear={() => setListSearch({ q: undefined, kind: undefined, deal: undefined, page: undefined })}
            />
          ) : tab === "waiting" ? (
            "Nothing is waiting. Properties and changes that people send land here."
          ) : anyRealEstate ? (
            `No ${REAL_ESTATE_TAB_LABELS[tab].toLowerCase()} properties.`
          ) : (
            "No properties yet. Make the first one with New property."
          )
        }
      >
        {rows.map((property) => (
          <CrmTableRow
            key={property.id}
            open={property.id === openId}
            label={property.title}
            tick={{ shown: massSelect, ticked: selection.selected.has(property.id), onToggle: () => selection.toggle(property.id) }}
            onOpen={() => {
              setPressedId(property.id)
              setOpen(property.id)
            }}
            buttons={
              property.status === "waiting"
                ? []
                : [{ label: `Duplicate ${property.title}`, icon: <CopyIcon className="size-4" />, onPress: () => duplicate(property.id) }]
            }
            onDelete={() => askToDelete([property.id])}
            onRightClick={(x, y) => setRightClick({ id: property.id, x, y })}
          >
            <MainCell
              lead={<ListingThumbnail url={property.featuredImage} />}
              name={property.title}
              line={
                [DEAL_LABELS[property.deal], fullAddressText(property) || property.lister.name || "No address yet"].join(" · ")
              }
            />
            <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @xl:table-cell">
              {priceText(property) || "None"}
            </TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @2xl:table-cell">
              {property.kind ? <ListingTypeChip type={property.kind} /> : NO_KIND}
            </TableCell>
            {whyLabel ? (
              <TableCell column="mutedMeta" className="hidden md:hidden @4xl:table-cell">
                {tab === "waiting"
                  ? property.changesPropertyId
                    ? "Change"
                    : property.status === "unpaid"
                      ? REAL_ESTATE_STATUS_LABELS.unpaid
                      : "New property"
                  : property.endReason
                    ? END_REASON_LABELS[property.endReason]
                    : "None"}
              </TableCell>
            ) : null}
            {viewed ? (
              <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @3xl:table-cell">
                {(page.counts[property.id]?.views ?? 0).toLocaleString()}
              </TableCell>
            ) : null}
            <TableCell column="mutedMeta" className="hidden md:hidden @lg:table-cell">
              <RealEstateDate property={property} tab={tab} />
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
          items={[...actionsFor(rightClicked), ...(tab === "waiting" ? [] : newsletters.items(rightClicked.id))]}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  // Kept while the window fades out, so its title never goes blank first.
  const lastAsked = useLastValue(asked)
  const words = lastAsked ? askedWords(lastAsked) : null

  return frame({
    ids,
    showMiddleFor: listKey,
    showRightFor: pressedId && pressedId === openId ? pressedId : undefined,
    middle,
    right: {
      label: "Property",
      showLabel: "Show the property",
      content: openId ? (
        <RealEstateRecord
          key={`${openId}:${recordRead}`}
          propertyId={openId}
          title={openRow?.title ?? "Property"}
          kinds={kinds}
          actions={{
            busy,
            duplicate: () => duplicate(openId),
            remove: (title) => askToDelete([openId], title),
            followed: setPressedId,
            moved: async (to) => {
              // The lists are read again, and the other tabs forgotten, before
              // the address moves: `forgetRealEstateLists` says why.
              await onChanged()
              forgetRealEstateLists(router)
              if (to) setListSearch({ tab: to.tab, open: to.open, sort: undefined, direction: undefined, page: undefined })
              else setOpen(undefined)
              setRecordRead((count) => count + 1)
            },
            reread: async () => {
              await onChanged()
              setRecordRead((count) => count + 1)
            },
          }}
          onSaved={() => void onChanged()}
        />
      ) : (
        <EmptyRecord
          title="Property"
          icon={<HouseIcon aria-hidden />}
          line={
            narrowed
              ? NO_MATCH_LINE
              : anyRealEstate
                ? "Click a property to see it here."
                : "Make a property with New property to see it here."
          }
          hideLabel="Hide the property"
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={asked !== null}
        onOpenChange={(open) => {
          if (!open) setAsked(null)
        }}
        title={<WrappedTitle>{words?.title}</WrappedTitle>}
        description={words?.description}
        confirmLabel={words?.confirm ?? "Delete"}
        destructive={lastAsked?.what === "delete"}
        loading={busy}
        onConfirm={() => {
          if (!asked) return
          const list = asked.ids
          if (asked.what === "end") {
            void changeMany(list, () => endRealEstateNow(list))
            return
          }
          void run(async () => {
            const { done, kept } = await removeRealEstate(list)
            setAsked(null)
            // The list is read again first, so the row that opens in the
            // deleted property's place is one that is still there.
            await onChanged()
            if (openId && done.includes(openId)) setOpen(undefined)
            selection.setSelected(new Set(kept))
            if (!done.length) {
              throw new Error("No properties were deleted. They may already be gone, and the list has been read again.")
            }
          })
        }}
      />
    ),
  })
}

/**
 * The last column: when it ends, how long it has waited, when it ended, or
 * when it was last saved. One waiting for its poster to pay asks nothing of
 * the admin, so it gives the day it was approved and never turns amber.
 */
function RealEstateDate({ property, tab }: { property: SiteRealEstate; tab: RealEstateTab }) {
  if (property.status === "unpaid" && property.reviewedAt) return `Approved ${formatDate(property.reviewedAt)}`
  if (tab === "waiting") return <WaitedChip since={property.submittedAt ?? property.createdAt} />
  const at = tab === "active" ? property.endsAt : tab === "ended" ? property.endedAt : property.updatedAt
  return at ? formatDate(at) : "None"
}

/** What goes with the ticked properties, said before anything does. */
function askedWords(asked: Asked): { title: string; description: string; confirm: string } {
  const count = asked.ids.length
  if (asked.what === "end") {
    return {
      title: count === 1 ? `End ${asked.title ?? "this property"}?` : `End ${count} properties?`,
      description: TAKEN_DOWN_WORDS + droppedChangesWords(asked.droppedChanges, count === 1),
      confirm: count === 1 ? "End property" : `End ${count} properties`,
    }
  }
  const { properties, changes } = asked.impact
  if (!properties) {
    return {
      title: count === 1 ? `Delete the change to ${asked.title ?? "this property"}?` : `Delete ${count} changes?`,
      description: `The active ${count === 1 ? "property stays as it was" : "properties stay as they were"}. Nobody is told.`,
      confirm: count === 1 ? "Delete change" : `Delete ${count} changes`,
    }
  }
  const what = [
    `${properties} ${plural(properties, "property", "properties")}`,
    changes ? `${changes} ${plural(changes, "change")}` : "",
  ]
    .filter(Boolean)
    .join(" and ")
  return {
    title: count === 1 ? `Delete ${asked.title ?? "this property"}?` : `Delete ${what}?`,
    description: "This can't be undone.",
    confirm: count === 1 ? "Delete property" : "Delete",
  }
}
