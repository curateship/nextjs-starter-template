import * as React from "react"
import { CircleHelpIcon, MessageSquareTextIcon, ReplyIcon, SendIcon } from "lucide-react"

import type { RequestRecordProps } from "@/components/directory/listings-dashboard/records/request-record"
import { PostedByLines } from "@/components/directory/posted-by-line"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { CharacterCount } from "@/components/shared/character-count"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyLong } from "@/components/shared/property-rows"
import { RequestRecord, type Standing } from "@/components/shared/three-panel/requests-list"
import { FieldLabel } from "@/components/ui/field-label"
import { Textarea } from "@/components/ui/textarea"
import { answerOwnerQuestion, type QuestionSummary } from "@/lib/api/my-dashboard/owner"
import { QUESTION_STATUS_LABELS } from "@/lib/directory/review-status"
import { OWNER_QUESTION_MAX } from "@/lib/my-dashboard/desk"

export const questionStanding = (row: QuestionSummary): Standing => ({
  waiting: row.answeredAt === null,
  since: row.createdAt,
  label: QUESTION_STATUS_LABELS[row.answeredAt ? "answered" : "waiting"],
  approved: row.answeredAt !== null,
  answeredAt: row.answeredAt,
})

/** A question from a listing's owner, and the box its one answer is written in. */
export function QuestionRecord({ row, requests, actions }: RequestRecordProps<QuestionSummary>) {
  const { work, answer, noteFor } = requests
  const { note, setNote } = noteFor(row.id)
  const id = React.useId()
  const send = () => {
    // Its place is the box above, so an empty one puts the cursor there.
    if (!note.trim()) return document.getElementById(id)?.focus()
    void work.run(() => answer(row.id, () => answerOwnerQuestion(row.id, note)))
  }
  return (
    <RequestRecord
      kind="owner-question"
      noun="question"
      icon={<RowThumbnail url={row.listingImage} icon={CircleHelpIcon} />}
      title={row.listingTitle}
      says="Question"
      standing={questionStanding(row)}
      cards={
        row.answeredAt ? (
          <PanelCard storageId="owner-question-answered" icon={<ReplyIcon />} title="The answer that was sent">
            <p className="text-sm whitespace-pre-line wrap-anywhere">{row.answer}</p>
          </PanelCard>
        ) : (
          <PanelCard storageId="owner-question-answer" icon={<ReplyIcon />} title="Your answer">
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor={id}>Emailed, and in their bell</FieldLabel>
                <CharacterCount value={note} max={OWNER_QUESTION_MAX} />
              </div>
              <Textarea id={id} rows={3} maxLength={OWNER_QUESTION_MAX} value={note} disabled={work.busy} onChange={(event) => setNote(event.target.value)} />
            </div>
          </PanelCard>
        )
      }
      busy={work.busy}
      answers={[{ tick: "answer", label: "Send the answer", short: "Send", icon: SendIcon, primary: true, pinned: true, busy: work.busy, act: send }]}
      actions={actions}
    >
      <PostedByLines postedBy={{ name: row.ownerName, email: row.ownerEmail }} label="Asked by" />
      {/* Plain text, never markup. */}
      <PropertyLong icon={<MessageSquareTextIcon />} label="Question">
        {row.question}
      </PropertyLong>
    </RequestRecord>
  )
}
