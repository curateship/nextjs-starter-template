import { NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import { getAwardErrorMessage, saveNewAward } from "@/lib/api/directory/awards"
import { MAX_AWARD_TITLE } from "@/lib/directory/awards"

const EMPTY = { title: "" }

/** New award: a title. It starts as a draft and opens on the right. */
export function NewAwardDropdown({ onCreated }: { onCreated: (id: string) => Promise<void> }) {
  return (
    <NewRecord
      noun="award"
      empty={EMPTY}
      missing={({ title }) => ({ title: title.trim() ? undefined : "Give the award a title." })}
      describeError={getAwardErrorMessage}
      create={({ title }) => saveNewAward({ title: title.trim() })}
      onCreated={(made) => onCreated(made.id)}
    >
      {(form) => (
        <NewText
          form={form}
          name="title"
          label="Title"
          hint="It starts as a draft, with voting a week from today for four weeks."
          max={MAX_AWARD_TITLE}
          example="Best of Toronto 2026"
          autoFocus
        />
      )}
    </NewRecord>
  )
}
