import * as React from "react"
import { Loader2Icon, SparklesIcon } from "lucide-react"

import { AiDropdown, AiReading, AiRefused, kept } from "@/components/travel/ai-dropdown"
import { useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useAiAnswer } from "@/components/travel/use-ai-answer"
import { useDayLabel } from "@/components/travel/use-day-label"
import { useTripAction } from "@/components/travel/use-trip-action"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createPlan, suggestAtTime, type TimeIdea } from "@/lib/api/travel/trip-draft"
import { formatTime, formatTimeRange } from "@/lib/travel/board"
import { todaysDay } from "@/lib/travel/dates"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { showErrorToast } from "@/lib/toast/error-toast"

export type SuggestAt = { day: number; startTime: string }

/**
 * Suggest something, from a time's right-click on the Board (Travel features
 * 9, part 152): the AI names three things that fit what is free from then on,
 * near what is on either side. The line says what to look for, such as
 * "coffee", and may stay empty (part 153); it is still there for Ask again.
 * Nothing is saved until Add on one of them.
 */
export const SuggestTime = kept(Something)

function Something({
  open,
  at: { day, startTime },
  onClose,
  onDone,
  onAdded,
}: {
  open: boolean
  at: SuggestAt
  onClose: () => void
  onDone: () => void
  onAdded: (id: string) => void
}) {
  const { page, typesById, refresh } = useTrip()
  const { trip } = page
  const dayLabel = useDayLabel()
  const id = React.useId()
  const { answer, reason, reading, ask } = useAiAnswer<{ items: TimeIdea[] }>()
  const [run, busy] = useTripAction(getTravelErrorMessage)
  const [wish, setWish] = React.useState("")
  // The one being added, whose button spins.
  const [adding, setAdding] = React.useState<TimeIdea | null>(null)
  const suggest = () => void ask(() => suggestAtTime(trip.id, day, startTime, wish.trim()))

  async function add(idea: TimeIdea) {
    setAdding(idea)
    let made: string | undefined
    const ok = await run(async () => {
      const { reason: _why, ...item } = idea
      made = (await createPlan(trip.id, [item])).created[0]
      await refresh()
    })
    setAdding(null)
    if (!ok) return
    if (!made) {
      // Google knew it as a place the trip has under another name.
      showErrorToast(`${idea.title} is already on the trip.`)
      return
    }
    onDone()
    onAdded(made)
  }

  return (
    <AiDropdown
      open={open}
      title="Suggest something"
      tip={`${dayLabel(day, trip.startDate, todaysDay(trip))}, from ${formatTime(startTime)}. AI suggests three things that fit the free time, near what's before and after.`}
      answered={answer !== null}
      reading={reading}
      busy={busy}
      onAsk={suggest}
      onClose={onClose}
      onDone={onDone}
      action={
        reading || reason || answer ? null : (
          <Button type="button" size="sm" disabled={busy} onClick={suggest}>
            <SparklesIcon className="size-4" />
            Suggest
          </Button>
        )
      }
    >
      <div className="grid gap-2">
        <Label htmlFor={id}>What do you feel like?</Label>
        <Input
          id={id}
          autoFocus
          value={wish}
          maxLength={200}
          placeholder="Coffee, a museum, or anything"
          onChange={(event) => setWish(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return
            event.preventDefault()
            if (!reading && !busy) suggest()
          }}
        />
      </div>
      {reading ? (
        <AiReading>Finding three ideas.</AiReading>
      ) : reason ? (
        <AiRefused reason={reason} onAsk={suggest} />
      ) : answer ? (
        <ul className="grid gap-2">
          {answer.items.map((idea) => (
            <li key={idea.title} className="flex items-start gap-3 rounded-lg border p-3">
              <ActivityTypeIcon type={idea.typeId ? typesById.get(idea.typeId) : null} className="mt-0.5" />
              <div className="grid min-w-0 flex-1 gap-0.5">
                <p className="text-sm font-medium break-words">{idea.title}</p>
                <p className="text-xs text-muted-foreground tabular-nums">{formatTimeRange(idea.startTime, idea.durationMinutes)}</p>
                {idea.reason ? <p className="text-xs text-muted-foreground">{idea.reason}</p> : null}
              </div>
              <Button type="button" variant="outline" size="sm" disabled={busy} aria-label={`Add ${idea.title}`} onClick={() => void add(idea)}>
                {adding === idea ? <Loader2Icon className="size-4 animate-spin" /> : null}
                Add
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </AiDropdown>
  )
}
