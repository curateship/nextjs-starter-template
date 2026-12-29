import * as React from "react"
import { CheckIcon, Loader2Icon, PlusIcon, XIcon } from "lucide-react"

import { useJoinFestival } from "@/components/events/events-dashboard/use-join-festival"
import { keepOpenForInnerBoxes } from "@/components/shared/notes/pick-rows"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  findFestivalEvents,
  getFestivalErrorMessage,
  leaveFestival,
  type FestivalEvent,
  type FestivalEventChoice,
} from "@/lib/api/events/festivals"
import { formatEventClock, formatEventShortDay, spansSeveralDays } from "@/lib/events/event-time"
import { FESTIVAL_EVENT_CHOICES, festivalLeavesOut } from "@/lib/events/festivals"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { focusRing } from "@/lib/layout/focus-ring"
import { SEARCH_SETTLE_MS } from "@/lib/nav/list-search"
import { cn } from "@/lib/utils"

/** "6:00 PM · Harbour Square · to Sun, Jul 5", with the parts an event has. */
function lineOf(event: FestivalEvent): string {
  return [
    formatEventClock(event.startTime),
    event.placeName,
    event.endDate && spansSeveralDays(event) ? `to ${formatEventShortDay(event.endDate)}` : "",
  ]
    .filter(Boolean)
    .join(" · ")
}

/** The events under each day they start on, in the order they came: soonest first. */
function byDay(events: FestivalEvent[]) {
  const days: { date: string; events: FestivalEvent[] }[] = []
  for (const event of events) {
    const last = days.at(-1)
    if (last?.date === event.startDate) last.events.push(event)
    else days.push({ date: event.startDate, events: [event] })
  }
  return days
}

/**
 * The open festival's Events card (task events/38, Part 2): its events under
 * each day, and "Add an event". There is nothing to drag, because the times
 * set the order. Each one saves as it is added or taken out, apart from the
 * festival's own words.
 */
