import { AwardIcon, TrophyIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import type { AwardPlace } from "@/lib/directory/awards"

/**
 * "Winner, Best patio 2026" or "Finalist, Best patio 2026" under a listing's
 * name, beside Featured. Named with an icon and its words, so colour is never
 * the only signal. Kept for good once a vote closes.
 */
export function AwardBadge({ place, label }: { place: AwardPlace; label: string }) {
  const Icon = place === "winner" ? TrophyIcon : AwardIcon
  return (
    <Badge variant="secondary">
      <Icon aria-hidden="true" />
      {label}
    </Badge>
  )
}
