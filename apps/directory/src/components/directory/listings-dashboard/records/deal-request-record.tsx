import type * as React from "react"
import {
  CalendarIcon,
  ClockIcon,
  FileTextIcon,
  ImageIcon,
  InfoIcon,
  ListIcon,
  LockIcon,
  PercentIcon,
  StoreIcon,
  TagIcon,
  TicketIcon,
  TypeIcon,
} from "lucide-react"

import type { RequestRecordProps } from "@/components/directory/listings-dashboard/records/request-record"
import { PostedByLines } from "@/components/directory/posted-by-line"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { SentPhoto } from "@/components/directory/sent-photo"
import { PropertyChange, PropertyFact, PropertyLong } from "@/components/shared/property-rows"
import { RecordNotice } from "@/components/shared/record-status"
import { answerActions } from "@/components/shared/three-panel/request-answer"
import { RequestRecord, type Standing } from "@/components/shared/three-panel/requests-list"
import { decidePromotionRequestFor, getPromotionRequestErrorMessage, type PromotionRequest } from "@/lib/api/promotions/requests"
import { EDIT_REQUEST_STATUS_LABELS } from "@/lib/directory/review-status"
import { dealContentLines } from "@/lib/promotions/deal-content"

export const dealRequestStanding = (row: PromotionRequest): Standing => ({
  waiting: row.status === "pending",
  since: row.createdAt,
  label: EDIT_REQUEST_STATUS_LABELS[row.status],
  approved: row.status === "approved",
  answeredAt: row.reviewedAt,
})

/** Each line's icon, by its name in `dealContentLines`. */
const ICONS: Record<string, React.ReactNode> = {
  Title: <TypeIcon />,
  Headline: <PercentIcon />,
  Days: <CalendarIcon />,
  Times: <ClockIcon />,
  Claims: <TicketIcon />,
  "Members only": <LockIcon />,
  Description: <FileTextIcon />,
  Code: <TagIcon />,
  "Small print": <InfoIcon />,
  Photo: <ImageIcon />,
}

/** The lines that wrap or hold a picture, so they go under their name. */
const LONG = ["Times", "Description", "Small print", "Photo"]

const drawn = (label: string, value: string) => (label === "Photo" && value ? <SentPhoto url={value} /> : value || "None")

/** The whole of a new deal, or only the lines a change moves, what is live now crossed out above what they ask for. */
function DealLines({ row }: { row: PromotionRequest }) {
  const lines = dealContentLines(row.content)
  const live = row.live ? dealContentLines(row.live.content) : null
  if (live) {
    const moved = lines.flatMap((line, index) => (live[index]?.value === line.value ? [] : [{ ...line, was: live[index]?.value ?? "" }]))
    if (!moved.length) return <PropertyFact icon={<ListIcon />} label="Changes" value="The live deal says all of it already" tone="empty" />
    return moved.map(({ label, value, was }) => (
      <PropertyChange key={label} icon={ICONS[label]} label={label} was={drawn(label, was)} now={drawn(label, value)} />
    ))
  }
  // The header has the title.
  return lines.slice(1).map(({ label, value }) =>
    LONG.includes(label) && value ? (
      <PropertyLong key={label} icon={ICONS[label]} label={label}>
        {drawn(label, value)}
      </PropertyLong>
    ) : (
      <PropertyFact key={label} icon={ICONS[label]} label={label} value={value || "None"} tone={value ? "plain" : "empty"} />
    )
  )
}

/** A deal, or a change to one, from a listing's owner. */
export function DealRequestRecord({ row, requests, actions }: RequestRecordProps<PromotionRequest>) {
  const { work, answer, noteFor } = requests
  const kept = noteFor(row.id)
  const isChange = row.kind === "change"
  const send = (decision: "approve" | "reject") => answer(row.id, () => decidePromotionRequestFor({ id: row.id, decision, note: kept.note }))
  const title = row.content.title || "Deal"
  return (
    <RequestRecord
      kind="deal-request"
      noun="deal"
      icon={<RowThumbnail url={row.content.coverImage || row.listingImage} icon={TagIcon} />}
      title={title}
      says={isChange ? "Change to a deal" : "Deal"}
      standing={dealRequestStanding(row)}
      approving={isChange ? "Approving publishes it. The live deal stays as it is until then." : "Approving publishes it."}
      notices={isChange && !row.live ? <RecordNotice>The deal this changes has been deleted, so there is nothing to compare it with.</RecordNotice> : null}
      note={kept}
      sentNote={row.reviewNote}
      busy={work.busy}
      answers={answerActions({
        approve: {
          label: isChange ? "Approve the change" : "Approve and publish",
          short: "Approve",
          act: () => void work.run(() => send("approve")),
        },
        reject: {
          title: isChange ? `Reject the change to ${title}?` : `Reject ${title}?`,
          description: `Nothing goes live, and ${row.ownerName || "the owner"} is emailed.`,
          work: () => send("reject"),
        },
        busy: work.busy,
        describeError: getPromotionRequestErrorMessage,
      })}
      actions={actions}
    >
      <PropertyFact icon={<StoreIcon />} label="Listing" value={row.listingTitle} />
      <PostedByLines postedBy={row.ownerEmail ? { name: row.ownerName, email: row.ownerEmail } : null} label="Sent by" />
      <DealLines row={row} />
    </RequestRecord>
  )
}
