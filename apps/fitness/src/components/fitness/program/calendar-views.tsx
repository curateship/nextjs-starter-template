import * as React from "react"
import { CalendarDaysIcon, CalendarIcon, FeatherIcon, HistoryIcon, InfoIcon } from "lucide-react"

import { EmptyRecord, OpeningRecord, RecordFrame } from "@/components/crm/record-frame"
import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { canMove, moveCalendarDay, SCHEDULE_STATUS, useCalendarActions } from "@/components/fitness/program/calendar-actions"
import { useCalendarVersion } from "@/components/fitness/program/calendar-version"
import { ProgramCalendar } from "@/components/fitness/program/program-calendar"
import { useThisWeek } from "@/components/fitness/program/this-week"
import { PropertyDayRow, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT, type StatusTone } from "@/components/shared/status-label"
import { loadCalendarDay, type CalendarDay } from "@/lib/api/fitness/programs"
import { dayOfDate, formatDay, localDate } from "@/lib/fitness/dates"
import { FITNESS_ERRORS, getFitnessErrorMessage } from "@/lib/fitness/errors"
import type { ScheduleStatus } from "@/lib/fitness/schedule"

const TONES: Record<ScheduleStatus, StatusTone> = {
  done: "live",
  missed: "waiting",
  planned: "coming",
  paused: "quiet",
  skipped: "quiet",
}

/** The Calendar view: the program's week repeated through the month. */
export function CalendarMiddle(props: ProgramViewProps) {
  return <ProgramCalendar key={props.page.program.id} {...props} />
}

/**
 * The right panel on the Calendar view: the picked date, to start it, open
 * what was logged, skip it or move it. With nothing picked it shows today's
 * workout, or the next one this week, or the last one.
 */
export function CalendarRight(props: ProgramViewProps) {
  const { page, search } = props
  const { byWeekday, loading } = useThisWeek(page.program.id, page.today)
  const week = [...byWeekday.values()].sort((a, b) => a.day.localeCompare(b.day))
  const open = search.open ?? (week.find((entry) => entry.day >= page.today) ?? week.at(-1))?.id
  if (!open) {
    return <EmptyRecord title="Date" icon={<CalendarDaysIcon />} line="Nothing is planned this week." loading={loading} hideLabel="Hide the date" />
  }
  return <OpenDate key={open} {...props} id={open} />
}

function OpenDate({ page, go, id }: ProgramViewProps & { id: string }) {
  const version = useCalendarVersion()
  const actionsOf = useCalendarActions({ page, go })
  const [entry, setEntry] = React.useState<CalendarDay | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [retryAt, setRetryAt] = React.useState(0)
  const [moving, setMoving] = React.useState(false)

  React.useEffect(() => {
    let live = true
    loadCalendarDay(id).then(
      (next) => {
        if (!live) return
        setEntry(next)
        setError(null)
      },
      (failure: unknown) => {
        if (!live) return
        setEntry(null)
        setError(getFitnessErrorMessage(failure))
      }
    )
    return () => {
      live = false
    }
  }, [id, version, retryAt])

  if (!entry) {
    // An extra that was removed, or a date the week no longer has.
    const gone = error === FITNESS_ERRORS.scheduledNotFound
    return (
      <OpeningRecord
        title="Date"
        icon={<CalendarDaysIcon />}
        noun="date"
        error={gone ? null : error}
        onRetry={() => setRetryAt(Date.now())}
        gone={gone}
        onGone={() => go({ open: undefined }, { replace: true })}
      />
    )
  }
  const date = { icon: <CalendarIcon />, label: "Date", value: formatDay(entry.day) }
  const actions = actionsOf(entry)
  return (
    <RecordFrame
      avatar={<CalendarDaysIcon className="size-5 text-muted-foreground" />}
      title={entry.dayName}
      line={formatDay(entry.day)}
      status={{ label: SCHEDULE_STATUS[entry.status].label, dot: STATUS_DOT[TONES[entry.status]] }}
      hideLabel="Hide the date"
      body={
        <RecordDetails storageId="fitness-right-calendar-day">
          <PropertyRows>
            {canMove(entry) && !page.program.archived ? (
              <PropertyDayRow
                {...date}
                busy={moving}
                day={localDate(entry.day)}
                onPick={(picked) => {
                  if (!picked) return
                  setMoving(true)
                  void moveCalendarDay(entry, dayOfDate(picked)).finally(() => setMoving(false))
                }}
              />
            ) : (
              <PropertyFact {...date} />
            )}
            <PropertyFact icon={<InfoIcon />} label="Status" value={SCHEDULE_STATUS[entry.status].label} tip={STATUS_TIP[entry.status]} />
            {entry.lightWeek ? <PropertyFact icon={<FeatherIcon />} label="Week" value="Light week" /> : null}
            {entry.movedFrom ? <PropertyFact icon={<HistoryIcon />} label="Moved from" value={formatDay(entry.movedFrom)} /> : null}
          </PropertyRows>
          {entry.extra ? <p className="pt-2 text-xs text-muted-foreground">On this date only, not every week.</p> : null}
        </RecordDetails>
      }
      footer={actions.length ? <RecordFooter kind="fitness-date" defaults={["start", "skip"]} label={`More for ${entry.dayName}`} actions={actions} /> : undefined}
    />
  )
}

const STATUS_TIP: Partial<Record<ScheduleStatus, string>> = {
  paused: "This day falls in a pause. Resume the program to train on it.",
  skipped: "Skipped on purpose. It doesn't count as missed or end your weeks in a row.",
}
