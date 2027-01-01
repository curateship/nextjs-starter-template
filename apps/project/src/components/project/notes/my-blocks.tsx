import * as React from "react"
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react"
import { CalendarRangeIcon, ClipboardCheckIcon, ClockIcon, LogInIcon, LogOutIcon, PlaneIcon, SunriseIcon } from "lucide-react"

import { StatusLine } from "@/components/project/checkin"
import { DailyCard, type DailyNow } from "@/components/project/daily-card"
import type { InboxPage } from "@/components/project/inbox-card"
import { MyWeek } from "@/components/project/my-week-card"
import { editingOf } from "@/components/project/notes/block-editing"
import { ADVANCED_BLOCK_FRAME, BlockLine, type BlockEditing } from "@/components/project/notes/note-block-drawings"
import { FLAT_SECTIONS, ProjectBlockCard, TILE_BODY } from "@/components/project/notes/project-block-card"
import { TintChip } from "@/components/project/task-bits"
import { TimeOffSection } from "@/components/project/time-off-card"
import { BlockHeadingActions } from "@/components/shared/notes/block-card"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { Button } from "@/components/ui/button"
import type { MyDashboard } from "@/lib/api/project/checkins"
import type { DailyCard as DailyCardData } from "@/lib/api/project/daily-card"
import { clockIn, clockLabel } from "@/lib/project/days"
import { cn } from "@/lib/utils"

/**
 * The blocks an employee's own page on My dashboard has (Shell look, part 41):
 * the cards that were fixed in that panel until 1 Jan 2027, in the shell's
 * block card. They draw from what the dashboard already loaded, handed down by
 * `MyBlocksProvider`, so they follow its live reloads. Daily card and Inbox are
 * the site admin's two blocks (`dashboard-blocks.tsx`), drawn from here on an
 * employee's page. The check-in can never be deleted.
 */

export type MyBlocks = {
  dashboard: MyDashboard
  daily: DailyCardData
  now: DailyNow
  inbox: InboxPage
  onCheckIn: () => void
  onCheckOut: () => void
}

const MyBlocksContext = React.createContext<MyBlocks | null>(null)

export function MyBlocksProvider({ value, children }: { value: MyBlocks; children: React.ReactNode }) {
  return <MyBlocksContext.Provider value={value}>{children}</MyBlocksContext.Provider>
}

export function useMyBlocks() {
  return React.useContext(MyBlocksContext)
}

function Frame({ selected, children }: { selected: boolean; children: React.ReactNode }) {
  return (
    <NodeViewWrapper data-selected={selected || undefined} data-note-block="" data-note-atom="" className={ADVANCED_BLOCK_FRAME}>
      {children}
    </NodeViewWrapper>
  )
}

/** What one of these shows on any page but an employee's, which can't happen today. */
function NotHere({ editing, label }: { editing: BlockEditing; label: string }) {
  return (
    <BlockLine editing={editing} label={label}>
      This block shows on your My dashboard.
    </BlockLine>
  )
}

/** The Daily card under its greeting, which is the heading as it was before it was a block. */
export function MyDailyCard({ mine, editing }: { mine: MyBlocks; editing: BlockEditing }) {
  const { checkin } = mine.dashboard
  return (
    <DailyCard
      daily={mine.daily}
      now={mine.now}
      checkin={{ checkedIn: Boolean(checkin.checkin), checkedOut: Boolean(checkin.checkout?.at) }}
      onCheckIn={mine.onCheckIn}
      onCheckOut={mine.onCheckOut}
      frame={(body, greeting) => (
        <ProjectBlockCard editing={editing} kind="my-daily-card" title={greeting} icon={<SunriseIcon className="size-4" />}>
          <div className={cn("p-3 pt-2.5", FLAT_SECTIONS)}>{body}</div>
        </ProjectBlockCard>
      )}
    />
  )
}

// --- Today's check-in ---------------------------------------------------------

export function MyCheckinBlockView(props: NodeViewProps) {
  return (
    <Frame selected={props.selected}>
      <MyCheckinDrawing editing={editingOf(props)} />
    </Frame>
  )
}

