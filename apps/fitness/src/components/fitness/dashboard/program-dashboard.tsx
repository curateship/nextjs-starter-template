import * as React from "react"
import { useNavigate, useRouterState } from "@tanstack/react-router"

import { ArrangedFitness } from "@/components/fitness/arranged-fitness"
import { shownOnBoard } from "@/components/fitness/board/board-data"
import { ListMiddle } from "@/components/fitness/board/board-list"
import { BoardMiddle } from "@/components/fitness/board/board-middle"
import { RowPicksProvider } from "@/components/fitness/row-picks"
import { BoardMenu, BoardTools } from "@/components/fitness/board/board-tools"
import { PanelBody, PanelHeader, RightHeader } from "@/components/fitness/dashboard/panel-parts"
import { useCaughtUp } from "@/components/fitness/dashboard/use-caught-up"
import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { shownHistory, shownPhotoDays, shownRecords } from "@/components/fitness/dashboard/view-rows"
import { HistoryTools } from "@/components/fitness/history/history-tools"
import { HistoryMiddle, HistoryRight } from "@/components/fitness/history/history-views"
import { NewPhotoDay, PhotosTools } from "@/components/fitness/photos/photos-tools"
import { PhotosMiddle, PhotosRight } from "@/components/fitness/photos/photos-views"
import { AddMenu } from "@/components/fitness/program/add-menu"
import { CalendarMiddle, CalendarRight } from "@/components/fitness/program/calendar-views"
import { ProgramLeft } from "@/components/fitness/program/program-left"
import { OpenProgramMenuProvider } from "@/components/fitness/program/program-menu-context"
import { BoardRight, DayMenu, DayMiddle, DayRight, StartWorkoutButton } from "@/components/fitness/program/week-views"
import { NewWeighIn } from "@/components/fitness/progress/new-weigh-in"
import { ProgressTools } from "@/components/fitness/progress/progress-tools"
import { ProgressMiddle, ProgressRight } from "@/components/fitness/progress/progress-views"
import { UnderlineTabs } from "@/components/fitness/underline-tabs"
import { WorkoutMiddle, WorkoutRight } from "@/components/fitness/workout/logger-views"
import { WorkoutBar } from "@/components/fitness/workout/workout-bar"
import { RightCoverProvider, RightPanelCover } from "@/components/shared/notes/page-cover"
import { PanelReopenButton, ThreePanels } from "@/components/shared/three-panels"
import { LoadingRow } from "@/components/ui/loading-row"
import { weekdayOf } from "@/lib/fitness/dates"
import { PROGRAM_PANEL_LAYOUT_KEY, programPlaceKey } from "@/lib/fitness/panel-keys"
import { loadProgramPage, type ProgramPage } from "@/lib/fitness/program-page"
import {
  PROGRAM_VIEWS,
  PROGRAM_VIEW_LABELS,
  programView,
  type ProgramSearch,
  type ProgramView,
} from "@/lib/fitness/program-search"

type Part = (props: ProgramViewProps) => React.ReactNode

type View = {
  middle: Part
  right: Part
  rightLabel: string
  /** The view's own buttons in the middle header, right after the tabs: History's search, Filter and Views. */
  tools?: Part
  /** The view's "New …", left of Start workout. */
  create?: Part
  /** The header's ⋮, when it isn't the weekday's. */
  more?: Part
  /** The rows the middle lists, first row first, for opening the first on arrival. */
  ids: (props: ProgramViewProps) => string[]
}

