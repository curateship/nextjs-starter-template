import * as React from "react"
import { CalendarDaysIcon, Loader2Icon, LockIcon, PinIcon, PinOffIcon, PlusIcon, StickyNoteIcon, Trash2Icon } from "lucide-react"

import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { HoldRows, holdMark } from "@/components/fitness/hold-rows"
import { SCHEDULE_STATUS } from "@/components/fitness/program/calendar-actions"
import { runBin } from "@/components/fitness/move-to-bin"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { useThisWeek } from "@/components/fitness/program/this-week"
import { StatusDot, type DotKind } from "@/components/fitness/status-dot"
import { CrmRowMenu } from "@/components/crm/crm-row"
import { blockView } from "@/components/shared/notes/block-card"
import { blockNode, type AppBlock } from "@/components/shared/notes/note-block-nodes"
import { SideRows } from "@/components/shared/notes/side-rows"
import { Button } from "@/components/ui/button"
import { Meter } from "@/components/ui/meter"
import { changeProgramNote } from "@/lib/api/fitness/pages"
import { WEEKDAY_NAMES, WEEK_MONDAY_FIRST, formatShortDay, todayIn, weekdayOf } from "@/lib/fitness/dates"
import { NOTES_NODE, WEEK_NODE } from "@/lib/fitness/program-pages"
import { programNoteTitle } from "@/lib/fitness/program-notes"
import { programEndDay, programWeekOf } from "@/lib/fitness/schedule"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * What the left page's blocks draw. They keep no values of their own: the
 * program's dashboard hands down what it already knows.
 */
type ProgramBlocks = ProgramViewProps & {
  openNote: (id: string, options?: { fresh?: boolean }) => void
}

const Blocks = React.createContext<ProgramBlocks | null>(null)

export const ProgramBlocksProvider = Blocks.Provider

const Elsewhere = () => <p className="p-3 text-xs text-muted-foreground">This block shows on a program&apos;s page.</p>

/**
 * This week: the workouts done against the weekly goal, the weeks in a row,
 * how far through its length the program is, and Monday to Sunday with a dot
 * for how each day went. A click on a day opens it in the middle. It fits the
 * panel at its narrowest, where the word beside a day gives way to its name.
 */
function WeekBlock() {
  const blocks = React.useContext(Blocks)
  return blocks ? <Week {...blocks} /> : <Elsewhere />
}

