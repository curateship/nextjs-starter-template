import { CalendarIcon, ClockIcon, Loader2Icon, PauseIcon, PlayIcon, SunriseIcon } from "lucide-react"

import { DropdownView } from "@/components/shared/dropdown-view"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { pauseDatingApp, pauseEverything } from "@/lib/api/dating/apps"
import { datingErrorMessage } from "@/lib/dating/errors"
import { appName, type PauseOf } from "@/lib/dating/options"
import { dayWords } from "@/lib/dating/phone-clock"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

import { ActionRow, DropRow } from "./settings-rows"
import { dayKey } from "./words"

/** The dashboard reads again after a change in the ⋮. */
export type Changed = () => Promise<unknown>

export function pauseWords(until: string): string {
  return `Paused${until ? ` until ${dayWords(until)}` : ""}`
}

/** Pause, for one app or for everything, with when it ends at the right. */
export function PauseRow({ what, paused, until, onChanged }: { what: PauseOf; paused: boolean; until: string; onChanged: Changed }) {
  return (
    <DropRow
      id={`date-pause ${what}`}
      icon={<PauseIcon />}
      // An app's own view has its name on top already.
      label={what === "everything" ? pauseName(what) : "Pause"}
      value={paused ? pauseWords(until) : "Off"}
      empty={!paused}
      view={(leave) => <PauseView what={what} paused={paused} until={until} onLeave={leave} onChanged={onChanged} />}
    />
  )
}

function pauseName(what: PauseOf): string {
  return what === "everything" ? "Pause everything" : `Pause ${appName(what)}`
}

/** The day so many days from today, as it is kept: "2099-01-05". */
function dayFromNow(days: number): string {
  const day = new Date()
  day.setDate(day.getDate() + days)
  return dayKey(day)
}

/** How long to pause it, or Resume. */
function PauseView({ what, paused, until, onLeave, onChanged }: { what: PauseOf; paused: boolean; until: string; onLeave: () => void; onChanged: Changed }) {
  const [run, busy] = useAsyncAction(datingErrorMessage)
  const all = what === "everything"
  const set = (next: boolean, day = "") =>
    void run(async () => {
      await (all ? pauseEverything(next, day) : pauseDatingApp(what, next, day))
      await onChanged()
    }).then((ok) => ok && onLeave())
  const tomorrow = new Date()
  tomorrow.setHours(0, 0, 0, 0)
  tomorrow.setDate(tomorrow.getDate() + 1)
  return (
    <DropdownView
      title={pauseName(what)}
      back={false}
      tip="Paused, nothing swipes, nothing goes to the phone and the AI is not asked. A pause with a day ends by itself at 12:00 AM that day, on the phone's clock. Nothing starts swiping when it ends."
      busy={busy}
      flush
      footer={
        paused ? (
          <Button type="button" size="sm" disabled={busy} onClick={() => set(false)}>
            {busy ? <Loader2Icon className="animate-spin" /> : <PlayIcon />}
            {all ? "Resume everything" : "Resume"}
          </Button>
        ) : undefined
      }
      onLeave={onLeave}
    >
      {paused ? (
        <p className="p-3 text-sm">{pauseWords(until)}.</p>
      ) : (
        <div className="grid p-1.5">
          <ActionRow icon={<PauseIcon />} label="Pause until I click Resume" disabled={busy} onClick={() => set(true)} />
          <ActionRow icon={<SunriseIcon />} label="Until tomorrow" value={dayWords(dayFromNow(1))} disabled={busy} onClick={() => set(true, dayFromNow(1))} />
          <ActionRow icon={<ClockIcon />} label="For a week" value={dayWords(dayFromNow(7))} disabled={busy} onClick={() => set(true, dayFromNow(7))} />
          <p className="flex items-center gap-2 px-1.5 pt-2 text-sm text-muted-foreground">
            <CalendarIcon aria-hidden className="size-4" /> Or pick the day it ends
          </p>
          <Calendar mode="single" className="justify-self-center" disabled={busy || { before: tomorrow }} onSelect={(day) => day && set(true, dayKey(day))} />
        </div>
      )}
    </DropdownView>
  )
}
