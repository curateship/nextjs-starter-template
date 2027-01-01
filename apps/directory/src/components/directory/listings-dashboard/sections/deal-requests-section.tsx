import { TagIcon } from "lucide-react"

import { dealRequestStanding } from "@/components/directory/listings-dashboard/records/deal-request-record"
import { RequestSection } from "@/components/directory/listings-dashboard/request-section"
import type { SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { decidePromotionRequestFor, getPromotionRequestErrorMessage, type PromotionRequestsPage } from "@/lib/api/promotions/requests"
import { dealAdminDaysText } from "@/lib/promotions/deal-days"

/** Deals from owners: the deals and changes listing owners send from My listings. */
export function DealRequestsSection({ data, ...section }: SectionProps<PromotionRequestsPage>) {
  return (
    <RequestSection
      section={section}
      kind="dealRequests"
      page={data}
      rows={data.requests}
      noun={{ one: "deal", many: "deals" }}
      title="Deal from an owner"
      icon={<TagIcon aria-hidden />}
      nameOf={(row) => row.content.title}
      standingOf={dealRequestStanding}
      request={(row) => ({ kind: "dealRequests", row })}
      label="Deal"
      main={(row) => ({
        lead: <RowThumbnail url={row.content.coverImage || row.listingImage} icon={TagIcon} />,
        line: [row.listingTitle, row.ownerEmail].filter(Boolean).join(" · "),
      })}
      columns={[
        {
          key: "what",
          label: "What",
          sortable: false,
          className: "hidden md:hidden @lg:table-cell",
          cell: (row) => (row.kind === "new" ? "New deal" : "Change"),
        },
        {
          key: "days",
          label: "Days",
          sortable: false,
          className: "hidden md:hidden @2xl:table-cell",
          cell: (row) => dealAdminDaysText(row.content),
        },
      ]}
      search="Search deals from owners by title, listing or email"
      ticked={[
        {
          description: "Nothing goes live. Each owner is emailed.",
          send: (id) => decidePromotionRequestFor({ id, decision: "reject" }),
        },
      ]}
      describeError={getPromotionRequestErrorMessage}
      nothing="Nothing is waiting. Deals and changes from listing owners appear here before they go live."
    />
  )
}