export function FestivalEvents({
  festivalId,
  events,
  onChanged,
  onOpenEvent,
}: {
  festivalId: string
  events: FestivalEvent[]
  /** An event joined or left: the festival's events are read again. */
  onChanged: () => Promise<unknown>
  onOpenEvent: (event: FestivalEvent) => void
}) {
  const [run, busy] = useAsyncAction(getFestivalErrorMessage)
  return (
    <div className="grid gap-4">
      {events.length ? (
        byDay(events).map((day) => (
          <section key={day.date} className="grid gap-2">
            <h3 className="text-sm font-medium text-muted-foreground">{formatEventShortDay(day.date)}</h3>
            <ul className="grid gap-2">
              {day.events.map((event) => {
                const leftOut = festivalLeavesOut(event)
                return (
                  <li key={event.id} className="flex min-w-0 items-center gap-2 rounded-lg border bg-background p-2">
                    <div className="grid min-w-0 flex-1 gap-0.5 pl-1">
                      <button
                        type="button"
                        className={cn("w-fit max-w-full cursor-pointer truncate rounded-sm text-left text-sm font-medium hover:underline", focusRing)}
                        onClick={() => onOpenEvent(event)}
                      >
                        {event.title}
                      </button>
                      <p className="truncate text-xs text-muted-foreground">{lineOf(event)}</p>
                      {leftOut ? <p className="text-xs text-amber-700 dark:text-amber-300">{leftOut}</p> : null}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={busy}
                      aria-label={`Take ${event.title} out of the festival`}
                      onClick={() =>
                        void run(async () => {
                          await leaveFestival(event.id)
                          await onChanged()
                        })
                      }
                    >
                      <XIcon className="size-4" />
                    </Button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
          No events yet. Add the first one.
        </p>
      )}
      <div>
        <AddAnEvent festivalId={festivalId} inIt={events} onChanged={onChanged} />
      </div>
    </div>
  )
}

/**
 * "Add an event": the site's events by name, each date of a repeat on its own.
 * It stays open for the next one, ticks the ones already in, and a click on a
 * ticked one takes it out, as a guide's list of listings does.
 */
function AddAnEvent({
  festivalId,
  inIt,
  onChanged,
}: {
  festivalId: string
  inIt: FestivalEvent[]
  onChanged: () => Promise<unknown>
}) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const [found, setFound] = React.useState<FestivalEventChoice[] | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  /** Try again: the same words, looked for once more. */
  const [tries, setTries] = React.useState(0)
  const [run, leaving] = useAsyncAction(getFestivalErrorMessage)
  const { join, busy, window: question } = useJoinFestival({ onJoined: onChanged })
  // The list keeps what it found while events join, so a tick lands under the
  // pointer and the row does not jump away. The next search reads them fresh.
  const ids = new Set(inIt.map((event) => event.id))

  React.useEffect(() => {
    if (!open) return
    let cancelled = false
    const timer = setTimeout(
      () => {
        findFestivalEvents(festivalId, query).then(
          (events) => {
            if (cancelled) return
            setFound(events)
            setError(null)
          },
          (failure: unknown) => {
            if (!cancelled) setError(getFestivalErrorMessage(failure))
          }
        )
      },
      query ? SEARCH_SETTLE_MS : 0
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [open, query, festivalId, tries])

  const pick = (event: FestivalEventChoice) => {
    if (busy || leaving) return
    if (!ids.has(event.id)) return join(festivalId, [event.id])
    void run(async () => {
      await leaveFestival(event.id)
      await onChanged()
    })
  }

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" size="sm">
            <PlusIcon className="size-4" />
            Add an event
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          collisionPadding={16}
          aria-label="Add an event"
          className="w-[min(20rem,calc(100vw-2rem))] gap-2 p-3"
          // The window that asks about a move opens over this box and leaves it open.
          onInteractOutside={keepOpenForInnerBoxes}
        >
          <Input
            value={query}
            aria-label="Search events by name"
            placeholder="Search events by name"
            onChange={(event) => setQuery(event.target.value)}
          />
          {error ? (
            <ErrorRow
              message={error}
              className="py-3"
              onRetry={() => {
                setError(null)
                setFound(null)
                setTries((count) => count + 1)
              }}
            />
          ) : found === null ? (
            <div className="flex h-16 items-center justify-center">
              <Loader2Icon className="size-4 animate-spin text-muted-foreground" aria-label="Looking for events" />
            </div>
          ) : found.length === 0 ? (
            <p className="py-2 text-sm text-muted-foreground">
              {query.trim() ? "No events match." : inIt.length ? "Every event on this site is in the festival." : "This site has no events yet."}
            </p>
          ) : (
            <ScrollArea viewportClassName="max-h-72">
              <ul className="grid gap-1">
                {found.map((event) => {
                  const here = ids.has(event.id)
                  const other = event.festival && event.festival.id !== festivalId ? event.festival.title : null
                  return (
                    <li key={event.id}>
                      <button
                        type="button"
                        aria-pressed={here}
                        className={cn(
                          "flex w-full cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted",
                          focusRing
                        )}
                        onClick={() => pick(event)}
                      >
                        <CheckIcon className={cn("mt-0.5 size-4 shrink-0", !here && "invisible")} aria-hidden />
                        <span className="grid min-w-0 flex-1">
                          <span className="truncate">{event.title}</span>
                          <span className="truncate text-xs text-muted-foreground">
                            {formatEventShortDay(event.startDate)}, {lineOf(event)}
                          </span>
                          {here ? (
                            <span className="text-xs text-muted-foreground">In this festival</span>
                          ) : other ? (
                            <span className="truncate text-xs text-amber-700 dark:text-amber-300">In {other}</span>
                          ) : null}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              {found.length >= FESTIVAL_EVENT_CHOICES ? (
                <p className="px-2 py-1.5 text-xs text-muted-foreground">
                  This list stops at {FESTIVAL_EVENT_CHOICES}. Type more of the name to find another.
                </p>
              ) : null}
            </ScrollArea>
          )}
        </PopoverContent>
      </Popover>
      {question}
    </>
  )
}
