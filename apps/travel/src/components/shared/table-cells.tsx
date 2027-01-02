import * as React from "react"
import { createLink } from "@tanstack/react-router"
import { ChevronDownIcon } from "lucide-react"

import { type ChoiceChange, makeAs, nameOfChange, usePicked } from "@/components/shared/picked-value"
import { BoxDropdown, ChoiceDropdown, DayDropdown } from "@/components/shared/property-rows"
import { TextBox } from "@/components/shared/property-text-row"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { HOVER_ARROW } from "@/lib/layout/hover-arrow"
import { cellBelow } from "@/lib/layout/table-stops"
import { showChangeError } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/**
 * A table's values, changed in the table itself (Tyler, 30 Dec 2026: "ALL
 * tables col fields should be editable not just inbox table"). Whatever the
 * open record's Details lets an admin change is one of these in its column,
 * with the same choices and the same save. A click on one opens its choices and
 * never the row. A value nobody can set, such as the day somebody joined, stays
 * plain words, and one that only looks as if it could be is a `FixedValue`.
 *
 * `label` is said to a screen reader and names the row: "Status of Jane". A
 * save that is refused is reported under it. A pick shows at once and goes back
 * by itself if `onPick` ends with nothing changed.
 */

/** Where the cells stand: each in its own column, or under the name of a table too narrow for columns. */
const CellPlace = React.createContext<"column" | "line">("column")

/** A value drawn under the name, where the table has no room for its column. Small words, with room round them for a finger. */
export function NarrowValue({ children }: { children: React.ReactNode }) {
  return <CellPlace.Provider value="line">{children}</CellPlace.Provider>
}

/** The value as a button. It reaches 6px before its words, so they stay in line with the heading, and its arrow stands in the 20px after them, so a value is not cut to make room for it. */
const CellButton = React.forwardRef<HTMLButtonElement, React.ComponentProps<"button"> & { busy?: boolean }>(
  function CellButton({ className, busy = false, children, ...props }, ref) {
    const inLine = React.useContext(CellPlace) === "line"
    return (
      <button
        ref={ref}
        type="button"
        data-cell=""
        aria-disabled={busy || undefined}
        className={cn(
          "flex cursor-pointer items-center gap-1 rounded-md text-left hover:bg-muted aria-disabled:opacity-60 aria-expanded:bg-muted",
          // Half of the 44px reaches over the space round the line, so the row grows by less.
          inLine ? "-my-2.5 min-h-11 max-w-full text-xs hover:bg-transparent" : "-mr-5 -ml-1.5 min-h-7 max-w-[calc(100%+1.625rem)] pr-0.5 pl-1.5",
          focusRingInset,
          className
        )}
        {...props}
      >
        <span className="flex min-w-0 items-center gap-1 truncate">
          {/* Bare words in a flex line are cut with no "…", so they get a box of their own. */}
          {typeof children === "string" ? <span className="truncate">{children}</span> : children}
        </span>
        {/* Its room is always kept, so no column moves as it shows (Tyler's polish pick, 1 Jan 2027). */}
        <ChevronDownIcon aria-hidden className={cn("size-3.5 shrink-0 text-muted-foreground", HOVER_ARROW)} />
      </button>
    )
  }
)

/** A value that is changed in a box the list itself opens, such as a day asked for with its status. */
export function OpenCell({ label, className, onOpen, children }: { label: string; className?: string; onOpen: () => void; children: React.ReactNode }) {
  return (
    <CellButton aria-label={label} aria-haspopup="dialog" className={className} onClick={onOpen}>
      {children}
    </CellButton>
  )
}

/** An empty cell, in every table. */
export const NoneCell = () => <span className="text-muted-foreground">None</span>

/** An empty cell Details calls missing too: a gap that is worth filling, in the same words and colour (Tyler's polish pick, 1 Jan 2027). */
export const MissingCell = () => <span className="text-amber-700 dark:text-amber-300">Missing</span>

/** Another record named in a cell. A click on the name opens that record, and anywhere else on the row opens the row's own. A long name is cut before it pushes the table past its panel. */
export const LinkCell = createLink(
  React.forwardRef<HTMLAnchorElement, React.ComponentProps<"a">>(function LinkCell({ className, ...props }, ref) {
    return (
      <a
        ref={ref}
        data-cell=""
        className={cn("block w-fit max-w-48 truncate rounded-sm hover:text-foreground @4xl:max-w-96 hover:underline hover:underline-offset-2", focusRingInset, className)}
        {...props}
      />
    )
  })
)

/** One of a few choices, the current one ticked. What a pick does is explained in Details, not here. */
export function ChoiceCell<Value extends string>({
  label,
  value,
  options,
  onPick,
  ask,
  empty,
  make,
  onOpen,
  children,
}: ChoiceChange<Value>) {
  const { shown, busy, pick } = usePicked(label, value, onPick)
  return (
    <ChoiceDropdown
      label={nameOfChange(label)}
      options={options}
      selected={shown}
      onPick={(next) => void pick(next as Value)}
      ask={ask && ((next) => ask(next as Value))}
      empty={empty}
      make={make && { noun: make.noun, onMake: (name) => void makeAs(label, make, name) }}
      busy={busy}
      onOpen={onOpen}
    >
      {() => (
        <CellButton aria-label={label} busy={busy}>
          {children(shown)}
        </CellButton>
      )}
    </ChoiceDropdown>
  )
}

