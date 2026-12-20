import * as React from "react"
import { NotebookPenIcon } from "lucide-react"

import { PanelCard } from "@/components/shared/panel-card"
import { SavingDocument } from "@/components/viral/saving-document"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { showErrorToast } from "@/lib/toast/error-toast"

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
        <SavingDocument key={shown.turn} value={shown.notes} placeholder="What they do well, and what to try" onSave={onSave} />
      </div>
    </PanelCard>
  )
}
