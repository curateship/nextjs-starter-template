import * as React from "react"

import { heldTallyRating, holdTallyRating, readTallyRating } from "@/components/content-app/channel-tracker/use-tally-rating"
import { CollapsibleSettingsCard } from "@/components/settings/collapsible-settings-card"
import { useReportedSaveStatus } from "@/components/settings/use-reported-save-status"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getTrackerErrorMessage, saveTallyRating } from "@/lib/api/content-app/channel-tracker"
import { EFFORT_EASE, TALLY_RATING_LABELS, TALLY_RATINGS, type TallyRatingMode } from "@/lib/content-app/channel-tracker/tally"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * Settings → YouTube → YT Channel Tracker (`workspace/docs/tools.md`,
 * "Effort"; Tyler, 7 Dec 2026, picking "Rating mix setting"): what the
 * channels list's Rating column measures. It saves the moment it is picked.
 */
export function TallyRatingSettings() {
  const [mode, setMode] = React.useState<TallyRatingMode | null>(heldTallyRating())
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reloads, setReloads] = React.useState(0)
  const setSaveStatus = useReportedSaveStatus()

  React.useEffect(() => {
    let cancelled = false
    readTallyRating().then(
      (loaded) => {
        if (!cancelled) setMode(loaded)
      },
      (error: unknown) => {
        if (!cancelled) setLoadError(getTrackerErrorMessage(error))
      }
    )
    return () => {
      cancelled = true
    }
  }, [reloads])

  async function pick(next: TallyRatingMode) {
    if (!mode || next === mode) return
    const before = mode
    // Shown at once, on the list too; put back if the save is refused.
    setMode(next)
    holdTallyRating(next)
    setSaveStatus("saving")
    dismissErrorToast()
    try {
      await saveTallyRating(next)
      setSaveStatus("saved")
    } catch (error) {
      setMode(before)
      holdTallyRating(before)
      setSaveStatus("idle")
      showErrorToast(getTrackerErrorMessage(error))
    }
  }

  return (
    <CollapsibleSettingsCard storageId="content-tally-rating" title="YT Channel Tracker" description="What the Rating column on a project's channels measures.">
      {loadError ? (
        <ErrorRow
          message={loadError}
          onRetry={() => {
            setLoadError(null)
            setReloads((count) => count + 1)
          }}
        />
      ) : !mode ? (
        <LoadingRow label="Reading the Rating…" />
      ) : (
        <div className="grid gap-2">
          <FieldLabel
            htmlFor="content-tally-rating"
            hint={`Views for the effort divides a channel's views a video by its Effort plus ${EFFORT_EASE}, so big views on little effort rate highest. Views only rates views a video alone.`}
          >
            Rating
          </FieldLabel>
          <Select value={mode} onValueChange={(value) => void pick(value as TallyRatingMode)}>
            <SelectTrigger id="content-tally-rating">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TALLY_RATINGS.map((each) => (
                <SelectItem key={each} value={each}>
                  {TALLY_RATING_LABELS[each]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </CollapsibleSettingsCard>
  )
}
