import * as React from "react"
import { PlusIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * An empty list's line with its New button under it. The header's New button
 * shows only "+" in a narrow header, as on a phone, so a line saying "Press
 * New account" needs the button it names beside it.
 */
export function EmptyLine({ line, action }: { line: React.ReactNode; action: React.ReactNode }) {
  return (
    <div className="grid justify-items-center gap-3">
      <p>{line}</p>
      {action}
    </div>
  )
}

/**
 * An empty table's words, kept inside the part of the table on screen. A
 * table wider than a phone scrolls sideways, and its empty row is as wide as
 * the table and does not wrap, so a line centred in it ran off the screen's
 * right edge ("Nothing uploaded to YouTube…" at 390px). This box is as wide as
 * the list's container less 48px, wraps, and stays put while the table
 * scrolls. 48px, not 40: a middle panel's first cell has 24px on its left and
 * 20px on its right, and with 40 the empty list itself ran 4px past its box
 * and scrolled sideways (polish batch 15).
 */
export function InView({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("sticky left-5 w-[calc(100cqw-3rem)] whitespace-normal", className)}>{children}</div>
}

/**
 * The New button an empty line carries, outlined as the header's buttons are. `icon` replaces the + on a button
 * that goes somewhere instead of adding, such as Numbers' Keys and balances (Polish/15 Part 17).
 */
export function EmptyLineButton({ label, icon, onClick }: { label: string; icon?: React.ReactNode; onClick: () => void }) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={onClick}>
      {icon ?? <PlusIcon className="size-4" />}
      {label}
    </Button>
  )
}
