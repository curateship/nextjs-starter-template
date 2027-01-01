import { StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { downloadWords, type TraderDownload } from "@/lib/copy-trade/download-status"

const TONES: Record<TraderDownload["state"], StatusTone> = {
  downloading: "coming",
  waiting: "waiting",
  downloaded: "live",
  totals: "quiet",
  failed: "wrong",
  none: "quiet",
}

/** Whether a trader's trades are here, and how far they have come while they are not. */
export function DownloadCell({ download }: { download: TraderDownload }) {
  const { label, tip } = downloadWords(download)
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex">
          <StatusLabel tone={TONES[download.state]} className="tabular-nums">
            {label}
          </StatusLabel>
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-72">{tip}</TooltipContent>
    </Tooltip>
  )
}
