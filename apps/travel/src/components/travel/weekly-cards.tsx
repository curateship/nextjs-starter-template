import { ActivityCardContent } from "@/components/travel/activity-card"
import { BoardCard } from "@/components/travel/board-card"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { runsOf, type RepeatCard } from "@/lib/travel/repeat-cards"
import { perWeekWords } from "@/lib/travel/repeat-words"

/**
 * The repeats of so many times a week, at the top of Ideas (Travel features 9,
 * part 117): "0 of 3 this week". Dragging one onto a day, or onto a time, puts
 * it there, and it stays here for the next. Its ⋮ has "Add to a day".
 */
export function WeeklyCards({
  cards,
  quiet,
  onMenu,
}: {
  cards: readonly RepeatCard[]
  /** Something is being dragged. */
  quiet: boolean
  /** Left off with no signal. */
  onMenu?: (card: RepeatCard, at: { x: number; y: number }) => void
}) {
  const { page, repeats, typesById, openActivity, openActivityId, readOnly } = useTrip()
  const { trip } = page
  return (
    <ul className="flex flex-col gap-2 border-b pb-2" aria-label="So many times a week">
      {cards.map((card) => (
        <BoardCard
          key={card.id}
          activity={card}
          quiet={quiet}
          still={readOnly}
          open={card.id === openActivityId}
          onOpen={() => openActivity(card.id)}
          onMenu={onMenu && ((at) => onMenu(card, at))}
        >
          <ActivityCardContent
            activity={card}
            type={typeOf(card, typesById)}
            currency={trip.currency}
            count={perWeekWords(card.repeat, runsOf(repeats, card.repeat), trip)}
          />
        </BoardCard>
      ))}
    </ul>
  )
}
