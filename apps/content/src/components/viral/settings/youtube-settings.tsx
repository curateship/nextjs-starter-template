import * as React from "react"
import { KeyRoundIcon } from "lucide-react"

import { ApiKeyField } from "@/components/content-app/app-settings/api-key"
import { TextLink } from "@/components/content-app/text-link"
import { MenuBand } from "@/components/shared/notes/menu-views"
import { ErrorRow } from "@/components/ui/error-row"
import { InfoTip } from "@/components/ui/field-label"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  getViralErrorMessage,
  loadYoutubeKeyStatus,
  loadYoutubeUnitsToday,
  removeYoutubeKey,
  saveYoutubeKey,
  testYoutubeKey,
} from "@/lib/api/viral/viral"

/**
 * YouTube's key, in the ⋮ of Projects (`workspace/docs/tools.md`): the one key YT Channel
 * Tracker reads YouTube with, saved scrambled, and the units spent today.
 * Research read Instagram alone from 30 Nov 2026 (`ig-research.md`), so the
 * key is the tracker's.
 * Removing the saved key falls back to the VIRAL_YOUTUBE_API_KEY env var, if
 * the deployment sets one.
 */
export function YoutubeKeyBand() {
  const [units, setUnits] = React.useState<{ used: number; allowance: number } | null>(null)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reloads, setReloads] = React.useState(0)

  React.useEffect(() => {
    let cancelled = false
    loadYoutubeUnitsToday().then(
      (loaded) => {
        if (!cancelled) setUnits(loaded)
      },
      (error: unknown) => {
        if (!cancelled) setLoadError(getViralErrorMessage(error))
      }
    )
    return () => {
      cancelled = true
    }
  }, [reloads])

  return (
    <MenuBand form storageId="viral-youtube-key" icon={<KeyRoundIcon />} title="YouTube key" tip="YT Channel Tracker reads channels with this key, and without one when none is saved.">
      <ApiKeyField
        storageId="viral-youtube-key"
        company="YouTube"
        notSet="YT Channel Tracker reads without a key until one is saved."
        help={
          <>
            Get one free at <TextLink href="https://console.cloud.google.com">console.cloud.google.com</TextLink> by switching on the YouTube Data API v3.
          </>
        }
        removeWarning="YT Channel Tracker reads without a key unless the deployment's VIRAL_YOUTUBE_API_KEY is set. Every saved tally stays."
        load={loadYoutubeKeyStatus}
        save={saveYoutubeKey}
        remove={removeYoutubeKey}
        test={testYoutubeKey}
        errorMessage={getViralErrorMessage}
      />
      {loadError ? (
        <ErrorRow
          message={loadError}
          onRetry={() => {
            setLoadError(null)
            setReloads((count) => count + 1)
          }}
        />
      ) : !units ? (
        <LoadingRow label="Counting today's units" />
      ) : (
        <p className="flex items-center gap-1.5 text-sm tabular-nums">
          {units.used.toLocaleString()} of {units.allowance.toLocaleString()} units used today
          <InfoTip about="Today's allowance" tip="YouTube gives 10,000 free units a day, starting again at midnight Pacific time. A tally of a 500-video channel costs about 23 units." />
        </p>
      )}
    </MenuBand>
  )
}
