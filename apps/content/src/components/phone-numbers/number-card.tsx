import { SmartphoneIcon } from "lucide-react"

import { NumberBox } from "@/components/phone-numbers/number-box"
import { PanelCard } from "@/components/shared/panel-card"
import type { RedditAccountRow } from "@/lib/api/social/reddit-accounts"

/** The Get a number box on a throwaway's right panel. */
export function NumberCard({ row }: { row: RedditAccountRow }) {
  return (
    <PanelCard icon={<SmartphoneIcon />} storageId="promo-account-number" title="Phone number">
      <NumberBox
        // A retired account keeps showing its number, but gets no new one: the server refuses, and says so.
        target={{ accountId: row.id }}
        platform={row.platform}
        numberId={row.numberId}
        where="this account's proxy"
      />
    </PanelCard>
  )
}
