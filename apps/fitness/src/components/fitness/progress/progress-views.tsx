import * as React from "react"
import { ActivityIcon, CalendarIcon, CircleAlertIcon, DumbbellIcon, ExternalLinkIcon, MountainIcon, RepeatIcon, TrendingUpIcon, TrophyIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { useActionsAt } from "@/components/fitness/actions-menu"
import { PanelBody } from "@/components/fitness/dashboard/panel-parts"
import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { matches, ownRecords, shownRecords } from "@/components/fitness/dashboard/view-rows"
import { useThisWeek } from "@/components/fitness/program/this-week"
import { BodyweightCard } from "@/components/fitness/progress/bodyweight-card"
import { LiftChart, type LiftMetric } from "@/components/fitness/progress/lift-chart"
import { MeasurementsCard } from "@/components/fitness/progress/measurements-card"
import { useProgressSpan } from "@/components/fitness/progress/progress-tools"
import { ONE_REP_MAX_HINT, RecordsList } from "@/components/fitness/progress/records-list"
import { RecordsTimeline } from "@/components/fitness/progress/records-timeline"
import { WeeklySets } from "@/components/fitness/progress/weekly-sets"
import { SegmentedChoice } from "@/components/fitness/segmented-choice"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { Button } from "@/components/ui/button"
import type { LiftRecord } from "@/lib/api/fitness/progress"
import { countWords, hardestReached } from "@/lib/fitness/calisthenics"
import { formatDay } from "@/lib/fitness/dates"
import { ladderOf } from "@/lib/fitness/exercise-catalog"
import { missingBodyParts, missingLine } from "@/lib/fitness/missing-muscles"
import { isLightWeek } from "@/lib/fitness/schedule"
import { formatWeight, formatWeightNumber } from "@/lib/fitness/weights"
import { useSelection } from "@/lib/hooks/use-selection"
import { cn } from "@/lib/utils"

/** The weeks the missing muscle warning looks back over, whatever the charts show. */
const WARNING_WEEKS = 8

/** The lift on the chart: the picked one, or the one trained most recently. */
function shownLift(records: readonly LiftRecord[], pick: string | undefined) {
  return records.find((record) => record.exerciseId === pick) ?? records[0] ?? null
}

const METRIC_LABELS: Record<LiftMetric, string> = {
  oneRepMax: "best one-rep max",
  heaviest: "heaviest lifted",
  mostReps: "most in a set",
}

const METRIC_CHOICES: { value: LiftMetric; label: string }[] = [
  { value: "oneRepMax", label: "One-rep max" },
  { value: "heaviest", label: "Heaviest" },
]

/**
 * A grey card in the Progress view's middle panel, as Tyler drew them on
 * 18 Oct 2026: a heading with a muted note and its own buttons at the right,
 * then the body. It doesn't fold: the view is short, and everything on it is
 * worth seeing.
 */
function ProgressCard({
  title,
  meta,
  actions,
  flush = false,
  label,
  children,
}: {
  title: React.ReactNode
  meta?: React.ReactNode
  actions?: React.ReactNode
  /** The body runs to the card's edges, for a table. */
  flush?: boolean
  label: string
  children: React.ReactNode
}) {
  return (
    <section aria-label={label} className="min-w-0 rounded-xl border bg-muted/40">
      <div className="flex min-h-14 flex-wrap items-center gap-2 px-4 py-3">
        <h3 className="min-w-40 flex-1 truncate text-[15px] font-semibold">
          {title}
          {meta ? <span className="font-normal text-muted-foreground"> · {meta}</span> : null}
        </h3>
        {actions}
      </div>
      <div className={flush ? "border-t" : "px-4 pb-4"}>{children}</div>
    </section>
  )
}

/** Opens what a dot, a record or a lift is from: its workout in History, its photo day in Photos. */
function opensIn(go: ProgramViewProps["go"]) {
  return {
    workout: (open: string) => go({ view: "history", open, find: undefined }),
    photoDay: (open: string) => go({ view: "photos", open, find: undefined }),
  }
}

/** What can be done to a lift, from its row's right-click and its footer on the right. */
const liftActions = (go: ProgramViewProps["go"], lift: LiftRecord): RecordAction[] => [
  { tick: "workout", label: "Open last workout", short: "Workout", icon: ExternalLinkIcon, primary: true, act: () => opensIn(go).workout(lift.lastWorkoutId) },
]

/**
 * Progress in the middle panel, as Tyler drew it on 18 Oct 2026: four figures
 * in one strip, the chart of one lift (or up to four compared), every lift's
 * records, every record broken, and sets per muscle, each in a card. Above
 * them, only when it applies, the missing muscle warning. Clicking a lift puts
 * it on the chart and opens its numbers on the right, and a dot opens its
 * workout. Compare shows a tick box on each lift; ticking two to four draws
 * them together. This week's workouts and the weeks in a row are on the left,
 * so they are not said again here (1 Jan 2027, pick 102).
 */
export function ProgressMiddle(props: ProgramViewProps) {
  const { page, search, go } = props
  const [picked, setMetric] = React.useState<LiftMetric>("oneRepMax")
  // A Calisthenics program counts no weight: its line is always the most in a set.
  const counted = page.program.routineType === "calisthenics"
  const metric: LiftMetric = counted ? "mostReps" : picked
  const [comparing, setComparing] = React.useState(false)
  const selection = useSelection()
  const thisWeek = useThisWeek(page.program.id, page.today)
  const { span, since } = useProgressSpan(page.today)
  const records = ownRecords(page)
  const { openAt, menu } = useActionsAt((id) => {
    const lift = records.find((record) => record.exerciseId === id)
    return lift ? liftActions(go, lift) : []
  })
  if (page.viewData.view !== "progress") return null
  const { weeklyGoal, weighIns, weeklySets, preferences, personId, timeline } = page.viewData.progress
  // Until this week's calendar is in, nothing is known about what's still planned.
  const missing = thisWeek.loading || thisWeek.error ? null : missingLineFor(page, thisWeek.byWeekday, weeklySets.slice(-WARNING_WEEKS))
  const unit = preferences.unit
  const listed = shownRecords(props)
  const broken = timeline.filter((record) => matches(search.find, record.name))
  const shown = shownLift(records, search.open)
  const ticked = records.map((record) => record.exerciseId).filter((id) => selection.selected.has(id))
  const compared = comparing && ticked.length > 1 ? ticked : null
  const chartIds = compared ?? (shown ? [shown.exerciseId] : [])
  const latest = weighIns[weighIns.length - 1]
  const recordsThisMonth = timeline.filter((record) => record.day.slice(0, 7) === page.today.slice(0, 7)).length
  const opens = opensIn(go)
  const none = (
    <div className="p-4 text-center text-sm text-muted-foreground">
      <NoMatches words={search.find ?? ""} noun="records" onClear={() => go({ find: undefined }, { replace: true })} />
    </div>
  )

  return (
    <PanelBody>
      {missing ? (
        <p className="flex items-start gap-2 rounded-xl border p-3 text-sm" role="status">
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          {missing}
        </p>
      ) : null}
      <dl className="grid grid-cols-2 overflow-hidden rounded-xl border bg-muted/40 @container sm:grid-cols-4">
        <Figure label="Workouts this month" value={weeklyGoal.thisMonth} className="border-r border-b sm:border-b-0" />
        <Figure label="Records this month" value={recordsThisMonth} className="border-b sm:border-r sm:border-b-0" />
        <Figure label="Exercises tracked" value={records.length} className="border-r" />
        <Figure
          label="Bodyweight"
          value={latest ? formatWeightNumber(latest.weightKg, unit) : null}
          unit={unit}
          line={latest ? `7-day average ${formatWeight(latest.averageKg, unit)}` : undefined}
        />
      </dl>

      <ProgressCard
        label="Exercise chart"
        title={compared ? "Exercises compared" : (shown?.name ?? "Exercise")}
        meta={records.length ? METRIC_LABELS[metric] : undefined}
        actions={
          records.length ? (
            <div className="flex items-center gap-2">
              {counted ? null : (
                <SegmentedChoice
                  label="What the line shows"
                  value={metric}
                  options={METRIC_CHOICES}
                  className="w-auto [&>button]:flex-none [&>button]:px-3"
                  onChange={setMetric}
                />
              )}
              <Button
                type="button"
                variant="outline"
                aria-pressed={comparing}
                onClick={() => {
                  if (comparing) selection.clear()
                  setComparing(!comparing)
                }}
              >
                {comparing ? "Stop comparing" : "Compare"}
              </Button>
            </div>
          ) : null
        }
      >
        {comparing && !compared ? (
          <p className="pb-3 text-[13px] text-muted-foreground">Tick two to four exercises in Records below to draw them together.</p>
        ) : null}
        <LiftChart personId={personId} records={records} exerciseIds={chartIds} metric={metric} since={since} unit={unit} onOpen={opens.workout} />
      </ProgressCard>

      <ProgressCard label="Records" title="Records" meta={records.length ? `${listed.length} ${listed.length === 1 ? "exercise" : "exercises"}` : undefined} flush>
        {records.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">Finish a workout and each exercise&apos;s best numbers show here.</p>
        ) : listed.length === 0 ? (
          none
        ) : (
          <RecordsList
            records={listed}
            unit={unit}
            shownId={compared ? null : (shown?.exerciseId ?? null)}
            selection={comparing ? selection : null}
            counted={counted}
            onShow={(pick) => go({ open: pick }, { replace: true })}
            onHold={openAt}
          />
        )}
      </ProgressCard>

      <ProgressCard label="Records timeline" title="Records timeline" meta={broken.length ? `${broken.length} broken` : undefined} flush>
        {timeline.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">No records broken yet. Beating an exercise&apos;s best shows here.</p>
        ) : broken.length === 0 ? (
          none
        ) : (
          <RecordsTimeline records={broken} unit={unit} onOpen={opens.workout} />
        )}
      </ProgressCard>

      <ProgressCard label="Sets per muscle" title="Sets per muscle" meta={since ? `typical over ${span.label}` : "typical since you began"} flush>
        <WeeklySets weeks={weeklySets} since={since} />
      </ProgressCard>
      {menu}
    </PanelBody>
  )
}

