import { BadgeCheckIcon, BriefcaseBusinessIcon, LinkIcon, MailCheckIcon, MailIcon, MessageSquareTextIcon, PhoneIcon, UserRoundIcon } from "lucide-react"

import { ContactLink } from "@/components/directory/contact-link"
import type { RequestRecordProps } from "@/components/directory/listings-dashboard/records/request-record"
import { ProofLink } from "@/components/directory/listings-dashboard/section-parts"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact, PropertyLong, PropertyRows } from "@/components/shared/property-rows"
import { answerActions } from "@/components/shared/three-panel/request-answer"
import { RequestRecord, type Standing } from "@/components/shared/three-panel/requests-list"
import { type ClaimSummary, decideClaim, getClaimErrorMessage } from "@/lib/api/directory/claims"
import { REVIEW_STATUS_LABELS } from "@/lib/directory/review-status"

export const claimStanding = (row: ClaimSummary): Standing => ({
  waiting: row.status === "pending_review",
  since: row.createdAt,
  label: REVIEW_STATUS_LABELS[row.status],
  approved: row.status === "approved",
  answeredAt: row.reviewedAt,
})

/**
 * Somebody saying a listing is theirs. The proved address comes first, the
 * fastest way to a yes. A domain that isn't the listing's is a fact and not a
 * warning, since plenty of real owners use a Gmail address.
 */
export function ClaimRecord({ row, requests, actions }: RequestRecordProps<ClaimSummary>) {
  const { work, answer, noteFor } = requests
  const kept = noteFor(row.id)
  const send = (decision: "approve" | "reject") => answer(row.id, () => decideClaim({ id: row.id, decision, note: kept.note }))
  return (
    <RequestRecord
      kind="claim"
      noun="claim"
      icon={<RowThumbnail url={row.listingImage} icon={BadgeCheckIcon} />}
      title={row.listingTitle}
      says="Claim"
      standing={claimStanding(row)}
      approving={`Approving gives the listing to ${row.accountEmail}.`}
      cards={
        <PanelCard storageId="claim-account" icon={<UserRoundIcon />} title="Who gets the listing">
          <PropertyRows>
            <PropertyFact icon={<UserRoundIcon />} label="Account" value={row.accountName || "No name"} tone={row.accountName ? "plain" : "empty"} />
            <PropertyFact
              icon={<MailIcon />}
              label="Email"
              value={<ContactLink value={row.accountEmail} />}
              tip="The account they are signed in with. It is not always the address they proved."
            />
          </PropertyRows>
        </PanelCard>
      }
      note={kept}
      sentNote={row.reviewNote}
      busy={work.busy}
      answers={answerActions({
        approve: { label: "Approve and give them the listing", short: "Approve", act: () => void work.run(() => send("approve")) },
        reject: {
          title: `Reject the claim on ${row.listingTitle}?`,
          description: `${row.claimantName || row.contactEmail} is emailed that it is not theirs.`,
          work: () => send("reject"),
        },
        busy: work.busy,
        describeError: getClaimErrorMessage,
      })}
      actions={actions}
    >
      <PropertyFact
        icon={<MailCheckIcon />}
        label="Proved"
        value={<ContactLink value={row.contactEmail} />}
        tip="They clicked the link we sent to this address."
      />
      <PropertyFact
        icon={<BadgeCheckIcon />}
        label="Domain"
        value={row.emailDomainMatches ? "Same as the listing's website" : "Not the listing's website"}
      />
      <PropertyFact icon={<UserRoundIcon />} label="Name" value={row.claimantName || "None"} tone={row.claimantName ? "plain" : "empty"} />
      <PropertyFact icon={<BriefcaseBusinessIcon />} label="Role" value={row.roleTitle || "None"} tone={row.roleTitle ? "plain" : "empty"} />
      <PropertyFact icon={<PhoneIcon />} label="Phone" value={row.phone ? <ContactLink value={row.phone} /> : "None"} tone={row.phone ? "plain" : "empty"} />
      <PropertyFact icon={<LinkIcon />} label="Link" value={row.proofUrl ? <ProofLink url={row.proofUrl} /> : "None"} tone={row.proofUrl ? "plain" : "empty"} />
      {row.message ? (
        <PropertyLong icon={<MessageSquareTextIcon />} label="Message">
          {row.message}
        </PropertyLong>
      ) : null}
    </RequestRecord>
  )
}
