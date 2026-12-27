import * as React from "react"

import { CARD_NAME, SHAPED_CARD } from "@/components/content-app/content-layout"
import { EnterCardsOnDoubleClick, useCardDoubleClick } from "@/components/content-app/enter-on-double-click"
import { RecordPictureTile } from "@/components/content-app/record-picture"
import { Checkbox } from "@/components/ui/checkbox"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { RecordPicture } from "@/lib/content-app/record-picture"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * The Projects and Flows tables shown as picture cards, Grid of their Grid and
 * List icons (Tyler, 3 Dec 2026: "Smaller, 4-5 per row";
 * `workspace/docs/project-and-flow-pictures.md`). Cards at least 10rem wide
 * fill the middle's width: five across a laptop's middle panel, four when it
 * is narrower.
 */
export function RecordCardGrid({ empty, children }: { empty: React.ReactNode; children: React.ReactNode }) {
  return (
    <ScrollArea className="min-h-0 flex-1">
      {empty ? (
        <div className="p-4 pl-6 text-sm text-muted-foreground">{empty}</div>
      ) : (
        <EnterCardsOnDoubleClick className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] items-start gap-3 p-3 pl-5">
          {children}
        </EnterCardsOnDoubleClick>
      )}
    </ScrollArea>
  )
}

/**
 * One card: the square picture, the name on up to two lines with a mark
 * before it, then its facts in muted lines. One click shows it on the right,
 * a double click goes in, as its row does (`one-click-two-clicks.md`). With
 * Select on, a press ticks it. A right-click opens its row's menu.
 */
export function RecordCard({
  name,
  picture,
  mark,
  open,
  onOpen,
  onEnter,
  onRightClick,
  tick,
  children,
}: {
  name: string
  picture: RecordPicture
  /** Drawn before the name, such as a pinned project's pin. */
  mark?: React.ReactNode
  open: boolean
  onOpen: () => void
  onEnter: () => void
  onRightClick: (x: number, y: number) => void
  /** Select is on: a press ticks the card instead. */
  tick?: { ticked: boolean; onToggle: () => void } | null
  /** The card's facts, each a line of its own. */
  children: React.ReactNode
}) {
  const doubleClickEnters = useCardDoubleClick()
  return (
    <div
      className={cn(SHAPED_CARD, open ? "bg-accent" : "hover:bg-accent/60", tick?.ticked && "bg-accent/60")}
      onContextMenu={(event) => {
        event.preventDefault()
        onRightClick(event.clientX, event.clientY)
      }}
    >
      <button
        type="button"
        aria-pressed={open}
        aria-current={open && !tick ? "true" : undefined}
        onClick={() => {
          if (tick) return tick.onToggle()
          doubleClickEnters(onEnter)
          onOpen()
        }}
        className={cn("grid min-w-0 gap-1.5 rounded-md text-left select-none", focusRing)}
      >
        <RecordPictureTile name={name} picture={picture} size="card" />
        <span className="flex min-w-0 items-start gap-1">
          {mark}
          <span className={cn(CARD_NAME, "min-w-0")}>{name}</span>
        </span>
        <span className="grid gap-0.5 text-xs text-muted-foreground">{children}</span>
      </button>
      {tick ? (
        <Checkbox className="absolute top-2.5 left-2.5 bg-background" checked={tick.ticked} onCheckedChange={tick.onToggle} aria-label={`Select ${name}`} />
      ) : null}
    </div>
  )
}
