import { PinIcon, PinOffIcon } from "lucide-react"

import type { RowMenuItem } from "@/components/crm/crm-row"
import { cn } from "@/lib/utils"

/**
 * The yellow pin by a pinned row's name, on the Projects dashboard and the
 * Research tables alike (Tyler, 19 Dec 2026: "No light yellow bg. Only yellow
 * pin like project list").
 */
export function PinnedMark({ className }: { className?: string }) {
  return <PinIcon className={cn("size-3.5 shrink-0 fill-amber-400 text-amber-500", className)} aria-label="Pinned" />
}

/** Pin, or Unpin on a pinned row, for its right-click menu. */
export function pinMenuItem(pinned: boolean, onPin: () => void): RowMenuItem {
  return {
    label: pinned ? "Unpin" : "Pin",
    icon: pinned ? <PinOffIcon className="size-4" /> : <PinIcon className="size-4" />,
    onSelect: onPin,
  }
}
