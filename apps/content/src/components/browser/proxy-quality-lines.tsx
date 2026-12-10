import { CircleAlertIcon, CircleCheckIcon, CircleMinusIcon, CircleXIcon } from "lucide-react"
import type { ReactNode } from "react"

import type { QualityLine, QualityVerdict } from "@/lib/browser/proxy-quality"
import { formatShortTimeAgo } from "@/lib/format/format-time"
import { cn } from "@/lib/utils"

const VERDICT_WORDS: Record<QualityVerdict, string> = { good: "Passed", watch: "Watch", bad: "Failed", noted: "Not decided" }

/** Each check's mark, and its box tinted to match. */
const VERDICT_LOOK: Record<QualityVerdict, { icon: typeof CircleCheckIcon; tone: string; box: string }> = {
  good: { icon: CircleCheckIcon, tone: "text-emerald-600 dark:text-emerald-400", box: "border-emerald-500/20 bg-emerald-500/5" },
  watch: { icon: CircleAlertIcon, tone: "text-amber-600 dark:text-amber-400", box: "border-amber-500/25 bg-amber-500/5" },
  bad: { icon: CircleXIcon, tone: "text-destructive", box: "border-destructive/20 bg-destructive/5" },
  noted: { icon: CircleMinusIcon, tone: "text-muted-foreground", box: "bg-muted/40" },
}

/**
 * One check as a tinted box: a green tick when it passed, a red cross with
 * the reason when it failed, amber with the reason when it is worth watching,
 * and a grey dash with what happened when the check could not decide. A
 * passed check shows no sentence, so only what needs a look has words.
 */
export function CheckRow({ verdict, label, text, at }: { verdict: QualityVerdict; label: string; text: string; at: string | null }) {
  const { icon: Icon, tone, box } = VERDICT_LOOK[verdict]
  return (
    <li className={cn("grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2.5 gap-y-0.5 rounded-lg border px-3 py-2.5", box)}>
      <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", tone)} />
      <span className="text-sm font-semibold">
        {label}
        <span className="sr-only">: {VERDICT_WORDS[verdict]}</span>
      </span>
      <span className="text-xs whitespace-nowrap text-muted-foreground">{at ? formatShortTimeAgo(at) : null}</span>
      {verdict === "good" ? null : (
        <p className="col-start-2 col-end-4 text-sm text-muted-foreground [overflow-wrap:anywhere]">
          {text}
        </p>
      )}
    </li>
  )
}

/**
 * Every quality check of a proxy, or of a SIM phone's address, in the order
 * they run (`workspace/docs/browser/proxy-quality.md`). `children` adds rows
 * that are not quality checks, such as "Banned on", in the same shape.
 */
export function ProxyQualityLines({ lines, children }: { lines: QualityLine[]; children?: ReactNode }) {
  if (!lines.length && !children) return null
  return (
    <ul className="grid gap-2">
      {lines.map((line) => (
        <CheckRow key={line.id} verdict={line.verdict} label={line.label} text={line.text} at={line.at} />
      ))}
      {children}
    </ul>
  )
}
