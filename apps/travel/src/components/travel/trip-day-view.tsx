import * as React from "react"
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragMoveEvent,
} from "@dnd-kit/core"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { MustDoMark, OPEN_CARD_CLASS, RepeatMark } from "@/components/travel/activity-card"
import type { BoardActions } from "@/components/travel/board-actions"
import { CardMenu } from "@/components/travel/card-menu"
import { useMovedRepeat } from "@/components/travel/repeat-actions"
import { useRepeatMenu } from "@/components/travel/repeat-menu"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useDayLabel } from "@/components/travel/use-day-label"
import { useDropped } from "@/components/travel/use-dropped"
import { useLongPress } from "@/components/travel/use-long-press"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { Activity } from "@/lib/api/travel/trips"
import { formatTime, formatWhen, minutesOf, sortColumn, withRepeats } from "@/lib/travel/board"
import { todaysDay } from "@/lib/travel/dates"
import { drawnHours, hourBlocks, isBlock, movedBy, startAt, stretchedBy, timeOfMinutes, type CardTimes, type HourBlock } from "@/lib/travel/day-hours"
import { hoursOfTrip, type Span } from "@/lib/travel/day-times"
import { isRepeatCard, type DrawnCard, type RepeatCard } from "@/lib/travel/repeat-cards"
import { cn } from "@/lib/utils"

/** One hour's height, so a 30-minute card still fits its name. */
const HOUR_HEIGHT = 56
const pixels = (minutes: number) => (minutes / 60) * HOUR_HEIGHT
const minutesIn = (height: number) => (height / HOUR_HEIGHT) * 60
const HOURS_DROP = "hours"

/** What a drag takes hold of: a block, its bottom edge, or a card in the strip on top. */
type Grip = "move" | "stretch" | "strip"
/** The drag under way, and the times it would leave the card with; null over nothing. */
type Drag = { id: string; grip: Grip; times: CardTimes | null }

/**
 * The Day tab (Travel features 6, part 9): one day with its own hours down the
 * side, and as many more as a card outside them needs (Travel features 9, part 86). A card with a start time is a block as tall as its length, an hour
 * when it has none, and cards that overlap sit side by side. Dragging a block
 * changes its start and dragging its bottom edge its length, 15 minutes at a
 * time. Cards with no time, and stays, sit in a strip on top; one dragged down
 * takes the time it is let go at.
 *
 * Only a mouse drags, as on the Calendar tab, so on a phone a tap opens a card
 * and a finger scrolls, and times change from the card's ⋮. A right-click, or a
 * press and hold, opens the board card's menu (Travel polish 5, part 23). A
 * repeat is a block like the rest, and dragging it changes that day alone
 * (Travel features 9, part 11).
 */
