import * as React from "react"

import { InspectorCard } from "@/components/shared/inspector-card"
import { PanelCard } from "@/components/shared/panel-card"
import { DraftPlaceContext, useDraftPlace, type DraftPlace } from "@/components/content-app/draft-details/draft-place"
import { cn } from "@/lib/utils"

export function DraftPlaceProvider({ value, children }: { value: DraftPlace; children: React.ReactNode }) {
  return <DraftPlaceContext.Provider value={value}>{children}</DraftPlaceContext.Provider>
}

/**
 * One of the panel's cards. Both boxes remember a fold under the same key,
 * so a card folded in the editor is folded on the Content tab too (Part 3).
 */
export function DraftCard({
  id,
  title,
  icon,
  children,
}: {
  /** Plain characters: names the card's remembered fold. */
  id: string
  title: string
  icon: React.ReactNode
  children: React.ReactNode
}) {
  const { where, card } = useDraftPlace()
  const storageId = `draft-${id}`
  if ((card ?? (where === "editor" ? "inspector" : "panel")) === "inspector") {
    return (
      <InspectorCard storageId={storageId} title={title} icon={icon}>
        {children}
      </InspectorCard>
    )
  }
  return (
    <PanelCard storageId={storageId} title={title} icon={icon}>
      {children}
    </PanelCard>
  )
}

/**
 * Facts, a name on the left and its value on the right, close together so
 * they read as one list (as the editor's This video card always drew them).
 * A long value wraps under itself rather than being cut, as every other right
 * panel's do (Polish/03 Part 9, Polish/07 Part 5).
 */
export function FactRows({ rows, wrap = false }: { rows: [string, React.ReactNode][]; wrap?: boolean }) {
  return (
    <dl className="grid gap-2">
      {rows.map(([label, value]) => (
        // `wrap`: a value too long for the row drops under its label, rather than splitting its words.
        <div key={label} className={cn("flex min-w-0 items-baseline justify-between gap-3", wrap && "flex-wrap gap-y-0.5")}>
          <dt className="shrink-0 text-sm font-medium">{label}</dt>
          <dd className={cn("min-w-0 text-right text-sm leading-snug break-words text-muted-foreground tabular-nums", wrap && "ml-auto")}>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * A button inside one of the cards. The editor's panel can be 197px wide, so
 * a long label wraps rather than pushing the card past the edge of the
 * screen, as the ban card's buttons do.
 */
export const CARD_BUTTON = "h-auto min-h-8 max-w-full whitespace-normal text-left"

/** A muted sentence inside a card. */
export function CardNote({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>
}
