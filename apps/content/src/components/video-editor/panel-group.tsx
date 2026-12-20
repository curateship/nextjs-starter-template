import * as React from "react"

/** One section of a left panel with no card round it: a small bold name, and how many it holds when that is worth saying. */
export function PanelGroup({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-2" aria-label={title}>
      <h3 className="text-[13px] font-semibold text-foreground/75">
        {title}
        {count === undefined ? null : <span className="ml-1 font-normal text-muted-foreground tabular-nums">{count}</span>}
      </h3>
      {children}
    </section>
  )
}