function Week({ page, search, go }: ProgramBlocks) {
  const { byWeekday } = useThisWeek(page.program.id, page.today)
  const todayWeekday = weekdayOf(page.today)
  const { thisWeek, goal, streak } = page.weeklyGoal
  const weeks = page.program.weeks
  const end = programEndDay(page.strength.startDay, weeks)
  const week = programWeekOf(page.strength.startDay, page.today)
  const running = weeks && end && page.today <= end && week >= 1

  return (
    <div className="grid grid-cols-[minmax(0,1fr)]">
      <dl className="grid gap-2 border-b p-3 text-sm">
        <Line label="Workouts" value={`${thisWeek} of ${goal}`}>
          <Meter value={thisWeek} max={goal} size="sm" label="Workouts this week" valueText={`${thisWeek} of ${goal}`} />
        </Line>
        <Line label="In a row" value={`${streak} ${streak === 1 ? "week" : "weeks"}`} />
        {running ? (
          <Line label="Week" value={`${week} of ${weeks}`}>
            <Meter value={week} max={weeks} size="sm" label="Weeks of the program" valueText={`Week ${week} of ${weeks}`} />
          </Line>
        ) : null}
      </dl>
      {/* Not a ul: the left page's text gives every list its bullets. */}
      <div role="list" className="grid grid-cols-[minmax(0,1fr)] gap-0.5 p-1.5" aria-label="The week">
        {WEEK_MONDAY_FIRST.map((weekday) => {
          const day = page.week.find((entry) => entry.weekday === weekday)
          const row = byWeekday.get(weekday)
          const picked = (search.view === "day" || search.view === "board" || search.view === "list") && search.day === weekday
          const isToday = weekday === todayWeekday
          const status = day ? row?.status : undefined
          const dot: DotKind = !day ? "rest" : status && status !== "planned" ? status : isToday ? "today" : "planned"
          const word = status && status !== "planned" ? SCHEDULE_STATUS[status].label : isToday ? "Today" : null
          return (
            <div role="listitem" key={weekday}>
              <button
                type="button"
                aria-current={picked ? "true" : undefined}
                className={cn(
                  "flex min-h-8 w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-left text-sm hover:bg-muted",
                  focusRingInset,
                  picked && "bg-muted font-medium"
                )}
                onClick={() => go({ view: "day", day: weekday, open: undefined })}
              >
                <span className={cn("w-7 shrink-0 text-xs text-muted-foreground", isToday && "font-semibold text-foreground")}>
                  {WEEKDAY_NAMES[weekday].slice(0, 3)}
                </span>
                <StatusDot kind={dot} />
                <span className={cn("min-w-0 flex-1 truncate", !day && "text-muted-foreground")}>{day ? day.name : "Rest"}</span>
                {word ? (
                  <span className="shrink-0 text-xs text-muted-foreground @max-[14rem]/left-panel:sr-only">{word}</span>
                ) : null}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Line({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <div className="flex min-w-0 items-baseline justify-between gap-2">
        <dt className="min-w-0 truncate text-muted-foreground">{label}</dt>
        <dd className="shrink-0 font-medium tabular-nums">{value}</dd>
      </div>
      {children}
    </div>
  )
}

/**
 * The person's own notes on the program (Tyler, 1 Jan 2027, pick 81), in the
 * rows every block draws: each note's first line with the day it last changed,
 * pinned ones first, then newest first. A click opens one in the left panel.
 * A coach can't read them.
 */
function NotesBlock() {
  const blocks = React.useContext(Blocks)
  if (!blocks) return <Elsewhere />
  if (!blocks.page.program.mine) {
    return (
      <p className="flex items-center gap-1.5 p-3 text-xs text-muted-foreground">
        <LockIcon aria-hidden className="size-3.5 shrink-0" />
        Only {blocks.page.program.ownerName ?? "the owner"} can read their notes.
      </p>
    )
  }
  return <Notes {...blocks} />
}

function Notes({ page, openNote }: ProgramBlocks) {
  const { notes } = page.left
  const [act, busy] = useProgramAction()
  const [clicked, setClicked] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const note = clicked ? notes.find((each) => each.id === clicked.id) : undefined

  async function create() {
    let id: string | undefined
    const made = await act(async () => {
      id = (await changeProgramNote({ action: "create", programId: page.program.id })).id
    })
    if (made && id) openNote(id, { fresh: true })
  }

  return (
    <>
      <HoldRows rightClick onHold={setClicked}>
        <SideRows
          empty="No notes yet."
          rows={notes.map((each) => ({
            key: each.id,
            name: (
              <span {...holdMark(each.id)} className="flex min-w-0 items-center gap-1.5">
                {each.pinned ? <PinIcon className="size-3.5 shrink-0 text-amber-500" aria-label="Pinned" role="img" /> : null}
                <span className="truncate">{programNoteTitle(each.body)}</span>
              </span>
            ),
            // A line gives way to the name in a narrow panel; a pill left one letter of it.
            line: formatShortDay(todayIn(null, new Date(each.updatedAt))),
            onPress: () => openNote(each.id),
          }))}
          after={
            <div className="p-1.5">
              <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => void create()}>
                {busy ? <Loader2Icon className="animate-spin" /> : <PlusIcon />}
                New note
              </Button>
            </div>
          }
        />
      </HoldRows>
      {clicked && note ? (
        <CrmRowMenu
          key={`${clicked.id}-${clicked.x}-${clicked.y}`}
          at={clicked}
          massSelect={null}
          items={[
            {
              label: note.pinned ? "Unpin" : "Pin",
              icon: note.pinned ? <PinOffIcon /> : <PinIcon />,
              onSelect: () => void act(() => changeProgramNote({ action: "pin", noteId: note.id, pinned: !note.pinned })),
            },
            { label: "Delete", icon: <Trash2Icon />, destructive: true, onSelect: () => void act(() => runBin("bin", "note", [note.id])) },
          ]}
          onClose={() => setClicked(null)}
        />
      ) : null}
    </>
  )
}

const week: AppBlock = {
  key: "fitness-week",
  label: "This week",
  icon: CalendarDaysIcon,
  node: WEEK_NODE,
  extension: blockNode(WEEK_NODE, {}, blockView({ kind: "fitness-week", title: "This week", icon: <CalendarDaysIcon />, Draw: WeekBlock })),
}

const notes: AppBlock = {
  key: "fitness-notes",
  label: "Notes",
  icon: StickyNoteIcon,
  node: NOTES_NODE,
  extension: blockNode(NOTES_NODE, {}, blockView({ kind: "fitness-notes", title: "Notes", icon: <StickyNoteIcon />, Draw: NotesBlock })),
}

/** Every block a program's page may hold, and a coach's, who is never offered the notes. */
export const PROGRAM_BLOCKS: readonly AppBlock[] = [week, notes]
export const COACH_PROGRAM_BLOCKS: readonly AppBlock[] = [week, { ...notes, offered: false }]
