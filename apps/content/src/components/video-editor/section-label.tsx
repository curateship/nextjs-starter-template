import type * as React from "react"

/**
 * The small heading over each of the Tools list's sections (tools-panel.md).
 */
export function SectionLabel({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <h3 id={id} className="border-b border-border bg-muted/40 px-3 py-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
      {children}
    </h3>
  )
}
