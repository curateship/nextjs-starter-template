import * as React from "react"

import { QuestionView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"

/**
 * A record action's "are you sure?", asked in the dropdown the action opens.
 * It waits for the work, then shuts. `onConfirm` says for itself why something
 * failed, and answers `false` to keep the question open.
 */
export function AskView({
  dropdown,
  onConfirm,
  ...question
}: {
  dropdown: ActionView
  onConfirm: () => Promise<boolean | void>
} & Pick<
  React.ComponentProps<typeof QuestionView>,
  "title" | "description" | "confirmLabel" | "destructive" | "disabled" | "children"
>) {
  const [busy, setBusy] = React.useState(false)
  return (
    <QuestionView
      {...question}
      back={dropdown.back}
      busy={busy}
      onLeave={dropdown.onLeave}
      onConfirm={() => {
        setBusy(true)
        void onConfirm()
          .then((done) => {
            if (done !== false) dropdown.onClose()
          })
          .finally(() => setBusy(false))
      }}
    />
  )
}
