import { cn } from "@/lib/utils"

/**
 * One grey line under a message box that has reached its limit. The box's
 * `maxLength` drops the rest of a long paste without a word, so this says
 * where the text was cut. It goes as soon as the text is shorter again.
 */
export function CutAtLimitNote({
  length,
  limit,
  holder = "one email",
  className,
}: {
  length: number
  limit: number
  /** What the limit belongs to, as in "the most one email can carry". */
  holder?: string
  className?: string
}) {
  if (length < limit) return null
  return (
    <p className={cn("text-xs text-muted-foreground", className)} aria-live="polite">
      Cut at {limit.toLocaleString("en-US")} characters, the most {holder} can carry.
    </p>
  )
}
