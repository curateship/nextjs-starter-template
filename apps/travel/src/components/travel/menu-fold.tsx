import type * as React from "react"
import { ChevronDownIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DropdownMenuGroup, DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { dropdownAction } from "@/lib/layout/dropdown-look"
import { cn } from "@/lib/utils"

/**
 * Rows that belong together, folded under one row of a right-click menu, so a
 * menu of fifteen fits a short window (Travel trips 4, part 12).
 */
export function MenuFold({
  icon: Icon,
  label,
  open,
  onToggle,
  children,
}: {
  icon: React.ElementType
  label: string
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  return (
    <>
      <DropdownMenuItem
        aria-expanded={open}
        onSelect={(event) => {
          event.preventDefault()
          onToggle()
        }}
      >
        <Icon className="size-4" />
        {label}
        <ChevronDownIcon className={cn("ml-auto size-4 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
      </DropdownMenuItem>
      {open ? (
        <DropdownMenuGroup aria-label={label} className="pl-4">
          {children}
        </DropdownMenuGroup>
      ) : null}
    </>
  )
}

/** The same in a menu that drops from a button, such as "+ Add" or a day's ⋮. */
export function ActionFold({
  icon: Icon,
  label,
  open,
  onToggle,
  children,
}: {
  icon: React.ElementType
  label: string
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  return (
    <>
      <Button type="button" variant="ghost" className={dropdownAction} aria-expanded={open} onClick={onToggle}>
        <Icon className="size-4" />
        {label}
        <ChevronDownIcon className={cn("ml-auto size-4 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
      </Button>
      {open ? (
        <div role="group" aria-label={label} className="grid pl-4">
          {children}
        </div>
      ) : null}
    </>
  )
}
