import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { formatDateTime, formatTimeAgo } from "@/lib/format/format-time"

/** "2 hours ago", with the exact date and time on hover. */
export function TimeAgo({ at, className }: { at: string; className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <time dateTime={at} className={className}>
          {formatTimeAgo(at)}
        </time>
      </TooltipTrigger>
      <TooltipContent>{formatDateTime(at)}</TooltipContent>
    </Tooltip>
  )
}
