import { PinIcon, PinOffIcon } from "lucide-react"

import type { RowMenuItem } from "@/components/crm/crm-row"
import { cn } from "@/lib/utils"

/** Every pin of a pinned row or card: orange (Tyler, 20 Dec 2026, picking "Orange everywhere"; yellow until then). */
export const PINNED_PIN = "fill-orange-400 text-orange-500"

/**
 * The orange pin after a pinned row's or card's name (Tyler, 20 Dec 2026: "Add
 * an orange pin icon here"). A table has it in its last column too, as the
 * button that pins and unpins (`pin-button.tsx`).
 */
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
