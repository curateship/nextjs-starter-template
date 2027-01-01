import { useNavigate } from "@tanstack/react-router"

import { checkInWeekWords } from "@/components/fitness/coaching/check-in"
import { useCalendarVersion } from "@/components/fitness/program/calendar-version"
import { needWords, useNeedActions } from "@/components/fitness/programs/needs-section"
import type { ProgramsPage } from "@/components/fitness/programs/programs-section"
import { markWords } from "@/components/fitness/progress/records-timeline"
import { ActionButton } from "@/components/fitness/actions-menu"
import { NumberCard } from "@/components/shared/three-panel/number-card"
import { DashboardOverview, OverviewList, OverviewNote, OverviewScroll } from "@/components/shared/three-panel/overview"
import { Button } from "@/components/ui/button"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { loadOverviewFigures } from "@/lib/api/fitness/programs"
import { clientNeeds } from "@/lib/fitness/clients"
import { formatDay, formatShortDay } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { needsYou } from "@/lib/fitness/needs-you"
import { programsWidgetOffer, type ProgramsWidgetId } from "@/lib/fitness/programs-widgets"
import type { ProgramsSearch } from "@/lib/fitness/programs-search"
import { formatWeight } from "@/lib/fitness/weights"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"

type Figures = Awaited<ReturnType<typeof loadOverviewFigures>>

/** The newest check-ins and records a widget lists before See all. */
const ROWS = 5

