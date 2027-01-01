import { useNavigate } from "@tanstack/react-router"
import { CalendarCheckIcon, CalendarDaysIcon, CalendarRangeIcon, CircleDotIcon, DumbbellIcon, GlobeIcon, TagIcon, UserIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { useCalendarVersion } from "@/components/fitness/program/calendar-version"
import { ProgramWeek } from "@/components/fitness/programs/program-week"
import { programState, recordStatus, StateWords } from "@/components/fitness/state-words"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyButton, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { ErrorRow } from "@/components/ui/error-row"
import { changeProgram, loadProgram, loadProgramCalendar, type ProgramSummary } from "@/lib/api/fitness/programs"
import { addDays, formatDay, weekStart, type Day } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { routineTypeLabel } from "@/lib/fitness/routine-types"
import { NONE } from "@/lib/fitness/words"
import { useLoad } from "@/lib/hooks/use-load"

const NAME_MAX = 80

/** A program's small picture, or a plain icon when it has none (Tyler, 1 Jan 2027, pick 56). */
export function ProgramPicture({ url }: { url: string | null }) {
  return url ? (
    <img src={url} alt="" loading="lazy" className="size-7 shrink-0 rounded-md object-cover" />
  ) : (
    <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
      <DumbbellIcon className="size-3.5" aria-hidden />
    </span>
  )
}

/**
 * The program picked on the Programs list (Tyler, 1 Jan 2027, pick 61): its
 * next workout, its week and how it stands. The footer has everything its own
 * ⋮ does, and Open program goes to its page.
 */
export function ProgramRecord({
  program,
  today,
  actions,
  act,
}: {
  program: ProgramSummary
  /** On the clock of whoever is looking. */
  today: Day
  actions: RecordAction[]
  act: (work: () => Promise<unknown>) => Promise<boolean>
}) {
  const navigate = useNavigate()
  const version = useCalendarVersion()
  const monday = weekStart(today)
  const read = useLoad(
    () => Promise.all([loadProgram(program.id), loadProgramCalendar(program.id, monday, addDays(monday, 6))]),
    getFitnessErrorMessage,
    { keys: [program.id, monday, version], remember: `fitness-program-week-${program.id}` }
  )
  const state = programState(program)
  const next = program.nextWorkout
  return (
    <RecordFrame
      avatar={program.avatarUrl ? { picture: <img src={program.avatarUrl} alt="" className="size-full object-cover" /> } : <DumbbellIcon aria-hidden />}
      title={program.name}
      // Nothing of its own, but the shell gives up the picture for the name only
      // in a header with actions, and at its narrowest this one lost the name.
      actions={<></>}
      status={recordStatus(state)}
      hideLabel="Hide the program"
      onRename={
        program.archived
          ? undefined
          : async (name) => {
              if (name.length > NAME_MAX) name = name.slice(0, NAME_MAX)
              if (!(await act(() => changeProgram({ action: "rename", programId: program.id, name })))) throw new Error("Not saved")
            }
      }
      body={
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
          <RecordDetails storageId="fitness-program-details">
            <PropertyRows>
              <PropertyFact icon={<CircleDotIcon />} label="Status" value={<StateWords state={state} />} />
              {next && !program.paused && !program.archived ? (
                <PropertyButton
                  icon={<CalendarCheckIcon />}
                  label="Next workout"
                  value={`${next.dayName}, ${formatDay(next.day)}`}
                  onClick={() => void navigate({ to: "/programs/$programId", params: { programId: program.id }, search: { view: "calendar", open: next.scheduledId } })}
                />
              ) : (
                <PropertyFact icon={<CalendarCheckIcon />} label="Next workout" value={NONE} tone="empty" />
              )}
              <PropertyFact icon={<CalendarDaysIcon />} label="Workout days" value={`${program.workoutDays} of 7`} />
              <PropertyFact icon={<TagIcon />} label="Routine type" value={routineTypeLabel(program.routineType)} />
              {read.data ? (
                <PropertyFact icon={<CalendarRangeIcon />} label="Runs for" value={read.data[0].program.weeks ? `${read.data[0].program.weeks} weeks` : "No end"} />
              ) : null}
              {program.shared ? <PropertyFact icon={<GlobeIcon />} label="Public page" value="On" /> : null}
              {program.builtBy ? <PropertyFact icon={<UserIcon />} label="Built by" value={program.builtBy} /> : null}
            </PropertyRows>
          </RecordDetails>
          <PanelCard icon={<CalendarDaysIcon />} storageId="fitness-program-week" title="This week">
            {read.error ? (
              <ErrorRow message={read.error} onRetry={read.retry} />
            ) : read.data ? (
              <ProgramWeek
                key={program.id}
                page={read.data[0]}
                days={read.data[1].days}
                onOpen={(day, open) => void navigate({ to: "/programs/$programId", params: { programId: program.id }, search: { day, open } })}
              />
            ) : (
              // As tall as the week it makes room for.
              <div className="h-28" />
            )}
          </PanelCard>
        </div>
      }
      footer={<RecordFooter kind="fitness-program" defaults={["open", "activate", "pause"]} label={`More for ${program.name}`} actions={actions} />}
    />
  )
}
