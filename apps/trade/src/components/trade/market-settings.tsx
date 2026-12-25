import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import { LoadingRow } from "@/components/ui/loading-row"
import { Button } from "@/components/ui/button"
import { useTradeSettingsBootstrap } from "@/components/trade/trade-settings-context"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import {
  getMarketSettingsLoadErrorMessage,
  getMarketSettingsSaveErrorMessage,
  loadMarketSettings,
  saveMarketSettings,
} from "@/lib/api/trade/market-settings"
import { useAutoSave } from "@/lib/hooks/use-auto-save"
import { MAXIMUM_MARKET_VOLUME_USD } from "@/lib/trade/market-volume"
import { showErrorToast } from "@/lib/toast/error-toast"

const FIELD_ID = "minimum-market-volume"

export default function MarketSettings() {
  const bootstrap = useTradeSettingsBootstrap()
  const [read, setRead] = React.useState<number>()
  const saved = bootstrap?.minimumMarketVolumeUsd ?? read
  const [loadFailed, setLoadFailed] = React.useState(false)

  const load = React.useCallback(() => {
    void loadMarketSettings()
      .then(({ minimumVolumeUsd }) => setRead(minimumVolumeUsd))
      .catch((error) => {
        setLoadFailed(true)
        showErrorToast(getMarketSettingsLoadErrorMessage(error))
      })
  }, [])

  const missing = saved === undefined
  React.useEffect(() => {
    if (missing) load()
  }, [missing, load])

  if (saved === undefined) {
    return (
      <Card>
        <CardContent className="flex items-center justify-between gap-3">
          {loadFailed ? (
            <p className="text-sm text-muted-foreground">
              The market setting could not be loaded.
            </p>
          ) : (
            <LoadingRow label="Reading market settings" />
          )}
          {loadFailed ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setLoadFailed(false)
                load()
              }}
            >
              Try again
            </Button>
          ) : null}
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Market visibility</CardTitle>
        <CardDescription>
          Hide thinly traded markets from every protocol.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <MinimumVolume saved={saved} />
      </CardContent>
    </Card>
  )
}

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

function MinimumVolume({ saved }: { saved: number }) {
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
      void router.invalidate()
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
