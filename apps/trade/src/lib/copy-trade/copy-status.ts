import type { CopyStatus } from "@/lib/trade/copy/copy-rules"

export const COPY_STATUS_LABELS: Record<CopyStatus, string> = {
  active: "Active",
  paused: "Paused",
  stopped: "Stopped",
}