const VIEWS: Record<ProgramView, View> = {
  board: {
    middle: BoardMiddle,
    right: BoardRight,
    rightLabel: "Exercise",
    tools: BoardTools,
    create: AddMenu,
    more: BoardMenu,
    ids: shownOnBoard,
  },
  list: {
    middle: ListMiddle,
    right: BoardRight,
    rightLabel: "Exercise",
    tools: BoardTools,
    create: AddMenu,
    more: BoardMenu,
    ids: (props) => shownOnBoard(props, false),
  },
  day: {
    middle: DayMiddle,
    right: DayRight,
    rightLabel: "Exercise",
    create: AddMenu,
    ids: ({ page, search }) => page.week.find((day) => day.weekday === search.day)?.exercises.map((row) => row.id) ?? [],
  },
  // The calendar loads its own months, so its right panel finds the date to open itself.
  calendar: { middle: CalendarMiddle, right: CalendarRight, rightLabel: "Date", ids: () => [] },
  history: {
    middle: HistoryMiddle,
    right: HistoryRight,
    rightLabel: "Workout",
    tools: HistoryTools,
    ids: (props) => shownHistory(props).map((row) => row.id),
  },
  progress: {
    middle: ProgressMiddle,
    right: ProgressRight,
    rightLabel: "Exercise",
    tools: ProgressTools,
    create: NewWeighIn,
    ids: (props) => shownRecords(props).map((record) => record.exerciseId),
  },
  photos: {
    middle: PhotosMiddle,
    right: PhotosRight,
    rightLabel: "Photo day",
    tools: PhotosTools,
    create: NewPhotoDay,
    ids: (props) => shownPhotoDays(props).map((session) => session.id),
  },
}

/**
 * One program's dashboard, on the shell's three-column frame and laid out by
 * the 3 panel design. Tyler, 18 Oct 2026: you get here only after making a
 * program on the Programs dashboard.
 *
 * - Left: the program's own page (`ProgramLeft`): its name, its ⋮ and "/"
 *   blocks, This week first.
 * - Middle: the tabs, then the view's own tools, its "New …", Start workout
 *   and the day's ⋮ last, in that order on every tab. While a workout is being
 *   logged (`?workout=`), the middle panel is that live workout; on every other
 *   tab a bar at the foot goes back to it.
 * - Right: whatever is open, `?open=`: an exercise, a date, a workout, a
 *   lift or a photo day. It is never empty: each tab and weekday opens its
 *   first row, and its header carries the left panel's cover on.
 *
 * On arrival at a bare address the dashboard goes back to where it was left
 * on this program (`useDashboardPlace`). The workout being logged is never put
 * back. A page left open is read again when it is come back to.
 */
