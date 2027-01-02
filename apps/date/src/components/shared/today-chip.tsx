import { StatusLabel } from "@/components/shared/status-label"

/**
 * A green "Today", in place of today's date (Tyler, 27 Dec 2026, of Travel's board: "if its today. replace the date
 * with "Today" in green chip"). The green is the one every live status has, so the chip is a `StatusLabel`.
 *
 * Travel and Fitness each had their own, in two different greens, until 1 Jan 2027.
 */
export function TodayChip({ className }: { className?: string }) {
  return (
    <StatusLabel tone="live" className={className}>
      Today
    </StatusLabel>
  )
}
