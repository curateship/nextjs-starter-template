import * as React from "react"

import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Exercise } from "@/lib/api/fitness/exercises"
import { changeBoard, type ProgramSummary } from "@/lib/api/fitness/programs"
import { WEEK_MONDAY_FIRST, WEEKDAY_NAMES } from "@/lib/fitness/dates"
import { routineTypeLabel } from "@/lib/fitness/routine-types"
import { usualSets } from "@/lib/fitness/usual-sets"

/**
 * Add to a day: the picked exercises go onto a weekday of one of the person's
 * programs, or into its Ideas, each with its usual sets and reps (Tyler,
 * 1 Jan 2027, pick 82). A program only takes its own routine type's.
 */
export function AddToDayView({
  exercises,
  programs,
  onAdded,
  ...dropdown
}: ActionView & { exercises: readonly Exercise[]; programs: readonly ProgramSummary[]; onAdded?: () => void }) {
  const id = React.useId()
  const type = exercises[0]?.routineType ?? "strength"
  const choices = programs.filter((program) => program.routineType === type && !program.archived)
  const [programId, setProgramId] = React.useState((choices.find((program) => program.isActive) ?? choices[0])?.id ?? "")
  const [place, setPlace] = React.useState("1")
  const [act, busy] = useProgramAction()

  async function add() {
    const items = exercises.map((exercise) => ({ exerciseId: exercise.id, ...usualSets(exercise, type === "calisthenics"), weightKg: 0 }))
    const done = await act(() =>
      changeBoard(place === "ideas" ? { action: "addIdeas", programId, items } : { action: "add", programId, weekday: Number(place), items })
    )
    if (!done) return
    onAdded?.()
    dropdown.onClose()
  }

  return (
    <DropdownView
      title={exercises.length === 1 ? `Add ${exercises[0].name}` : `Add ${exercises.length} exercises`}
      tip="Each goes in with its usual sets, reps and rest, at the end of its body part."
      back={dropdown.back}
      busy={busy}
      onLeave={dropdown.onLeave}
      onSubmit={choices.length ? () => void add() : undefined}
      footer={choices.length ? <FormButtons submitLabel="Add" busy={busy} onCancel={dropdown.onClose} /> : undefined}
    >
      {choices.length === 0 ? (
        <p className="text-sm text-muted-foreground">You have no {routineTypeLabel(type).toLowerCase()} program to add to. Make one with New program on Programs.</p>
      ) : (
        <>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-program`}>Program</Label>
            <Select value={programId} onValueChange={setProgramId}>
              <SelectTrigger id={`${id}-program`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {choices.map((program) => (
                  <SelectItem key={program.id} value={program.id}>
                    {program.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-place`}>Goes on</Label>
            <Select value={place} onValueChange={setPlace}>
              <SelectTrigger id={`${id}-place`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WEEK_MONDAY_FIRST.map((weekday) => (
                  <SelectItem key={weekday} value={String(weekday)}>
                    {WEEKDAY_NAMES[weekday]}
                  </SelectItem>
                ))}
                <SelectItem value="ideas">Ideas</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </>
      )}
    </DropdownView>
  )
}