/** A day, picked from a month. */
export function DayCell({
  label,
  day,
  clearLabel,
  days,
  note,
  onPick,
  children,
}: {
  label: string
  day: Date | null
  /** Takes the day away: "Clear the date". Left out for a day the record can't be without. */
  clearLabel?: string
  onPick: (day: Date | null) => Promise<unknown> | void
  children: (day: Date | null) => React.ReactNode
} & Pick<React.ComponentProps<typeof DayDropdown>, "days" | "note">) {
  const { shown, busy, pick } = usePicked(label, day, onPick)
  return (
    <DayDropdown day={shown} label={nameOfChange(label)} clearLabel={clearLabel} days={days} note={note} busy={busy} align="start" onPick={(next) => void pick(next)}>
      {() => (
        <CellButton aria-label={label} busy={busy} className="text-muted-foreground">
          {children(shown)}
        </CellButton>
      )}
    </DayDropdown>
  )
}

/**
 * A value with a few boxes of its own, such as pay: an amount, a second one and
 * what it is by. Closing the box saves them together, and so does Enter. One
 * that can't be saved as it is keeps the old value and says why.
 */
export function FormCell<Draft>({
  label,
  value,
  problem,
  onSave,
  wide,
  box,
  children,
}: {
  label: string
  value: Draft
  /** Why what is typed can't be saved yet. */
  problem?: (draft: Draft) => string | null | undefined
  onSave: (draft: Draft) => Promise<unknown> | void
  wide?: boolean
  box: (draft: Draft, update: (patch: Partial<Draft>) => void) => React.ReactNode
  /** The value as the column draws it. */
  children: (value: Draft) => React.ReactNode
}) {
  const [draft, setDraft] = React.useState<Draft | null>(null)
  const { shown, saved, busy, pick } = usePicked(label, value, onSave)
  const close = () => {
    setDraft(null)
    if (draft === null || JSON.stringify(draft) === JSON.stringify(saved)) return
    const why = problem?.(draft)
    if (why) showChangeError(nameOfChange(label), `${nameOfChange(label)} was not changed. ${why}`)
    else void pick(draft)
  }
  return (
    <BoxDropdown
      label={nameOfChange(label)}
      align="start"
      wide={wide}
      busy={busy}
      open={draft !== null}
      onOpenChange={(open) => (open ? setDraft(saved) : close())}
      trigger={() => (
        <CellButton aria-label={label} busy={busy}>
          {children(shown)}
        </CellButton>
      )}
    >
      <form
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          close()
        }}
      >
        {box(draft ?? saved, (patch) => setDraft((was) => ({ ...(was ?? saved), ...patch })))}
        {/* Enter in a form of several boxes needs a button to press. */}
        <button type="submit" className="sr-only" tabIndex={-1}>
          Save
        </button>
      </form>
    </BoxDropdown>
  )
}

/** Anything with a small box of its own, such as tags. */
export function BoxCell({ label, className, children, box }: { label: string; className?: string; children: React.ReactNode; box: React.ReactNode }) {
  return (
    <BoxDropdown
      label={nameOfChange(label)}
      align="start"
      trigger={() => (
        <CellButton aria-label={label} className={className}>
          {children}
        </CellButton>
      )}
    >
      {box}
    </BoxDropdown>
  )
}

/**
 * A typed value. Leaving the field saves it and Escape keeps the old words.
 * Enter saves it and opens the same value one row down, so a column of prices
 * can be typed in one go (Tyler's polish pick, 1 Jan 2027). One that is refused
 * stays open with what was typed.
 */
export function TextCell({
  label,
  value,
  onCommit,
  children,
  ...field
}: {
  label: string
  value: string
  /** Trimmed, and only when it changed. False, or a save that ends in false, keeps the old words. */
  onCommit: (value: string) => Promise<unknown> | boolean | void
  /** The value as the column draws it. Handed the typed words while they are on their way. */
  children: React.ReactNode | ((value: string) => React.ReactNode)
} & Omit<React.ComponentProps<typeof TextBox>, "value" | "onCommit" | "onType" | "onEnter" | "multiline">) {
  const [open, setOpen] = React.useState(false)
  const buttonRef = React.useRef<HTMLButtonElement>(null)
  const wentOn = React.useRef(false)
  // The words last sent while the box is open, so closing it after Enter doesn't send them twice.
  const sent = React.useRef<string | null>(null)
  const { shown, saved, busy, pick } = usePicked<string>(label, value, async (next) => onCommit(next))

  const send = (next: string): Promise<boolean> => {
    if (next === (sent.current ?? saved.trim())) return Promise.resolve(true)
    sent.current = next
    return new Promise((resolve) => {
      void pick(next, () => resolve(true)).then((answer) => {
        if (answer === false) sent.current = null
        resolve(answer !== false)
      })
    })
  }
  const enter = async (next: string) => {
    if (!(await send(next))) return
    const below = buttonRef.current && cellBelow(buttonRef.current)
    wentOn.current = Boolean(below)
    setOpen(false)
    below?.focus()
    below?.click()
  }

  return (
    <BoxDropdown
      label={nameOfChange(label)}
      align="start"
      open={open}
      onOpenChange={(next) => {
        if (next) sent.current = null
        setOpen(next)
      }}
      onCloseAutoFocus={(event) => {
        // The next row's box has the keyboard already.
        if (wentOn.current) event.preventDefault()
        wentOn.current = false
      }}
      trigger={() => (
        <CellButton ref={buttonRef} aria-label={label} busy={busy}>
          {typeof children === "function" ? children(shown) : children}
        </CellButton>
      )}
    >
      <TextBox {...field} value={saved} onCommit={(next) => void send(next)} onEnter={(next) => void enter(next)} />
    </BoxDropdown>
  )
}
