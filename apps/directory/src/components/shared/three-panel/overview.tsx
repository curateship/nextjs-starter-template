import type * as React from "react"

import { NumberCard } from "@/components/shared/three-panel/number-card"
import { WidgetCard } from "@/components/shared/widgets/widget-card"
import { WidgetGrid } from "@/components/shared/widgets/widget-grid"
import { WidgetMenu } from "@/components/shared/widgets/widget-menus"
import { ErrorRow } from "@/components/ui/error-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { WidgetLayout, WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"
import { waitedText } from "@/lib/format/waiting"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * A three-panel dashboard's Overview: its widgets in the shell's grid, straight
 * on the dashboard beside the left page. A dashboard hands over what it read and
 * how each widget draws it; the cards, their ⋮, the wait and a read that failed
 * are the same everywhere.
 *
 * `draw` is keyed by the widget ids the site's layout is saved with, so an id is
 * never renamed, only its title in the offer.
 */
export function DashboardOverview<Id extends string, Data>({
  offer,
  layout,
  onChange,
  read,
  draw,
}: {
  offer: WidgetOffer
  layout: WidgetLayout
  onChange: (layout: WidgetLayout) => void
  read: { data: Data | null; error: string | null; retry: () => void }
  draw: Record<Id, (data: Data) => React.ReactNode>
}) {
  const body = (id: Id) => {
    if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} className="p-3" />
    if (!read.data) return <OverviewNote>Reading…</OverviewNote>
    return draw[id](read.data)
  }
  return (
    <WidgetGrid
      offer={offer}
      layout={layout}
      onChange={onChange}
      drawWidget={(id) => {
        const widget = offer.choices.find((choice) => choice.id === id)
        if (!widget) return null
        const Icon = widget.icon
        return (
          <WidgetCard title={widget.label} tip={widget.tip} icon={<Icon />} menu={<WidgetMenu title={widget.label} />}>
            {body(id as Id)}
          </WidgetCard>
        )
      }}
    />
  )
}

/** A widget's one line when it has nothing to show. */
export function OverviewNote({ children }: { children: React.ReactNode }) {
  return <p className="p-3 text-sm text-muted-foreground">{children}</p>
}

/** A widget's list, scrolling inside its card. */
export function OverviewScroll({ children }: { children: React.ReactNode }) {
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid p-1.5">{children}</div>
    </ScrollArea>
  )
}

type OverviewRow = {
  key: string
  title: string
  line?: string | null
  /** On the right: a count, a date. */
  value?: string
  /** A change, green or red in place of the grey patch. */
  tone?: "up" | "down"
  onOpen: () => void
}

/** One row of a widget's list. It opens its record. */
export function OverviewRowButton({ title, line, value, tone, onOpen }: Omit<OverviewRow, "key">) {
  return (
    <button
      type="button"
      className={cn(
        "flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-muted",
        focusRing
      )}
      onClick={onOpen}
    >
      <span className="grid min-w-0 flex-1">
        <span className="truncate">{title}</span>
        {line ? <span className="truncate text-xs text-muted-foreground">{line}</span> : null}
      </span>
      {value ? (
        <span
          className={cn(
            "shrink-0 tabular-nums",
            tone === "up" && "font-medium text-green-700 dark:text-green-400",
            tone === "down" && "font-medium text-red-700 dark:text-red-400",
            !tone && "rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground"
          )}
        >
          {value}
        </span>
      ) : null}
    </button>
  )
}

/** A widget's list of records, with "See all" under it. */
export function OverviewList({
  rows,
  empty,
  note,
  onSeeAll,
}: {
  rows: OverviewRow[]
  /** What it says with no rows. */
  empty: string
  /** A line above the rows. */
  note?: string
  onSeeAll: () => void
}) {
  if (!rows.length) return <OverviewNote>{empty}</OverviewNote>
  return (
    <>
      <OverviewScroll>
        {note ? <p className="px-1.5 pt-1 pb-1.5 text-sm text-muted-foreground">{note}</p> : null}
        {rows.map(({ key, ...row }) => (
          <OverviewRowButton key={key} {...row} />
        ))}
      </OverviewScroll>
      <OverviewSeeAll onOpen={onSeeAll} />
    </>
  )
}

/** The last row of a widget's list. It opens the whole list, and stays in sight while the rows scroll. */
export function OverviewSeeAll({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="shrink-0 border-t p-1.5">
      <OverviewRowButton title="See all" onOpen={onOpen} />
    </div>
  )
}

/** The Needs you card: how many requests wait, and how long the oldest has. */
export function NeedsYouCard({ waiting, oldest, onOpen }: { waiting: number; oldest: Date | null; onOpen: () => void }) {
  const line = !waiting
    ? "Nothing is waiting for your answer"
    : oldest
      ? `Waiting for your answer. The oldest: ${waitedText(oldest).toLowerCase()}.`
      : "Waiting for your answer"
  return <NumberCard value={waiting} line={line} onOpen={onOpen} />
}

/** "Last 7 days, up 206 on the week before": the line under a number whose card says "this week". */
export function weekAgainstLast(thisWeek: number, weekBefore: number): string {
  const change = thisWeek - weekBefore
  if (change === 0) return "Last 7 days, the same as the week before"
  return `Last 7 days, ${change > 0 ? "up" : "down"} ${Math.abs(change).toLocaleString()} on the week before`
}
