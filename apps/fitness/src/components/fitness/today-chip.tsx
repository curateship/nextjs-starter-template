import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

/** A green "Today", in place of today's date. */
export function TodayChip({ className }: { className?: string }) {
  return (
    <Badge variant="secondary" className={cn("bg-emerald-500/15 text-emerald-700 dark:text-emerald-300", className)}>
      Today
    </Badge>
  )
}
