import * as React from "react"

import { useReportedSaveStatus } from "@/components/settings/use-reported-save-status"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { NumberField } from "@/components/ui/number-field"
import { useSaveAfterTyping } from "@/components/video-editor/use-save-after-typing"
import { BROWSER_MEMORY_GB, IDLE_MINUTES_RANGE, MAX_OPEN_RANGE } from "@/lib/browser/limits"
import {
  getBrowserSettingsErrorMessage,
  loadBrowserSettings,
  saveBrowserSettingsFn,
  type BrowserSettings,
} from "@/lib/api/browser/settings"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * A changed number saves itself this long after the last keystroke, the same
 * wait as the shell's AI keys, and Enter saves straight away.
 */
const SAVE_DELAY_MS = 1200

/**
 * Browsers in the ⋮ of Anti Detect: how many browsers this machine may have open
 * at once, and how long an unused one stays open.
 *
 * Both are the machine's, not a profile's, because the memory they protect is
 * the machine's. Each browser holds up to 2.5GB.
 *
 * It saves itself, with the outcome in the header at the top. There is no Save
 * button.
 */
function BrowserSettingsPanel() {
  const [maxOpen, setMaxOpen] = React.useState(3)
  const [idleMinutes, setIdleMinutes] = React.useState(60)
  const [loading, setLoading] = React.useState(true)
  // No form until the read works: its first numbers are made up, and a change saves both.
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reads, setReads] = React.useState(0)
  const setSaveStatus = useReportedSaveStatus()
  // Leaving the tab sends a save still waiting.
  const { later: saveLater, cancel: cancelWaiting } = useSaveAfterTyping(SAVE_DELAY_MS)

  const fill = React.useCallback((next: BrowserSettings) => {
    setMaxOpen(next.maxOpen)
    setIdleMinutes(next.idleMinutes)
  }, [])

  React.useEffect(() => {
    let live = true
    loadBrowserSettings().then(
      (next) => {
        if (!live) return
        fill(next)
        setLoading(false)
      },
      (error: unknown) => {
        if (live) setLoadError(getBrowserSettingsErrorMessage(error))
      }
    )
    return () => {
      live = false
    }
  }, [fill, reads])

  // The values ride in as arguments, so the timer saves exactly what was
  // typed when it was set, not whatever the state holds by then.
  async function save(next: { maxOpen: number; idleMinutes: number }) {
    cancelWaiting()
    setSaveStatus("saving")
    dismissErrorToast()
    try {
      const saved = await saveBrowserSettingsFn(next)
      // A newer edit made while this one was on its way keeps its numbers and
      // saves itself in turn.
      setMaxOpen((current) => (current === next.maxOpen ? saved.maxOpen : current))
      setIdleMinutes((current) => (current === next.idleMinutes ? saved.idleMinutes : current))
      setSaveStatus("saved")
    } catch (error) {
      setSaveStatus("idle")
      showErrorToast(getBrowserSettingsErrorMessage(error))
    }
  }

  function change(next: { maxOpen: number; idleMinutes: number }) {
    setMaxOpen(next.maxOpen)
    setIdleMinutes(next.idleMinutes)
    cancelWaiting()
    saveLater(() => void save(next))
  }

  if (loading) {
    return loadError ? (
      <ErrorRow
        message={loadError}
        onRetry={() => {
          setLoadError(null)
          setReads((count) => count + 1)
        }}
      />
    ) : (
      <LoadingRow label="Reading the browser settings" />
    )
  }

  return (
    <>
        <NumberField
          id="promo-max-open"
          label="Browsers open at once"
          hint={`Each browser takes up to ${formatGigabytes(BROWSER_MEMORY_GB)} of memory and one processor. Opening one more is refused and says why. Profiles also work side by side up to this many, so a comment on one profile does not hold up a search on another.`}
          value={maxOpen}
          min={MAX_OPEN_RANGE.min}
          max={MAX_OPEN_RANGE.max}
          inputClassName="w-full"
          onChange={(value) => change({ maxOpen: value, idleMinutes })}
          onCommit={() => void save({ maxOpen, idleMinutes })}
        />
        <p className="text-sm text-muted-foreground">
          {maxOpen} {maxOpen === 1 ? "browser takes" : "browsers take"} up to {formatGigabytes(maxOpen * BROWSER_MEMORY_GB)} of memory.
        </p>

        <NumberField
          id="promo-idle-minutes"
          label="Minutes unused before a browser closes"
          hint="A browser nobody has searched, posted or watched in this long is closed. It gives its memory back, keeps its sign-ins, and opens again when it is next needed."
          value={idleMinutes}
          min={IDLE_MINUTES_RANGE.min}
          max={IDLE_MINUTES_RANGE.max}
          inputClassName="w-full"
          onChange={(value) => change({ maxOpen, idleMinutes: value })}
          onCommit={() => void save({ maxOpen, idleMinutes })}
        />
    </>
  )
}

/** "4.5 GB", "3 GB": one decimal only when there is one. */
function formatGigabytes(value: number): string {
  return `${Number.isInteger(value) ? value : value.toFixed(1)} GB`
}

export default BrowserSettingsPanel
