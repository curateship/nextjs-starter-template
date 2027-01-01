import * as React from "react"

import { WeightBox } from "@/components/fitness/number-box"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { EffortPicker } from "@/components/fitness/workout/finish-view"
import { FormButtons, FormSection } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { FieldLabel } from "@/components/ui/field-label"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { sendCheckIn } from "@/lib/api/fitness/check-ins"
import { CHECK_IN_SCORES, type CheckInScoreKey } from "@/lib/fitness/check-in"
import { addDays, formatDay, formatWeekDate, type Day } from "@/lib/fitness/dates"
import type { WeightUnit } from "@/lib/fitness/weights"

type Scores = Record<CheckInScoreKey, number | null>

const NO_SCORES: Scores = { sleep: null, stress: null, training: null }

/** "Mon, Oct 19 to Sun, Oct 25", the week a check-in answers for. A year is said once, unless the week runs over two. */
export const checkInWeekWords = (week: Day) => {
  const end = addDays(week, 6)
  return `${week.slice(0, 4) === end.slice(0, 4) ? formatWeekDate(week) : formatDay(week)} to ${formatDay(end)}`
}

/**
 * The weekly check-in, in a dropdown from its button (Tyler, 21 Oct 2026:
 * bodyweight, sleep, stress and how training felt, each 1 to 5, and a note).
 * Every answer can stay empty.
 */
export function CheckInView({ week, unit, ...dropdown }: ActionView & { week: Day; unit: WeightUnit }) {
  const [weightKg, setWeightKg] = React.useState<number | null>(null)
  const [scores, setScores] = React.useState<Scores>(NO_SCORES)
  const [note, setNote] = React.useState("")
  const [act, busy] = useProgramAction()
  const id = React.useId()
  const dirty = weightKg !== null || Object.values(scores).some((value) => value !== null) || note.trim() !== ""
  return (
    <DropdownView
      title="Weekly check-in"
      tip={`For ${checkInWeekWords(week)}. Your coach gets it straight away.`}
      back={dropdown.back}
      dirty={dirty}
      busy={busy}
      onLeave={dropdown.onLeave}
      onSubmit={() => void act(() => sendCheckIn({ weightKg, ...scores, note })).then((done) => done && dropdown.onClose())}
      footer={<FormButtons submitLabel="Send check-in" busy={busy} onCancel={dropdown.onClose} />}
    >
      <FormSection title="Bodyweight">
        <div className="grid gap-2">
          <FieldLabel htmlFor={`${id}-weight`} hint="It's saved as today's weigh-in too.">
            This morning
          </FieldLabel>
          <WeightBox id={`${id}-weight`} label="This morning" labelled body valueKg={weightKg} unit={unit} onCommit={setWeightKg} />
        </div>
      </FormSection>
      <FormSection title="The week">
        {CHECK_IN_SCORES.map((question) => (
          <div key={question.key} className="grid gap-2">
            <span id={`${id}-${question.key}`} className="text-sm font-medium">
              {question.label}
            </span>
            <EffortPicker
              max={5}
              labelId={`${id}-${question.key}`}
              value={scores[question.key]}
              onChange={(value) => setScores((was) => ({ ...was, [question.key]: value }))}
            />
            <p className="flex justify-between text-xs text-muted-foreground">
              <span>1 is {question.low.toLowerCase()}</span>
              <span>5 is {question.high.toLowerCase()}</span>
            </p>
          </div>
        ))}
      </FormSection>
      <FormSection title="Note">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-note`}>Anything your coach should know</Label>
          <Textarea
            id={`${id}-note`}
            rows={2}
            maxLength={1000}
            placeholder="Knee felt better by Thursday"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
      </FormSection>
    </DropdownView>
  )
}