export function ProgramDashboard({ page: loaded, search }: { page: ProgramPage; search: ProgramSearch }) {
  const navigate = useNavigate()
  const view = programView(search)
  const programId = loaded.program.id
  const page = useCaughtUp(loaded, () => loadProgramPage({ programId, view, workout: search.workout }), Boolean(search.workout))
  const day = search.day ?? weekdayOf(page.today)
  const coming = useTabOnItsWay(view)
  const [menu, setMenu] = React.useState({ open: false, rules: false })
  const go = React.useCallback<ProgramViewProps["go"]>(
    (patch, options = {}) =>
      void navigate({
        to: ".",
        replace: options.replace,
        search: (previous: Record<string, unknown>) => {
          // The tab is written down, or a weekday picked on the Board would read as an old link to Day.
          const next: Record<string, unknown> = { ...previous, view: programView(previous) }
          // A workout opened, closed or swapped starts on its own first lift.
          if ("workout" in patch && !("at" in patch)) next.at = undefined
          Object.assign(next, patch)
          for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key]
          return next
        },
      }),
    [navigate]
  )
  const logging = Boolean(search.workout && page.workout)
  const current = VIEWS[view]
  const asked: ProgramViewProps = { page, search: { ...search, view, day }, go }
  const ids = logging || coming ? [] : current.ids(asked)
  // What was open may have just been deleted, so the first row stands in for it.
  const props: ProgramViewProps = logging ? asked : { ...asked, search: { ...asked.search, open: search.open ?? ids[0] } }
  const { middle: Middle, right: Right, rightLabel } = logging
    ? { middle: WorkoutMiddle, right: WorkoutRight, rightLabel: "Exercise" }
    : coming
      ? { ...VIEWS[coming], right: ComingRight }
      : current
  const switchView = (next: ProgramView) => go({ view: next, open: undefined, compare: undefined, find: undefined })
  // The workout being logged, and the lift open in it, are never put back on a later visit.
  const place = Object.fromEntries(Object.entries(search).filter(([key]) => key !== "workout" && key !== "at"))
  const Tools = coming ? undefined : current.tools
  const Create = coming ? undefined : current.create
  const More = (coming ? VIEWS[coming] : current).more ?? DayMenu

  return (
    <ArrangedFitness>
    <RowPicksProvider key={programId}>
    <OpenProgramMenuProvider value={() => setMenu({ open: true, rules: true })}>
      <RightCoverProvider value={page.left.page.coverUrl}>
        <ThreePanels
          layoutKey={PROGRAM_PANEL_LAYOUT_KEY}
          place={{
            key: programPlaceKey(programId),
            search: place,
            ids,
            ready: !coming,
            // Each tab, and each weekday on Day, opens its own first row.
            section: logging ? "workout" : view === "day" ? `day-${day}` : view,
          }}
          showRightFor={logging ? search.at : search.open}
          reopenInHeader
          left={{
            label: "Program",
            showLabel: "Show the program",
            content: (
              <ProgramLeft
                key={programId}
                {...props}
                menu={{ ...menu, onOpenChange: (open) => setMenu({ open, rules: false }) }}
              />
            ),
          }}
          middle={{
            // On a narrow screen the panels are pills, and the tabs under this one already say which view it is.
            label: logging ? "Workout" : "Training",
            content: logging ? (
              <Middle {...props} />
            ) : (
              <>
                {/* On a phone the tabs take a row of their own over the buttons. */}
                <div className="@container shrink-0">
                  <PanelHeader className="px-5 @max-2xl:flex-wrap @max-2xl:gap-y-0 @max-2xl:pt-0">
                    <div className="flex min-w-0 flex-1 items-center self-stretch @max-2xl:min-h-12 @max-2xl:basis-full">
                      <PanelReopenButton side="left" label="Show the program" />
                      <UnderlineTabs
                        label="View"
                        value={coming ?? view}
                        onValueChange={(next) => switchView(next as ProgramView)}
                        tabs={PROGRAM_VIEWS.map((entry) => ({ value: entry, label: PROGRAM_VIEW_LABELS[entry] }))}
                      />
                    </div>
                    <div className="ml-auto flex min-w-0 shrink-0 items-center gap-1 @max-2xl:mt-3">
                      {Tools ? <Tools {...props} /> : null}
                      {Create ? <Create {...props} /> : null}
                      <StartWorkoutButton {...props} />
                      {/* On Board and List each day has its own, so this one is the whole week's. Elsewhere it is the weekday's last picked. */}
                      <More {...props} />
                      <PanelReopenButton side="right" label="Show the right panel" />
                    </div>
                  </PanelHeader>
                </div>
                {page.program.mine ? null : (
                  <p className="shrink-0 border-b bg-muted/40 px-5 py-2 text-[13px] text-muted-foreground">
                    You&apos;re looking at {page.program.ownerName ?? "a client"}&apos;s program.
                  </p>
                )}
                {coming ? (
                  <PanelBody>
                    <LoadingRow label={`Loading ${PROGRAM_VIEW_LABELS[coming]}`} className="min-h-32" />
                  </PanelBody>
                ) : (
                  <Middle {...props} />
                )}
                {page.openWorkout ? (
                  <WorkoutBar workout={page.openWorkout} onOpen={() => go({ workout: page.openWorkout!.id, open: undefined })} />
                ) : null}
              </>
            ),
          }}
          right={{
            label: rightLabel,
            showLabel: `Show the ${rightLabel.toLowerCase()}`,
            content: (
              // `isolate`, so the cover lies behind everything in the panel. Marked as a side panel's body, so its
              // first card follows Settings -> Styling -> Panel cards.
              <div data-side-panel-body="" className="relative isolate flex min-h-0 flex-1 flex-col">
                <RightPanelCover />
                <Right {...props} />
              </div>
            ),
          }}
        />
      </RightCoverProvider>
    </OpenProgramMenuProvider>
    </RowPicksProvider>
    </ArrangedFitness>
  )
}

/**
 * The tab just clicked, while its data is still on its way, so it shows as
 * picked at once with a loading row under it (Tyler, 1 Jan 2027, pick 11).
 */
function useTabOnItsWay(shown: ProgramView): ProgramView | null {
  const asked = useRouterState({
    select: (state) =>
      state.isLoading && state.resolvedLocation?.pathname === state.location.pathname ? programView(state.location.search) : null,
  })
  return asked && asked !== shown ? asked : null
}

function ComingRight() {
  return (
    <>
      <RightHeader title="Loading" />
      <PanelBody>
        <LoadingRow label="Loading" />
      </PanelBody>
    </>
  )
}
