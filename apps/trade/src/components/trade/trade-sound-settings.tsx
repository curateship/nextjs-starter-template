import * as React from "react"
import { BadgeCheckIcon, BellRingIcon, Volume2Icon } from "lucide-react"
import { toast } from "sonner"

import { MenuBand } from "@/components/shared/notes/menu-views"
import { LineAlertRow } from "@/components/trade/line-alert-settings"
import { OnOffRow } from "@/components/trade/setting-rows"
import { useRememberedTradeSoundSetting } from "@/components/trade/trade-sounds"
import {
  getTradeSoundSettingsLoadErrorMessage,
  getTradeSoundSettingsSaveErrorMessage,
  loadTradeSoundSettings,
  saveTradeSoundSettings,
} from "@/lib/api/trade/trade-sound-settings"
import { showErrorToast } from "@/lib/toast/error-toast"
import {
  ensureTradeSoundSetting,
  primeTradeSounds,
  previewPriceAlertSound,
  rememberTradeSoundSetting,
  TRADE_SOUND_SETTINGS_CHANNEL,
  TRADE_SOUNDS_OFF,
  type TradeSoundSettings,
} from "@/lib/trade/trade-sounds"

/**
 * Sounds and alerts, a toggle in Trade's left ⋮: the two sounds and the line
 * alerts, each on or off on its own row.
 */
export function SoundsToggle() {
  return (
    <MenuBand storageId="trade-sounds-and-alerts" icon={<Volume2Icon />} title="Sounds and alerts">
      <SoundRows />
      <LineAlertRow />
    </MenuBand>
  )
}

function SoundRows() {
  const mounted = React.useRef(false)
  const rememberedSetting = useRememberedTradeSoundSetting()
  const settings = rememberedSetting ?? TRADE_SOUNDS_OFF
  const loaded = rememberedSetting !== undefined
  const [loadFailed, setLoadFailed] = React.useState(false)
  const [busy, setBusy] = React.useState<keyof TradeSoundSettings | null>(null)

  const load = React.useCallback(() => {
    void ensureTradeSoundSetting(loadTradeSoundSettings)
      .then(() => {
        if (!mounted.current) return
        setLoadFailed(false)
      })
      .catch((error) => {
        if (!mounted.current) return
        setLoadFailed(true)
        showErrorToast(getTradeSoundSettingsLoadErrorMessage(error))
      })
  }, [])

  React.useEffect(() => {
    mounted.current = true
    load()
    return () => {
      mounted.current = false
    }
  }, [load])

  const change = async (kind: keyof TradeSoundSettings, next: boolean) => {
    if (busy) return
    const previous = settings
    const changed = { ...settings, [kind]: next }
    // Start the relevant audio elements inside the switch click, when the
    // browser is allowed to grant playback permission.
    const preview = next
      ? kind === "alerts"
        ? previewPriceAlertSound()
        : primeTradeSounds()
      : null
    rememberTradeSoundSetting(changed)
    setBusy(kind)
    try {
      const answer = await saveTradeSoundSettings(changed)
      rememberTradeSoundSetting(answer)
      if (typeof BroadcastChannel !== "undefined") {
        const channel = new BroadcastChannel(TRADE_SOUND_SETTINGS_CHANNEL)
        channel.postMessage(answer)
        channel.close()
      }
      const previewPlayed = preview ? await preview : true
      if (next && !previewPlayed) {
        toast.warning(
          "Trade sounds are on, but the test sound could not play. Allow sound for this site, then switch sounds off and on again."
        )
      }
    } catch (error) {
      rememberTradeSoundSetting(previous)
      showErrorToast(getTradeSoundSettingsSaveErrorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  const retry = () => {
    setLoadFailed(false)
    load()
  }

  return (
    <>
      <OnOffRow
        icon={<BadgeCheckIcon />}
        label="Fills and stops"
        tip="Plays on an open trading page. Fills use a short high sound. Stops and targets use a lower warning sound. Turning this on plays the fill sound once."
        on={loaded ? settings.fillsAndStops : null}
        busy={busy !== null}
        onRetry={loadFailed ? retry : undefined}
        onChange={(next) => void change("fillsAndStops", next)}
      />
      <OnOffRow
        icon={<BellRingIcon />}
        label="Price alerts"
        tip="Plays on an open trading page when a price line is crossed. Turning this on plays that sound once."
        on={loaded ? settings.alerts : null}
        busy={busy !== null}
        onRetry={loadFailed ? retry : undefined}
        onChange={(next) => void change("alerts", next)}
      />
    </>
  )
}
