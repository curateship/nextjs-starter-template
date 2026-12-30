import type * as React from "react"
import { Link } from "@tanstack/react-router"

import { monthText, type TrackerMonthLine } from "@/lib/city-tracker/tracker-numbers"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

const LINK = cn("rounded-sm font-medium underline underline-offset-4", focusRing)

/**
 * "In December: 12 opened, 5 closed. 31 being built now." (task
 * city-tracker/01, Parts 34 and 53). Each number opens its list, and one that
 * is zero is left out. `today` decides whether the month needs its year.
 */
export function TrackerNumbers({ line, today, className }: { line: TrackerMonthLine; today: string; className?: string }) {
  const { month, opened, closed, beingBuilt } = line
  const name = monthText(month)
  const ofMonth = [opened ? `${opened} opened` : "", closed ? `${closed} closed` : ""].filter(Boolean)
  return (
    <p className={className}>
      {ofMonth.length ? (
        <>
          In {month.slice(0, 4) === today.slice(0, 4) ? name.slice(0, -5) : name}:{" "}
          {ofMonth.map((words, index): React.ReactNode => (
            <span key={words}>
              {index ? ", " : null}
              <Link to="/city-tracker/month/$month" params={{ month }} className={LINK}>
                {words}
              </Link>
            </span>
          ))}
          .{" "}
        </>
      ) : null}
      {beingBuilt ? (
        <>
          <Link to="/city-tracker" search={{ built: true }} className={LINK}>
            {beingBuilt} being built now
          </Link>
          .
        </>
      ) : null}
    </p>
  )
}
