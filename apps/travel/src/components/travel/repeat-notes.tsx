import { ActivityNotes } from "@/components/travel/activity-notes"
import { RecordNotes } from "@/components/travel/place-details"
import { SavingDocument } from "@/components/travel/saving-document"
import { useTrip } from "@/components/travel/trip-context"
import type { DayTicks } from "@/components/travel/use-day-ticks"
import { useTripAction } from "@/components/travel/use-trip-action"
import { saveRepeatDays } from "@/lib/api/travel/repeats"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import type { RepeatCard } from "@/lib/travel/repeat-cards"
import type { RepeatDayPatch } from "@/lib/travel/repeat-schemas"

const NONE: string[] = []

/**
 * An open repeat's notes (Travel features 9, parts 123 and 124): its own, the
 * same on every day but for the ticks of a checklist, which start empty each
 * day, and under them the notes of the day it is open on. Each empty box says
 * which days it is for (Tyler, 1 Jan 2027, of "Notes for this day": "i dont
 * understand what this is").
 */
export function RepeatNotes({ card, readOnly, writing }: { card: RepeatCard; readOnly: boolean; writing: boolean }) {
  const { page, refreshTrip, readOnly: noSignal } = useTrip()
  const { trip } = page
  const { repeat, run } = card
  const [act] = useTripAction(getTravelErrorMessage)
  const saveDay = (patch: RepeatDayPatch) =>
    act(async () => {
      await saveRepeatDays({ repeatId: repeat.id, days: [{ day: run!.day, slot: run!.slot }], patch })
      await refreshTrip()
    })
  // With no day open there is nothing to tick a line for, so none can be.
  const ticks: DayTicks = { on: run?.row?.ticks ?? NONE, save: (marks) => (run ? saveDay({ ticks: marks.length ? marks : null }) : Promise.resolve(false)) }
  return (
    <RecordNotes writing={writing}>
      <ActivityNotes activity={card} readOnly={readOnly} ticks={ticks} />
      {run ? (
        <section aria-label={`Notes for Day ${run.day}`} className="grid gap-1 border-t pt-3">
          <h3 className="text-sm font-medium">Day {run.day} only</h3>
          <SavingDocument
            className="[&_.page-rte_.tiptap]:!pt-1"
            name={`${trip.id} ${repeat.id} ${run.day}-${run.slot}`}
            value={run.row?.notes ?? ""}
            placeholder={`Write something for Day ${run.day} only`}
            readOnly={noSignal}
            photoWords={trip.destination || trip.name}
            onSave={(notes) => saveDay({ notes })}
          />
        </section>
      ) : null}
    </RecordNotes>
  )
}
