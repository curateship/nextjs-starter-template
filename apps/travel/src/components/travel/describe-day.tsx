import * as React from "react"

import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownAt, DropdownView } from "@/components/shared/dropdown-view"
import type { ShownView } from "@/components/shared/use-dropdown-at"
import type { DayDescriptions } from "@/components/travel/use-shared-descriptions"
import { Input } from "@/components/ui/input"
import { lastClickSpot } from "@/lib/last-click"

/**
 * A day's description in a dropdown, from the "+" of a day on the List and the
 * Calendar, where a day has no heading to write it in (Travel trips 4, part
 * 22). It saves as the Board's does, on every day that shares it. It opens to
 * the right of the "+", which is at the left of a List's day, so it never
 * covers the left panel.
 */
export function DescribeDay({ day, note, descriptions, onClose }: { day: number; note: string; descriptions: DayDescriptions; onClose: () => void }) {
  const [text, setText] = React.useState(note)
  const [busy, setBusy] = React.useState(false)
  const [spot] = React.useState(lastClickSpot)
  const viewRef = React.useRef<ShownView | null>(null)
  const label = `Day ${day}'s description`
  const next = text.trim()
  async function save() {
    if (next === note) return onClose()
    setBusy(true)
    const ok = await descriptions.write(day, next)
    setBusy(false)
    if (ok) onClose()
  }
  return (
    <DropdownAt beside spot={spot} viewRef={viewRef} label={label} onClose={onClose}>
      <DropdownView
        back={false}
        title={label}
        dirty={next !== note}
        busy={busy}
        onLeave={onClose}
        onSubmit={() => void save()}
        footer={<FormButtons submitLabel="Save" busy={busy} onCancel={onClose} />}
      >
        <Input
          autoFocus
          aria-label={label}
          placeholder="Add a description"
          maxLength={200}
          autoComplete="off"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </DropdownView>
    </DropdownAt>
  )
}
