import * as React from "react"
import { CircleAlertIcon, FlagIcon, MailIcon, MessageSquareTextIcon, StoreIcon } from "lucide-react"

import { ContactLink } from "@/components/directory/contact-link"
import { CloseListingQuestion } from "@/components/directory/listings-dashboard/close-listing-question"
import { REPORTED } from "@/components/directory/listings-dashboard/records/request-links"
import type { RequestRecordProps } from "@/components/directory/listings-dashboard/records/request-record"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { PropertyFact, PropertyLong } from "@/components/shared/property-rows"
import { answerActions } from "@/components/shared/three-panel/request-answer"
import { RequestRecord, type Standing } from "@/components/shared/three-panel/requests-list"
import { closeListingReport, getListingReportErrorMessage, type ProblemReportSummary } from "@/lib/api/directory/reports"
import { formatDate } from "@/lib/format/format-time"
import { forgetListings } from "@/lib/directory/listing-cache"
import { LISTING_REPORT_STATUS_LABELS, REPORT_KIND_LABELS, REPORT_REASON_LABELS } from "@/lib/directory/report-reasons"

export const reportStanding = (row: ProblemReportSummary): Standing => ({
  waiting: row.status === "open",
  since: row.createdAt,
  label: LISTING_REPORT_STATUS_LABELS[row.status],
  approved: row.status === "fixed",
  answeredAt: row.closedAt,
})

/**
 * A problem a visitor reported, or an owner saying their place has closed. Neither answer touches the page: Mark fixed
 * says it is already corrected, and Dismiss that there was nothing to correct.
 * No email goes to anybody, so there is no note to write.
 */
export function ReportRecord({ row, requests, actions }: RequestRecordProps<ProblemReportSummary>) {
  const { work, answer } = requests
  const [closing, setClosing] = React.useState(false)
  const about = REPORTED[row.kind]
  const send = (decision: "fixed" | "dismissed") =>
    answer(row.id, async () => {
      await closeListingReport({ id: row.id, decision })
    })
  const [dismiss, fixed] = answerActions({
    approve: { label: "Mark fixed", act: () => void work.run(() => send("fixed")) },
    reject: {
      label: "Dismiss",
      title: "Dismiss this report?",
      description: `It is closed with nothing corrected. Nothing on the ${about.word}'s page changes, and this can't be undone.`,
      work: () => send("dismissed"),
    },
    busy: work.busy,
    describeError: getListingReportErrorMessage,
  })
  return (
    <RequestRecord
      kind="report"
      noun="report"
      icon={<RowThumbnail url={row.subjectImage} icon={about.icon} />}
      title={row.subjectTitle || "Untitled"}
      says="Report"
      standing={reportStanding(row)}
      approving="Neither answer changes the page. Fixed means it is corrected already."
      cards={
        closing ? (
          <CloseListingQuestion
            listingId={row.subjectId}
            name={row.subjectTitle}
            fixReports
            onCancel={() => setClosing(false)}
            onClosed={() => {
              setClosing(false)
              forgetListings()
              // Closing it marked this report fixed too.
              void work.run(() => answer(row.id, async () => undefined))
            }}
          />
        ) : null
      }
      busy={work.busy}
      answers={[
        dismiss!,
        // "Closed for good" has an answer of its own, which does the closing too (task city-tracker/01, Part 10).
        ...(row.kind === "listing" && row.reason === "closed"
          ? [{ tick: "close", label: "Close the listing", short: "Close it", icon: StoreIcon, primary: true, pinned: true, busy: work.busy, act: () => setClosing(true) }]
          : []),
        fixed!,
      ]}
      actions={actions}
    >
      {row.fromOwner ? <PropertyFact icon={<StoreIcon />} label="Sent by" value="The owner of this listing" /> : null}
      {row.ownerSaysRightAt ? (
        <PropertyFact icon={<StoreIcon />} label="The owner" value={`Says the page is right, ${formatDate(row.ownerSaysRightAt)}`} />
      ) : null}
      <PropertyFact icon={<CircleAlertIcon />} label="Problem" value={row.fromOwner ? "The owner says this place closed" : REPORT_REASON_LABELS[row.reason]} />
      <PropertyFact icon={<FlagIcon />} label="About" value={REPORT_KIND_LABELS[row.kind]} />
      <PropertyFact icon={<MailIcon />} label="Email" value={row.reporterEmail ? <ContactLink value={row.reporterEmail} /> : "None"} tone={row.reporterEmail ? "plain" : "empty"} />
      {/* Plain text, never markup, so nothing a stranger sent can draw anything. */}
      {row.note ? (
        <PropertyLong icon={<MessageSquareTextIcon />} label="What they said">
          {row.note}
        </PropertyLong>
      ) : null}
    </RequestRecord>
  )
}
