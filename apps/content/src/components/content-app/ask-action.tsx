import type * as React from "react"

import { ActionQuestion } from "@/components/shared/action-question"
import type { RecordAction } from "@/components/shared/record-footer"
import { readWords, type QuestionWords } from "@/components/shared/three-panel/record-actions"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * An action that reads something before it asks, and says what it read in the
 * question, such as the files an archive deletes. A read that fails says why in
 * a toast and nothing is asked.
 */
export function readThenAsk<Read>({
  read,
  ask,
  describeError,
  ...action
}: Pick<RecordAction, "tick" | "label" | "short" | "icon" | "destructive" | "primary" | "refusal" | "busy"> & {
  read: () => Promise<Read>
  ask: (found: Read) => Pick<React.ComponentProps<typeof ActionQuestion>, "title" | "description" | "confirmLabel" | "destructive" | "work">
  describeError: (error: unknown) => string
}): RecordAction {
  const held: { found?: Read } = {}
  return {
    ...action,
    before: async () => {
      try {
        held.found = await read()
        return true
      } catch (error) {
        showErrorToast(describeError(error))
        return false
      }
    },
    view: (dropdown) =>
      held.found === undefined ? null : (
        <ActionQuestion {...dropdown} destructive={action.destructive ?? false} {...ask(held.found)} describeError={describeError} />
      ),
  }
}

/** An action of a record that asks first, where it was clicked. Delete has one of its own (`deleteAction`). */
export function askAction({
  title,
  description,
  confirmLabel,
  describeError,
  work,
  ...action
}: Pick<RecordAction, "tick" | "label" | "short" | "icon" | "destructive" | "primary" | "refusal"> & {
  title: string
  description: QuestionWords
  confirmLabel: string
  describeError: (error: unknown) => string
  work: () => Promise<unknown>
}): RecordAction {
  const { words, before } = readWords(description, describeError)
  return {
    ...action,
    before,
    view: (dropdown) => (
      <ActionQuestion
        {...dropdown}
        title={title}
        description={words()}
        confirmLabel={confirmLabel}
        destructive={action.destructive ?? false}
        describeError={describeError}
        work={work}
      />
    ),
  }
}
