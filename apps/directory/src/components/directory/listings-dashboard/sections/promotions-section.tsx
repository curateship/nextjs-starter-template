import * as React from "react"
import { StoreIcon, TagIcon } from "lucide-react"
import { useNavigate } from "@tanstack/react-router"

import { EmptyRecord } from "@/components/crm/record-frame"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { NewDealDropdown } from "@/components/directory/listings-dashboard/new-deal-dropdown"
import {
  type ActionDeal,
  DEAL_STATUS_LABELS,
  DEAL_STATUS_OPTIONS,
  DealRecord,
  type DealStatus,
} from "@/components/directory/listings-dashboard/records/deal-record"
import type { SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { deleteBulk, publishBulk } from "@/components/directory/record-bulk"
import { useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import { FilterChoice } from "@/components/shared/filter-choice"
import { FilterPopover } from "@/components/shared/filter-popover"
import type { RecordAction } from "@/components/shared/record-footer"
import { StatusLabel } from "@/components/shared/status-label"
import { ChoiceCell } from "@/components/shared/table-cells"
import { makeRecordCache, NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import {
  changeOne,
  deleteAction,
  duplicateAction,
  pageAction,
  publishAction,
  useRecordWork,
} from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import {
  changePromotions,
  copyPromotion,
  getPromotionErrorMessage,
  loadPromotionForEdit,
  type PromotionsPage,
  type PromotionSummary,
  removePromotions,
} from "@/lib/api/promotions/promotions"
import { type ListingsSearch, statusIn } from "@/lib/directory/listings-dashboard-search"
import { formatDate } from "@/lib/format/format-time"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"
import { dealAdminDaysText } from "@/lib/promotions/deal-days"
import { dealStage } from "@/lib/promotions/deal-times"
import {
  DEFAULT_PROMOTION_SORT,
  PROMOTION_SORT_COLUMNS,
  type PromotionSortColumn,
  promotionSortDirection,
} from "@/lib/promotions/promotion-sort"

const NOUN = { one: "deal", many: "deals" }

/** One read per deal, shared by a hover and the open, and dropped when Deals is left. */
const dealCache = makeRecordCache((id: string) => loadPromotionForEdit(id))

/** What Clear empties. */
const NO_FILTERS = { status: undefined, page: undefined } satisfies ListingsSearch

/**
 * The Deals tab: the site's deals, each at one listing (Tyler, 18 Nov 2026:
 * "we have to move promotions in the new dashboard too"). Select publishes,
 * unpublishes, puts in a newsletter and deletes. The open one saves itself
 * (`deal-record.tsx`).
 */
export function PromotionsSection({ data, search, frame, onChanged }: SectionProps<PromotionsPage>) {
  const setListSearch = useListSearchNavigate()
  const navigate = useNavigate()
  const q = search.q ?? ""
  const status = statusIn(search.status, ["draft", "published"] as const)
  const sort = statusIn(search.sort, PROMOTION_SORT_COLUMNS) ?? DEFAULT_PROMOTION_SORT
  const direction = search.direction ?? promotionSortDirection(sort)
  const toggleSort = useListSort<PromotionSortColumn>({ sort, direction }, promotionSortDirection)
  const newsletters = useNewsletterPicks("deals")
  const rows = data.promotions
  const openId = search.open
  const filterKey = [q, status].join("|")
  const work = useRecordWork({
    describeError: getPromotionErrorMessage,
    refresh: () => {
      dealCache.forget()
      return onChanged()
    },
  })
  const list = useRecordsList({
    noun: NOUN,
    rows: rows.map(({ id, title }) => ({ id, name: title })),
    openId,
    filterKey,
    listKey: [filterKey, sort, direction, data.page, data.pageSize].join("|"),
    work,
    describeError: getPromotionErrorMessage,
  })
  const { ticked } = list
  const narrowed = Boolean(q.trim() || status)
  // A deal keeps its listing's title and status, and those change under Listings.
  React.useEffect(() => () => dealCache.forget(), [])

  const setStatus = (id: string, next: DealStatus) => changeOne(changePromotions([id], { kind: "status", status: next }))
  const actionsOf = ({ id, title, slug, status: now, listingId }: ActionDeal): RecordAction[] => {
    const published = now === "published"
    return [
      pageAction({ word: "deal", path: `/deals/${slug}`, published }),
      publishAction(published, () => work.act(id, () => setStatus(id, published ? "draft" : "published"))),
      // The same deal as a draft at a free address. It opens on the right, ready to rename.
      duplicateAction(
        () =>
          void work.run(async () => {
            const copy = await work.many([id], () => copyPromotion(id))
            await work.refresh()
            setListSearch({ open: copy.id })
          })
      ),
      {
        tick: "listing",
        label: "Open the listing",
        short: "Listing",
        icon: StoreIcon,
        act: () => void navigate({ to: "/admin/listings", search: { open: listingId } }),
      },
      ...newsletters.actions(id),
      deleteAction({
        title: `Delete ${title}?`,
        description: "It goes for good, and its page stops existing. The listing it is at stays.",
        describeError: getPromotionErrorMessage,
        work: () => list.deleteMany(() => removePromotions([id])),
      }),
    ]
  }

  const middle = (
    <RecordsList<PromotionSummary, PromotionSortColumn>
      name="deals"
      list={list}
      rows={rows}
      tabs={<ListTabs value="promotions" />}
      search={{ value: q, label: "Search deals by title, listing or code" }}
      filter={
        <FilterPopover contentClassName="w-60" count={status ? 1 : 0} onClear={() => setListSearch(NO_FILTERS)} save={null}>
          <FilterChoice
            id="deals-status"
            label="Status"
            value={status}
            all="All statuses"
            options={DEAL_STATUS_OPTIONS}
            onPick={(next) => setListSearch({ status: next, page: undefined })}
          />
        </FilterPopover>
      }
      primary={
        <NewDealDropdown
          onCreated={async (id) => {
            await work.refresh()
            setListSearch({ open: id })
          }}
        />
      }
      main={{
        key: "title",
        label: "Deal",
        cell: (deal) => ({
          lead: <RowThumbnail url={deal.coverImage} icon={TagIcon} />,
          name: deal.title,
          narrow: dealAdminDaysText(deal),
          line: [deal.listingTitle, deal.ownerUserId ? "From the owner" : null, deal.featuredNow ? "Featured" : null].filter(Boolean).join(" · "),
        }),
      }}
      columns={[
        {
          key: "status",
          label: "Status",
          className: "hidden md:hidden @lg:table-cell",
          cell: (deal) => (
            <ChoiceCell
              label={`Status of ${deal.title}`}
              value={deal.status}
              options={DEAL_STATUS_OPTIONS}
              onPick={(next) => work.saves(deal.id, () => setStatus(deal.id, next))}
            >
              {(shown) => <DealStatusLabel deal={{ ...deal, status: shown }} now={data.now} />}
            </ChoiceCell>
          ),
        },
        { key: "start", label: "Days", className: "hidden md:hidden @xl:table-cell", cell: dealAdminDaysText },
        {
          key: "views",
          label: "Views",
          className: "hidden md:hidden @3xl:table-cell",
          cellClassName: "tabular-nums",
          cell: (deal) => deal.views.toLocaleString(),
        },
        { key: "updated", label: "Updated", className: "hidden md:hidden @4xl:table-cell", cell: (deal) => formatDate(deal.updatedAt) },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      actions={actionsOf}
      bulk={{
        picks: [newsletters.pick(ticked)],
        actions: [
          ...publishBulk(list, (next) => changePromotions(ticked, { kind: "status", status: next })),
          deleteBulk(list, "They go for good, and their pages stop existing. The listings they are at stay.", () => removePromotions(ticked)),
        ],
      }}
      empty={
        narrowed ? (
          <NoMatches words={q} noun="deals" onClear={() => setListSearch({ q: undefined, ...NO_FILTERS })} />
        ) : (
          "No deals yet. A deal is an offer at one listing, with a page of its own. Make one with New deal."
        )
      }
      pager={data}
      prefetch={(id) => dealCache.prefetch(id)}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Deal",
      showLabel: "Show the deal",
      content: openId ? (
        <DealRecord
          key={openId}
          dealId={openId}
          title={rows.find((deal) => deal.id === openId)?.title ?? "Deal"}
          read={dealCache.get.bind(dealCache)}
          now={data.now}
          work={work}
          actionsOf={actionsOf}
          onSaved={() => {
            dealCache.forget(openId)
            void onChanged()
          }}
          onGone={list.skip}
        />
      ) : (
        <EmptyRecord
          title="Deal"
          icon={<TagIcon aria-hidden />}
          line={narrowed ? NO_MATCH_LINE : "Make a deal with New deal to see it here."}
          hideLabel="Hide the deal"
        />
      ),
    },
  })
}

/**
 * The word that says most: Draft, or for a published deal why it is not on
 * the Deals page (it has ended, or its listing is a draft or closed), else
 * Published.
 */
function DealStatusLabel({ deal, now }: { deal: PromotionSummary; now: string }) {
  if (deal.status !== "published") return <StatusLabel tone="quiet">{DEAL_STATUS_LABELS.draft}</StatusLabel>
  if (dealStage(deal, now) === "ended") return <StatusLabel tone="quiet">Ended</StatusLabel>
  if (deal.listingStatus === "draft") return <StatusLabel tone="waiting">Listing is a draft</StatusLabel>
  if (deal.listingStatus === "closed") return <StatusLabel tone="waiting">Listing is closed</StatusLabel>
  return <StatusLabel tone="live">{DEAL_STATUS_LABELS.published}</StatusLabel>
}
