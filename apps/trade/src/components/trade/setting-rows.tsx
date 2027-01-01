import * as React from "react"
import { CheckIcon } from "lucide-react"

import { BoxDropdown } from "@/components/shared/property-rows"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { InfoTip } from "@/components/ui/field-label"
import { dropdownRow } from "@/lib/layout/dropdown-look"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * Settings changed on their own row of a left ⋮, with no view of their own
 * (Tyler, 1 Jan 2027: "Simple fields in the 3 dot dropdown does not need open
 * its own panel. Those are reserved for settings with a lot of options"). A
 * long list, such as Trading rules, is a `MenuViewRow`.
 */
type SettingLook = {
  icon: React.ReactNode
  label: string
  /** Behind an "i" after the name. */
  tip?: string
  value: string
  empty?: boolean
  /** A coloured dot before the value, a `bg-*` class, for how something stands. */
  dot?: string
}

/** The whole row is the button, with the name, the "i" and the value laid out beside it. */
const RowButton = React.forwardRef<HTMLButtonElement, { label: string; value: string } & Omit<React.ComponentProps<"button">, "value">>(
  function RowButton({ label, value, className, ...props }, ref) {
    return (
      <button
        ref={ref}
        type="button"
        data-setting-row=""
        aria-label={`${label}, ${value}`}
        className={cn("absolute inset-0 cursor-pointer rounded-md aria-disabled:cursor-default", focusRingInset, className)}
        {...props}
      />
    )
  }
)

function Row({ icon, label, tip, value, empty, dot, children }: SettingLook & { children: React.ReactNode }) {
  return (
    <div className={cn(dropdownRow, "relative gap-2 has-[>[data-setting-row][data-state=open]]:bg-accent", !children && "cursor-default hover:bg-transparent")}>
      <span aria-hidden className="grid size-4 shrink-0 place-items-center text-muted-foreground [&>svg]:size-4">
        {icon}
      </span>
      <span className="min-w-0 truncate">{label}</span>
      <span className={cn("ml-auto flex shrink-0 items-center gap-1.5 text-muted-foreground", tip && "order-1", empty && "text-muted-foreground/70")}>
        {dot ? <span aria-hidden className={cn("size-2 rounded-full", dot)} /> : null}
        {value}
      </span>
      {children}
      {tip ? <InfoTip about={label} tip={tip} className="relative" /> : null}
    </div>
  )
}

/** Said on the row while its setting is read, or when it could not be. */
function unreadValue(onRetry: (() => void) | undefined) {
  return onRetry ? "Try again" : "Reading…"
}

/** A row that only says something. `tip` says why it can't be changed. */
export function FactRow(look: SettingLook) {
  return <Row {...look}>{null}</Row>
}

/** One of a few answers, picked from a small dropdown. */
export function ChoiceRow<Value extends string>({
  options,
  selected,
  busy = false,
  onRetry,
  onPick,
  ...look
}: Omit<SettingLook, "value"> & {
  /** `short` is said on the row, where the whole answer has no room. */
  options: readonly { value: Value; label: string; short?: string }[]
  /** Null until it is read. */
  selected: Value | null
  busy?: boolean
  /** Set when the setting could not be read. */
  onRetry?: () => void
  onPick: (value: Value) => void
}) {
  const [open, setOpen] = React.useState(false)
  const picked = options.find((option) => option.value === selected)
  if (!picked) {
    const value = unreadValue(onRetry)
    return (
      <Row {...look} value={value} empty>
        <RowButton label={look.label} value={value} aria-disabled={!onRetry || undefined} onClick={onRetry} />
      </Row>
    )
  }
  const value = picked.short ?? picked.label
  return (
    <Row {...look} value={value}>
      <DropdownMenu open={open} onOpenChange={(next) => setOpen(next && !busy)}>
        <DropdownMenuTrigger asChild>
          <RowButton label={look.label} value={value} aria-disabled={busy || undefined} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" collisionPadding={16} className="min-w-32">
          {options.map((option) => (
            <DropdownMenuItem key={option.value} onSelect={() => option !== picked && onPick(option.value)}>
              {option.label}
              {option === picked ? <CheckIcon className="ml-auto size-4" aria-label="Picked" /> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </Row>
  )
}

const ON_OFF = [
  { value: "on", label: "On" },
  { value: "off", label: "Off" },
] as const

/** On or Off, picked from a small dropdown. */
export function OnOffRow({
  on,
  onChange,
  ...row
}: Omit<SettingLook, "value" | "empty"> & {
  /** Null until it is read. */
  on: boolean | null
  busy?: boolean
  /** Set when the setting could not be read. */
  onRetry?: () => void
  onChange: (on: boolean) => void
}) {
  return (
    <ChoiceRow
      {...row}
      empty={on === false}
      options={ON_OFF}
      selected={on === null ? null : on ? "on" : "off"}
      onPick={(picked) => onChange(picked === "on")}
    />
  )
}

/** What is typed or read in a small box that drops from the row, as a record's Name does. */
export function BoxRow({
  value,
  onRetry,
  children,
  ...look
}: Omit<SettingLook, "value"> & {
  /** Null until it is read. */
  value: string | null
  /** Set when the setting could not be read. */
  onRetry?: () => void
  children: React.ReactNode
}) {
  if (value === null) {
    const words = unreadValue(onRetry)
    return (
      <Row {...look} value={words} empty>
        <RowButton label={look.label} value={words} aria-disabled={!onRetry || undefined} onClick={onRetry} />
      </Row>
    )
  }
  return (
    <Row {...look} value={value}>
      <BoxDropdown label={look.label} align="end" trigger={() => <RowButton label={look.label} value={value} />}>
        {children}
      </BoxDropdown>
    </Row>
  )
}
