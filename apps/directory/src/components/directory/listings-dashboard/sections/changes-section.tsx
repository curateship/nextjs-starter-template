import { PencilRulerIcon } from "lucide-react"

import { changedFields, changeStanding } from "@/components/directory/listings-dashboard/records/change-record"
import { RequestSection } from "@/components/directory/listings-dashboard/request-section"
import type { SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { NoneCell } from "@/components/shared/table-cells"
import { decideEditRequest, type EditRequestsPage, getClaimErrorMessage } from "@/lib/api/directory/claims"

/** Owner changes: what listing owners ask to change on their page. Nothing they type is public until it is approved. */
export function ChangesSection({ data, ...section }: SectionProps<EditRequestsPage>) {
  return (
    <RequestSection
      section={section}
      kind="changes"
      page={data}
      rows={data.requests}
      noun={{ one: "change", many: "changes" }}
      title="Owner change"
      icon={<PencilRulerIcon aria-hidden />}
      nameOf={(row) => row.listingTitle}
      standingOf={changeStanding}
      request={(row) => ({ kind: "changes", row })}
      label="Listing"
      main={(row) => ({
        lead: <RowThumbnail url={row.listingImage} icon={PencilRulerIcon} />,
        line: [row.ownerName, row.ownerEmail].filter(Boolean).join(" · "),
      })}
      columns={[
        {
          key: "fields",
          label: "Changes",
          sortable: false,
          className: "hidden md:hidden @xl:table-cell",
          cell: (row) => {
            const touched = changedFields(row).map(({ label }) => label)
            return touched.length ? <span className="block max-w-56 truncate">{touched.join(", ")}</span> : <NoneCell />
          },
        },
      ]}
      search="Search owner changes by listing, name or email"
      ticked={[
        {
          description: "Nothing on the listings changes. Each owner is emailed.",
          send: (id) => decideEditRequest({ id, decision: "reject" }),
        },
      ]}
      describeError={getClaimErrorMessage}
      nothing="Nothing is waiting. Owners' changes appear here before they go live."
    />
  )
}
