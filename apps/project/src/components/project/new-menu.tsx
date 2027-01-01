import * as React from "react"
import type { LucideIcon } from "lucide-react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

/** Something a New button makes. `open` shows its form, hung from the button at this point. */
export type NewThing = { label: string; icon: LucideIcon; open: (at: { x: number; y: number }) => void }

/**
 * One New button for several things, on the Team dashboard's header and in a
 * project page's left header (Shell look, parts 32 and 42). Each row opens the
 * same dropdown its own New button does elsewhere, and never a second copy.
 */
export function NewMenu({
  things,
  align,
  open,
  onOpenChange,
  children,
}: {
  things: NewThing[]
  align: "start" | "end"
  /** Given together by a header whose ⋮ opens it too. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** The button. */
  children: React.ReactNode
}) {
  const button = React.useRef<HTMLButtonElement>(null)
  const picked = React.useRef<NewThing | null>(null)
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild ref={button}>
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        className="w-48"
        // Opened once the menu is gone, or the keyboard going back to the button would shut it again.
        onCloseAutoFocus={(event) => {
          const thing = picked.current
          picked.current = null
          if (!thing || !button.current) return
          event.preventDefault()
          const { left, right, bottom } = button.current.getBoundingClientRect()
          thing.open({ x: align === "end" ? right : left, y: bottom })
        }}
      >
        {things.map((thing) => (
          <DropdownMenuItem key={thing.label} onSelect={() => (picked.current = thing)}>
            <thing.icon className="size-4" />
            {thing.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
