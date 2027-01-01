import { NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import { addNewsletterTemplate } from "@/lib/api/newsletters/templates"

const EMPTY = { name: "" }

/** New template: a name, and it opens on the right with a Header, an Intro and a Footer to build on. */
export function NewTemplateDropdown({ onCreated }: { onCreated: (id: string) => Promise<unknown> }) {
  return (
    <NewRecord
      noun="template"
      empty={EMPTY}
      missing={({ name }) => ({ name: name.trim() ? undefined : "Give the template a name." })}
      describeError={getNewsletterErrorMessage}
      create={({ name }) => addNewsletterTemplate({ name: name.trim() })}
      onCreated={(made) => onCreated(made.id)}
    >
      {(form) => (
        <NewText
          form={form}
          name="name"
          label="Name"
          hint="It starts with a Header, an Intro and a Footer."
          max={255}
          example="Friday roundup"
          autoFocus
        />
      )}
    </NewRecord>
  )
}
