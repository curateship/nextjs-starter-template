import * as React from "react"
import { TrophyIcon } from "lucide-react"

import { rowMark, stepRows } from "@/components/fitness/open-rows"
import { Button } from "@/components/ui/button"
import type { RecordBroken } from "@/lib/api/fitness/progress"
import { countWords } from "@/lib/fitness/calisthenics"
import { formatDay } from "@/lib/fitness/dates"
import { formatWeight, type WeightUnit } from "@/lib/fitness/weights"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/** How many rows show before "Show more", and how many each click adds. */
const PAGE = 20

/** "82 kg once (was 80 kg)": the new mark and the one it beat. */
export function markWords(record: RecordBroken, unit: WeightUnit) {
  switch (record.kind) {
    case "heaviest":
      return `heaviest ${formatWeight(record.weightKg, unit)} (was ${formatWeight(record.previousKg ?? 0, unit)})`
    case "oneRepMax":
      return `${formatWeight(record.weightKg, unit)} once (was ${formatWeight(record.previousKg ?? 0, unit)})`
    case "mostReps":
      return record.measure === "load"
        ? `${record.reps} reps at ${formatWeight(record.weightKg, unit)} (was ${record.previousReps ?? 0})`
        : `${countWords(record.reps, record.measure)} (was ${record.previousReps ?? 0})`
  }
}

/**
 * Every record broken in this program's routine type, newest first (Tyler,
 * 21 Oct 2026): "Oct 18, Bench press, 82 kg once (was 80 kg)". "Once" is the
 * estimated one-rep max, the heaviest weight the person could likely lift
 * once. Clicking a row opens the workout it was broken in.
 */
export function RecordsTimeline({
  records,
  unit,
  onOpen,
}: {
  records: readonly RecordBroken[]
  unit: WeightUnit
  onOpen: (workoutId: string) => void
}) {
  const [shown, setShown] = React.useState(PAGE)
  return (
    <div className="grid">
      <ul className="divide-y" onKeyDown={stepRows}>
        {records.slice(0, shown).map((record) => (
          <li key={`${record.workoutId}-${record.exerciseId}-${record.kind}`}>
            <button
              type="button"
              {...rowMark}
              className={cn("flex w-full cursor-pointer items-start gap-3 px-4 py-2.5 text-left text-sm hover:bg-muted/60", focusRingInset)}
              onClick={() => onOpen(record.workoutId)}
            >
              <TrophyIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0">
                <span className="text-muted-foreground">{formatDay(record.day)}, </span>
                <span className="font-medium">{record.name}</span>, {markWords(record, unit)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {records.length > shown ? (
        <div className="border-t p-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => setShown(shown + PAGE)}>
            Show more
          </Button>
        </div>
      ) : null}
    </div>
  )
}
