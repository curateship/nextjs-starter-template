import * as React from "react"

import { LoadingRow } from "@/components/ui/loading-row"
import { MinimumVolume } from "@/components/trade/minimum-volume"
import { Button } from "@/components/ui/button"
import { useTradeSettingsBootstrap } from "@/components/trade/trade-settings-context"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  getMarketSettingsLoadErrorMessage,
  loadMarketSettings,
} from "@/lib/api/trade/market-settings"
import { showErrorToast } from "@/lib/toast/error-toast"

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
