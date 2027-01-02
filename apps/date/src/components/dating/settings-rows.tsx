import * as React from "react"
import { CalendarClockIcon, GaugeIcon, MoonIcon, SendIcon, TimerIcon } from "lucide-react"

import { CharacterCount, isNearlyFull } from "@/components/shared/character-count"
import { DropdownView, DropdownViews, DropdownViewsContent } from "@/components/shared/dropdown-view"
import { MenuChoiceRow, MenuRow, MenuViewRow } from "@/components/shared/notes/menu-views"
import { MenuViewsContext } from "@/components/shared/notes/menu-views-context"
import { keepOpenForInnerBoxes } from "@/components/shared/notes/pick-rows"
import { BoxProblem } from "@/components/shared/box-problem"
import { Button } from "@/components/ui/button"
import { InfoTip } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NumberField } from "@/components/ui/number-field"
import { PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { hourWords } from "@/lib/dating/phone-clock"
import type { AnyApp } from "@/lib/dating/options"
import { REPLY_PACE_WORDS, REPLY_PACES, replyWaitWords, SOONEST_REPLY_MINUTES, type DatingRules, type ReplyPace } from "@/lib/dating/settings"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { dropdownRow } from "@/lib/layout/dropdown-look"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/** The rows the ⋮'s Settings and You, and each app's own view, share. */

/** An app's row in Settings, as something outside the ⋮ asks for it. */
export const appRow = (app: AnyApp) => `date-app ${app}`

const HOURS = Array.from({ length: 24 }, (_, hour) => ({ value: String(hour), label: hourWords(hour) }))

type RowLook = { id: string; icon: React.ReactNode; label: string; value?: React.ReactNode; empty?: boolean; disabled?: boolean }

/** The row something outside the ⋮ asked for, such as Overview's "Change like line". It opens its own box once it is drawn. */
export const AskedRowContext = React.createContext<{ row: string | null; onOpened: () => void } | null>(null)

/**
 * A row that drops a small box at its right edge, with the ⋮ still there
 * (Tyler, 1 Jan 2027: "Simple fields in the 3 dot dropdown does not need open
 * its own panel. Those are reserved for settings with a lot of options"). The
 * box is as wide as the row. What is in it is a `DropdownView` with no back
 * arrow, or for one field see `FieldRow`.
 */
export function DropRow({ id, view, ...look }: RowLook & { view: (leave: () => void) => React.ReactNode }) {
  const [open, setOpen] = React.useState(false)
  const rowRef = React.useRef<HTMLButtonElement>(null)
  const asked = React.useContext(AskedRowContext)
  const isAsked = asked?.row === id
  const onOpened = asked?.onOpened
  React.useEffect(() => {
    if (!isAsked) return
    // A frame later, once the ⋮ it stands in has its place.
    const frame = requestAnimationFrame(() => {
      rowRef.current?.scrollIntoView?.({ block: "nearest" })
      setOpen(true)
      onOpened?.()
    })
    return () => cancelAnimationFrame(frame)
  }, [isAsked, onOpened])
  const change = (next: boolean) => {
    // Leaving a field saves it, so closing first leaves the field being typed in.
    if (!next && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    setOpen(next)
  }
  return (
    <DropdownViews open={open} onOpenChange={change}>
      <PopoverTrigger asChild ref={rowRef}>
        <MenuRow {...look} />
      </PopoverTrigger>
      <DropdownViewsContent
        align="end"
        aria-label={look.label}
        style={{ width: "var(--radix-popover-trigger-width)" }}
        // A list opened from inside keeps it open. A click on another row of the ⋮ this one stands in shuts it.
        onInteractOutside={(event) => {
          const around = rowRef.current?.closest('[data-slot="popover-content"]')
          if (!(event.target instanceof Node && around?.contains(event.target))) keepOpenForInnerBoxes(event)
        }}
      >
        {view(() => change(false))}
      </DropdownViewsContent>
    </DropdownViews>
  )
}

/**
 * One setting in a small box under its row: its whole name, what it does behind
 * the "i", and its field, which saves by itself. A box that can have a button,
 * such as "Delete these hours", is a `DropdownView`, so the button is in the
 * grey footer (Tyler, 1 Jan 2027: "make sure bottom buttons in the 3 dot
 * dropdown are in the footer").
 */
export function FieldRow({
  title,
  tip,
  footer,
  children,
  ...row
}: RowLook & {
  /** What the box says at the top when the row's own name is too short for it: "Monthly cap, in dollars". */
  title?: string
  tip?: React.ReactNode
  /** The box's button. Null while a box that can have one has none, so the box looks the same either way. */
  footer?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <DropRow
      {...row}
      view={(leave) =>
        footer === undefined ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 overflow-y-auto p-3">
            <div className="flex items-center gap-1.5 text-sm font-medium">
              <span className="min-w-0">{title ?? row.label}</span>
              {tip ? <InfoTip about={title ?? row.label} tip={tip} /> : null}
            </div>
            {children}
          </div>
        ) : (
          <DropdownView title={title ?? row.label} tip={tip} back={false} footer={footer} onLeave={leave}>
            {children}
          </DropdownView>
        )
      }
    />
  )
}

/** A setting with a lot in it, such as a list. It takes the ⋮'s place under a back arrow. */
export function PanelRow({ tip, children, ...row }: RowLook & { tip?: React.ReactNode; children: React.ReactNode }) {
  return (
    <MenuViewRow
      {...row}
      view={(leave) => (
        <DropdownView title={row.label} tip={tip} onLeave={leave}>
          {children}
        </DropdownView>
      )}
    />
  )
}

/** A switch as a row: its icon and name on the left, the switch at the right. */
export function SwitchRow({ id, icon, label, tip, checked, onCheckedChange }: { id: string; icon: React.ReactNode; label: string; tip?: React.ReactNode; checked: boolean; onCheckedChange: (on: boolean) => void }) {
  return (
    <div className={cn(dropdownRow, "cursor-default gap-2 hover:bg-transparent")}>
      <RowIcon>{icon}</RowIcon>
      <Label htmlFor={id} className="min-w-0 font-normal">
        {label}
      </Label>
      {tip ? <InfoTip about={label} tip={tip} /> : null}
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} className="ml-auto" />
    </div>
  )
}

