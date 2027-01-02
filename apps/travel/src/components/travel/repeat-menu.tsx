import * as React from "react"
import { ArrowLeftIcon, CalendarPlusIcon, ChevronRightIcon, LockIcon, LockOpenIcon, MapPinIcon } from "lucide-react"

import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import type { RecordAction } from "@/components/shared/record-footer"
import { PointAnchor } from "@/components/travel/board-card"
import { DayFinder, typeToFind } from "@/components/travel/day-finder"
import { MenuFold } from "@/components/travel/menu-fold"
import { reachActions } from "@/components/travel/place-reach"
import { useRepeatActions, useRepeatCardActions } from "@/components/travel/repeat-actions"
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
  const [asked, setAsked] = React.useState<{ card: RepeatCard; at: At } | null>(null)
  return {
    actions,
    openMenu: readOnly ? undefined : (card: RepeatCard, at: At) => setAsked({ card, at }),
    menu: asked ? <RepeatMenu key={`${asked.card.id} ${asked.at.x} ${asked.at.y}`} {...asked} actions={actions} onClose={() => setAsked(null)} /> : null,
  }
}

/** Its panel's footer first, then the quick changes, in the order an activity's menu has them (Travel trips 4, part 24). */
function RepeatMenu({ card, at, actions, onClose }: { card: RepeatCard; at: At; actions: ReturnType<typeof useRepeatActions>; onClose: () => void }) {
  const actionsOf = useRepeatCardActions()
  const [addingTo, setAddingTo] = React.useState(false)
  const [unfolded, setUnfolded] = React.useState(false)
  // What Delete asks first, which the menu gives way to.
  const [asking, setAsking] = React.useState<RecordAction | null>(null)
  const { repeat, run } = card
  const all = actionsOf(card)
  const reach = reachActions(card)

  if (asking?.view) return <ViewDropdown label={asking.label} width={asking.width} view={asking.view} onClose={onClose} />

  const row = (action: RecordAction) => (
    <DropdownMenuItem
      key={action.tick}
      variant={action.destructive ? "destructive" : "default"}
      onSelect={(event) => {
        if (action.href) return void window.open(action.href, "_blank", "noopener,noreferrer")
        if (action.act) return action.act()
        event.preventDefault()
        setAsking(action)
      }}
    >
      <action.icon className="size-4" />
      <span>{action.label}</span>
    </DropdownMenuItem>
  )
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
            {all.filter((action) => !action.destructive).map(row)}
            {run ? null : (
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
            {card.startTime || reach.length ? <DropdownMenuSeparator /> : null}
            {/* On every day it runs (Travel features 9, part 62). */}
            {card.startTime ? (
              <DropdownMenuItem onSelect={() => void actions.save({ repeatId: repeat.id, fromDay: null, patch: { locked: !card.locked } })}>
                {card.locked ? <LockOpenIcon className="size-4" /> : <LockIcon className="size-4" />}
                {card.locked ? "Unlock time" : "Lock time"}
              </DropdownMenuItem>
            ) : null}
            {reach.length ? (
              <MenuFold icon={MapPinIcon} label="Place" open={unfolded} onToggle={() => setUnfolded(!unfolded)}>
                {reach.map(row)}
              </MenuFold>
            ) : null}
            <DropdownMenuSeparator />
            {all.filter((action) => action.destructive).map(row)}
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
