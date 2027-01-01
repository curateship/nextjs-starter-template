import { CalendarIcon, CalendarPlusIcon, StoreIcon } from "lucide-react"
import { useNavigate } from "@tanstack/react-router"

import { EmptyRecord } from "@/components/crm/record-frame"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import type { EventsSectionProps } from "@/components/events/events-dashboard/load-section"
import { suggestionKind, SuggestionRecord, suggestionStanding } from "@/components/events/events-dashboard/suggestion-record"
import type { RecordAction } from "@/components/shared/record-footer"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { RequestsList, requestStatusFilter, useRequests } from "@/components/shared/three-panel/requests-list"
import { getAdminSubmissionErrorMessage } from "@/lib/api/directory/submissions"
import type { EventSubmission, EventSubmissionsPage } from "@/lib/api/events/submissions"
import { requestSortOf } from "@/lib/directory/request-sort"
import { EDIT_REQUEST_STATUS_LABELS } from "@/lib/directory/review-status"
import { submissionWhen } from "@/lib/events/event-submission-fields"
import { eventRowText } from "@/lib/events/event-time"
import { useListSearchNavigate } from "@/lib/nav/list-search"

const NO_FILTERS = { status: undefined, page: undefined }

/**
 * Needs you: the events the public suggested and the ones listing owners sent,
 * the longest wait first (task polish/41, Part 21). Filter's Status shows the
 * answered ones. There is no Select, because an event nobody read must not go
 * on the site.
 */
export function NeedsSection({ data, search, frame, onChanged }: EventsSectionProps<EventSubmissionsPage>) {
  const setListSearch = useListSearchNavigate()
  const navigate = useNavigate()
  const q = search.q ?? ""
  const { status } = search
  const answeredToo = status !== undefined
  const requests = useRequests({
    noun: { one: "suggestion", many: "suggestions" },
    rows: data.submissions,
    nameOf: (row) => row.title,
    standingOf: suggestionStanding,
    answeredToo,
    openId: search.open,
    filterKey: [q, status].join("|"),
    page: data,
    ...requestSortOf(search, answeredToo),
    describeError: getAdminSubmissionErrorMessage,
    refresh: onChanged,
  })
  const { list } = requests
  const openRow = data.submissions.find((row) => row.id === search.open)
  const narrowed = Boolean(q.trim() || status)

  /** What can always be done: the event it changes or became, and the listing whose owner sent it. */
  const linksOf = (row: EventSubmission): RecordAction[] => {
    const eventId = row.eventId ?? (row.changes?.current ? row.changes.eventId : null)
    const { listingId } = row
    return [
      ...(eventId
        ? [{ tick: "open-event", label: "Open the event", short: "Event", icon: CalendarIcon, act: () => void navigate({ to: "/admin/events", search: { open: eventId } }) }]
        : []),
      ...(listingId
        ? [{ tick: "open-listing", label: "Open the listing", short: "Listing", icon: StoreIcon, act: () => void navigate({ to: "/admin/listings", search: { open: listingId } }) }]
        : []),
    ]
  }

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <RequestsList
        name="event-suggestions"
        requests={requests}
        tabs={<ListTabs value="needs" />}
        search={{ value: q, label: "Search suggestions by event, email, name or place" }}
        filters={{
          filters: [
            requestStatusFilter({
              value: status,
              waiting: "pending",
              options: (["pending", "approved", "rejected"] as const).map((value) => ({ value, label: EDIT_REQUEST_STATUS_LABELS[value] })),
              onPick: (next) => setListSearch({ status: next, page: undefined }),
            }),
          ],
          onClear: () => setListSearch(NO_FILTERS),
        }}
        main={{
          label: "Event",
          cell: (row) => ({
            lead: <RowThumbnail url={row.photoUrl ?? ""} icon={CalendarIcon} />,
            name: row.title,
            line: [row.placeName, row.submitterName || row.submitterEmail].filter(Boolean).join(" · "),
          }),
        }}
        columns={[
          { key: "what", label: "What", sortable: false, width: 140, cell: suggestionKind },
          { key: "when", label: "Starts", sortable: false, width: 190, cell: (row) => eventRowText(submissionWhen(row)) },
        ]}
        actions={linksOf}
        total={data.total}
        empty={
          narrowed ? (
            <NoMatches words={q} noun="suggestions" onClear={() => setListSearch({ q: undefined, ...NO_FILTERS })} />
          ) : (
            "Nothing is waiting. Events from the Suggest an event page and from listing owners land here."
          )
        }
      />
    ),
    right: {
      label: "Suggestion",
      showLabel: "Show the suggestion",
      content: openRow ? (
        <SuggestionRecord key={openRow.id} row={openRow} requests={requests} actions={linksOf(openRow)} />
      ) : (
        <EmptyRecord title="Suggestion" icon={<CalendarPlusIcon aria-hidden />} line={narrowed ? NO_MATCH_LINE : "Nothing to read yet."} hideLabel="Hide the suggestion" />
      ),
    },
  })
}
