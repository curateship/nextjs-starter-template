import * as React from "react"
import { StoreIcon, TagIcon } from "lucide-react"
import { useNavigate } from "@tanstack/react-router"

import { EmptyRecord } from "@/components/crm/record-frame"
import { viewsFilter, viewsHeading } from "@/components/directory/listings-dashboard/views-filter"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { DealDaysCell, saveDealParts } from "@/components/directory/listings-dashboard/deal-days-cell"
import { NewDealDropdown } from "@/components/directory/listings-dashboard/new-deal-dropdown"
import {
  type ActionDeal,
  DEAL_STATUS_LABELS,
  DEAL_STATUS_OPTIONS,
  DealRecord,
  type DealStatus,
} from "@/components/directory/listings-dashboard/records/deal-record"
import type { SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { deleteBulk, publishAsks, publishBulk } from "@/components/directory/record-bulk"
import { useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import type { RecordAction } from "@/components/shared/record-footer"
import { oneName } from "@/components/shared/rename-box"
import { StatusLabel } from "@/components/shared/status-label"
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
  loadMatchingPromotions,
  loadPromotionFilterCounts,
  loadPromotionForEdit,
  type PromotionsPage,
  type PromotionSummary,
  removePromotions,
} from "@/lib/api/promotions/promotions"
import { type ListingsSearch, statusIn } from "@/lib/directory/listings-dashboard-search"
import { formatDate } from "@/lib/format/format-time"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"
import { MAX_PROMOTION_TITLE } from "@/lib/promotions/deal-limits"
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
const NO_FILTERS = { status: undefined, days: undefined, page: undefined } satisfies ListingsSearch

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
  const viewDays = search.days ?? "all"
  const filterKey = [q, status, viewDays].join("|")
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
  const found = { search: search.q, status }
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
      filters={{
        filters: [
          {
            id: "status",
            label: "Status",
            all: "All statuses",
            value: status,
            options: DEAL_STATUS_OPTIONS,
            onPick: (next) => setListSearch({ status: next as DealStatus | undefined, page: undefined }),
          },
          viewsFilter("days", viewDays === "all" ? undefined : viewDays, (days) => setListSearch({ days, page: undefined })),
        ],
        onClear: () => setListSearch(NO_FILTERS),
        counts: () => loadPromotionFilterCounts(found),
      }}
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
          width: 150,
          change: (deal) => ({
            label: `Status of ${deal.title}`,
            value: deal.status,
            options: DEAL_STATUS_OPTIONS,
            ask: publishAsks(
              deal.title,
              `It goes live at once. People who follow ${deal.listingTitle} can be emailed about it up to an hour later.`
            ),
            onPick: (next) => work.saves(deal.id, () => setStatus(deal.id, next as DealStatus)),
            children: (shown) => <DealStatusLabel deal={{ ...deal, status: shown as DealStatus }} now={data.now} />,
          }),
        },
        { key: "start", label: "Days", width: 170, cell: (deal) => <DealDaysCell deal={deal} onSave={(job) => work.saves(deal.id, job)} /> },
        {
          key: "views",
          label: viewsHeading(viewDays),
          width: 110,
          cellClassName: "tabular-nums",
          cell: (deal) => deal.views.toLocaleString(),
        },
        { key: "updated", label: "Updated", width: 120, cell: (deal) => formatDate(deal.updatedAt) },
      ]}
      rename={(deal) =>
        oneName(deal.title, MAX_PROMOTION_TITLE, (title) => work.saves(deal.id, () => saveDealParts(deal.id, { title })))
      }
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      usualSort={{ sort: DEFAULT_PROMOTION_SORT, direction: promotionSortDirection(DEFAULT_PROMOTION_SORT) }}
      actions={actionsOf}
      bulk={{
        picks: [newsletters.pick(ticked)],
        actions: [
          ...publishBulk(list, (ids, next) => changePromotions(ids, { kind: "status", status: next }), "Each goes live at once. People who follow its listing can be emailed about it up to an hour later."),
          deleteBulk(list, "They go for good, and their pages stop existing. The listings they are at stay.", () => removePromotions(ticked)),
        ],
        matching: () => loadMatchingPromotions(found),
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
