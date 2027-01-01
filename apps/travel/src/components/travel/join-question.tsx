import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { useRepeatActions } from "@/components/travel/repeat-actions"
import { useTrip } from "@/components/travel/trip-context"
import type { Activity } from "@/lib/api/travel/trips"
import { joinCards, type Dropped } from "@/lib/travel/join-cards"
import { dayNumbers, listOf } from "@/lib/travel/repeat-words"

/** "Place: Lawson is kept. FamilyMart goes." */
function DroppedLine({ what, kept, dropped }: Dropped) {
  return (
    <li>
      <span className="font-medium">{what}</span>
      <span className="text-muted-foreground">
        {": "}
        {kept === null ? `not kept, from ${listOf(dropped)}` : `${kept} is kept. ${listOf(dropped)} ${dropped.length === 1 ? "goes" : "go"}.`}
      </span>
    </li>
  )
}

/** "Make one repeat" (Travel features 9, part 109): says which days it will be on and what can't be kept, then joins the ticked copies. */
export function JoinQuestion({ cards, onClose, onJoined }: { cards: readonly Activity[]; onClose: () => void; onJoined: () => void }) {
  const { page, typesById } = useTrip()
  const actions = useRepeatActions()
  const { repeat, days, dropped } = joinCards(cards, (id) => page.photos.filter((photo) => photo.activityId === id), {
    currency: page.trip.currency,
    typeName: (id) => typesById.get(id)?.name ?? "No type",
  })
  const on = [...new Set(days.map((each) => each.day))]
  return (
    <QuestionDropdown
      open
      onOpenChange={onClose}
      title={`Make one repeat of ${repeat.title}?`}
      description={`${cards.length} activities become one repeat on ${dayNumbers(on, 8)}. Another time or note on one of them stays that day's own, and so does its Done tick.`}
      confirmLabel="Make one repeat"
      destructive={false}
      loading={actions.busy}
      onConfirm={() => void actions.join(cards.map((card) => card.id), days[0]).then((ok) => (ok ? onJoined() : undefined))}
    >
      {dropped.length ? (
        <div className="grid gap-1.5 text-sm">
          <p>A repeat has only one of these:</p>
          <ul className="grid gap-1" aria-label="Not kept">
            {dropped.map((each) => (
              <DroppedLine key={each.what} {...each} />
            ))}
          </ul>
        </div>
      ) : null}
    </QuestionDropdown>
  )
}
