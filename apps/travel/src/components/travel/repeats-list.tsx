import { useRepeatActions } from "@/components/travel/repeat-actions"
import { useTrip } from "@/components/travel/trip-context"
import { useShownValue } from "@/components/travel/use-shown-value"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Switch } from "@/components/ui/switch"
import { repeatsOf, type RepeatCard } from "@/lib/travel/repeat-cards"
import { offSince } from "@/lib/travel/repeat-off"
import { repeatLine } from "@/lib/travel/repeat-words"
import { seriesOf } from "@/lib/travel/repeats"

/** Trip settings' list of every repeat, one that is on no day of the trip too, each with its switch (Travel features 9, parts 22 and 119). */
export function RepeatsList({ repeats, onOpen }: { repeats: readonly RepeatCard[]; onOpen: (id: string) => void }) {
  return (
    <ScrollArea viewportClassName="max-h-80">
      <ul className="grid grid-cols-[minmax(0,1fr)] p-1" aria-label="Repeats">
        {repeats.map((card) => (
          <RepeatLine key={card.id} card={card} onOpen={() => onOpen(card.id)} />
        ))}
      </ul>
    </ScrollArea>
  )
}

function RepeatLine({ card, onOpen }: { card: RepeatCard; onOpen: () => void }) {
  const { page, readOnly } = useTrip()
  const actions = useRepeatActions()
  const off = offSince(card.repeat.offDays)
  const on = useShownValue(off === null, (next) => actions.switchOn(card.repeat.id, next))
  return (
    <li className="flex min-w-0 items-center gap-2 pr-2">
      <button
        type="button"
        className="grid min-w-0 flex-1 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
        onClick={onOpen}
      >
        <span className="truncate">{card.title}</span>
        <span className="truncate text-xs text-muted-foreground">
          {off === null ? repeatLine(seriesOf(repeatsOf(page), card.repeat)) : `Off since Day ${off}`}
        </span>
      </button>
      <Switch aria-label={`${card.title} is on`} checked={on.value} disabled={readOnly} onCheckedChange={on.set} />
    </li>
  )
}
