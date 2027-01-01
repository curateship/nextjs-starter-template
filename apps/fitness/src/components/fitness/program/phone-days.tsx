import type * as React from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { IconButton } from "@/components/fitness/icon-button"
import { useSwipe } from "@/components/fitness/use-swipe"
import { WEEK_MONDAY_FIRST, WEEKDAY_NAMES, weekOrder } from "@/lib/fitness/dates"

/** A name between two arrows, across the top of one day at a time on a phone. */
export function StepHeader({ name, back, on, onStep }: { name: string; back: boolean; on: boolean; onStep: (by: -1 | 1) => void }) {
  return (
    <div className="flex shrink-0 items-center gap-1.5 border-b px-3 py-2 sm:hidden">
      <IconButton label="Previous day" variant="outline" size="icon-sm" disabled={!back} onClick={() => onStep(-1)}>
        <ChevronLeftIcon />
      </IconButton>
      <span className="min-w-0 flex-1 truncate text-center text-sm font-medium" aria-live="polite">
        {name}
      </span>
      <IconButton label="Next day" variant="outline" size="icon-sm" disabled={!on} onClick={() => onStep(1)}>
        <ChevronRightIcon />
      </IconButton>
    </div>
  )
}

/**
 * Day on a phone: arrows beside the weekday and a swipe go to the day before
 * and after (Tyler, 1 Jan 2027, pick 25). `held`: a row is being dragged, so
 * the finger's way across is no swipe.
 */
export function PhoneDays({ search, go, held, children }: Pick<ProgramViewProps, "search" | "go"> & { held: boolean; children: React.ReactNode }) {
  const at = weekOrder(search.day)
  const step = (by: -1 | 1) => {
    const day = WEEK_MONDAY_FIRST[at + by]
    if (day !== undefined) go({ day, open: undefined }, { replace: true })
  }
  const swipe = useSwipe(step, held)
  return (
    <div className="flex min-h-0 flex-1 flex-col" {...swipe}>
      <StepHeader name={WEEKDAY_NAMES[search.day]} back={at > 0} on={at < 6} onStep={step} />
      {children}
    </div>
  )
}