/** One of the strip's four figures. */
function Figure({ label, value, unit, line, className }: { label: string; value: number | string | null; unit?: string; line?: string; className?: string }) {
  return (
    <div className={cn("grid content-start gap-1 p-4", className)}>
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className={cn("text-2xl font-semibold tabular-nums", value === null && "text-muted-foreground")}>
        {value ?? "None"}
        {unit && value !== null ? <span className="text-base font-normal text-muted-foreground"> {unit}</span> : null}
      </dd>
      {line ? <dd className="text-[13px] text-muted-foreground">{line}</dd> : null}
    </div>
  )
}

/**
 * The missing muscle warning's line, or null. Left out during a pause and in
 * a light week, when fewer sets are the point.
 */
function missingLineFor(
  page: ProgramViewProps["page"],
  byWeekday: ReturnType<typeof useThisWeek>["byWeekday"],
  weeklySets: readonly { sets: Record<string, number> }[]
) {
  if (page.pause && page.pause.fromDay <= page.today) return null
  if (isLightWeek(page.today, page.strength.startDay, page.strength.blockWeeks)) return null
  const muscles = new Map(page.exercises.map((exercise) => [exercise.id, exercise.muscles[0]]))
  const plannedMuscles = [...byWeekday.values()]
    .filter((row) => row.day >= page.today && row.status === "planned" && row.dayId)
    .flatMap((row) => page.week.find((day) => day.id === row.dayId)?.exercises ?? [])
    .flatMap((exercise) => muscles.get(exercise.exerciseId) ?? [])
  return missingLine(missingBodyParts({ weeks: weeklySets, plannedMuscles }))
}

