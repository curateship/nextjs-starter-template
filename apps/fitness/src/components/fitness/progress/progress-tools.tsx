import { CalendarRangeIcon } from "lucide-react"

import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { useBrowserLayout } from "@/components/fitness/use-browser-layout"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { ChoiceDropdown } from "@/components/shared/property-rows"
import { SearchToggle } from "@/components/shared/search-toggle"
import { addDays, type Day } from "@/lib/fitness/dates"
import { HISTORY_FILTER_MAX } from "@/lib/fitness/history-filters"

/** How far back Progress's charts go (Tyler, 1 Jan 2027, pick 37). */
const SPANS = [
  { value: "3", label: "3 months", days: 91 },
  { value: "6", label: "6 months", days: 182 },
  { value: "all", label: "All", days: null },
]
const START = { span: "all" }

/** The choice, kept in this browser, and the first day it shows. Null means from the start. */
export function useProgressSpan(today: Day) {
  const { layout, change } = useBrowserLayout("fitness-progress", START)
  const span = SPANS.find((entry) => entry.value === layout.span) ?? SPANS[2]
  return { span, since: span.days === null ? null : addDays(today, -span.days), pick: (value: string) => change({ span: value }) }
}

/** Progress's tools in the middle header: search its records by exercise, and how far back its charts go. */
export function ProgressTools({ page, search, go }: ProgramViewProps) {
  const { span, pick } = useProgressSpan(page.today)
  return (
    <>
      <SearchToggle
        name="record-search"
        label="Search records"
        placeholder="Search by exercise"
        value={search.find ?? ""}
        onChange={(value) => go({ find: value.trim() ? value.slice(0, HISTORY_FILTER_MAX) : undefined }, { replace: true })}
      />
      <ChoiceDropdown options={SPANS} selected={span.value} onPick={pick}>
        {() => (
          <DashboardToolbarButton type="button" variant="ghost" aria-label={`How far back: ${span.label}`}>
            <CalendarRangeIcon className="size-4" />
            <span className="@max-4xl:sr-only">{span.label}</span>
          </DashboardToolbarButton>
        )}
      </ChoiceDropdown>
    </>
  )
}
