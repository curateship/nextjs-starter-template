import * as React from "react"
import { NotebookPenIcon } from "lucide-react"

import { PanelCard } from "@/components/shared/panel-card"
import { SavingDocument } from "@/components/viral/saving-document"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/**
 * Each channel's or account's notes as last typed on this page, by tally. The
 * saved list and the opened tally read their rows apart, so without it going
 * from one to the other could show the words from before.
 */
const typedHere = new Map<string, string>()
const watchers = new Set<() => void>()

function keep(id: string, notes: string | undefined) {
  if (notes === undefined) typedHere.delete(id)
  else typedHere.set(id, notes)
  watchers.forEach((watcher) => watcher())
}

function watch(watcher: () => void) {
  watchers.add(watcher)
  return () => watchers.delete(watcher)
}

/**
 * The same space under the words as over them (Tyler, 26 Dec 2026: "Remove the
 * extra space here"). The editor draws its hint with no height, so where a
 * narrow panel wraps it the second line would lie over the next card: here the
 * hint has its height, and takes no width, so the cursor still starts on the left.
 */
const AS_TALL_AS_ITS_WORDS = cn(
  "[&_.page-rte_.tiptap]:!min-h-0 [&_.page-rte_.tiptap]:!pb-0 [&_.page-rte_.tiptap>*:last-child]:!mb-0",
  "[&_.tiptap_p.is-editor-empty:first-child]:flow-root",
  "[&_.tiptap_p.is-editor-empty:first-child]:before:!-mr-[100%] [&_.tiptap_p.is-editor-empty:first-child]:before:!h-auto [&_.tiptap_p.is-editor-empty:first-child]:before:!w-full"
)

/**
 * Notes, the first card of a tracked channel's or account's panel, picked or
 * opened (Tyler, 19 Dec 2026: "Add a new block for the right panel called
 * "Notes" so I can write notes for the channel", and "First card"). The
 * editor is Vault notes', and it saves as you type.
 */
export function TallyNotesCard({ id, notes, save }: { id: string; notes: string; save: (id: string, notes: string) => Promise<unknown> }) {
  const latest = React.useSyncExternalStore(watch, () => typedHere.get(id) ?? notes, () => notes)
  const [touched, setTouched] = React.useState(false)
  const [shown, setShown] = React.useState({ notes: latest, turn: 0 })
  // Newer words from the server, or from the panel just left, take the box's place until something is typed in it.
  if (!touched && latest !== shown.notes) setShown({ notes: latest, turn: shown.turn + 1 })

  async function onSave(next: string) {
    const before = typedHere.get(id)
    // A word made bold is a change with nothing typed, and the box must not be drawn again under the cursor.
    setTouched(true)
    keep(id, next)
    try {
      await save(id, next)
    } catch (error) {
      // The box still holds what was typed; only the panel opened next goes back to the saved words.
      if (typedHere.get(id) === next) keep(id, before)
      showErrorToast(getViralErrorMessage(error))
    }
  }

  return (
    <PanelCard icon={<NotebookPenIcon />} storageId="tally-notes" title="Notes">
      {/* No box (Tyler, 19 Dec 2026: "remove the border in notes field"); -mx-1 lines the words up with the cards below. */}
      <div className="-mx-1" onInput={() => setTouched(true)}>
        <SavingDocument
          key={shown.turn}
          value={shown.notes}
          placeholder="What they do well, and what to try"
          onSave={onSave}
          className={AS_TALL_AS_ITS_WORDS}
        />
      </div>
    </PanelCard>
  )
}
