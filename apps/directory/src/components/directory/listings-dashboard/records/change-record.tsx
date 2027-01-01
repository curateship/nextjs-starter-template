import type * as React from "react"
import { ClockIcon, FileTextIcon, ImageIcon, ListIcon, MapIcon, PencilRulerIcon, QuoteIcon, TypeIcon } from "lucide-react"

import { ChangedValue } from "@/components/directory/edit-request-parts"
import type { RequestRecordProps } from "@/components/directory/listings-dashboard/records/request-record"
import { PostedByLines } from "@/components/directory/posted-by-line"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { PropertyChange, PropertyFact } from "@/components/shared/property-rows"
import { answerActions } from "@/components/shared/three-panel/request-answer"
import { RequestRecord, type Standing } from "@/components/shared/three-panel/requests-list"
import { decideEditRequest, type EditRequestSummary, getClaimErrorMessage } from "@/lib/api/directory/claims"
import { getListingErrorMessage } from "@/lib/api/directory/listings"
import { forgetListings, getListing } from "@/lib/directory/listing-cache"
import { EDIT_REQUEST_STATUS_LABELS, OWNER_EDITABLE_FIELDS, type OwnerEditableField } from "@/lib/directory/review-status"
import { useLoad } from "@/lib/hooks/use-load"

export const changeStanding = (row: EditRequestSummary): Standing => ({
  waiting: row.status === "pending",
  since: row.createdAt,
  label: EDIT_REQUEST_STATUS_LABELS[row.status],
  approved: row.status === "approved",
  answeredAt: row.reviewedAt,
})

/** The fields an owner touched, in the order of their form. */
export const changedFields = (row: EditRequestSummary) => OWNER_EDITABLE_FIELDS.filter((field) => row.changes[field.key] !== undefined)

/** Each field's icon, the one the listing's own line has. */
const ICONS: Record<OwnerEditableField, React.ReactNode> = {
  title: <TypeIcon />,
  metaDescription: <QuoteIcon />,
  featuredImage: <ImageIcon />,
  contactLinks: <MapIcon />,
  body: <FileTextIcon />,
  hours: <ClockIcon />,
}

/** An owner's change to their listing: what each field says now, crossed out above what they ask for. */
export function ChangeRecord({ row, requests, actions }: RequestRecordProps<EditRequestSummary>) {
  const { work, answer, noteFor } = requests
  const kept = noteFor(row.id)
  const current = useLoad(() => getListing(row.listingId).then((record) => ({ listing: record?.listing })), getListingErrorMessage, {
    keys: [row.listingId],
  })
  const listing = current.data?.listing
  const touched = changedFields(row)
  const send = (decision: "approve" | "reject") =>
    answer(row.id, async () => {
      const sent = await decideEditRequest({ id: row.id, decision, note: kept.note })
      // An approved change rewrote the listing, so its kept copy is stale.
      if (decision === "approve") forgetListings()
      return sent
    })
  const was = (field: OwnerEditableField) => {
    if (!listing) return current.error ? "Could not read the listing." : "Reading…"
    if ((field === "metaDescription" || field === "featuredImage") && !listing[field]) return "None"
    const { title, metaDescription, featuredImage, contactLinks, body, hours } = listing
    return <ChangedValue field={field} changes={{ title, metaDescription, featuredImage, contactLinks, body, hours }} />
  }
  return (
    <RequestRecord
      kind="owner-change"
      noun="change"
      icon={<RowThumbnail url={row.listingImage} icon={PencilRulerIcon} />}
      title={row.listingTitle}
      says="Owner change"
      standing={changeStanding(row)}
      approving="Approving publishes it."
      note={kept}
      sentNote={row.reviewNote}
      busy={work.busy}
      answers={answerActions({
        approve: { label: "Approve the change", short: "Approve", act: () => void work.run(() => send("approve")) },
        reject: {
          title: `Reject the change to ${row.listingTitle}?`,
          description: `Nothing on the listing changes, and ${row.ownerName || "the owner"} is emailed.`,
          work: () => send("reject"),
        },
        busy: work.busy,
        describeError: getClaimErrorMessage,
      })}
      actions={actions}
    >
      <PostedByLines postedBy={{ name: row.ownerName, email: row.ownerEmail }} label="Sent by" />
      {touched.map(({ key, label }) => (
        <PropertyChange
          key={key}
          icon={ICONS[key]}
          label={label}
          was={was(key)}
          now={
            // A whole week under a whole week needs a gap between them.
            <div className={key === "hours" ? "pt-2" : undefined}>
              <ChangedValue field={key} changes={row.changes} />
            </div>
          }
        />
      ))}
      {touched.length ? null : <PropertyFact icon={<ListIcon />} label="Changes" value="None" tone="empty" />}
    </RequestRecord>
  )
}
