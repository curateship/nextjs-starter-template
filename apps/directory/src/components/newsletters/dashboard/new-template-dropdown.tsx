import * as React from "react"
import { PlusIcon } from "lucide-react"

import { BoxProblem } from "@/components/shared/box-problem"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import { addNewsletterTemplate } from "@/lib/api/newsletters/templates"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"

const ID = "new-newsletter-template"

/** New template: a name, and it opens on the right with a Header, an Intro and a Footer to build on. */
export function NewTemplateDropdown({ onCreated }: { onCreated: (id: string) => Promise<unknown> }) {
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  const [run, creating] = useAsyncAction(getNewsletterErrorMessage)
  const needed = useNeededBoxes({ [ID]: name.trim() ? undefined : "Give the template a name." })
  return (
    <NewRecordDropdown
      label="New template"
      open={open}
      onOpenChange={(next) => {
        needed.startAgain()
        setOpen(next)
      }}
      submitLabel="Create template"
      busy={creating}
      onSubmit={() => {
        if (needed.refused()) return
        void run(async () => {
          const made = await addNewsletterTemplate({ name: name.trim() })
          setName("")
          needed.startAgain()
          setOpen(false)
          await onCreated(made.id)
        })
      }}
      trigger={
        <DashboardToolbarButton type="button" aria-label="New template">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">New template</span>
        </DashboardToolbarButton>
      }
    >
      <div className="grid gap-2">
        <FieldLabel htmlFor={ID} hint="It starts with a Header, an Intro and a Footer.">
          Name
        </FieldLabel>
        <Input
          id={ID}
          autoFocus
          autoComplete="off"
          maxLength={255}
          placeholder="Friday roundup"
          value={name}
          disabled={creating}
          {...needed.mark(ID)}
          onChange={(event) => setName(event.target.value)}
        />
        <BoxProblem id={ID} words={needed.words(ID)} />
      </div>
    </NewRecordDropdown>
  )
}
