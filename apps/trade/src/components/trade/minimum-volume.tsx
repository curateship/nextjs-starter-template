import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import {
  getMarketSettingsSaveErrorMessage,
  saveMarketSettings,
} from "@/lib/api/trade/market-settings"
import { useAutoSave } from "@/lib/hooks/use-auto-save"
import { MAXIMUM_MARKET_VOLUME_USD } from "@/lib/trade/market-volume"
import { showErrorToast } from "@/lib/toast/error-toast"

const FIELD_ID = "minimum-market-volume"
const DISCOVERY_ROUTE = "/_authenticated/admin/markets"

/** The dollars typed, an empty box counting as none, or null when wrong. */
function readVolume(input: HTMLInputElement): number | null {
  if (input.validity.badInput) return null
  const number = Number(input.value)
  return Number.isFinite(number) &&
    number >= 0 &&
    number <= MAXIMUM_MARKET_VOLUME_USD
    ? number
    : null
}

/**
 * The least a market has to trade in a day to be listed anywhere. In Settings,
 * Markets, and in Discovery beside the number of markets it hides.
 */
export function MinimumVolume({
  saved,
  onSaved,
}: {
  saved: number
  onSaved?: (minimumVolumeUsd: number) => void
}) {
  const router = useRouter()
  // Null until something is typed, so the box shows what the account holds.
  const [typed, setTyped] = React.useState<string | null>(null)
  // The draft is null while what is typed is wrong, and that is never sent.
  const {
    value: draft,
    change,
    saveNow,
    reset,
  } = useAutoSave<number | null>(saved, {
    save: async (minimumVolumeUsd) => {
      if (minimumVolumeUsd === null) return false
      await saveMarketSettings(minimumVolumeUsd)
      // The dashboards keep their market list for a minute. A new cutoff
      // must show on the next visit, not a minute later.
      // The page this is on is left alone: Discovery asks each exchange again
      // itself, and reloading it would only read everything twice.
      void router.invalidate({
        filter: (match) => !onSaved || match.routeId !== DISCOVERY_ROUTE,
      })
      onSaved?.(minimumVolumeUsd)
    },
    describeError: getMarketSettingsSaveErrorMessage,
  })
  // A newer number from the account, while nothing is typed over it.
  React.useEffect(() => {
    if (typed === null) reset(saved)
  }, [typed, saved, reset])

  const finish = (input: HTMLInputElement) => {
    if (typed === null) return
    const volume = readVolume(input)
    if (volume === null) {
      showErrorToast("Enter a dollar amount of zero or more.")
      return
    }
    setTyped(String(volume))
    void saveNow()
  }

  return (
    <div className="grid gap-2">
      <FieldLabel
        htmlFor={FIELD_ID}
        hint="Markets below this daily dollar volume disappear from market lists, Favorites and search. A market already open, linked or used by a position still opens normally. Zero keeps only markets with reported volume."
      >
        Minimum daily volume, USD
      </FieldLabel>
      <Input
        id={FIELD_ID}
        type="number"
        inputMode="decimal"
        min={0}
        max={MAXIMUM_MARKET_VOLUME_USD}
        step={1}
        value={typed ?? String(saved)}
        aria-invalid={draft === null || undefined}
        onChange={(event) => {
          setTyped(event.target.value)
          const volume = readVolume(event.target)
          change(() => volume)
        }}
        onBlur={(event) => finish(event.currentTarget)}
        onKeyDown={(event) => {
          if (event.key === "Enter") finish(event.currentTarget)
        }}
      />
    </div>
  )
}
