import * as React from "react"
import { ChevronDownIcon, GridIcon, ListIcon } from "lucide-react"

import {
  DashboardToolbarButton,
  dashboardToolbarButtonActiveClassName,
  dashboardToolbarButtonGroupClassName,
  dashboardToolbarButtonGroupItemClassName,
} from "@/components/shared/dashboard-toolbar"
import { EnterCardsOnDoubleClick, useCardDoubleClick } from "@/components/shared/three-panel/enter-on-double-click"
import { useShutRightPanel } from "@/components/shared/three-panels"
import { Checkbox } from "@/components/ui/checkbox"
import { ScrollArea } from "@/components/ui/scroll-area"
import { focusRing } from "@/lib/layout/focus-ring"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { cn } from "@/lib/utils"

/**
 * A list shown as cards, the Grid of `RecordsList` (Tyler, 31 Dec 2026: "Add
 * both to the shell"). A list that isn't given `grid` has none of this. The
 * list hands over what a card shows; the box round it, its clicks, its tick
 * and the arrow keys are here, so they work as the rows do.
 */
export const LIST_LAYOUTS = ["grid", "list"] as const
export type ListLayout = (typeof LIST_LAYOUTS)[number]

/** Grid or List, as this browser last picked it. `key` names the list and is never changed. */
export function useListLayout(key: string, start: ListLayout): [ListLayout, (next: ListLayout) => void] {
  const [layout, setLayout] = useRememberedChoice<ListLayout>(key, start, LIST_LAYOUTS)
  return [layout, setLayout]
}

/** The two icons after Filter. A header as narrow as a phone's leaves them out, and the look last picked holds. */
export function ListLayoutSwitch({
  layout,
  onChange,
  children,
}: {
  /** Null while another look shows, such as a map. */
  layout: ListLayout | null
  onChange: (next: ListLayout) => void
  /** One more look a list has, as a button. */
  children?: React.ReactNode
}) {
  return (
    <div className={cn(dashboardToolbarButtonGroupClassName, "shrink-0 border-zinc-200/60 bg-background @max-lg:hidden dark:border-zinc-700/60")}>
      {LIST_LAYOUTS.map((each) => (
        <ListLayoutButton key={each} on={layout === each} label={each === "grid" ? "Show as a grid" : "Show as a list"} onClick={() => onChange(each)}>
          {each === "grid" ? <GridIcon className="size-4" /> : <ListIcon className="size-4" />}
        </ListLayoutButton>
      ))}
      {children}
    </div>
  )
}

export function ListLayoutButton({ on, label, onClick, children }: { on: boolean; label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <DashboardToolbarButton
      type="button"
      variant={on ? "default" : "ghost"}
      className={cn(dashboardToolbarButtonGroupItemClassName, on && dashboardToolbarButtonActiveClassName)}
      onClick={onClick}
      aria-label={label}
      aria-pressed={on}
    >
      {children}
    </DashboardToolbarButton>
  )
}

const CARD = "[data-list-card]"

/** The card up, down, left or right of this one, by where each is drawn. */
function cardBeside(cards: HTMLElement[], from: HTMLElement, key: string): HTMLElement | undefined {
  const at = cards.indexOf(from)
  if (key === "ArrowRight") return cards[at + 1]
  if (key === "ArrowLeft") return cards[at - 1]
  const here = from.getBoundingClientRect()
  const ahead = key === "ArrowDown" ? cards.slice(at + 1) : cards.slice(0, at).reverse()
  const line = ahead.find((card) => Math.abs(card.getBoundingClientRect().top - here.top) > 1)?.getBoundingClientRect().top
  if (line === undefined) return undefined
  return ahead
    .filter((card) => Math.abs(card.getBoundingClientRect().top - line) <= 1)
    .sort((a, b) => Math.abs(a.getBoundingClientRect().left - here.left) - Math.abs(b.getBoundingClientRect().left - here.left))[0]
}

/** Tab stops once in the cards, and the arrow keys move between them, as in a table. */
function useCardKeys() {
  const boxRef = React.useRef<HTMLDivElement>(null)
  const used = React.useRef<Element | null>(null)
  const settle = () => {
    const cards = [...(boxRef.current?.querySelectorAll<HTMLElement>(CARD) ?? [])]
    const stop = cards.find((card) => card === used.current) ?? cards.find((card) => card.ariaCurrent === "true") ?? cards[0]
    for (const card of cards) card.tabIndex = card === stop ? 0 : -1
  }
  React.useEffect(settle)
  return {
    boxRef,
    onFocus: (event: React.FocusEvent) => {
      const card = event.target.closest(CARD)
      if (!card || card === used.current) return
      used.current = card
      settle()
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      if (!event.key.startsWith("Arrow") || event.metaKey || event.ctrlKey || event.altKey) return
      if (!(event.target instanceof HTMLElement) || !event.target.matches(CARD)) return
      event.preventDefault()
      cardBeside([...event.currentTarget.querySelectorAll<HTMLElement>(CARD)], event.target, event.key)?.focus()
    },
  }
}

