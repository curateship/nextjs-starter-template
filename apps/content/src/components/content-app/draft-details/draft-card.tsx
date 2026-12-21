import * as React from "react"

import { InspectorCard } from "@/components/shared/inspector-card"
import { PanelCard } from "@/components/shared/panel-card"
import { DraftPlaceContext, useDraftPlace, type DraftPlace } from "@/components/content-app/draft-details/draft-place"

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
export function FactRows({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-2">
      {rows.map(([label, value]) => (
        <div key={label} className="flex min-w-0 items-baseline justify-between gap-3">
          <dt className="shrink-0 text-sm font-medium">{label}</dt>
          <dd className="min-w-0 text-right text-sm leading-snug break-words text-muted-foreground tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * One part of a card in a grey box of its own, such as a video's facts
 * (Tyler's picture, 21 Dec 2026: "revamp video card again").
 */
export function CardTile({ label, children }: { label?: string; children: React.ReactNode }) {
  return (
    <section aria-label={label} className="@container grid grid-cols-[minmax(0,1fr)] gap-3 rounded-lg bg-muted/50 p-3.5">
      {children}
    </section>
  )
}

/**
 * Short facts three across, each name small over its value. In a panel at its
 * narrowest they go two across under the first, which is the longest, such as
 * "3840 × 2160". Drawn inside `CardTile`, whose width it goes by.
 */
export function FactGrid({ facts }: { facts: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-2 gap-y-3.5 @[14rem]:grid-cols-[1.3fr_1fr_0.65fr]">
      {facts.map(([label, value]) => (
        <div key={label} className="grid min-w-0 content-start gap-0.5 first:col-span-2 @[14rem]:first:col-span-1">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="text-sm leading-snug font-medium break-words tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Rows under a heading: the name muted, its value dark at the right. */
export function MutedRows({ rows, label }: { rows: [string, React.ReactNode][]; label?: string }) {
  return (
    <dl className="grid gap-2 text-sm" aria-label={label}>
      {rows.map(([name, value]) => (
        <div key={name} className="flex min-w-0 items-baseline justify-between gap-3">
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="text-right font-medium tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * A card's two buttons side by side whenever both fit, about 264px, and one
 * above the other below that, as at the panel's narrowest, about 170px (Tyler,
 * 7 Dec 2026: "why does it need 2 row"). One alone takes the whole width.
 */
export function CardButtons({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-2">{children}</div>
}

/** A button in `CardButtons`: full width, and a label wraps rather than runs past its button. */
export const WIDE_CARD_BUTTON = "h-auto min-h-9 w-full min-w-0 py-1.5 whitespace-normal"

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
