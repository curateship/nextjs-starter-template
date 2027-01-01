import * as React from "react"
import { Loader2Icon, TrophyIcon } from "lucide-react"

import { FormSection } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { FinishSummary, PersonalRecord } from "@/lib/api/fitness/workouts"
import { plural } from "@/lib/format/plural"
import { countWords } from "@/lib/fitness/calisthenics"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { formatWeight, type WeightUnit } from "@/lib/fitness/weights"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { cn } from "@/lib/utils"

/**
 * Ten buttons for how hard the workout felt, 1 easy to 10 everything you had,
 * or five for a weekly check-in's scores. Clicking the picked one again
 * clears it, because the score is optional.
 */
export function EffortPicker({
  value,
  onChange,
  labelId,
  max = 10,
}: {
  value: number | null
  onChange: (effort: number | null) => void
  labelId: string
  max?: 5 | 10
}) {
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelId}
      className="@container"
    >
      {/* Ten in one row only where ten fit: this stands in a dropdown and in a side panel that can be 147px wide. */}
      <div className={cn("grid grid-cols-5 gap-1 @[12rem]:gap-2", max === 10 && "@[18rem]:grid-cols-10")}>
        {Array.from({ length: max }, (_, index) => index + 1).map((score) => (
          <Button
            key={score}
            type="button"
            role="radio"
            aria-checked={value === score}
            variant={value === score ? "default" : "outline"}
            className="min-w-0 px-0"
            onClick={() => onChange(value === score ? null : score)}
          >
            {score}
          </Button>
        ))}
      </div>
    </div>
  )
}

/**
 * Finish, in a dropdown from its button: how hard it was and a note, then what
 * the workout came to in the same dropdown. That one stays until it is
 * answered, since the workout on screen is over.
 */
export function FinishView({
  initialNote,
  openSets,
  unit,
  onFinish,
  onDone,
  ...dropdown
}: ActionView & {
  initialNote: string
  /** Working sets not ticked, which won't count. */
  openSets: number
  unit: WeightUnit
  onFinish: (input: { effort: number | null; note: string }) => Promise<FinishSummary>
  /** Done opens History with this workout picked; "Back to the week" returns to the day. */
  onDone: (to: "history" | "week") => void
}) {
  const [effort, setEffort] = React.useState<number | null>(null)
  const [note, setNote] = React.useState(initialNote)
  const [summary, setSummary] = React.useState<FinishSummary | null>(null)
  const [run, busy] = useAsyncAction(getFitnessErrorMessage)
  const effortLabelId = React.useId()
  const noteId = React.useId()
  if (summary) return <SummaryView summary={summary} unit={unit} onDone={onDone} />

  return (
    <DropdownView
      title="Finish workout"
      back={dropdown.back}
      dirty={effort !== null || note !== initialNote}
      busy={busy}
      onLeave={dropdown.onLeave}
      onSubmit={() => void run(async () => setSummary(await onFinish({ effort, note })))}
      footer={
        <>
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={dropdown.onClose}>
            Keep going
          </Button>
          <Button type="submit" size="sm" disabled={busy}>
            {busy ? <Loader2Icon className="animate-spin" /> : null}
            Finish workout
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted-foreground">
        {openSets > 0
          ? `${openSets} ${plural(openSets, "set")} ${openSets === 1 ? "isn't" : "aren't"} ticked. They won't count toward records or next time's weights.`
          : "Every set is ticked."}
      </p>
      <div className="grid gap-2">
        <span id={effortLabelId} className="text-sm font-medium">
          How hard was it?
        </span>
        <EffortPicker value={effort} onChange={setEffort} labelId={effortLabelId} />
        <p className="text-xs text-muted-foreground">1 is easy, 10 is everything you had. You can skip it.</p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={noteId}>Anything to remember</Label>
        <Textarea
          id={noteId}
          rows={2}
          maxLength={2000}
          placeholder="Slept badly, still hit every rep"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
    </DropdownView>
  )
}

function recordSentence(record: PersonalRecord, unit: WeightUnit) {
  if (record.kind === "mostReps" && record.measure !== "load") {
    const most = record.measure === "seconds" ? "Longest hold" : "Most reps"
    return `${most} on ${record.exerciseName}: ${countWords(record.reps, record.measure)}, up from ${record.previousReps ?? 0}.`
  }
  if (record.kind === "mostReps") {
    return `Most reps on ${record.exerciseName}: ${record.reps} at ${formatWeight(record.weightKg, unit)}, up from ${record.previousReps ?? 0}.`
  }
  const what = record.kind === "heaviest" ? "Heaviest" : "Best estimated one-rep max on"
  const name = record.kind === "heaviest" ? record.exerciseName.toLowerCase() : record.exerciseName
  return `${what} ${name}: ${formatWeight(record.weightKg, unit)}, up from ${formatWeight(record.previousKg ?? 0, unit)}.`
}

/** What the workout came to: time, sets, the total lifted, records and next time's weights. */
function SummaryView({
  summary,
  unit,
  onDone,
}: {
  summary: FinishSummary
  unit: WeightUnit
  onDone: (to: "history" | "week") => void
}) {
  const { minutes, setsDone, totalKg, records, weightChanges, stepChanges } = summary
  const parts = [`${minutes} ${plural(minutes, "minute")}`, `${setsDone} ${plural(setsDone, "set")}`]
  if (totalKg > 0) parts.push(`${formatWeight(totalKg, unit)} lifted in total`)
  return (
    <DropdownView
      title="Workout done"
      back={false}
      holdOpen
      onLeave={() => onDone("history")}
      footer={
        <>
          <Button type="button" variant="outline" size="sm" onClick={() => onDone("week")}>
            Back to the week
          </Button>
          <Button type="button" size="sm" onClick={() => onDone("history")}>
            Done
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted-foreground">{parts.join(", ")}.</p>
      <FormSection title="Records">
        {records.length > 0 ? (
          <ul className="grid gap-2 text-sm">
            {records.map((record) => (
              <li key={`${record.exerciseId}-${record.kind}`} className="flex items-start gap-2">
                <TrophyIcon className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <span>{recordSentence(record, unit)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No new records this time.</p>
        )}
      </FormSection>
      <FormSection title="Next time">
        {weightChanges.length + stepChanges.length > 0 ? (
          <ul className="grid gap-1 text-sm">
            {weightChanges.map((change) => (
              <li key={change.exerciseName}>
                {change.exerciseName} {change.toKg > change.fromKg ? "goes up" : "comes down"} to {formatWeight(change.toKg, unit)}, from{" "}
                {formatWeight(change.fromKg, unit)}.
              </li>
            ))}
            {stepChanges.map((change) => (
              <li key={change.exerciseName}>
                {change.toName
                  ? `${change.exerciseName} steps up to ${change.toName}, starting at ${countWords(change.reps, change.measure)}.`
                  : `${change.exerciseName} aims for ${countWords(change.reps, change.measure)} a set.`}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            {totalKg === 0 ? "Everything stays the same next time." : "The weights stay the same next time."}
          </p>
        )}
      </FormSection>
    </DropdownView>
  )
}