/** How today stands, in one chip: On time, Late, Away, a holiday or a day off. */
function checkinBadge({ checkin, today }: MyDashboard["checkin"]) {
  if (checkin) return checkin.late ? { text: "Late", tone: "amber" as const } : { text: "On time", tone: "green" as const }
  if (today.away) return { text: "Away", tone: "slate" as const }
  if (today.holiday) return { text: "Holiday", tone: "slate" as const }
  if (!today.workDay) return { text: "Day off", tone: "slate" as const }
  return today.pastDue ? { text: "Late", tone: "amber" as const } : null
}

export function MyCheckinDrawing({ editing }: { editing: BlockEditing }) {
  const mine = useMyBlocks()
  if (!mine) return <NotHere editing={editing} label="Remove check-in" />
  const { checkin: page, record } = mine.dashboard
  const { clock, today, checkin } = page
  const badge = checkinBadge(page)
  return (
    <ProjectBlockCard
      fixed
      editing={editing}
      kind="project-my-checkin"
      title="Today's check-in"
      icon={<ClipboardCheckIcon className="size-4" />}
    >
      {badge ? (
        <BlockHeadingActions>
          <TintChip color={badge.tone}>{badge.text}</TintChip>
        </BlockHeadingActions>
      ) : null}
      <div className={TILE_BODY}>
        <PropertyRows>
          <PropertyFact
            icon={<LogInIcon />}
            label="Checked in"
            value={`${checkin ? clockIn(checkin.checkedInAt, clock.zone) : "Not yet"} · due ${clockLabel(clock.time)}`}
          />
          {checkin ? (
            <PropertyFact
              icon={<LogOutIcon />}
              label="Checked out"
              value={page.checkout?.at ? clockIn(page.checkout.at, clock.zone) : "Not yet"}
            />
          ) : null}
          {record.of ? (
            // Only I and the site admin see this; teammates never do.
            <PropertyFact
              icon={<ClockIcon />}
              label="On time"
              value={`${record.onTime} of the last ${record.of} work ${record.of === 1 ? "day" : "days"}`}
            />
          ) : null}
        </PropertyRows>
        {!checkin && (today.away || today.holiday || !today.workDay || today.pastDue) ? (
          <p className="text-sm text-muted-foreground">
            <StatusLine page={page} />
          </p>
        ) : null}
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
          {/* `data-checkin-button` is where the check-in's dropdown hangs when the bell's link opens it. */}
          <Button
            type="button"
            variant={checkin ? "outline" : "default"}
            className="w-full"
            onClick={mine.onCheckIn}
            data-checkin-button=""
          >
            <span className="truncate">{checkin ? "Change today's picks" : "Check in"}</span>
          </Button>
          {/* Optional, so it never nags: a plain button once checked in, nothing more. */}
          {checkin ? (
            <Button type="button" variant="outline" className="w-full" onClick={mine.onCheckOut} data-checkout-button="">
              {page.checkout?.at ? "Change check-out" : "Check out"}
            </Button>
          ) : null}
        </div>
      </div>
    </ProjectBlockCard>
  )
}

// --- My week ------------------------------------------------------------------

export function MyWeekBlockView(props: NodeViewProps) {
  return (
    <Frame selected={props.selected}>
      <MyWeekDrawing editing={editingOf(props)} />
    </Frame>
  )
}

export function MyWeekDrawing({ editing }: { editing: BlockEditing }) {
  const mine = useMyBlocks()
  if (!mine) return <NotHere editing={editing} label="Remove my week" />
  return (
    <ProjectBlockCard editing={editing} kind="project-my-week" title="My week" icon={<CalendarRangeIcon className="size-4" />}>
      <div className={TILE_BODY}>
        <MyWeek reload={mine.dashboard} />
      </div>
    </ProjectBlockCard>
  )
}

// --- Time off -------------------------------------------------------------------

export function MyTimeOffBlockView(props: NodeViewProps) {
  return (
    <Frame selected={props.selected}>
      <MyTimeOffDrawing editing={editingOf(props)} />
    </Frame>
  )
}

export function MyTimeOffDrawing({ editing }: { editing: BlockEditing }) {
  const mine = useMyBlocks()
  if (!mine) return <NotHere editing={editing} label="Remove time off" />
  return (
    <ProjectBlockCard editing={editing} kind="project-my-time-off" title="Time off" icon={<PlaneIcon className="size-4" />}>
      <div className={TILE_BODY}>
        <TimeOffSection idPrefix="my-time-off" compact initial={mine.dashboard.timeOff} />
      </div>
    </ProjectBlockCard>
  )
}