export function TripDayView({
  activities: shown,
  repeats: shownRepeats = [],
  day,
  onDay,
  actions,
}: {
  /** The activities shown, after any filter. */
  activities: Activity[]
  repeats?: readonly RepeatCard[]
  day: number
  onDay: (day: number) => void
  actions: BoardActions
}) {
  const dayLabel = useDayLabel()
  const { page, repeats, typesById, openActivity, readOnly } = useTrip()
  const { trip } = page
  const [menu, setMenu] = React.useState<{ id: string; at: { x: number; y: number } } | null>(null)
  const today = todaysDay(trip)
  // A block stays where it was let go while its save runs, as a card does on the board.
  const { activities: all, hold } = useDropped(page)
  const onDayNow = React.useMemo(() => sortColumn(all.filter((activity) => activity.day === day)), [all, day])
  const { actions: repeatActions, openMenu: openRepeatMenu, menu: repeatMenu } = useRepeatMenu()
  const { asMoved, move: moveRepeat } = useMovedRepeat(repeatActions)
  const own = React.useMemo(() => {
    const ids = new Set(shown.map((activity) => activity.id))
    return onDayNow.filter((activity) => ids.has(activity.id))
  }, [onDayNow, shown])
  const hidden = onDayNow.length - own.length
  const cards = withRepeats(own, shownRepeats.filter((card) => card.day === day).map(asMoved))
  const strip = cards.filter((card) => !isBlock(card))
  // From every card on the day, so a filter or a drag never moves the hours under it.
  const drawn = drawnHours([...onDayNow, ...repeats.on(day).map(asMoved)], hoursOfTrip(trip).on(day))
  const menuCard = menu ? own.find((card) => card.id === menu.id) : undefined
  const onMenu = (card: Activity | RepeatCard) => {
    if (isRepeatCard(card)) return openRepeatMenu && ((at: { x: number; y: number }) => openRepeatMenu(card, at))
    return readOnly ? undefined : (at: { x: number; y: number }) => setMenu({ id: card.id, at })
  }

  const [drag, setDrag] = React.useState<Drag | null>(null)
  // A drag starts after 8px, so a click still opens the card.
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 8 } }))
  const dndId = React.useId()
  const hours = React.useRef<HTMLDivElement>(null)

  function timesOf({ active, delta }: DragMoveEvent | DragEndEvent): Drag | null {
    const [grip, id] = String(active.id).split("|") as [Grip, string]
    const card = cards.find((each) => each.id === id)
    if (!card) return null
    if (grip === "strip") {
      // Only over the hours in view: the rest of them are scrolled out of sight behind the strip and below the panel.
      const at = active.rect.current.translated
      const seen = hours.current?.closest("[data-radix-scroll-area-viewport]")?.getBoundingClientRect()
      if (!at || !seen || at.bottom < seen.top || at.top > seen.bottom || at.right < seen.left || at.left > seen.right) {
        return { id, grip, times: null }
      }
      return { id, grip, times: startAt(drawn.start + minutesIn(at.top - hours.current!.getBoundingClientRect().top), drawn) }
    }
    if (!isBlock(card)) return null
    return { id, grip, times: (grip === "move" ? movedBy : stretchedBy)(card, minutesIn(delta.y), drawn) }
  }

  function onDragMove(event: DragMoveEvent) {
    const next = timesOf(event)
    // Redrawn once a step, not once a pixel.
    setDrag((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next))
  }

  function onDragEnd(event: DragEndEvent) {
    const dropped = timesOf(event)
    setDrag(null)
    const card = cards.find((each) => each.id === dropped?.id)
    if (!card || !dropped?.times) return
    const { startTime, durationMinutes = card.durationMinutes } = dropped.times
    if (startTime === card.startTime && durationMinutes === card.durationMinutes) return
    if (isRepeatCard(card)) {
      moveRepeat(card, { startTime, durationMinutes })
      return
    }
    // A time takes the place of a part of the day, as it does when it is saved.
    hold({ cards: new Map([[card.id, { startTime, durationMinutes, dayPart: null }]]) }, () => actions.setField(card, dropped.times!))
  }

  const dragged = drag?.times && drag.grip !== "strip" ? drag : null
  const blocks = cards.filter(isBlock)
  const places = hourBlocks(
    blocks.map((card) => (card.id === dragged?.id ? { ...card, ...dragged.times } : card)),
    drawn
  )
  const held = drag?.grip === "strip" ? strip.find((card) => card.id === drag.id) : undefined
  const firstStart = blocks[0]?.startTime

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" variant="outline" size="icon" aria-label="Day before" disabled={day <= 1} onClick={() => onDay(day - 1)}>
              <ChevronLeftIcon className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Day before</TooltipContent>
        </Tooltip>
        <Select value={String(day)} onValueChange={(value) => onDay(Number(value))}>
          <SelectTrigger className="w-fit min-w-0" aria-label="Day">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Array.from({ length: trip.days }, (_, index) => (
              <SelectItem key={index} value={String(index + 1)}>
                {dayLabel(index + 1, trip.startDate, today)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" variant="outline" size="icon" aria-label="Day after" disabled={day >= trip.days} onClick={() => onDay(day + 1)}>
              <ChevronRightIcon className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Day after</TooltipContent>
        </Tooltip>
        {hidden || cards.length === 0 ? (
          <span className="min-w-0 truncate text-xs text-muted-foreground">{hidden ? `${hidden} hidden by the filter` : "Nothing planned"}</span>
        ) : null}
      </div>
      <DndContext
        id={dndId}
        sensors={sensors}
        collisionDetection={pointerWithin}
        // A block redrawn under the mouse is meant to move; without this the hours scroll to follow it. They scroll
        // by themselves only near the top and bottom, or a short drag up from the first card would run away.
        autoScroll={{ layoutShiftCompensation: false, threshold: { x: 0, y: 0.1 } }}
        onDragMove={onDragMove}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDrag(null)}
      >
        {strip.length ? (
          <ScrollArea className="shrink-0 border-b" viewportClassName="max-h-32">
            <ul aria-label="No time yet, and stays" className="flex flex-wrap gap-1 px-3 py-2">
              {/* Says what the row is and what a drag does (Travel polish 4, part 24). Only a mouse drags here. */}
              {strip.some((card) => !card.startTime) ? (
                <li className="flex items-center pr-1 text-xs text-muted-foreground">
                  No time yet.
                  {readOnly ? null : <span className="[@media(hover:none)]:hidden">&nbsp;Drag one onto the hours.</span>}
                </li>
              ) : null}
              {strip.map((card) => (
                <StripCard key={card.id} activity={card} locked={readOnly} onMenu={onMenu(card)} />
              ))}
            </ul>
          </ScrollArea>
        ) : null}
        <Hours key={`${trip.id}|${day}`} drawn={drawn} opensAt={firstStart ? minutesOf(firstStart) : drawn.start}>
          <div ref={hours} className="absolute inset-y-0 right-3 left-16">
            {blocks.map((card) => (
              <HourCard
                key={card.id}
                activity={card}
                from={drawn.start}
                times={card.id === dragged?.id ? dragged.times! : null}
                place={places.get(card.id)!}
                locked={readOnly}
                onMenu={onMenu(card)}
              />
            ))}
            {held && drag?.times ? (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-foreground"
                style={{ top: pixels(minutesOf(drag.times.startTime) - drawn.start) }}
              />
            ) : null}
          </div>
        </Hours>
        <DragOverlay dropAnimation={null}>
          {held ? (
            <div aria-hidden className="flex w-fit max-w-64 cursor-grabbing items-center gap-1.5 rounded-md border bg-card px-2 py-1 text-xs shadow-lg">
              <ActivityTypeIcon type={typeOf(held, typesById)} className="size-3" />
              <span className="truncate">{held.title}</span>
              {drag?.times ? <span className="shrink-0 text-muted-foreground tabular-nums">{formatTime(drag.times.startTime)}</span> : null}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
      {repeatMenu}
      {menu && menuCard ? (
        <CardMenu
          key={menu.id + menu.at.x + menu.at.y}
          at={menu.at}
          activity={menuCard}
          days={trip.days}
          startDate={trip.startDate}
          actions={actions}
          onOpen={() => openActivity(menuCard.id)}
          onClose={() => setMenu(null)}
        />
      ) : null}
    </div>
  )
}

/** The day's hours, scrolled to half an hour before `opensAt`. Made anew for each day, so each opens at its own first card. */
function Hours({ drawn, opensAt, children }: { drawn: Span; opensAt: number; children: React.ReactNode }) {
  // Inside what scrolls, not around it: a drag is measured by what scrolls round the drop area under it, and one
  // outside would leave out how far the hours are scrolled.
  const { setNodeRef } = useDroppable({ id: HOURS_DROP })
  const area = React.useRef<HTMLDivElement>(null)
  const [first] = React.useState(opensAt - drawn.start)
  React.useEffect(() => {
    const viewport = area.current?.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]")
    if (viewport) viewport.scrollTop = pixels(Math.max(0, first - 30))
  }, [first])
  return (
    <div ref={area} className="flex min-h-0 flex-1 flex-col">
      <ScrollArea className="min-h-0 flex-1" viewportClassName="h-full">
        {/* 8px above the first hour, so its label isn't cut off. */}
        <div ref={setNodeRef} className="relative mt-2" style={{ height: pixels(drawn.end - drawn.start) }}>
          {Array.from({ length: (drawn.end - drawn.start) / 60 }, (_, index) => drawn.start / 60 + index).map((hour) => (
            <div key={hour} className="absolute inset-x-0 flex items-start" style={{ top: pixels(hour * 60 - drawn.start) }}>
              <span className="w-16 shrink-0 -translate-y-1/2 pr-1.5 text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                {formatTime(timeOfMinutes(hour * 60))}
              </span>
              <span className="mr-3 flex-1 border-t" aria-hidden />
            </div>
          ))}
          {children}
        </div>
      </ScrollArea>
    </div>
  )
}

/** Opens the card's menu at a point; left off with no signal, when nothing in it could be saved. */
type OnMenu = (at: { x: number; y: number }) => void

/** Holding a card on a phone opens its menu rather than selecting its words. */
const HOLDABLE = "[@media(hover:none)]:select-none [@media(hover:none)]:[-webkit-touch-callout:none]"

/** One timed card among the hours. It opens on a click; a mouse drags it, or its bottom edge. */
function HourCard({
  activity,
  from,
  times,
  place,
  locked,
  onMenu,
}: {
  activity: DrawnCard
  /** The first hour drawn. */
  from: number
  /** The times a drag would leave it with, shown while it is held. */
  times: CardTimes | null
  place: HourBlock
  locked: boolean
  onMenu?: OnMenu
}) {
  const { typesById, openActivity, openActivityId } = useTrip()
  const { setNodeRef, listeners, attributes } = useDraggable({ id: `move|${activity.id}`, disabled: locked || activity.locked })
  const { setNodeRef: setEdgeRef, listeners: edgeListeners } = useDraggable({ id: `stretch|${activity.id}`, disabled: locked })
  const longPress = useLongPress(onMenu)
  const open = activity.id === openActivityId
  const height = pixels(place.end - place.start)
  return (
    <div
      data-activity-id={activity.id}
      // The open one lifts by the 1px between two blocks that touch, so it never covers the one above.
      className={cn("absolute pr-1 pb-px", HOLDABLE, open && "z-[1] -translate-y-px", times && "z-10")}
      onContextMenu={(event) => {
        event.preventDefault()
        onMenu?.({ x: event.clientX, y: event.clientY })
      }}
      style={{
        top: pixels(place.start - from),
        height,
        left: `${(place.lane / place.lanes) * 100}%`,
        width: `${100 / place.lanes}%`,
      }}
    >
      <button
        ref={setNodeRef}
        type="button"
        onClick={() => openActivity(activity.id)}
        {...listeners}
        {...attributes}
        {...longPress}
        aria-roledescription={locked ? undefined : "draggable activity"}
        aria-disabled={undefined}
        aria-current={open || undefined}
        className={cn(
          "flex size-full min-w-0 flex-col overflow-hidden rounded-md border bg-card px-2 text-left text-xs shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          height >= 40 ? "py-1" : "justify-center",
          open ? OPEN_CARD_CLASS : "hover:bg-accent",
          times && "cursor-grabbing shadow-lg"
        )}
      >
        <span className={cn("flex w-full min-w-0 items-center gap-1.5", activity.done && "text-muted-foreground line-through")}>
          <ActivityTypeIcon type={typeOf(activity, typesById)} className="size-3" />
          <span className="truncate font-medium">{activity.title}</span>
          {activity.mustDo ? <MustDoMark className="size-3" /> : null}
          <RepeatMark card={activity} className="size-3" />
        </span>
        {height >= 40 || times ? (
          <span className="w-full truncate text-muted-foreground tabular-nums">{formatWhen({ ...activity, ...times })}</span>
        ) : null}
      </button>
      {locked ? null : (
        <div
          ref={setEdgeRef}
          {...edgeListeners}
          data-stretch
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize [@media(hover:none)]:hidden"
        />
      )}
    </div>
  )
}

/** One card in the strip: its part of the day, or a stay's nights, beside its name. */
function StripCard({ activity, locked, onMenu }: { activity: DrawnCard; locked: boolean; onMenu?: OnMenu }) {
  const { typesById, openActivity, openActivityId } = useTrip()
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `strip|${activity.id}`, disabled: locked })
  const longPress = useLongPress(onMenu)
  const when = formatWhen(activity)
  const nights = activity.nights ? `${activity.nights} ${activity.nights === 1 ? "night" : "nights"}` : null
  const line = [when, nights].filter(Boolean).join(" · ")
  return (
    <li
      className={cn("max-w-full min-w-0", HOLDABLE)}
      onContextMenu={(event) => {
        event.preventDefault()
        onMenu?.({ x: event.clientX, y: event.clientY })
      }}
    >
      <button
        ref={setNodeRef}
        type="button"
        onClick={() => openActivity(activity.id)}
        {...listeners}
        {...attributes}
        {...longPress}
        aria-roledescription={locked ? undefined : "draggable activity"}
        aria-disabled={undefined}
        aria-current={activity.id === openActivityId || undefined}
        className={cn(
          "flex max-w-full min-w-0 items-center gap-1.5 rounded-md border bg-card px-2 py-1 text-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          activity.id === openActivityId ? cn("-translate-y-0.5", OPEN_CARD_CLASS) : "hover:bg-accent",
          isDragging && "opacity-40"
        )}
      >
        <ActivityTypeIcon type={typeOf(activity, typesById)} className="size-3" />
        <span className={cn("truncate", activity.done && "text-muted-foreground line-through")}>{activity.title}</span>
        {activity.mustDo ? <MustDoMark className="size-3" /> : null}
        <RepeatMark card={activity} className="size-3" />
        {line ? <span className="shrink-0 text-muted-foreground tabular-nums">{line}</span> : null}
      </button>
    </li>
  )
}
