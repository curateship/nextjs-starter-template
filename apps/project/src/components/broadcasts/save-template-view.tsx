import * as React from "react"

import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createBroadcastTemplate, getBroadcastErrorMessage } from "@/lib/api/email/broadcasts"
import type { BroadcastBlock } from "@/lib/broadcasts/blocks"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * "Save as a template", from a broadcast's footer: a name, and its blocks are
 * kept under it. An app with templates of its own says what is kept and saves
 * it itself.
 */
export function SaveTemplateView({
  blocks,
  tip = `Keeps ${blocks.length === 1 ? "this" : "these"} ${blocks.length} ${plural(blocks.length, "block")} so the next broadcast can start from ${blocks.length === 1 ? "it" : "them"}.`,
  keep = createBroadcastTemplate,
  onSaved,
  back,
  onLeave,
  onClose,
}: ActionView & {
  blocks: BroadcastBlock[]
  tip?: string
  /** Saves the blocks under the name. The CRM's own templates unless said. */
  keep?: (name: string, blocks: BroadcastBlock[]) => Promise<unknown>
  /** Tells the Templates tab to go and fetch the list again. */
  onSaved: () => void
}) {
  const [name, setName] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  const [run, saving] = useAsyncAction(getBroadcastErrorMessage)
  const id = React.useId()

  const save = () => {
    if (saving) return
    if (!name.trim()) {
      setInvalid(true)
      showErrorToast("Give the template a name first.")
      return
    }
    void run(async () => {
      await keep(name.trim(), blocks)
      onSaved()
      onClose()
    })
  }

  return (
    <DropdownView
      title="Save as a template"
      tip={tip}
      back={back}
      dirty={Boolean(name.trim())}
      busy={saving}
      onLeave={onLeave}
      onSubmit={save}
      footer={<FormButtons submitLabel="Save template" busy={saving} onCancel={onLeave} />}
    >
      <div className="grid gap-1.5">
        <Label htmlFor={id}>Name</Label>
        <Input
          id={id}
          autoFocus
          maxLength={120}
          value={name}
          aria-invalid={invalid || undefined}
          placeholder="Weekly update"
          onChange={(event) => {
            setName(event.target.value)
            setInvalid(false)
          }}
        />
      </div>
    </DropdownView>
  )
}
