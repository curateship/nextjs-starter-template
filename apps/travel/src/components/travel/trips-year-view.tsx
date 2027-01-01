import * as React from "react"
import { ChevronLeftIcon, ChevronRightIcon, PlaneTakeoffIcon } from "lucide-react"

import { CoverImage } from "@/components/travel/cover-image"
import { holdMark } from "@/components/travel/hold-rows"
import { useToday } from "@/components/travel/use-today"
import { Button } from "@/components/ui/button"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { TripListRow } from "@/lib/api/travel/trips"
import { formatTripDates } from "@/lib/travel/dates"
import { scrollBoxTo } from "@/lib/travel/landing"
import { shareOfYear, startingYear, yearBars } from "@/lib/travel/trip-year"

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** One row of bars: a bar is 28px tall with 8px between rows. */
const ROW_PX = 36

/**
 * The Trips dashboard's Year widget, the Trips table's Year tab until
 * 12 Nov 2026 (Travel features 4, part 9; Tyler, 6 Nov 2026: "Cover, name,
 * dates"): the months across the top and each dated trip as a
 * bar across its days, with its small cover, name and dates. Clicking a bar
 * opens the trip, and the arrows step a year at a time. It opens on the year
 * of the next trip, and pressing the year between the arrows goes back there. Trips with no dates can't be placed, so a line says how
 * many there are. A thin line marks today in this year. A trip late in the year has its words start before its bar,
 * so its name shows. On a narrow screen the months scroll sideways, opening with this month in view in this year, and
 * at January in any other (Travel polish 7, part 13).
 */
export function TripsYearView({ trips, onOpen }: { trips: readonly TripListRow[]; onOpen: (trip: TripListRow) => void }) {
  const [openedOn] = React.useState(() => startingYear(trips))
  const [year, setYear] = React.useState(openedOn)
  const { bars, rows } = yearBars(trips, year)
  const today = useToday()
  const todayAt = today ? shareOfYear(today, year) : null
  const undated = trips.filter((trip) => !trip.startDate).length
  const months = React.useRef<HTMLDivElement>(null)
  const opensOn = today && Number(today.slice(0, 4)) === year ? Number(today.slice(5, 7)) : 1
  React.useEffect(() => {
    const heading = months.current?.children[opensOn - 1] as HTMLElement | undefined
    scrollBoxTo(heading?.closest<HTMLElement>("[data-radix-scroll-area-viewport]") ?? null, heading ?? null, { onlyIfCut: true })
  }, [opensOn, year])

  return (
    // The column is held to the widget's width, so the months scroll in their own box. Left to itself it grew to all
    // twelve, and those past the edge couldn't be reached.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="flex items-center gap-1">
          <YearButton label="Previous year" onClick={() => setYear(year - 1)}>
            <ChevronLeftIcon className="size-4" />
          </YearButton>
          {/* The way back after stepping away (Travel polish 3, part 25). */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                className="min-w-12 px-1.5 tabular-nums"
                aria-label={year === openedOn ? undefined : `${year}, back to ${openedOn}`}
                onClick={() => setYear(openedOn)}
              >
                {year}
              </Button>
            </TooltipTrigger>
            {year === openedOn ? null : <TooltipContent>Back to {openedOn}</TooltipContent>}
          </Tooltip>
          <YearButton label="Next year" onClick={() => setYear(year + 1)}>
            <ChevronRightIcon className="size-4" />
          </YearButton>
        </div>
        <p className="text-sm text-muted-foreground">
          {bars.length === 0 ? `No dated trips in ${year}.` : bars.length === 1 ? `1 trip in ${year}.` : `${bars.length} trips in ${year}.`}
          {undated ? ` ${undated === 1 ? "1 trip has" : `${undated} trips have`} no dates, so ${undated === 1 ? "it isn't" : "they aren't"} shown.` : ""}
        </p>
      </div>
      <ScrollArea className="w-full">
        <div className="min-w-[720px] pb-2">
          <div ref={months} className="grid grid-cols-12 border-b text-xs text-muted-foreground">
            {MONTHS.map((month) => (
              <span key={month} className="border-l px-1.5 py-1 first:border-l-0">
                {month}
              </span>
            ))}
          </div>
          <div className="relative" style={{ height: Math.max(rows, 1) * ROW_PX + 8 }}>
            {/* The month lines run down behind the bars. */}
            <div aria-hidden className="absolute inset-0 grid grid-cols-12">
              {MONTHS.map((month) => (
                <span key={month} className="border-l first:border-l-0" />
              ))}
            </div>
            {/* Today, behind the bars too (Travel polish 6, part 20). */}
            {todayAt === null ? null : (
              <div aria-hidden data-today="" className="absolute inset-y-0 w-px bg-primary" style={{ left: `${todayAt * 100}%` }} />
            )}
            <ul aria-label={`Trips in ${year}`}>
              {bars.map(({ trip, left, width, room, row }) => (
                <li
                  key={trip.id}
                  // As wide as the year, and trips share a row, so only the button takes the pointer.
                  className="group/bar pointer-events-none absolute inset-x-0 flex h-7 items-center"
                  style={{ top: row * ROW_PX + 8 }}
                >
                  {/* The bar is the trip's own days; its words carry on past a short one. */}
                  <span
                    aria-hidden
                    className="absolute inset-y-0 rounded-md bg-primary/15 group-hover/bar:bg-primary/25"
                    style={{ left: `${left * 100}%`, width: `max(${width * 100}%, 6px)` }}
                  />
                  {/* Holds the words to the bar's start, and gives way when they'd run past the year's end. */}
                  <span aria-hidden className="min-w-0" style={{ flex: `0 1 ${left * 100}%` }} />
                  <button
                    type="button"
                    data-trip-id={trip.id}
                    {...holdMark(trip.id)}
                    onClick={() => onOpen(trip)}
                    // Never narrower than the bar, so the whole of a long one opens the trip.
                    style={{ minWidth: `${width * 100}%`, maxWidth: `${room * 100}%` }}
                    className="pointer-events-auto relative flex h-7 shrink-0 items-center gap-1.5 rounded-md pr-2 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <CoverImage
                      url={trip.coverUrl}
                      small
                      className="ml-1 size-5 shrink-0 rounded object-cover"
                      fallback={
                        <span className="ml-1 flex size-5 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground">
                          <PlaneTakeoffIcon className="size-3" aria-hidden />
                        </span>
                      }
                    />
                    <span className="truncate text-xs font-medium">{trip.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{formatTripDates(trip.startDate, trip.days)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </div>
  )
}

function YearButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={label} onClick={onClick}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
