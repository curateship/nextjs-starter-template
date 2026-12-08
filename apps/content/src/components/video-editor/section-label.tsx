import type * as React from "react"

/**
 * The small heading over each of the Tools list's sections (tools-panel.md).
 */
export function SectionLabel({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <h3 id={id} className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
      {children}
    </h3>
  )
}
