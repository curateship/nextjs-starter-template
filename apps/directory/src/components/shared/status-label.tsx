import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

/** What a status means, whatever its word: live, on its way, waiting on somebody, over or not out yet, gone wrong. */
export type StatusTone = "live" | "coming" | "waiting" | "quiet" | "wrong"

const TONES: Record<StatusTone, string> = {
  live: "bg-green-500/10 text-green-800 dark:text-green-300",
  coming: "bg-blue-500/10 text-blue-800 dark:text-blue-300",
  waiting: "bg-amber-500/10 text-amber-800 dark:text-amber-300",
  quiet: "bg-muted text-foreground/75",
  wrong: "bg-red-500/10 text-red-800 dark:text-red-300",
}

/** The same colours as a dot, for the header of the record (`record-status.tsx`). */
export const STATUS_DOT: Record<StatusTone, string> = {
  live: "bg-green-600",
  coming: "bg-blue-500",
  waiting: "bg-amber-500",
  quiet: "bg-muted-foreground/40",
  wrong: "bg-red-500",
}

/** A record's status, one coloured label in every list (Tyler's polish pick, 31 Dec 2026). The word says it, never the colour alone. */
export function StatusLabel({ tone, className, children }: { tone: StatusTone; className?: string; children: React.ReactNode }) {
  return (
    <Badge variant="secondary" data-tone={tone} className={cn(TONES[tone], className)}>
      {children}
    </Badge>
  )
}
