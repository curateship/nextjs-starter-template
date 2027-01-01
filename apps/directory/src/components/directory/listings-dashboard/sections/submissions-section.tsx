import { InboxIcon } from "lucide-react"

import { submissionStanding } from "@/components/directory/listings-dashboard/records/submission-record"
import { RequestSection } from "@/components/directory/listings-dashboard/request-section"
import type { SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { StatusLabel } from "@/components/shared/status-label"
import { NoneCell } from "@/components/shared/table-cells"
import { decideSubmission, getAdminSubmissionErrorMessage, type SubmissionsPage } from "@/lib/api/directory/submissions"

/**
 * Submissions: listings the public asked for. A sender confirms their email
 * first, so one that never did isn't here. Approving is one at a time, read
 * first; Select only rejects.
 */
export function SubmissionsSection({ data, ...section }: SectionProps<SubmissionsPage>) {
  return (
    <RequestSection
      section={section}
      kind="submissions"
      page={data}
      rows={data.submissions}
      noun={{ one: "submission", many: "submissions" }}
      title="Submission"
      icon={<InboxIcon aria-hidden />}
      nameOf={(row) => row.businessName}
      standingOf={submissionStanding}
      request={(row) => ({ kind: "submissions", row })}
      label="Business"
      main={(row) => ({
        lead: <RowThumbnail url="" icon={InboxIcon} />,
        line: row.contactEmail,
        children: row.duplicates.length ? <StatusLabel tone="waiting">Possible duplicate</StatusLabel> : null,
      })}
      columns={[
        {
          key: "categories",
          label: "Categories",
          sortable: false,
          className: "hidden md:hidden @2xl:table-cell",
          cell: (row) => (row.categoryNames.length ? <span className="block max-w-48 truncate">{row.categoryNames.join(", ")}</span> : <NoneCell />),
        },
      ]}
      search="Search submissions by business or email"
      ticked={[
        {
          description: "Each sender gets the rejection email. Nothing becomes a listing.",
          send: (id) => decideSubmission({ id, decision: "reject" }),
        },
      ]}
      describeError={getAdminSubmissionErrorMessage}
      nothing="Nothing is waiting. Listings the public asks for appear here."
    />
  )
}