/** A row that does something at once. Nothing opens. */
export function ActionRow({ icon, label, value, disabled, onClick }: { icon: React.ReactNode; label: string; value?: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={cn(dropdownRow, focusRingInset, "gap-2 disabled:cursor-default disabled:opacity-60")}>
      <RowIcon>{icon}</RowIcon>
      <span className="shrink-0">{label}</span>
      {value ? <span className="min-w-0 flex-1 truncate text-right text-muted-foreground">{value}</span> : null}
    </button>
  )
}

function RowIcon({ children }: { children: React.ReactNode }) {
  return (
    <span aria-hidden className="grid size-4 shrink-0 place-items-center text-muted-foreground [&>svg]:size-4">
      {children}
    </span>
  )
}

/** A warning that has to be seen, so it is never behind an "i". */
export function RowWarning({ children }: { children: React.ReactNode }) {
  return <p className="px-1.5 py-1 text-xs text-destructive">{children}</p>
}

/** A panel asked for from outside the ⋮, such as an app's own. It opens once its tab is drawn. */
export function useOpenRow(row: string | null, onOpened: () => void) {
  const views = React.useContext(MenuViewsContext)
  const latest = React.useRef({ views, onOpened })
  useEffectBeforePaint(() => {
    latest.current = { views, onOpened }
  })
  useEffectBeforePaint(() => {
    if (!row) return
    latest.current.views?.show(row)
    latest.current.onOpened()
  }, [row])
}

/** The first words of a typed value, or None. */
export function shortWords(text: string): { value: string; empty: boolean } {
  const trimmed = text.trim()
  return trimmed ? { value: trimmed, empty: false } : { value: "None", empty: true }
}

/** How full a box is, once it nearly is. */
export function NearlyFull({ value, max }: { value: string; max: number }) {
  return isNearlyFull(value, max) ? <CharacterCount value={value} max={max} className="justify-self-end" /> : null
}

/** What every app's rules have, a dating app's and a chat app's. `id` is the app's own, so two apps never share a field's name. */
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

