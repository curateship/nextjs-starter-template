import { CircleHelpIcon } from "lucide-react"

import { questionStanding } from "@/components/directory/listings-dashboard/records/question-record"
import { RequestSection } from "@/components/directory/listings-dashboard/request-section"
import type { SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { getOwnerDeskErrorMessage, type QuestionsPage } from "@/lib/api/my-dashboard/owner"

/** Questions from owners: what the people who look after a listing asked (task directory/52, Part 28). Each needs words, so nothing answers several at once. */
export function QuestionsSection({ data, ...section }: SectionProps<QuestionsPage>) {
  return (
    <RequestSection
      section={section}
      kind="questions"
      page={data}
      rows={data.questions}
      noun={{ one: "question", many: "questions" }}
      title="Question"
      icon={<CircleHelpIcon aria-hidden />}
      nameOf={(row) => row.listingTitle}
      standingOf={questionStanding}
      request={(row) => ({ kind: "questions", row })}
      label="Listing"
      main={(row) => ({ lead: <RowThumbnail url={row.listingImage} icon={CircleHelpIcon} />, line: row.ownerName || row.ownerEmail })}
      columns={[
        { key: "question", label: "Question", sortable: false, width: 220, cell: (row) => <span className="block truncate">{row.question}</span> },
      ]}
      search="Search questions by listing, words, name or email"
      ticked={[]}
      describeError={getOwnerDeskErrorMessage}
      nothing="No questions. What owners ask from their dashboard appears here."
    />
  )
}
