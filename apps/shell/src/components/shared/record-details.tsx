import type * as React from "react"
import { InfoIcon } from "lucide-react"

import { PanelCard } from "@/components/shared/panel-card"

/**
 * A record's first card: its own lines. Every record has one, titled
 * "Details", so a folded panel still says what is in it (Tyler, 30 Dec 2026:
 * "every panels must have a "Details" toggle"). What comes after it is a
 * `PanelCard` each.
 */
export function RecordDetails({
  storageId,
  children,
}: {
  /** Plain characters only; it names what this browser remembers, open or folded. */
  storageId: string
  children: React.ReactNode
}) {
  return (
    <PanelCard icon={<InfoIcon />} storageId={storageId} title="Details">
      {children}
    </PanelCard>
  )
}
