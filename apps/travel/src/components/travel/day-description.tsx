import * as React from "react"

import { DayPick } from "@/components/travel/day-pick"
import type { DayDescriptions } from "@/components/travel/use-shared-descriptions"
import { Button } from "@/components/ui/button"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { daySpan } from "@/lib/travel/trip-days"

/**
 * The day's description, written in place (task "Misc": "Remove clicking the title dropdown instead add
 * inline discription there"). It saves when it's left or on Enter, and Escape puts it back. While it is written, a
 * button under it shows it on more days (Travel features 9, part 104), and the last day it is on has a grip that pulls
 * it over the days beside it (part 105). `writing` is whether its box is open. The day's "+" opens it too, which is how a
 * day with none gets one: nothing stands in for it (Tyler, 27 Dec 2026: "remove the add discription quick edit").
 */
export function DayDescription({
  day,
  note,
  descriptions,
  writing,
  onWriting,
}: {
  day: number
  note: string
  descriptions: DayDescriptions | null
  writing: boolean
  onWriting: (writing: boolean) => void
}) {
  const [sharing, setSharing] = React.useState(false)
  // Asking for the last day can come before the words just typed are back from their save.
  if (!note && !writing && !sharing) return null
  if (!descriptions) return note ? <p className="line-clamp-2 px-1 text-xs break-words text-muted-foreground">{note}</p> : null
  const days = descriptions.daysOf(day)
  const shared = days.length > 1
  return (
    <Popover open={sharing} onOpenChange={setSharing}>
      <PopoverAnchor asChild>
        <div className="relative mt-0.5 grid px-1">
          <InlineText
            label={`Day ${day}'s description`}
            value={note}
            placeholder="Add a description"
            maxLength={200}
            onSave={(next) => descriptions.write(day, next)}
            more={shared ? `On ${daySpan(days)}` : day < descriptions.tripDays ? "Show on more days" : null}
            onMore={() => setSharing(true)}
            writing={writing}
            onWriting={onWriting}
          />
          {shared && days.at(-1) === day ? (
            <div
              aria-hidden
              data-stretch=""
              onPointerDown={(event) => descriptions.grab(event, day)}
              className="group/stretch absolute inset-y-0 -right-1.5 flex w-3 cursor-ew-resize justify-center py-0.5 [@media(hover:none)]:hidden"
            >
              <span className="w-0.5 rounded-full bg-muted-foreground/50 group-hover/stretch:bg-foreground" />
            </div>
          ) : null}
        </div>
      </PopoverAnchor>
      <PopoverContent align="start" className="w-64">
        <LastDay
          days={days}
          onPick={(last) => {
            setSharing(false)
            descriptions.stretch(day, last)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

/** The last day a description shows on. */
function LastDay({ days, onPick }: { days: readonly number[]; onPick: (last: number) => void }) {
  const id = React.useId()
  const [first] = days
  // On one day so far, so it offers the next one.
  const [last, setLast] = React.useState(days.length > 1 ? days.at(-1)! : first + 1)
  return (
    <div className="grid gap-3">
      <DayPick id={id} label="Last day" from={first} value={last} onPick={setLast} />
      <Button type="button" onClick={() => onPick(last)}>
        Show on {daySpan([first, last])}
      </Button>
    </div>
  )
}

type InlineTextProps = {
  label: string
  value: string
  placeholder: string
  maxLength: number
  onSave: (next: string) => Promise<boolean>
  more: string | null
  onMore: () => void
  writing: boolean
  onWriting: (writing: boolean) => void
}

/**
 * A short piece of text written in place: shown as text, and a box to type in
 * once clicked.
 */
function InlineText(props: InlineTextProps) {
  const { label, value, writing, onWriting } = props
  if (writing) return <InlineBox {...props} />
  return (
    <button
      type="button"
      aria-label={`${label}: ${value}. Click to change it.`}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onClick={() => onWriting(true)}
      className="line-clamp-2 min-w-0 rounded-sm text-left text-xs break-words text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {value}
    </button>
  )
}

/**
 * The box it is typed in. It grows to show every word of it (Travel polish 4,
 * part 4), and closes once the save is in: a refused one leaves it open with
 * the words still in it (Travel polish 3, part 4). `more` is a button under
 * the box, which saves what is typed first.
 */
function InlineBox({ label, value, placeholder, maxLength, onSave, more, onMore, onWriting }: InlineTextProps) {
  const [draft, setDraft] = React.useState(value)
  const [saving, setSaving] = React.useState(false)
  // Enter saves, and leaving the box while that save runs mustn't save again.
  const pending = React.useRef(false)
  const box = React.useRef<HTMLTextAreaElement>(null)
  // The box opens with the cursor after the last word.
  React.useEffect(() => {
    box.current?.setSelectionRange(box.current.value.length, box.current.value.length)
  }, [])

  async function commit() {
    if (pending.current) return false
    const next = draft.trim()
    if (next !== value) {
      pending.current = true
      setSaving(true)
      const ok = await onSave(next)
      pending.current = false
      setSaving(false)
      if (!ok) return false
    }
    onWriting(false)
    return true
  }

  return (
    <div
      className="grid justify-items-start gap-1"
      // The column's heading drags the day; typing here mustn't start a drag.
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onBlur={(event) => (event.currentTarget.contains(event.relatedTarget) ? undefined : void commit())}
    >
      <textarea
        ref={box}
        autoFocus
        rows={1}
        aria-label={label}
        value={draft}
        maxLength={maxLength}
        placeholder={placeholder}
        readOnly={saving}
        aria-busy={saving}
        // One paragraph: a pasted line break becomes a space, and Enter saves.
        onChange={(event) => setDraft(event.target.value.replace(/\s*\n\s*/g, " "))}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault()
            void commit()
          }
          if (event.key === "Escape") {
            event.preventDefault()
            if (pending.current) return
            onWriting(false)
          }
        }}
        // Under the day's heading and bar, which stay at the top of the Board as it scrolls to this.
        className="block scroll-mt-20 field-sizing-content w-full min-w-0 resize-none rounded-sm border-0 bg-transparent p-0 text-xs break-words text-foreground outline-none ring-1 ring-ring/60"
      />
      {more && draft.trim() ? (
        <Button
          type="button"
          variant="link"
          size="xs"
          className="h-6 px-0"
          // The box keeps the keyboard, so clicking this doesn't save and close it first.
          onPointerDown={(event) => event.preventDefault()}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => void commit().then((saved) => (saved ? onMore() : undefined))}
        >
          {more}
        </Button>
      ) : null}
    </div>
  )
}
