import * as React from "react"
import {
  ArrowLeftIcon,
  CalendarOffIcon,
  CalendarPlusIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  LockIcon,
  LockOpenIcon,
  PanelRightOpenIcon,
  SquareStackIcon,
  Trash2Icon,
} from "lucide-react"

import { PointAnchor } from "@/components/travel/board-card"
import { DayFinder, typeToFind } from "@/components/travel/day-finder"
import { NOT_THAT_DAY, useDeleteRepeat, useRepeatActions } from "@/components/travel/repeat-actions"
import { useTrip } from "@/components/travel/trip-context"
import { useDayLabel } from "@/components/travel/use-day-label"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { todaysDay } from "@/lib/travel/dates"
import type { RepeatCard } from "@/lib/travel/repeat-cards"
import { picksDays } from "@/lib/travel/repeat-rules"
import { cn } from "@/lib/utils"

type At = { x: number; y: number }

/**
 * A repeat's right-click menu on one of its days (Travel features 9, parts 11
 * and 15), for every tab that draws one, and on its card in Ideas (part 117).
 * `openMenu` is undefined with no signal, when nothing in it could be saved.
 */
export function useRepeatMenu() {
  const { readOnly } = useTrip()
  const actions = useRepeatActions()
  const { ask, question } = useDeleteRepeat()
  const [asked, setAsked] = React.useState<{ card: RepeatCard; at: At } | null>(null)
  return {
    actions,
    openMenu: readOnly ? undefined : (card: RepeatCard, at: At) => setAsked({ card, at }),
    menu: (
      <>
        {asked ? (
          <RepeatMenu key={`${asked.card.id} ${asked.at.x} ${asked.at.y}`} {...asked} actions={actions} onDelete={() => ask(asked.card)} onClose={() => setAsked(null)} />
        ) : null}
        {question}
      </>
    ),
  }
}

function RepeatMenu({
  card,
  at,
  actions,
  onDelete,
  onClose,
}: {
  card: RepeatCard
  at: At
  actions: ReturnType<typeof useRepeatActions>
  onDelete: () => void
  onClose: () => void
}) {
  const { openActivity } = useTrip()
  const [addingTo, setAddingTo] = React.useState(false)
  const { repeat, run } = card
  const setDay = (patch: Parameters<typeof actions.setDays>[2]) => void (run && actions.setDays(repeat.id, [run], patch))
  return (
    <DropdownMenu open onOpenChange={(open) => (open ? undefined : onClose())} modal={false}>
      <DropdownMenuTrigger asChild>
        <PointAnchor x={at.x} y={at.y} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className={cn("overflow-hidden", addingTo ? "w-64" : "w-52")}
        onKeyDownCapture={typeToFind}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {addingTo ? (
          <DaysToAddTo
            onBack={() => setAddingTo(false)}
            onPick={(day) => {
              onClose()
              void actions.addTo(repeat, day, null)
            }}
          />
        ) : (
          <>
            <DropdownMenuLabel className="truncate">{card.title}</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => void openActivity(card.id)}>
              <PanelRightOpenIcon className="size-4" />
              Open
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {run ? (
              <>
                <DropdownMenuItem onSelect={() => setDay({ done: !card.done })}>
                  <CircleCheckIcon className="size-4" />
                  {card.done ? "Mark not done" : "Mark done"}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setDay(picksDays(repeat.rule) ? NOT_THAT_DAY : { skip: "hand" })}>
                  <CalendarOffIcon className="size-4" />
                  {picksDays(repeat.rule) ? "Remove from this day" : "Skip this day"}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void actions.toCard(repeat.id, run)}>
                  <SquareStackIcon className="size-4" />
                  Make this day its own card
                </DropdownMenuItem>
              </>
            ) : (
              <DropdownMenuItem
                onSelect={(event) => {
                  event.preventDefault()
                  setAddingTo(true)
                }}
              >
                <CalendarPlusIcon className="size-4" />
                Add to a day
                <ChevronRightIcon className="ml-auto size-4 text-muted-foreground" aria-hidden />
              </DropdownMenuItem>
            )}
            {/* On every day it runs (Travel features 9, part 62). */}
            {card.startTime ? (
              <DropdownMenuItem onSelect={() => void actions.save({ repeatId: repeat.id, fromDay: null, patch: { locked: !card.locked } })}>
                {card.locked ? <LockOpenIcon className="size-4" /> : <LockIcon className="size-4" />}
                {card.locked ? "Unlock time" : "Lock time"}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2Icon className="size-4" />
              Delete
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The trip's days, for a repeat of so many times a week, where nothing can be dragged. */
function DaysToAddTo({ onBack, onPick }: { onBack: () => void; onPick: (day: number) => void }) {
  const dayLabel = useDayLabel()
  const { trip } = useTrip().page
  return (
    <>
      <DropdownMenuItem
        onSelect={(event) => {
          event.preventDefault()
          onBack()
        }}
      >
        <ArrowLeftIcon className="size-4" />
        Add to a day
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DayFinder
        days={Array.from({ length: trip.days }, (_, index) => index + 1)}
        startDate={trip.startDate}
        onPick={(day) => onPick(day!)}
        viewportClassName="max-h-[min(20rem,calc(var(--radix-dropdown-menu-content-available-height)-7rem))]"
      >
        {(day) => <DropdownMenuItem onSelect={() => onPick(day!)}>{dayLabel(day!, trip.startDate, todaysDay(trip))}</DropdownMenuItem>}
      </DayFinder>
    </>
  )
}
