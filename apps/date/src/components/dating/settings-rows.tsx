import * as React from "react"

import { PickMenuRow, PickRow } from "@/components/shared/notes/pick-rows"
import { Label } from "@/components/ui/label"
import { NumberField } from "@/components/ui/number-field"
import { Switch } from "@/components/ui/switch"
import { hourWords } from "@/lib/dating/phone-clock"
import { REPLY_PACE_WORDS, REPLY_PACES, SOONEST_REPLY_MINUTES, type DatingRules, type ReplyPace } from "@/lib/dating/settings"

/** The rows the ⋮'s You, Rules and Chat apps share. */

export const HOURS = Array.from({ length: 24 }, (_, hour) => ({ value: String(hour), label: hourWords(hour) }))

/** A switch as a row of a grouped list: its name on the left, muted, the switch on the right. */
export function SwitchRow({ id, label, checked, onCheckedChange }: { id: string; label: string; checked: boolean; onCheckedChange: (on: boolean) => void }) {
  return (
    <div className="flex min-h-11 items-center gap-3 px-3 py-2 text-sm">
      <Label htmlFor={id} className="min-w-0 flex-1 font-normal text-muted-foreground">
        {label}
      </Label>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  )
}

/** A short line under a group's list, for what a field needs said. */
export function GroupNote({ children }: { children: React.ReactNode }) {
  return <p className="px-0.5 text-xs text-muted-foreground">{children}</p>
}

/** The first words of a typed value, or None. */
export function shortWords(text: string): { value: string; empty: boolean } {
  const trimmed = text.trim()
  return trimmed ? { value: trimmed, empty: false } : { value: "None", empty: true }
}

/** What every app's Rules have, a dating app's and a chat app's. `id` is the app's own, so two apps never share a field's name. */
type RuleRowProps = {
  id: string
  values: DatingRules
  set: (patch: Partial<DatingRules>, at?: "now" | "soon") => void
  commit: () => void
}

/**
 * Two numbers that have to fit each other, in the box their row opens: "Reply
 * after" and Ages. One that does not fit the other yet is left alone until the
 * box closes, since the other may be about to change (part 28 of
 * "features/13").
 */
export function PairBox({ onOpen, children }: { /** Gives back what to do when it closes. */ onOpen: () => () => void; children: React.ReactNode }) {
  React.useEffect(() => onOpen(), [onOpen])
  return <div className="grid grid-cols-2 gap-3">{children}</div>
}

/** Whether the AI sends by itself, how long after theirs, and how that wait is picked. Never sooner than 5 minutes (Tyler, 24 Dec 2026: "Minimum wait is 5 min"). */
export function ReplyRows({ id, values, set, commit, openPair }: RuleRowProps & { openPair: () => () => void }) {
  return (
    <>
      <SwitchRow id={`${id}-automate`} label="The AI sends replies by itself" checked={values.automate} onCheckedChange={(on) => set({ automate: on }, "now")} />
      <PickRow label="Reply after" value={`${values.replyDelayMin} to ${values.replyDelayMax} min`}>
        <PairBox onOpen={openPair}>
          <NumberField
            id={`${id}-delay-min`}
            label="Soonest, in minutes"
            value={values.replyDelayMin}
            min={SOONEST_REPLY_MINUTES}
            max={1_440}
            onChange={(value) => set({ replyDelayMin: value })}
            onCommit={commit}
          />
          <NumberField
            id={`${id}-delay-max`}
            label="Latest, in minutes"
            value={values.replyDelayMax}
            min={SOONEST_REPLY_MINUTES}
            max={1_440}
            onChange={(value) => set({ replyDelayMax: value })}
            onCommit={commit}
          />
        </PairBox>
        <p className="text-xs text-muted-foreground">Counted from when Date read their newest message. Never under {SOONEST_REPLY_MINUTES} minutes.</p>
      </PickRow>
      <PickMenuRow
        label="Reply pace"
        value={REPLY_PACE_WORDS[values.replyPace]}
        options={REPLY_PACES.map((pace) => ({ value: pace, label: REPLY_PACE_WORDS[pace] }))}
        selected={values.replyPace}
        onPick={(pace) => set({ replyPace: pace as ReplyPace }, "now")}
      />
    </>
  )
}

/** How many messages an hour go out on an app, and the hours the phone leaves it alone. */
export function MessageLimitRows({ id, values, set, commit }: RuleRowProps) {
  return (
    <>
      <PickRow label="Messages an hour" value={String(values.messagesPerHour)}>
        <NumberField id={`${id}-messages-hour`} label="Messages an hour" value={values.messagesPerHour} min={1} max={100} onChange={(value) => set({ messagesPerHour: value })} onCommit={commit} />
      </PickRow>
      <PickMenuRow label="Quiet from" value={hourWords(values.quietStart)} options={HOURS} selected={String(values.quietStart)} onPick={(hour) => set({ quietStart: Number(hour) }, "now")} />
      <PickMenuRow label="Quiet until" value={hourWords(values.quietEnd)} options={HOURS} selected={String(values.quietEnd)} onPick={(hour) => set({ quietEnd: Number(hour) }, "now")} />
    </>
  )
}