/** "4 h 20 min", "45 min". */
function timeWords(minutes: number) {
  const hours = Math.floor(minutes / 60)
  return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`
}

/**
 * The Programs dashboard's Overview (Tyler, 1 Jan 2027, Part 21): what needs
 * the person, today's workout, and how training goes. Today and the week are
 * their active program's. Everything else counts all of their programs, and a
 * number opens the list it counts.
 */
export function ProgramsOverview({
  page,
  layout,
  onChange,
}: {
  page: ProgramsPage
  layout: WidgetLayout
  onChange: (layout: WidgetLayout) => void
}) {
  const navigate = useNavigate()
  const version = useCalendarVersion()
  const read = useLoad(loadOverviewFigures, getFitnessErrorMessage, { keys: [version, page], remember: "fitness-overview-figures" })
  const { unit } = page.preferences
  const clients = page.clients ?? []
  const goTo = (search: ProgramsSearch) => void navigate({ to: "/programs", search })
  const inProgram = (programId: string, search: Record<string, unknown>) =>
    void navigate({ to: "/programs/$programId", params: { programId }, search })

  const draw: Record<ProgramsWidgetId, (figures: Figures) => React.ReactNode> = {
    "needs-you": () => <NeedsYou page={page} />,
    today: ({ program, week, today }) => {
      if (!program) {
        return (
          <NoProgram
            line={page.programs.some((each) => !each.archived) ? "No program is active." : "No programs yet."}
            label={page.programs.some((each) => !each.archived) ? "Pick one" : "Open Programs"}
            onOpen={() => goTo({ section: "programs" })}
          />
        )
      }
      const day = week.find((entry) => entry.day === today)
      const next = week.find((entry) => entry.day > today && entry.status === "planned")
      if (!day) {
        return (
          <NoProgram
            title="Rest day"
            line={next ? `Next: ${next.dayName}, ${formatDay(next.day)}.` : "Nothing more planned this week."}
            label="Open program"
            onOpen={() => inProgram(program.id, {})}
          />
        )
      }
      const start = day.status === "planned"
      return (
        <NoProgram
          title={day.dayName}
          line={start ? program.name : day.status === "done" ? "Done today" : day.status === "skipped" ? "Skipped today" : "Paused today"}
          label={start ? "Open today" : "See it"}
          primary={start}
          onOpen={() => inProgram(program.id, day.workoutId ? { workout: day.workoutId } : { view: "calendar", open: day.id })}
        />
      )
    },
    "this-week": ({ goal, program }) => (
      <NumberCard
        value={`${goal.thisWeek} of ${goal.goal}`}
        line={goal.thisWeek >= goal.goal ? "Workouts this week. Goal reached." : `Workouts this week, ${goal.goal - goal.thisWeek} to go.`}
        onOpen={program ? () => inProgram(program.id, { view: "calendar" }) : undefined}
      />
    ),
    streak: ({ goal }) => (
      <NumberCard
        value={goal.streak}
        line={goal.streak ? `${plural(goal.streak, "Week", "Weeks")} in a row at your goal of ${page.preferences.weeklyGoal} a week.` : `Reach your goal of ${page.preferences.weeklyGoal} workouts this week to start one.`}
      />
    ),
    records: ({ records, program }) =>
      records.length ? (
        <OverviewList
          rows={records.slice(0, ROWS).map((record) => ({
            key: `${record.workoutId}-${record.exerciseId}-${record.kind}`,
            title: record.name,
            line: markWords(record, unit),
            value: formatShortDay(record.day),
            onOpen: () => (program ? inProgram(program.id, { view: "progress", open: record.exerciseId }) : goTo({ section: "programs" })),
          }))}
          empty=""
          onSeeAll={() => (program ? inProgram(program.id, { view: "progress" }) : goTo({ section: "programs" }))}
        />
      ) : (
        <OverviewNote>No records yet. Beat an earlier best in a finished workout and it shows here.</OverviewNote>
      ),
    bodyweight: ({ bodyweight, program }) =>
      bodyweight ? (
        <NumberCard
          value={formatWeight(bodyweight.weightKg, unit)}
          line={`Weighed ${formatDay(bodyweight.day)}`}
          onOpen={program ? () => inProgram(program.id, { view: "progress" }) : undefined}
        />
      ) : (
        <OverviewNote>No weigh-ins yet. Add one from Progress in a program.</OverviewNote>
      ),
    "four-weeks": ({ fourWeeks, program }) =>
      fourWeeks.workouts ? (
        <NumberCard
          value={fourWeeks.workouts}
          line={[
            plural(fourWeeks.workouts, "Workout", "Workouts"),
            `${fourWeeks.sets.toLocaleString()} ${plural(fourWeeks.sets, "set")}`,
            timeWords(fourWeeks.minutes),
            fourWeeks.totalKg ? `${formatWeight(Math.round(fourWeeks.totalKg), unit)} lifted` : null,
          ]
            .filter(Boolean)
            .join(", ")}
          onOpen={program ? () => inProgram(program.id, { view: "history" }) : undefined}
        />
      ) : (
        <OverviewNote>No finished workouts in the last four weeks.</OverviewNote>
      ),
    "check-ins": () => (
      <OverviewList
        rows={page.checkIns.slice(0, ROWS).map((row) => ({
          key: row.id,
          title: checkInWeekWords(row.week),
          line: row.note || null,
          value: row.weightKg === null ? undefined : formatWeight(row.weightKg, unit),
          onOpen: () => goTo({ section: "programs", show: "checkins", open: row.id }),
        }))}
        empty={page.coaches.some((coach) => coach.accepted) ? "None sent yet. You're asked every Sunday." : "Check-ins go to a coach, and you have none."}
        onSeeAll={() => goTo({ section: "programs", show: "checkins" })}
      />
    ),
    "clients-missed": () => (
      <OverviewList
        rows={clients
          .filter((client) => clientNeeds(client, "missed"))
          .slice(0, ROWS)
          .map((client) => ({
            key: client.userId,
            title: client.name,
            line: `${client.overview?.thisWeek ?? 0} of ${client.overview?.goal ?? 0} this week`,
            value: `${client.overview?.missed ?? 0} missed`,
            onOpen: () => goTo({ section: "clients", need: "missed", open: client.userId }),
          }))}
        empty={clients.length ? "Nobody missed a workout this week." : "No clients yet."}
        onSeeAll={() => goTo({ section: "clients", need: clients.length ? "missed" : undefined })}
      />
    ),
  }

  return <DashboardOverview<ProgramsWidgetId, Figures> offer={programsWidgetOffer(page.isCoach)} layout={layout} onChange={onChange} read={read} draw={draw} />
}

/** One thing in words with the one button that goes with it. */
function NoProgram({ title, line, label, primary = false, onOpen }: { title?: string; line: string; label: string; primary?: boolean; onOpen: () => void }) {
  return (
    <div className="grid min-h-0 flex-1 content-start justify-items-start gap-2 overflow-y-auto p-3">
      <div className="grid min-w-0 gap-0.5">
        {title ? <span className="truncate text-lg font-semibold">{title}</span> : null}
        <span className="text-sm text-muted-foreground">{line}</span>
      </div>
      <Button type="button" size="sm" variant={primary ? "default" : "outline"} onClick={onOpen}>
        {label}
      </Button>
    </div>
  )
}

/** What waits, each with its line and its buttons, so nothing has to be opened to be answered (pick 14). */
function NeedsYou({ page }: { page: ProgramsPage }) {
  const actionsOf = useNeedActions(page)
  const needs = needsYou(page)
  if (!needs.length) return <OverviewNote>Nothing needs you right now.</OverviewNote>
  return (
    <OverviewScroll>
      <ul className="grid gap-3 p-1.5">
        {needs.map((need) => (
          <li key={need.id} className="grid justify-items-start gap-1.5">
            <div className="grid min-w-0">
              <span className="text-sm font-medium">{needWords(need).title}</span>
              <span className="text-xs text-muted-foreground">{needWords(need).line}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {actionsOf(need).map((action) => (
                <ActionButton key={action.tick} action={action} size="sm" variant={action.primary ? "default" : "outline"}>
                  {action.label}
                </ActionButton>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </OverviewScroll>
  )
}
