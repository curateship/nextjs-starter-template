import { Hint } from "@/components/social/hint"
import { Badge } from "@/components/ui/badge"
import { GRADE_WORDS, type ProxyGrade } from "@/lib/browser/proxy-quality"
import { cn } from "@/lib/utils"

/** Watch in amber, as an account at risk is drawn (`account-status-badge.tsx`). */
const WATCH = "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400"

/** Good in green, only on the heading's dotted pill; in a list it stays plain. */
const GOOD = "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"

/**
 * A proxy's grade, Good, Watch or Bad, with its reasons on hover
 * (`workspace/docs/browser/proxy-quality.md`). "Not checked" until the checks
 * have run, drawn the same wherever a proxy is named.
 */
export function ProxyGradeBadge({
  grade,
  reasons = [],
  dot = false,
  className,
}: {
  grade: ProxyGrade | null
  reasons?: string[]
  /** A round pill with a dot before the word, for a card's heading (Proxy check). */
  dot?: boolean
  className?: string
}) {
  if (!grade) return <span className={cn("text-xs whitespace-nowrap text-muted-foreground", className)}>Not checked</span>
  const explained = reasons.length > 0
  const badge = (
    <Badge
      variant={grade === "bad" ? "destructive" : "outline"}
      // With reasons it takes the keyboard's focus, so Tab opens the same hover as the mouse (Polish/13 Part 35).
      tabIndex={explained ? 0 : undefined}
      aria-label={explained ? `${GRADE_WORDS[grade]}: ${reasons.join(" ")}` : undefined}
      className={cn(
        "w-fit",
        explained && "outline-none focus-visible:ring-2 focus-visible:ring-ring",
        grade === "watch" && WATCH,
        dot && grade === "good" && GOOD,
        dot && "gap-1.5 rounded-full px-2.5",
        className
      )}
    >
      {dot ? <span aria-hidden className="size-1.5 rounded-full bg-current" /> : null}
      {GRADE_WORDS[grade]}
    </Badge>
  )
  return explained ? <Hint label={reasons.join(" ")}>{badge}</Hint> : badge
}
