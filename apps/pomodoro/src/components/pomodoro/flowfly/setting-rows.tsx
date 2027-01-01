import * as React from "react"

import { MenuChoiceRow, MenuRow } from "@/components/shared/notes/menu-views"
import { BoxDropdown } from "@/components/shared/property-rows"
import { InlineError } from "@/components/ui/inline-error"
import { FieldLabel } from "@/components/ui/field-label"
import { NumberField } from "@/components/ui/number-field"
import { Textarea } from "@/components/ui/textarea"

/**
 * The rows Flowfly's settings are made of in its left ⋮: a few answers drop
 * from the row, and a number or some words are typed in a small box under it
 * (Tyler, 1 Jan 2027: "Simple fields in the 3 dot dropdown does not need open
 * its own panel").
 */
type RowLook = {
  icon: React.ReactNode
  label: string
  /** Behind an "i". */
  tip?: string
}

const ON_OFF = [
  { value: "on", label: "On" },
  { value: "off", label: "Off" },
]

export function OnOffRow({ on, onChange, ...look }: RowLook & { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <MenuChoiceRow
      {...look}
      id={look.label}
      value={on ? "On" : "Off"}
      empty={!on}
      options={ON_OFF}
      selected={on ? "on" : "off"}
      onPick={(picked) => onChange(picked === "on")}
    />
  )
}

/** One of a few answers. `short` is said on the row where the whole answer has no room. */
export function PickRow({
  options,
  selected,
  onPick,
  ...look
}: RowLook & {
  options: readonly { value: string; label: string; short?: string; empty?: boolean }[]
  selected: string
  onPick: (value: string) => void
}) {
  const picked = options.find((option) => option.value === selected)
  return (
    <MenuChoiceRow
      {...look}
      id={look.label}
      // A background taken off the free list keeps its place here and says so.
      value={picked ? (picked.short ?? picked.label) : "No longer free"}
      empty={!picked || picked.empty}
      options={options.map(({ value, label }) => ({ value, label }))}
      selected={selected}
      onPick={onPick}
    />
  )
}

/** Whatever is typed in the small box that drops from its row. `onLeave` runs as it closes. */
export function BoxRow({
  icon,
  label,
  value,
  empty,
  open,
  onOpenChange,
  onLeave,
  children,
}: Omit<RowLook, "tip"> & {
  value: string
  empty?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onLeave?: () => void
  children: React.ReactNode
}) {
  return (
    <BoxDropdown
      label={label}
      align="end"
      open={open}
      onOpenChange={(next) => {
        onOpenChange?.(next)
        if (!next) onLeave?.()
      }}
      trigger={() => <MenuRow icon={icon} label={label} value={value} empty={empty} />}
    >
      {children}
    </BoxDropdown>
  )
}

/** A whole number. Enter saves it and shuts the box. */
export function NumberRow({
  icon,
  label,
  tip,
  name = label,
  shown,
  value,
  min,
  max,
  onChange,
  onLeave,
}: RowLook & {
  /** The field's whole name in the box, where the row's is cut short. */
  name?: string
  /** How the row says it, such as "25 min". */
  shown?: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
  onLeave: () => void
}) {
  const [open, setOpen] = React.useState(false)
  const id = React.useId()
  return (
    <BoxRow icon={icon} label={label} value={shown ?? value.toLocaleString()} open={open} onOpenChange={setOpen} onLeave={onLeave}>
      <NumberField
        id={id}
        label={name}
        hint={tip}
        value={value}
        min={min}
        max={max}
        onChange={onChange}
        onCommit={() => {
          onLeave()
          setOpen(false)
        }}
      />
    </BoxRow>
  )
}

/** Words typed in a box. What was typed stays in it when it can't be saved, with why underneath. */
export function WordsRow({
  icon,
  label,
  tip,
  shown,
  value,
  placeholder,
  refusal,
  onChange,
  onLeave,
}: RowLook & {
  /** How the row says it, such as "12 words". Nothing says None. */
  shown: string | null
  value: string
  placeholder?: string
  /** Why these words can't be saved, or null. */
  refusal?: (text: string) => string | null
  onChange: (text: string) => void
  onLeave: () => void
}) {
  const [draft, setDraft] = React.useState(value)
  const problem = refusal?.(draft) ?? null
  const id = React.useId()
  return (
    <BoxRow
      icon={icon}
      label={label}
      value={shown ?? "None"}
      empty={shown === null}
      onOpenChange={(open) => {
        // Words that can't be saved are still there when the box is opened again.
        if (open && !problem) setDraft(value)
      }}
      onLeave={onLeave}
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <FieldLabel htmlFor={id} hint={tip}>
          {label}
        </FieldLabel>
        <Textarea
          id={id}
          rows={5}
          value={draft}
          placeholder={placeholder}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-problem` : undefined}
          onChange={(event) => {
            setDraft(event.target.value)
            onChange(event.target.value)
          }}
        />
        {problem ? <InlineError id={`${id}-problem`}>Not saved. {problem}</InlineError> : null}
      </div>
    </BoxRow>
  )
}
