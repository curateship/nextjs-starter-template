import * as React from "react"
import { CheckIcon } from "lucide-react"

import { DropdownViews, DropdownViewsContent } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { PopoverTrigger } from "@/components/ui/popover"

type Choice = {
  value: string
  label: React.ReactNode
  /** What this one asks first, in the same dropdown with a back arrow to the choices. */
  ask?: (dropdown: ActionView) => React.ReactNode
}

/**
 * Choices that drop from a line of Details or a table's cell, drawn as the
 * shell's `ChoiceDropdown` draws its own. The shell's can only pick. In this
 * one a choice can ask something first: why a task is Stuck, or a note for the
 * person it goes to (Shell look, part 1).
 */
export function ChoiceViews({
  label,
  options,
  selected,
  onPick,
  busy = false,
  align = "start",
  onOpen,
  children,
}: {
  label: string
  options: Choice[]
  selected: string
  onPick: (value: string) => void
  busy?: boolean
  align?: "start" | "end"
  /** The choices opened, for what is read only then. */
  onOpen?: () => void
  /** The button they drop from. */
  children: (open: boolean) => React.ReactElement
}) {
  const [open, setOpen] = React.useState(false)
  const [asking, setAsking] = React.useState<Choice | null>(null)
  const close = () => {
    setOpen(false)
    setAsking(null)
  }

  /** The arrow keys, Home and End, and a first letter, as in any menu. */
  function move(event: React.KeyboardEvent<HTMLDivElement>) {
    const rows = [...event.currentTarget.querySelectorAll<HTMLElement>("[role=menuitemradio]")]
    const at = rows.indexOf(document.activeElement as HTMLElement)
    const next =
      event.key === "ArrowDown"
        ? rows[(at + 1) % rows.length]
        : event.key === "ArrowUp"
          ? rows[(at - 1 + rows.length) % rows.length]
          : event.key === "Home"
            ? rows[0]
            : event.key === "End"
              ? rows[rows.length - 1]
              : event.key.length === 1 && event.key !== " " && !event.metaKey && !event.ctrlKey && !event.altKey
                ? [...rows.slice(at + 1), ...rows.slice(0, at + 1)].find((row) =>
                    row.innerText.trim().toLowerCase().startsWith(event.key.toLowerCase())
                  )
                : undefined
    if (!next) return
    event.preventDefault()
    next.focus()
  }

  return (
    <DropdownViews
      open={open}
      onOpenChange={(next) => {
        if (!next) return close()
        if (busy) return
        setOpen(true)
        onOpen?.()
      }}
    >
      <PopoverTrigger asChild>{children(open)}</PopoverTrigger>
      <DropdownViewsContent
        align={align}
        aria-label={label}
        style={asking ? undefined : { width: "max-content", minWidth: "10rem", maxWidth: "min(20.4rem, calc(100vw - 1rem))" }}
        // The picked one has the keyboard first, so the arrows start from it.
        onOpenAutoFocus={(event) => {
          const picked = (event.currentTarget as HTMLElement).querySelector<HTMLElement>("[aria-checked=true]")
          if (!picked) return
          event.preventDefault()
          picked.focus()
        }}
      >
        {asking?.ask ? (
          asking.ask({ back: true, onLeave: () => setAsking(null), onClose: close })
        ) : (
          <div role="menu" aria-label={label} className="grid max-h-80 min-h-0 overflow-y-auto p-1" onKeyDown={move}>
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                role="menuitemradio"
                aria-checked={option.value === selected}
                className="flex min-h-7 w-full cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-left text-sm outline-none hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground"
                onClick={() => {
                  if (option.value === selected) return close()
                  if (option.ask) return setAsking(option)
                  close()
                  onPick(option.value)
                }}
              >
                <span className="flex min-w-0 flex-1 items-center gap-2">{option.label}</span>
                {option.value === selected ? <CheckIcon className="size-4 shrink-0" aria-hidden /> : null}
              </button>
            ))}
          </div>
        )}
      </DropdownViewsContent>
    </DropdownViews>
  )
}
