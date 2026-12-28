import * as React from "react"
import { CheckIcon, ChevronDownIcon } from "lucide-react"

import { ActivityCardContent, restOf } from "@/components/travel/activity-card"
import { BoardCard } from "@/components/travel/board-card"
import { TIME_LINE } from "@/components/travel/day-times"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import type { RepeatCard } from "@/lib/travel/repeat-cards"
import { cn } from "@/lib/utils"

/**
 * Today's repeats that are ticked Done, as one line at the day's foot, "2 done"
 * (Travel features 9, part 133). Clicking it lists them, and unticking one puts
 * it back in the day.
 */
export function DoneRepeats({
  cards,
  onMenu,
  onUndo,
}: {
  cards: readonly RepeatCard[]
  onMenu?: (card: RepeatCard, at: { x: number; y: number }) => void
  /** Left off with no signal. */
  onUndo?: (card: RepeatCard) => Promise<unknown>
}) {
  const { page, typesById, openActivity, openActivityId } = useTrip()
  const [open, setOpen] = React.useState(false)
  if (!cards.length) return null
  return (
    <div className="grid gap-1">
      <button type="button" aria-expanded={open} className={cn(TIME_LINE, "gap-1.5")} onClick={() => setOpen(!open)}>
        <CheckIcon className="size-3.5" aria-hidden />
        {cards.length} done
        <ChevronDownIcon className={cn("ml-auto size-3.5 transition-transform motion-reduce:transition-none", !open && "-rotate-90")} aria-hidden />
      </button>
      {open ? (
        <ul className="flex flex-col gap-1" aria-label="Done today">
          {cards.map((card) => (
            <BoardCard
              key={card.id}
              activity={card}
              slim
              still
              rest={restOf(card, page.trip.currency)}
              open={card.id === openActivityId}
              onOpen={() => openActivity(card.id)}
              onMenu={onMenu && ((at) => onMenu(card, at))}
              onDone={onUndo && (() => onUndo(card))}
            >
              <ActivityCardContent activity={card} type={typeOf(card, typesById)} currency={page.trip.currency} compact roomForMenu />
            </BoardCard>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