/**
 * Progress on the right: the picked lift in the one shape every open record
 * has, its best numbers in Details, then the person's own bodyweight and tape
 * measurements, which every program shows alike. With no lift yet, those two
 * stay under the panel's own name.
 */
export function ProgressRight({ page, search, go }: ProgramViewProps) {
  const { since } = useProgressSpan(page.today)
  if (page.viewData.view !== "progress") return null
  const { weighIns, preferences, targetWeightKg, measurements } = page.viewData.progress
  const records = ownRecords(page)
  const unit = preferences.unit
  const lift = records.find((record) => record.exerciseId === search.open) ?? null
  const { photoDay } = opensIn(go)
  return (
    <RecordFrame
      avatar={<TrendingUpIcon className="size-5 text-muted-foreground" />}
      title={lift?.name ?? "Progress"}
      line={lift ? `${lift.sessions} ${lift.sessions === 1 ? "session" : "sessions"}` : "Finish a workout and its exercises open here."}
      hideLabel="Hide the exercise"
      body={
        <>
          {lift ? (
            <RecordDetails storageId="fitness-right-lift">
              <PropertyRows>
                {lift.measure === "load" ? (
                  <>
                    <PropertyFact icon={<TrophyIcon />} label="Best one-rep max" value={formatWeight(lift.oneRepMaxKg, unit)} tip={ONE_REP_MAX_HINT} />
                    <PropertyFact icon={<DumbbellIcon />} label="Heaviest" value={formatWeight(lift.heaviestKg, unit)} />
                    <PropertyFact icon={<RepeatIcon />} label="Most reps" value={`${lift.mostReps} at ${formatWeight(lift.mostRepsAtKg, unit)}`} />
                  </>
                ) : (
                  <>
                    <PropertyFact icon={<TrophyIcon />} label="Most in a set" value={countWords(lift.mostReps, lift.measure)} />
                    <PropertyFact
                      icon={<MountainIcon />}
                      label="Harder versions"
                      value={
                        !lift.slug || ladderOf(lift.slug).length < 2
                          ? "No other versions"
                          : hardestReached(records).has(lift.exerciseId)
                            ? "Hardest so far"
                            : "Moved past it"
                      }
                    />
                  </>
                )}
                <PropertyFact icon={<ActivityIcon />} label="Sessions" value={String(lift.sessions)} />
                <PropertyFact icon={<CalendarIcon />} label="Last trained" value={formatDay(lift.lastDay)} />
              </PropertyRows>
            </RecordDetails>
          ) : null}
          <BodyweightCard weighIns={weighIns} since={since} targetKg={targetWeightKg} unit={unit} canEdit={page.program.mine} onPhotoDay={photoDay} />
          <MeasurementsCard days={measurements} since={since} unit={unit} onPhotoDay={photoDay} />
        </>
      }
      footer={lift ? <RecordFooter kind="fitness-lift" defaults={["workout"]} label={`More for ${lift.name}`} actions={liftActions(go, lift)} /> : undefined}
    />
  )
}
