import * as React from "react"

import { TextLink } from "@/components/content-app/text-link"
import { CollapsibleSettingsCard } from "@/components/settings/collapsible-settings-card"
import { CardGroup } from "@/components/ui/card"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ApiKeyCard } from "@/components/video-editor/api-key-card"
import {
  getViralErrorMessage,
  loadYoutubeKeyStatus,
  loadYoutubeUnitsToday,
  removeYoutubeKey,
  saveYoutubeKey,
  testYoutubeKey,
} from "@/lib/api/viral/viral"

/**
 * Settings → YouTube (`workspace/docs/tools.md`): the one key YT Channel
 * Tracker reads YouTube with, saved scrambled, and the units spent today.
 * Research read Instagram alone from 30 Nov 2026 (`ig-research.md`), so the
 * key is the tracker's.
 * Removing the saved key falls back to the VIRAL_YOUTUBE_API_KEY env var, if
 * the deployment sets one.
 */
function YoutubeSettings() {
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
    <CardGroup>
      <ApiKeyCard
        storageId="viral-youtube-key"
        title="YouTube key"
        description={
          <>
            YT Channel Tracker reads channels with this key, and without one when none is saved. Get one free at{" "}
            <TextLink href="https://console.cloud.google.com">console.cloud.google.com</TextLink> by switching on the YouTube Data API v3.
          </>
        }
        company="YouTube"
        notSet="YT Channel Tracker reads without a key until one is saved."
        removeWarning="YT Channel Tracker reads without a key unless the deployment's VIRAL_YOUTUBE_API_KEY is set. Every saved tally stays."
        load={loadYoutubeKeyStatus}
        save={saveYoutubeKey}
        remove={removeYoutubeKey}
        test={testYoutubeKey}
        errorMessage={getViralErrorMessage}
      />
      <CollapsibleSettingsCard
        storageId="viral-youtube-units"
        title="Today's allowance"
        description="YouTube gives 10,000 free units a day, starting again at midnight Pacific time. A tally of a 500-video channel costs about 23 units."
      >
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
          <p className="text-sm">
            {units.used.toLocaleString()} of {units.allowance.toLocaleString()} units used today.
          </p>
        )}
      </CollapsibleSettingsCard>
    </CardGroup>
  )
}

export default YoutubeSettings
