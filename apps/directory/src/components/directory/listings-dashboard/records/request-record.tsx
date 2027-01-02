import { InboxIcon } from "lucide-react"

import { OpeningRecord } from "@/components/crm/record-frame"
import { ChangeRecord } from "@/components/directory/listings-dashboard/records/change-record"
import { ClaimRecord } from "@/components/directory/listings-dashboard/records/claim-record"
import { DealRequestRecord } from "@/components/directory/listings-dashboard/records/deal-request-record"
import { QuestionRecord } from "@/components/directory/listings-dashboard/records/question-record"
import { ReportRecord } from "@/components/directory/listings-dashboard/records/report-record"
import { useRequestLinks } from "@/components/directory/listings-dashboard/records/request-links"
import { SubmissionRecord } from "@/components/directory/listings-dashboard/records/submission-record"
import type { RecordAction } from "@/components/shared/record-footer"
import type { Requests } from "@/components/shared/three-panel/requests-list"
import { type ListingRequest, loadListingRequest } from "@/lib/api/directory/listing-requests"
import { getDashboardErrorMessage } from "@/lib/api/directory/dashboard-pages"
import type { ListingRequestKind } from "@/lib/directory/listing-requests"
import { useLoad } from "@/lib/hooks/use-load"

/** How the list it is open beside answers it. */
type AnswersRequests = Pick<Requests<{ id: string }>, "work" | "noteFor" | "answer" | "rows">

export type RequestRecordProps<Row> = { row: Row; requests: AnswersRequests; actions: RecordAction[] }

/** One request on the right, drawn by its kind. */
export function ListingRequestRecord({ request, requests }: { request: ListingRequest; requests: AnswersRequests }) {
  const actions = useRequestLinks()(request)
  const rest = { requests, actions }
  switch (request.kind) {
    case "submissions":
      return <SubmissionRecord row={request.row} {...rest} />
    case "claims":
      return <ClaimRecord row={request.row} {...rest} />
    case "changes":
      return <ChangeRecord row={request.row} {...rest} />
    case "dealRequests":
      return <DealRequestRecord row={request.row} {...rest} />
    case "reports":
      return <ReportRecord row={request.row} {...rest} />
    case "questions":
      return <QuestionRecord row={request.row} {...rest} />
  }
}

/** The same, read by its id: from Needs you, or a link to one its list isn't showing. */
export function ReadListingRequest({
  id,
  kind,
  title,
  requests,
  onGone,
}: {
  id: string
  kind?: ListingRequestKind
  title: string
  requests: AnswersRequests
  onGone: () => void
}) {
  // Read again whenever the list is, so an answer given elsewhere shows.
  const read = useLoad(() => loadListingRequest(id, kind).then((request) => ({ request })), getDashboardErrorMessage, {
    keys: [id, kind, requests.rows],
  })
  if (read.data?.request) return <ListingRequestRecord request={read.data.request} requests={requests} />
  return (
    <OpeningRecord
      title={title}
      icon={<InboxIcon aria-hidden />}
      noun="request"
      error={read.error}
      onRetry={read.retry}
      gone={read.data !== null}
      onGone={onGone}
    />
  )
}
