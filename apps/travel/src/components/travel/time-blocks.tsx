import * as React from "react"

import { TIME_LINE_HEIGHT } from "@/components/travel/day-times"
import type { DayHours } from "@/lib/travel/day-times"
import type { DrawnCard } from "@/lib/travel/repeat-cards"
import { timeBlocks } from "@/lib/travel/time-blocks"
import { cn } from "@/lib/utils"

/** Where a card sits among the blocks at its time. */
export type BlockPlace = {
  style: React.CSSProperties
  /** How many of the day's lines tall it is, or 0 while it is only as tall as its words. */
  lines: number
  /** Others are beside it. */
  shared: boolean
}

/**
 * One timed card as tall as the times it takes, or several at the same time side by side (`timeBlocks`). A card with
 * more to show than its time has room for makes its row taller.
 */
export function TimeBlockCards<T extends DrawnCard>({
  cards,
  hours,
  held,
  draw,
}: {
  cards: readonly T[]
  hours: DayHours
  /** One of them is being dragged. Its times are listed again under it, so the cards are only as tall as their words. */
  held: boolean
  draw: (card: T, block: BlockPlace) => React.ReactNode
}) {
  const { lanes, lines, places } = timeBlocks(cards, hours)
  return (
    <li data-blocks>
      <ul
        className={cn("grid gap-[9px]", TIME_LINE_HEIGHT)}
        style={{
          gridTemplateColumns: `repeat(${lanes}, minmax(0, 1fr))`,
          gridTemplateRows: lines.map((each) => (held ? "auto" : `minmax(calc(var(--time-line) * ${each}), auto)`)).join(" "),
        }}
      >
        {cards.map((card) => {
          const { lane, from, to } = places.get(card.id)!
          const tall = lines.slice(from - 1, to - 1).reduce((sum, each) => sum + each, 0)
          return draw(card, { style: { gridColumn: lane + 1, gridRow: `${from} / ${to}` }, lines: held ? 0 : tall, shared: lanes > 1 })
        })}
      </ul>
    </li>
  )
}
