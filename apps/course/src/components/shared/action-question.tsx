import type * as React from "react"

import { QuestionView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

/**
 * What a record's action asks first, for a `RecordAction`'s `view`. It does
 * the work itself and closes once that is done; a refusal says why and leaves
 * the question open.
 */
export function ActionQuestion({
  back,
  onLeave,
  onClose,
  title,
  description,
  confirmLabel,
  destructive,
  describeError,
  work,
}: ActionView & {
  title: string
  description: React.ReactNode
  confirmLabel: string
  /** Off for something that can be undone. */
  destructive?: boolean
  describeError: (error: unknown) => string
  /** False leaves the question open, for work that has said why itself. */
  work: () => Promise<unknown>
}) {
  const [run, busy] = useAsyncAction(describeError)
  return (
    <QuestionView
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      destructive={destructive}
      busy={busy}
      back={back}
      onLeave={onLeave}
      onConfirm={() =>
        void run(async () => {
          if ((await work()) !== false) onClose()
        })
      }
    />
  )
}
