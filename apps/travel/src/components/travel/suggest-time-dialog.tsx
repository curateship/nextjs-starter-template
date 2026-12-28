import * as React from "react"
import { Loader2Icon, SparklesIcon } from "lucide-react"

import { AiReading, AiRefused } from "@/components/travel/ai-window"
import { useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useAiAnswer } from "@/components/travel/use-ai-answer"
import { useDayLabel } from "@/components/travel/use-day-label"
import { useTripAction } from "@/components/travel/use-trip-action"
import { Button } from "@/components/ui/button"
import { DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FormDialog } from "@/components/ui/form-dialog"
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
export function SuggestTimeDialog({
  open,
  at: { day, startTime },
  onClose,
  onAdded,
}: {
  open: boolean
  at: SuggestAt
  onClose: () => void
  onAdded: (id: string) => void
}) {
  const { page, typesById, refresh } = useTrip()
  const { trip } = page
  const dayLabel = useDayLabel()
  const id = React.useId()
  const { answer, reason, reading, ask } = useAiAnswer<{ items: TimeIdea[] }>(open)
  const [run, busy] = useTripAction(getTravelErrorMessage)
  const [wish, setWish] = React.useState("")
  // Each opening starts with an empty line.
  const [wasOpen, setWasOpen] = React.useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (open) setWish("")
  }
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
    onClose()
    onAdded(made)
  }

  return (
    <FormDialog open={open} dirty={open && answer !== null} busy={busy} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Suggest something</DialogTitle>
            <DialogDescription>
              {dayLabel(day, trip.startDate, todaysDay(trip))}, from {formatTime(startTime)}. AI suggests three things that fit the free time, near what's before and after.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4">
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
                    <Button type="button" variant="outline" disabled={busy} aria-label={`Add ${idea.title}`} onClick={() => void add(idea)}>
                      {adding === idea ? <Loader2Icon className="size-4 animate-spin" /> : null}
                      Add
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={requestClose} disabled={busy}>
              Cancel
            </Button>
            {reading || reason ? null : (
              <Button type="button" disabled={busy} variant={answer ? "outline" : "default"} onClick={suggest}>
                {answer ? null : <SparklesIcon className="size-4" />}
                {answer ? "Ask again" : "Suggest"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      )}
    </FormDialog>
  )
}
