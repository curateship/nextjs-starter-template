import * as React from "react"
import { Link } from "@tanstack/react-router"
import { FileTextIcon, GlobeIcon, InboxIcon, MailCheckIcon, MailIcon, MapPinIcon, PhoneIcon, StoreIcon, TagsIcon } from "lucide-react"

import { ContactLink } from "@/components/directory/contact-link"
import type { RequestRecordProps } from "@/components/directory/listings-dashboard/records/request-record"
import { ProofLink } from "@/components/directory/listings-dashboard/section-parts"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { PropertyDate, PropertyFact, PropertyLong } from "@/components/shared/property-rows"
import { RecordNotice } from "@/components/shared/record-status"
import { answerActions } from "@/components/shared/three-panel/request-answer"
import { RequestRecord, type Standing } from "@/components/shared/three-panel/requests-list"
import { Button } from "@/components/ui/button"
import { decideSubmission, getAdminSubmissionErrorMessage, type SubmissionRow } from "@/lib/api/directory/submissions"
import { REVIEW_STATUS_LABELS } from "@/lib/directory/review-status"
import { describeDuplicateMatch } from "@/lib/directory/submission-duplicates"

export const submissionStanding = (row: SubmissionRow): Standing => ({
  waiting: row.status === "pending_review",
  since: row.verifiedAt ?? row.createdAt,
  label: REVIEW_STATUS_LABELS[row.status],
  approved: row.status === "approved",
  answeredAt: row.reviewedAt,
})

/** A listing somebody asked for: what they sent, and the listings it looks like. */
export function SubmissionRecord({ row, requests, actions }: RequestRecordProps<SubmissionRow>) {
  const { work, answer, noteFor } = requests
  const kept = noteFor(row.id)
  /** The listing it is already on the site as, while "Reject, point to it" asks. */
  const [pointingTo, setPointingTo] = React.useState<string | null>(null)
  const send = (decision: "approve" | "reject", alreadyListedId?: string) =>
    answer(row.id, () => decideSubmission({ id: row.id, decision, note: kept.note, alreadyListedId }))
  const question = {
    title: `Reject ${row.businessName}?`,
    description: `${row.contactEmail || "The sender"} gets the rejection email${kept.note.trim() ? " with your note" : ""}. Nothing becomes a listing.`,
  }
  return (
    <RequestRecord
      kind="submission"
      noun="submission"
      icon={<InboxIcon aria-hidden />}
      title={row.businessName}
      says="Submission"
      standing={submissionStanding(row)}
      approving="Approving publishes it."
      notices={
        row.duplicates.length ? (
          <RecordNotice>
            {row.duplicates.map((match) => (
              <div key={match.listingId} className="grid gap-1.5">
                <span>
                  This looks like{" "}
                  <Link to="/admin/listings" search={{ open: match.listingId }} className="font-medium underline underline-offset-2">
                    {match.title}
                  </Link>
                  , already listed{match.status === "published" ? "" : match.status === "closed" ? " and marked permanently closed" : " as a draft"}.{" "}
                  {describeDuplicateMatch(match.matched)}
                </span>
                {/* A draft has no page to point the sender to. */}
                {match.status === "published" ? (
                  <Button type="button" variant="secondary" size="sm" className="w-fit" disabled={work.busy} onClick={() => setPointingTo(match.listingId)}>
                    Reject, point to it
                  </Button>
                ) : null}
              </div>
            ))}
          </RecordNotice>
        ) : null
      }
      cards={
        <QuestionDropdown
          {...question}
          open={pointingTo !== null}
          onOpenChange={(open) => (open ? undefined : setPointingTo(null))}
          confirmLabel="Reject"
          destructive
          loading={work.busy}
          onConfirm={() =>
            void work.run(async () => {
              await send("reject", pointingTo ?? undefined)
              setPointingTo(null)
            })
          }
        />
      }
      note={kept}
      sentNote={row.reviewNote}
      busy={work.busy}
      answers={answerActions({
        approve: { label: "Approve and publish", short: "Approve", act: () => void work.run(() => send("approve")) },
        reject: { ...question, work: () => send("reject") },
        busy: work.busy,
        describeError: getAdminSubmissionErrorMessage,
      })}
      actions={actions}
    >
      {row.listing ? <PropertyFact icon={<StoreIcon />} label="Listing" value={row.listing.title} /> : null}
      <PropertyFact icon={<MailIcon />} label="Email" value={<ContactLink value={row.contactEmail} />} />
      <PropertyFact icon={<PhoneIcon />} label="Phone" value={row.phone ? <ContactLink value={row.phone} /> : "None"} tone={row.phone ? "plain" : "empty"} />
      <PropertyFact icon={<MapPinIcon />} label="Address" value={row.address || "None"} tone={row.address ? "plain" : "empty"} />
      <PropertyFact icon={<GlobeIcon />} label="Website" value={row.website ? <ProofLink url={row.website} /> : "None"} tone={row.website ? "plain" : "empty"} />
      <PropertyFact
        icon={<TagsIcon />}
        label="Categories"
        value={row.categoryNames.join(", ") || "None"}
        tone={row.categoryNames.length ? "plain" : "empty"}
      />
      {row.verifiedAt ? <PropertyFact icon={<MailCheckIcon />} label="Confirmed" value={<PropertyDate value={row.verifiedAt} />} tip="The day they clicked the link in our email." /> : null}
      {row.description ? (
        <PropertyLong icon={<FileTextIcon />} label="Description">
          {row.description}
        </PropertyLong>
      ) : null}
    </RequestRecord>
  )
}
