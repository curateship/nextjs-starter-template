import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { CalendarRangeIcon, FlagIcon, RotateCcwIcon } from "lucide-react"

import { NumberLine } from "@/components/fitness/number-box"
import { calendarChanged } from "@/components/fitness/program/calendar-version"
import { useAutoSave, type ProgramPageData } from "@/components/fitness/program/program-data"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { MenuBand } from "@/components/shared/notes/menu-views"
import { Button } from "@/components/ui/button"
import { changeProgram } from "@/lib/api/fitness/programs"
import { formatDay } from "@/lib/fitness/dates"
import { programEndDay } from "@/lib/fitness/schedule"

/**
 * A program past its last week asks what's next: run it again with the weights
 * where they are, or end it, which archives it. While it runs, This week says
 * which week it is in.
 */
export function ProgramEnded({ data }: { data: ProgramPageData }) {
  const [act, busy] = useProgramAction()
  const [ending, setEnding] = React.useState(false)
  const { program } = data
  const end = programEndDay(data.strength.startDay, program.weeks)
  if (program.archived || !end || data.today <= end) return null

  return (
    <div className="grid gap-3 rounded-lg border bg-card p-3 text-sm">
      <div className="flex items-start gap-2">
        <FlagIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <div className="grid gap-0.5">
          <p className="font-medium">{program.weeks} weeks done</p>
          <p className="text-muted-foreground">
            The last week ended {formatDay(end)}, so nothing more is planned. Run it again or end it.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={busy} onClick={() => void act(() => changeProgram({ action: "runAgain", programId: program.id }))}>
          <RotateCcwIcon />
          Run it again
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setEnding(true)}>
          End program
        </Button>
      </div>
      <QuestionDropdown
        open={ending}
        onOpenChange={setEnding}
        title={`End ${program.name}?`}
        description="It's archived. Its workouts stay in History and keep counting toward records, and you can bring it back."
        confirmLabel="End program"
        loading={busy}
        onConfirm={() =>
          void act(() => changeProgram({ action: "archive", programId: program.id, archived: true })).then((done) => (done ? setEnding(false) : undefined))
        }
      />
    </div>
  )
}

/**
 * Program length in the program's ⋮: a set number of weeks, counted from its
 * start day, the same day training blocks count from. 0 runs for good, as every
 * program did before 21 Oct 2026.
 */
export function ProgramLengthBand({ data }: { data: ProgramPageData }) {
  const router = useRouter()
  const autoSave = useAutoSave()
  const [weeks, setWeeks] = React.useState(data.program.weeks ?? 0)
  const [shownWeeks, setShownWeeks] = React.useState(data.program.weeks)
  if (shownWeeks !== data.program.weeks) {
    setShownWeeks(data.program.weeks)
    setWeeks(data.program.weeks ?? 0)
  }
  const id = `program-weeks-${data.program.id}`

  function save(value: number, at: "soon" | "now") {
    setWeeks(value)
    autoSave[at]("program-weeks", async () => {
      await changeProgram({ action: "weeks", programId: data.program.id, weeks: value > 0 ? value : null })
      calendarChanged()
      await router.invalidate()
    })
  }

  const end = programEndDay(data.strength.startDay, weeks > 0 ? weeks : null)
  return (
    <MenuBand form storageId="fitness-program-length" icon={<CalendarRangeIcon />} title="Program length">
      <fieldset disabled={data.program.archived} className="contents">
        <NumberLine
          id={id}
          label="Weeks it runs, 0 for no end"
          hint={`Counted from ${formatDay(data.strength.startDay)}, the day it started. After the last week nothing more is planned, and you pick between running it again and ending it.`}
          value={weeks}
          min={0}
          max={104}
          onCommit={(value) => save(value, "soon")}
        />
        {end ? <p className="text-[13px] text-muted-foreground">The last day is {formatDay(end)}.</p> : null}
      </fieldset>
    </MenuBand>
  )
}
