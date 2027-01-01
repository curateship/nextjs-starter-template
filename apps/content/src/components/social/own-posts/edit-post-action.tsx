import { SettingsIcon } from "lucide-react"
import { toast } from "sonner"

import { WIDE_DROPDOWN } from "@/components/shared/clicked-dropdown"
import type { RecordAction } from "@/components/shared/record-footer"
import { similarWords } from "@/components/social/commenting/commenting-types"
import { EditWordsForm } from "@/components/social/commenting/edit-words-form"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Edit, for a post that is up on LinkedIn or Medium: its words in a box where it was clicked, saved over the old ones on the network. */
export function editPostAction({
  noun,
  words,
  tip,
  limit,
  save,
  describeError,
}: {
  /** "post", "article". */
  noun: string
  words: string
  tip: string
  limit: number | null
  save: (text: string) => Promise<unknown>
  describeError: (error: unknown) => string
}): RecordAction {
  return {
    tick: "edit",
    label: "Edit",
    icon: SettingsIcon,
    width: WIDE_DROPDOWN,
    view: (dropdown) => (
      <EditWordsForm
        {...dropdown}
        words={words}
        title={`Edit your ${noun}`}
        label={`The ${noun}`}
        tip={tip}
        limit={limit}
        onSave={async (text) => {
          try {
            if (!text) throw new Error("Write the new words first, or delete it instead.")
            const similar = similarWords(await save(text))
            if (similar) toast.warning(similar)
            return true
          } catch (failure) {
            showErrorToast(describeError(failure))
            return false
          }
        }}
      />
    ),
  }
}
