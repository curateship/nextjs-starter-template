import * as React from "react"
import { createLink } from "@tanstack/react-router"

import { BoxDropdown, ChoiceDropdown, DayDropdown } from "@/components/shared/property-rows"
import { TextBox } from "@/components/shared/property-text-row"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * A table's values, changed in the table itself (Tyler, 30 Dec 2026: "ALL
 * tables col fields should be editable not just inbox table"). Whatever the
 * open record's Details lets an admin change is one of these in its column,
 * with the same choices and the same save. A click on one opens its choices and
 * never the row. A value nobody can set, such as the day somebody joined, stays
 * plain words.
 *
 * `label` is said to a screen reader and names the row: "Status of Jane". A
 * pick shows at once and goes back by itself if `onPick` ends with nothing
 * changed; the caller says why.
 */

/** The value as a button. It reaches 6px past its words, so they stay in line with the heading. */
const CellButton = React.forwardRef<HTMLButtonElement, React.ComponentProps<"button"> & { busy?: boolean }>(
  function CellButton({ className, busy = false, ...props }, ref) {
    return (
      <button
        ref={ref}
        type="button"
        aria-disabled={busy || undefined}
        className={cn(
          "-mx-1.5 flex min-h-7 max-w-[calc(100%+0.75rem)] cursor-pointer items-center gap-1 rounded-md px-1.5 text-left hover:bg-muted aria-disabled:opacity-60 aria-expanded:bg-muted",
          focusRingInset,
          className
        )}
        {...props}
      />
    )
  }
)

/** An empty cell, in every table. */
export const NoneCell = () => <span className="text-muted-foreground">None</span>

/** Another record named in a cell. A click on the name opens that record, and anywhere else on the row opens the row's own. A long name is cut before it pushes the table past its panel. */
export const LinkCell = createLink(
  React.forwardRef<HTMLAnchorElement, React.ComponentProps<"a">>(function LinkCell({ className, ...props }, ref) {
    return (
      <a
        ref={ref}
        className={cn("block w-fit max-w-48 truncate rounded-sm hover:text-foreground @4xl:max-w-96 hover:underline hover:underline-offset-2", focusRingInset, className)}
        {...props}
      />
    )
  })
)

/** What was picked, shown until the save has answered. */
function usePicked<Value>(value: Value, onPick: (value: Value) => Promise<unknown> | void) {
  const [picked, setPicked] = React.useState<{ value: Value } | null>(null)
  const pick = async (next: Value) => {
    setPicked({ value: next })
    try {
      await onPick(next)
    } finally {
      setPicked(null)
    }
  }
  return { shown: picked ? picked.value : value, busy: picked !== null, pick: (next: Value) => void pick(next) }
}

/** One of a few choices, the current one ticked. What a pick does is explained in Details, not here. */
export function ChoiceCell<Value extends string>({
  label,
  value,
  options,
  onPick,
  empty,
  onOpen,
  children,
}: {
  label: string
  value: Value
  options: { value: Value; label: React.ReactNode }[]
  onPick: (value: Value) => Promise<unknown> | void
  /** Said while there is nothing to choose yet. */
  empty?: string
  onOpen?: () => void
  /** The value as the column draws it. */
  children: (value: Value) => React.ReactNode
}) {
  const { shown, busy, pick } = usePicked(value, onPick)
  return (
    <ChoiceDropdown
      options={options}
      selected={shown}
      onPick={(next) => pick(next as Value)}
      empty={empty}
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
  onPick,
  children,
}: {
  label: string
  day: Date | null
  /** Takes the day away: "Clear the date". */
  clearLabel: string
  onPick: (day: Date | null) => Promise<unknown> | void
  children: (day: Date | null) => React.ReactNode
}) {
  const { shown, busy, pick } = usePicked(day, onPick)
  return (
    <DayDropdown day={shown} label={label} clearLabel={clearLabel} busy={busy} align="start" onPick={pick}>
      {() => (
        <CellButton aria-label={label} busy={busy} className="text-muted-foreground">
          {children(shown)}
        </CellButton>
      )}
    </DayDropdown>
  )
}

/** Anything with a small box of its own, such as tags. */
export function BoxCell({ label, children, box }: { label: string; children: React.ReactNode; box: React.ReactNode }) {
  return (
    <BoxDropdown label={label} align="start" trigger={() => <CellButton aria-label={label}>{children}</CellButton>}>
      {box}
    </BoxDropdown>
  )
}

/** A typed value. Leaving the field or Enter saves it, and Escape keeps the old words. */
export function TextCell({
  label,
  children,
  ...field
}: { label: string; children: React.ReactNode } & React.ComponentProps<typeof TextBox>) {
  return (
    <BoxCell label={label} box={<TextBox {...field} />}>
      {children}
    </BoxCell>
  )
}