/** From one hour to another, the one way Date asks for hours: two lists of whole hours, where neither offers the other's. */
export function HoursPick({
  id,
  hours,
  from = "From",
  until = "Until",
  onPick,
}: {
  id: string
  /** Null while there are none yet. */
  hours: { start: number; end: number } | null
  from?: string
  until?: string
  onPick: (side: "start" | "end", hour: number) => void
}) {
  const list = (side: "start" | "end", label: string) => (
    <div className="grid gap-2">
      <Label htmlFor={`${id}-${side}`}>{label}</Label>
      <Select value={hours ? String(hours[side]) : ""} onValueChange={(hour) => onPick(side, Number(hour))}>
        <SelectTrigger id={`${id}-${side}`}>
          <SelectValue placeholder="Pick an hour" />
        </SelectTrigger>
        <SelectContent>
          {HOURS.filter((hour) => !hours || hour.value !== String(hours[side === "start" ? "end" : "start"])).map((hour) => (
            <SelectItem key={hour.value} value={hour.value}>
              {hour.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
  return (
    <div className="grid grid-cols-2 gap-3">
      {list("start", from)}
      {list("end", until)}
    </div>
  )
}

/** Likes a day, Dates a week and Pause swiping at: a number, or left empty for no limit, which all three start as (Tyler, 24 Dec 2026: "No limit until I set one"). */
export function LimitField({ id, label, max, value, onChange, onCommit }: { id: string; label: string; max: number; value: number | null; onChange: (value: number | null) => void; onCommit: () => void }) {
  const [text, setText] = React.useState(value === null ? "" : String(value))
  const [left, setLeft] = React.useState(false)
  const read = (typed: string): number | null | undefined => {
    if (!typed.trim()) return null
    const count = Number(typed)
    return Number.isInteger(count) && count >= 1 && count <= max ? count : undefined
  }
  const wrong = left && read(text) === undefined
  return (
    <div className="grid gap-2">
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        aria-label={label}
        min={1}
        max={max}
        value={text}
        placeholder="No limit"
        aria-invalid={wrong || undefined}
        aria-describedby={wrong ? `${id}-problem` : undefined}
        onChange={(event) => {
          setText(event.target.value)
          setLeft(false)
          const next = read(event.target.value)
          if (next !== undefined) onChange(next)
        }}
        onBlur={() => {
          setLeft(true)
          if (read(text) !== undefined) onCommit()
        }}
      />
      <BoxProblem id={id} words={wrong ? `Type a whole number from 1 to ${max.toLocaleString()}, or leave it empty for no limit. The last right one is still in use.` : undefined} />
    </div>
  )
}

/** Whether the AI sends by itself, how long after theirs, and how that wait is picked. Never sooner than 5 minutes (Tyler, 24 Dec 2026: "Minimum wait is 5 min"). */
export function ReplyRows({ id, values, set, commit, openPair }: RuleRowProps & { openPair: () => () => void }) {
  return (
    <>
      <SwitchRow id={`${id}-automate`} icon={<SendIcon />} label="Send by itself" tip="The AI sends its replies without waiting for your click." checked={values.automate} onCheckedChange={(on) => set({ automate: on }, "now")} />
      <FieldRow
        id={`${id}-delay`}
        icon={<TimerIcon />}
        label="Reply after"
        value={replyWaitWords(values.replyDelayMin, values.replyDelayMax)}
        tip={`Counted from when Date read their newest message. Never under ${SOONEST_REPLY_MINUTES} minutes.`}
      >
        <PairBox onOpen={openPair}>
          <NumberField id={`${id}-delay-min`} label="Soonest, in minutes" value={values.replyDelayMin} min={SOONEST_REPLY_MINUTES} max={1_440} onChange={(value) => set({ replyDelayMin: value })} onCommit={commit} />
          <NumberField id={`${id}-delay-max`} label="Latest, in minutes" value={values.replyDelayMax} min={SOONEST_REPLY_MINUTES} max={1_440} onChange={(value) => set({ replyDelayMax: value })} onCommit={commit} />
        </PairBox>
      </FieldRow>
      <MenuChoiceRow
        id={`${id}-pace`}
        icon={<GaugeIcon />}
        label="Reply pace"
        value={REPLY_PACE_WORDS[values.replyPace]}
        options={REPLY_PACES.map((pace) => ({ value: pace, label: REPLY_PACE_WORDS[pace] }))}
        selected={values.replyPace}
        onPick={(pace) => set({ replyPace: pace as ReplyPace }, "now")}
      />
    </>
  )
}

/** How long quiet hours picked from nothing are, until the other hour is changed. */
const QUIET_LENGTH = 6

/** How many messages an hour go out on an app, and the hours the phone leaves it alone. No quiet hours is kept as the same hour twice, as it always was. */
export function MessageLimitRows({ id, values, set, commit }: RuleRowProps) {
  const quiet = values.quietStart === values.quietEnd ? null : { start: values.quietStart, end: values.quietEnd }
  const pick = (side: "start" | "end", hour: number) => {
    const next = quiet ? { ...quiet, [side]: hour } : side === "start" ? { start: hour, end: (hour + QUIET_LENGTH) % 24 } : { start: (hour + 24 - QUIET_LENGTH) % 24, end: hour }
    set({ quietStart: next.start, quietEnd: next.end }, "now")
  }
  return (
    <>
      <FieldRow id={`${id}-messages`} icon={<CalendarClockIcon />} label="Messages an hour" value={String(values.messagesPerHour)}>
        <NumberField
          id={`${id}-messages-hour`}
          label="Messages an hour"
          labelClassName="sr-only"
          value={values.messagesPerHour}
          min={1}
          max={100}
          onChange={(value) => set({ messagesPerHour: value })}
          onCommit={commit}
        />
      </FieldRow>
      <FieldRow
        id={`${id}-quiet`}
        icon={<MoonIcon />}
        label="Quiet hours"
        value={quiet ? `${hourWords(quiet.start)} to ${hourWords(quiet.end)}` : "No quiet hours"}
        empty={!quiet}
        tip="Nothing happens on the phone inside these hours, on the phone's own clock."
        footer={
          quiet ? (
            <Button type="button" variant="outline" size="sm" onClick={() => set({ quietEnd: quiet.start }, "now")}>
              No quiet hours
            </Button>
          ) : null
        }
      >
        <HoursPick id={`${id}-quiet`} hours={quiet} onPick={pick} />
        {quiet ? null : <p className="text-xs text-muted-foreground">No quiet hours: the phone may work at any hour. Pick one and the other is filled in.</p>}
      </FieldRow>
    </>
  )
}
