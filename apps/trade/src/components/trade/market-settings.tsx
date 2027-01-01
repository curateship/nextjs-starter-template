import { ChartCandlestickIcon } from "lucide-react"

import { MinimumVolume } from "@/components/trade/minimum-volume"
import { BoxRow } from "@/components/trade/setting-rows"
import {
  getMarketSettingsLoadErrorMessage,
  loadMarketSettings,
} from "@/lib/api/trade/market-settings"
import { useLoad } from "@/lib/hooks/use-load"
import { useErrorToast } from "@/lib/toast/error-toast"
import { formatCompactUsd } from "@/lib/trade/format"

/** Minimum volume, in Trade's left ⋮: how little a market may trade and still be listed. */
export function MinimumVolumeRow() {
  const { data, error, retry, setData } = useLoad(loadMarketSettings, getMarketSettingsLoadErrorMessage)
  useErrorToast(error, retry)
  const volume = data?.minimumVolumeUsd
  return (
    <BoxRow
      icon={<ChartCandlestickIcon />}
      label="Minimum volume"
      value={volume === undefined ? null : volume === 0 ? "None" : formatCompactUsd(volume)}
      empty={!volume}
      onRetry={error ? retry : undefined}
    >
      <MinimumVolume saved={volume ?? 0} onSaved={(minimumVolumeUsd) => setData({ minimumVolumeUsd })} />
    </BoxRow>
  )
}
