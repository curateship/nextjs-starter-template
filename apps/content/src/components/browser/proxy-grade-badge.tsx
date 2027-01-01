import { Hint } from "@/components/social/hint"
import { StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { GRADE_WORDS, type ProxyGrade } from "@/lib/browser/proxy-quality"
import { NOT_CHECKED_YET } from "@/lib/browser/wording"
import { cn } from "@/lib/utils"

export const GRADE_TONE: Record<ProxyGrade, StatusTone> = { good: "live", watch: "waiting", bad: "wrong" }

/**
 * A proxy's grade, Good, Watch or Bad, with its reasons on hover
 * (`workspace/docs/browser/proxy-quality.md`). "Not checked yet" until the
 * checks have run, drawn the same wherever a proxy is named.
 */
export function ProxyGradeBadge({ grade, reasons = [], className }: { grade: ProxyGrade | null; reasons?: string[]; className?: string }) {
  if (!grade) return <span className={cn("text-xs whitespace-nowrap text-muted-foreground", className)}>{NOT_CHECKED_YET}</span>
  const label = (
    <StatusLabel tone={GRADE_TONE[grade]} className={className}>
      {GRADE_WORDS[grade]}
    </StatusLabel>
  )
  if (!reasons.length) return label
  return (
    // It takes the keyboard's focus, so Tab opens the same hover as the mouse (Polish/13 Part 35).
    <Hint label={reasons.join(" ")}>
      <span
        tabIndex={0}
        role="note"
        aria-label={`${GRADE_WORDS[grade]}: ${reasons.join(" ")}`}
        className="inline-flex w-fit rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {label}
      </span>
    </Hint>
  )
}
