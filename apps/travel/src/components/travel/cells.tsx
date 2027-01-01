import * as React from "react"
import { SettingsIcon } from "lucide-react"

import { BoxDropdown } from "@/components/shared/property-rows"
import { TextBox } from "@/components/shared/property-text-row"
import { ChoiceCell } from "@/components/shared/table-cells"
import { Chip } from "@/components/crm/crm-table"
import { NO_TYPE, typeChoices } from "@/components/travel/record-lines"
import { TypeChip } from "@/components/travel/type-icon"
import { focusRingInset } from "@/lib/layout/focus-ring"
import type { ActivityType } from "@/lib/travel/activity-types"
import { cn } from "@/lib/utils"

/**
 * Travel's own cells over the shell's (`shared/table-cells.tsx`), for the
 * Trips, Places and List tables (Travel trips 4, part 9; Tyler, 31 Dec 2026:
 * "All table cols should be editable to change its value"). A cell that only
 * reads, in the Bin or with no signal, is plain words and none of these.
 */

/** A value to click, drawn as the shell's cells are: it reaches 6px past its words, so they stay in line with the heading. */
export const CellButton = React.forwardRef<HTMLButtonElement, React.ComponentProps<"button">>(function CellButton({ className, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      className={cn(
        "-mx-1.5 flex min-h-7 max-w-[calc(100%+0.75rem)] cursor-pointer items-center gap-1 rounded-md px-1.5 text-left hover:bg-muted aria-expanded:bg-muted",
        focusRingInset,
        className
      )}
      {...props}
    />
  )
})

/** A cell with a small box that what is picked in it can shut, which the shell's `BoxCell` has no way to. */
export function PickCell({
  label,
  trigger,
  onOpen,
  box,
  children,
}: {
  label: string
  /** In place of the value as a button. */
  trigger?: React.ReactElement
  onOpen?: () => void
  box: (close: () => void) => React.ReactNode
  children?: React.ReactNode
}) {
  const [open, setOpen] = React.useState(false)
  return (
    <BoxDropdown
      label={label}
      align="start"
      open={open}
      onOpenChange={(next) => {
        if (next) onOpen?.()
        setOpen(next)
      }}
      trigger={() => trigger ?? <CellButton aria-label={label}>{children}</CellButton>}
    >
      {box(() => setOpen(false))}
    </BoxDropdown>
  )
}

/** The button after a row's name that renames it, which shows while the row is pointed at. */
export const RenameButton = React.forwardRef<HTMLButtonElement, React.ComponentProps<"button"> & { label: string }>(function RenameButton(
  { label, className, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      className={cn(
        "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-muted hover:text-foreground focus-visible:opacity-100 aria-expanded:opacity-100 max-sm:hidden [@media(hover:none)]:opacity-100",
        focusRingInset,
        className
      )}
      {...props}
    >
      <SettingsIcon className="size-3.5" aria-hidden />
    </button>
  )
})

/** The box a name is changed in. An emptied one goes back to the saved name. */
export const renameBox = ({ name, maxLength, close, onSave }: { name: string; maxLength: number; close: () => void; onSave: (name: string) => void }) => ({
  name: "Name",
  value: name,
  maxLength,
  onCommit: (typed: string) => {
    const next = typed.replace(/\s+/g, " ").trim()
    if (!next) return false
    close()
    if (next !== name) onSave(next)
  },
})

/**
 * Renames a row from its first column. The name itself opens the row, so this
 * is a button after it. A phone's row is its name alone, and the open record
 * renames it there.
 */
export function RenameCell({ name, maxLength, onSave }: { name: string; maxLength: number; onSave: (name: string) => void }) {
  const label = `Name of ${name}`
  return <PickCell label={label} trigger={<RenameButton label={label} />} box={(close) => <TextBox {...renameBox({ name, maxLength, close, onSave })} />} />
}
const REMOVED = "removed"

/** A record's type, as the chip it has everywhere, with the types to pick from. */
export function TypeCell({
  title,
  type,
  types,
  removed = false,
  readOnly,
  onPick,
}: {
  /** The record's name, for a screen reader. */
  title: string
  type: ActivityType | null
  /** It has a type that was taken off the list since, which Travel calls Other. */
  removed?: boolean
  types: readonly ActivityType[]
  readOnly?: boolean
  onPick: (typeId: string | null) => Promise<unknown> | void
}) {
  const name = type?.name ?? (removed ? "Other" : "None")
  const own = type ? <TypeChip type={type} /> : <Chip muted>{name}</Chip>
  if (readOnly) return own
  return (
    <ChoiceCell
      label={`Type of ${title}: ${name}`}
      value={type?.id ?? (removed ? REMOVED : NO_TYPE)}
      options={typeChoices(types)}
      onPick={(typeId) => onPick(typeId === NO_TYPE ? null : typeId)}
    >
      {(typeId) => {
        const picked = types.find((each) => each.id === typeId)
        if (typeId === type?.id || typeId === REMOVED) return own
        return picked ? <TypeChip type={picked} /> : <Chip muted>None</Chip>
      }}
    </ChoiceCell>
  )
}
