import { PinIcon, PinOffIcon } from "lucide-react"

import type { RowMenuItem } from "@/components/crm/crm-row"
import { cn } from "@/lib/utils"

/** A pinned row's or card's yellow pin (Tyler, 19 Dec 2026: "Only yellow pin like project list"). */
export const PINNED_PIN = "fill-amber-400 text-amber-500"

/** The yellow pin by a pinned card's name, in Grid. A table has it in its last column, as a button (`pin-button.tsx`). */
export function PinnedMark({ className }: { className?: string }) {
  return <PinIcon className={cn("size-3.5 shrink-0", PINNED_PIN, className)} aria-label="Pinned" />
}

/** Pin, or Unpin on a pinned row, for its right-click menu. */
export function pinMenuItem(pinned: boolean, onPin: () => void): RowMenuItem {
  return {
    label: pinned ? "Unpin" : "Pin",
    icon: pinned ? <PinOffIcon className="size-4" /> : <PinIcon className="size-4" />,
    onSelect: onPin,
  }
}
