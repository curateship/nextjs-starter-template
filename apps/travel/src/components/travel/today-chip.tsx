import { Badge } from "@/components/ui/badge"
import { TYPE_COLOR_CHIP } from "@/lib/travel/activity-types"
import { cn } from "@/lib/utils"

/**
 * In place of today's date (Tyler, 27 Dec 2026: "if its today. replace the date with "Today" in green chip"): in a
 * day's heading on the Board, on an open card's Day line, and in the Itinerary on the Trips dashboard.
 */
export function TodayChip({ className }: { className?: string }) {
  return (
    <Badge variant="secondary" className={cn(TYPE_COLOR_CHIP.green, className)}>
      Today
    </Badge>
  )
}
