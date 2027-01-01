import type * as React from "react"

/**
 * A right panel's facts inside its `PanelCard`s, drawn as the shell's user
 * panel draws them (`src/components/admin-dashboard/user-panel.tsx`; Tyler,
 * 12 Nov 2026: "the right panel is mostly not using ui standards. Look at
 * how shell does it"). The shell keeps its own private; these are Promo's
 * copy, never an edit of the shell's file.
 */

/** A card's list of facts. */
export function DetailRows({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-2">{children}</div>
}

/** A line of muted words in a card. Among a record's lines it starts where their icons do. */
export function DetailNote({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground in-data-[slot=property-rows]:px-2 in-data-[slot=property-rows]:py-1.5">{children}</p>
}

/**
 * A label and its value on one line, the way a spec sheet reads, the value
 * against the right edge. The panel opens narrow, so a value with no room
 * beside its label goes under it, where it starts at the label's left edge
 * and shows in full, on as many lines as it needs. It used to drop to the
 * right edge and be cut with "…" (polish batch 7, 30 Nov 2026: "Proxy" over a
 * far-right "Sample CA proxy", and "Yes, runs again every ...").
 */
export function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    // A row of one line pushes its two ends apart; a value alone on its own line has nothing to be pushed from.
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-0.5">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="max-w-full min-w-0 text-sm font-medium [overflow-wrap:anywhere]">{value}</span>
    </div>
  )
}
