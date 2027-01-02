import { BadgeCheckIcon, CircleHelpIcon, InboxIcon, type LucideIcon, PencilRulerIcon, TagIcon } from "lucide-react"

import { EmptyRecord } from "@/components/crm/record-frame"
import { REPORTED } from "@/components/directory/listings-dashboard/records/request-links"
import { ReadListingRequest } from "@/components/directory/listings-dashboard/records/request-record"
import type { SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { RequestsList, useRequests } from "@/components/shared/three-panel/requests-list"
import type { ListingNeedsPage } from "@/lib/api/directory/listing-requests"
import { getDashboardErrorMessage } from "@/lib/api/directory/dashboard-pages"
import type { ListingNeed, ListingRequestKind } from "@/lib/directory/listing-requests"
import { REPORT_REASON_LABELS } from "@/lib/directory/report-reasons"
import { requestSortOf } from "@/lib/directory/request-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"

/** What one row is: the word in its own column, and its icon where there is no picture. */
const KINDS: Record<ListingRequestKind, { word: string; icon: LucideIcon }> = {
  submissions: { word: "Submission", icon: InboxIcon },
  claims: { word: "Claim", icon: BadgeCheckIcon },
  changes: { word: "Owner change", icon: PencilRulerIcon },
  dealRequests: { word: "Deal", icon: TagIcon },
  reports: { word: "Report", icon: InboxIcon },
  questions: { word: "Question", icon: CircleHelpIcon },
}

const wordOf = (need: ListingNeed) => (need.change ? "Change to a deal" : KINDS[need.kind].word)

/**
 * Needs you: everything on the site that waits for an admin's answer, the
 * longest wait first (Tyler, 31 Dec 2026: "We need to remove all the needs you
 * block. That should be moved into a tab in the middle panel"). Each kind keeps
 * its own list in the ⋮, where Select answers many at once.
 */
export function NeedsSection({ data, search, frame, onChanged }: SectionProps<ListingNeedsPage>) {
  const setListSearch = useListSearchNavigate()
  const q = search.q ?? ""
  const requests = useRequests({
    noun: { one: "request", many: "requests" },
    rows: data.needs,
    nameOf: (need) => need.name || "Untitled",
    standingOf: (need) => ({ waiting: true, since: need.waitingSince, label: "Waiting" }),
    openId: search.open,
    filterKey: q,
    page: data,
    ...requestSortOf(search),
    describeError: getDashboardErrorMessage,
    refresh: onChanged,
  })
  const { list } = requests
  const openId = search.open
  const open = data.needs.find((need) => need.id === openId)

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <RequestsList
        name="listing-needs"
        requests={requests}
        tabs={<ListTabs value="needs" />}
        search={{ value: q, label: "Search what needs you by name, person or email" }}
        main={{
          label: "Name",
          cell: (need) => ({
            lead: <RowThumbnail url={need.image} icon={need.report ? REPORTED[need.report.about].icon : KINDS[need.kind].icon} />,
            name: need.name || "Untitled",
            line: need.report ? REPORT_REASON_LABELS[need.report.reason] : need.from,
          }),
        }}
        columns={[
          {
            key: "kind",
            label: "What",
            sortable: false,
            width: 120,
            cell: wordOf,
          },
        ]}
        total={data.total}
        empty={
          q.trim() ? (
            <NoMatches words={q} noun="requests" onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : (
            "Nothing needs you. Submissions, claims, owners' changes, their deals and questions, and reports appear here."
          )
        }
      />
    ),
    right: {
      label: open ? wordOf(open) : "Request",
      showLabel: "Show the request",
      content: openId ? (
        <ReadListingRequest key={openId} id={openId} kind={open?.kind} title={open?.name || "Request"} requests={requests} onGone={list.skip} />
      ) : (
        <EmptyRecord title="Request" icon={<InboxIcon aria-hidden />} line={q.trim() ? NO_MATCH_LINE : "Nothing to read yet."} hideLabel="Hide the request" />
      ),
    },
  })
}
