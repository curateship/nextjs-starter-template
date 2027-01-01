import type * as React from "react"

import type { ListFilter } from "@/components/shared/list-filters"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import type { ListColumn } from "@/components/shared/three-panel/records-list"
import { EmptyRecord } from "@/components/crm/record-frame"
import { useRequestLinks } from "@/components/directory/listings-dashboard/records/request-links"
import { ListingRequestRecord, ReadListingRequest } from "@/components/directory/listings-dashboard/records/request-record"
import type { SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { answerTickedAction, RequestsList, requestStatusFilter, type Standing, useRequests } from "@/components/shared/three-panel/requests-list"
import type { ListingRequest } from "@/lib/api/directory/listing-requests"
import { type ListingRequestKind, REQUEST_STATUSES, requestStatus } from "@/lib/directory/listing-requests"
import { requestSortOf } from "@/lib/directory/request-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"

const NO_FILTERS = { status: undefined, kind: undefined, page: undefined }

/**
 * One kind of request as a list of its own, under Listings' ⋮: submissions,
 * claims, owner changes, deals from owners and reports. The list and the
 * record are the shell's (`three-panel/requests-list.tsx`), and each kind says
 * what its rows hold and how a yes or a no is sent.
 */
export function RequestSection<Row extends { id: string }>({
  kind,
  page,
  rows,
  noun,
  title,
  nameOf,
  standingOf,
  request,
  icon,
  label,
  main,
  columns,
  search: searchLabel,
  filters = [],
  ticked,
  describeError,
  nothing,
  section: { search, frame, onChanged },
}: {
  kind: ListingRequestKind
  page: { page: number; pageSize: number; total: number }
  rows: readonly Row[]
  noun: { one: string; many: string }
  /** Its record's name on a phone, and while there is none: "Claim". */
  title: string
  nameOf: (row: Row) => string
  standingOf: (row: Row) => Standing
  /** The row as its record takes it. */
  request: (row: Row) => ListingRequest
  icon: React.ReactNode
  /** The first column's heading. */
  label: string
  /** The rest of the first column: its picture and its second line. */
  main: (row: Row) => { lead: React.ReactNode; line: string; children?: React.ReactNode }
  columns?: ListColumn<Row, string>[]
  search: string
  /** After Status. */
  filters?: ListFilter[]
  /** What Select can do to the ticked rows. */
  ticked: Parameters<typeof answerTickedAction>[1][]
  describeError: (error: unknown) => string
  nothing: React.ReactNode
  section: Pick<SectionProps<unknown>, "search" | "frame" | "onChanged">
}) {
  const setListSearch = useListSearchNavigate()
  const links = useRequestLinks()
  const q = search.q ?? ""
  const { picked: status, waiting } = requestStatus(kind, search.status)
  const answeredToo = status !== undefined
  const requests = useRequests({
    noun,
    rows,
    nameOf,
    standingOf,
    answeredToo,
    openId: search.open,
    filterKey: [q, status, search.kind].join("|"),
    page,
    ...requestSortOf(search, answeredToo),
    describeError,
    refresh: onChanged,
  })
  const { list } = requests
  const openId = search.open
  const openRow = rows.find((row) => row.id === openId)
  const narrowed = Boolean(q.trim() || status || filters.some((filter) => filter.value !== undefined))

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <RequestsList
        name={kind}
        requests={requests}
        tabs={<ListTabs value={kind} />}
        search={{ value: q, label: searchLabel }}
        filters={{
          filters: [
            requestStatusFilter({
              value: status,
              waiting,
              options: REQUEST_STATUSES[kind],
              onPick: (next) => setListSearch({ status: next, page: undefined }),
            }),
            ...filters,
          ],
          onClear: () => setListSearch(NO_FILTERS),
        }}
        main={{ label, cell: (row) => ({ name: nameOf(row), ...main(row) }) }}
        columns={columns}
        actions={(row) => links(request(row))}
        ticked={ticked.map((each) => answerTickedAction(requests, each))}
        total={page.total}
        empty={
          narrowed ? <NoMatches words={q} noun={noun.many} onClear={() => setListSearch({ q: undefined, ...NO_FILTERS })} /> : nothing
        }
      />
    ),
    right: {
      label: title,
      showLabel: `Show the ${noun.one}`,
      content: openRow ? (
        <ListingRequestRecord key={openRow.id} request={request(openRow)} requests={requests} />
      ) : openId ? (
        <ReadListingRequest key={openId} id={openId} kind={kind} title={title} requests={requests} onGone={list.skip} />
      ) : (
        <EmptyRecord title={title} icon={icon} line={narrowed ? NO_MATCH_LINE : "Nothing to read yet."} hideLabel={`Hide the ${noun.one}`} />
      ),
    },
  })
}
