import { Hint } from "@/components/social/hint"
import { StatusLabel } from "@/components/shared/status-label"
import { Badge } from "@/components/ui/badge"
import type { ProxyTestResult } from "@/lib/social/options"
import { NOT_CHECKED_YET, proxyTestWords } from "@/lib/browser/wording"

/**
 * A proxy's last test as a badge: its country and speed when it worked,
 * "Failed" with the reason beside it when it did not, "Not checked yet"
 * when nobody has. Drawn the same on both dashboards.
 */
export function ProxyTestBadge({
  result,
  compact = false,
}: {
  result: ProxyTestResult | null
  /** Just the badge, with a failure's reason on hover, for a narrow column. */
  compact?: boolean
}) {
  if (!result) {
    return <span className="text-xs text-muted-foreground">{NOT_CHECKED_YET}</span>
  }
  if (!result.ok) {
    if (compact) {
      return (
        <Hint label={result.error}>
          <span className="inline-flex w-fit">
            <StatusLabel tone="wrong">Failed</StatusLabel>
          </span>
        </Hint>
      )
    }
    return (
      <span className="flex min-w-0 items-center gap-2">
        <StatusLabel tone="wrong">Failed</StatusLabel>
        <Hint label={result.error}>
          <span className="max-w-56 truncate text-xs text-muted-foreground">{result.error}</span>
        </Hint>
      </span>
    )
  }
  const detail = [result.ip, result.isp, result.timezone].filter(Boolean).join(" · ")
  return (
    <Hint label={detail}>
      <Badge variant="outline">{proxyTestWords(result)}</Badge>
    </Hint>
  )
}