/** The scrolling box the cards stand in. `select` is the tick-all line, which a table has in its headings. */
export function ListCards({
  listKey,
  empty,
  select,
  children,
}: {
  listKey?: string
  empty: React.ReactNode
  select: { noun: string; checked: boolean | "indeterminate"; disabled: boolean; onToggle: () => void } | null
  children: React.ReactNode
}) {
  const { boxRef, onFocus, onKeyDown } = useCardKeys()
  // A new page, search, filter or sort starts at the first card.
  const shown = React.useRef(listKey)
  React.useEffect(() => {
    if (shown.current === listKey) return
    shown.current = listKey
    boxRef.current?.closest("[data-slot=scroll-area-viewport]")?.scrollTo({ top: 0 })
  }, [boxRef, listKey])
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div ref={boxRef} onFocus={onFocus} onKeyDown={onKeyDown}>
        {empty ? (
          <div className="px-4 py-8 text-center text-sm text-muted-foreground">{empty}</div>
        ) : (
          <EnterCardsOnDoubleClick className="grid grid-cols-[minmax(0,1fr)] gap-6 px-3 py-3">
            {select ? (
              <label className="flex w-fit items-center gap-2 px-1.5 text-sm text-muted-foreground">
                <Checkbox checked={select.checked} disabled={select.disabled} onCheckedChange={select.onToggle} />
                Select all {select.noun}
              </label>
            ) : null}
            {children}
          </EnterCardsOnDoubleClick>
        )}
      </div>
    </ScrollArea>
  )
}

/** One group of cards, under the heading a table's group has. Without a label they stand alone. */
export function ListCardGroup({
  label,
  count,
  folded = false,
  onToggle,
  columns,
  children,
}: {
  label?: React.ReactNode
  count?: number
  folded?: boolean
  onToggle?: () => void
  /** The narrowest a card gets: "10rem". */
  columns: string
  children: React.ReactNode
}) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {label ? (
        <button
          type="button"
          aria-expanded={!folded}
          onClick={onToggle}
          className={cn("flex w-fit cursor-pointer items-center gap-2 rounded-md px-1.5 text-sm font-medium", focusRing)}
        >
          {label}
          <span className="text-muted-foreground">{count}</span>
          <ChevronDownIcon aria-hidden className={cn("size-3.5 text-muted-foreground transition-transform", folded && "-rotate-90")} />
        </button>
      ) : null}
      {folded ? null : (
        <div className="grid items-start gap-3" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(${columns}, 100%), 1fr))` }}>
          {children}
        </div>
      )}
    </section>
  )
}

/** A card whose picture does something of its own, such as play its video. `shape` is the picture's, as an aspect class. */
export type CardPicture = { label: string; shape: string; onPress: () => void }

/** One card's box: what a click, a double click, a right-click and a tick do to it. */
export function ListCard({
  label,
  open,
  tick,
  onOpen,
  onEnter,
  onRightClick,
  picture,
  children,
}: {
  /** What the card is, for its tick box: "Summer walk". */
  label: string
  open: boolean
  /** Select is on: a click ticks it. `none`: it can't be ticked. */
  tick: { ticked: boolean; none: boolean; onToggle: (shift: boolean) => void } | null
  onOpen: () => void
  onEnter?: () => void
  onRightClick?: (x: number, y: number) => void
  picture?: CardPicture
  children: React.ReactNode
}) {
  const rightShut = useShutRightPanel() !== null
  const doubleClickEnters = useCardDoubleClick()
  return (
    <div
      className={cn(
        "group relative grid max-w-full grid-cols-[minmax(0,1fr)] rounded-xl p-1.5",
        open ? "bg-accent" : "hover:bg-accent/60",
        tick?.ticked && "bg-accent/60"
      )}
      onContextMenu={(event) => {
        if (!onRightClick) return
        event.preventDefault()
        onRightClick(event.clientX, event.clientY)
      }}
    >
      <button
        type="button"
        data-list-card=""
        aria-current={open ? "true" : undefined}
        {...(tick ? { "data-ticks-row": "" } : null)}
        className={cn("grid min-w-0 cursor-pointer grid-cols-[minmax(0,1fr)] gap-2 rounded-lg text-left select-none", focusRing)}
        onClick={(event) => {
          if (tick) {
            if (!tick.none) tick.onToggle(event.shiftKey)
            return
          }
          // The second click of a double click: the double click decides.
          if (event.detail > 1) return
          if (open && onEnter && !rightShut) return onEnter()
          if (onEnter) doubleClickEnters(onEnter)
          onOpen()
        }}
      >
        {children}
      </button>
      {/* Beside the card's button, since a button can't hold another. */}
      {picture && !tick ? (
        <button type="button" aria-label={picture.label} className={cn("absolute inset-x-1.5 top-1.5 cursor-pointer rounded-lg", picture.shape, focusRing)} onClick={picture.onPress} />
      ) : null}
      {tick && !tick.none ? (
        <Checkbox
          className="absolute top-3.5 left-3.5 bg-background"
          checked={tick.ticked}
          aria-label={`Tick ${label}`}
          onClick={(event) => {
            event.preventDefault()
            tick.onToggle(event.shiftKey)
          }}
        />
      ) : null}
    </div>
  )
}
