import * as React from "react"

import { CollapsibleSettingsCard } from "@/components/settings/collapsible-settings-card"
import { SettingsSwitchRow } from "@/components/settings/settings-switch-row"
import { CharacterCount } from "@/components/shared/character-count"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { loadTrackerSettings, saveTrackerSettingsPart } from "@/lib/api/city-tracker/settings"
import { describeAuthError } from "@/lib/api/error-message"
import { TRACKER_STATUS_PAGES } from "@/lib/city-tracker/city-tracker-page"
import {
  readTrackerCardStyle,
  TRACKER_CARD_STYLE_LABELS,
  TRACKER_CARD_STYLES,
  TRACKER_STATUSES,
} from "@/lib/city-tracker/tracker-fields"
import {
  TRACKER_CITY_MAX,
  TRACKER_INTRO_MAX,
  withTrackerAnswers,
  type TrackerSettings,
  type TrackerSettingsPatch,
} from "@/lib/city-tracker/tracker-settings"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"

const errorMessage = (error: unknown) =>
  describeAuthError(error instanceof Error ? error.message : "") ?? "The City tracker settings could not be saved. Please try again."

/** Settings → Directory → City tracker (task city-tracker/01, Parts 27, 37, 39 and 42). Every answer saves itself, a typed one when its box is left. */
export function TrackerSettingsCard() {
  // What is saved, and what is in the boxes.
  const [saved, setSaved] = React.useState<TrackerSettings | null>(null)
  const [form, setForm] = React.useState<TrackerSettings | null>(null)
  const [save, saving] = useAsyncAction(errorMessage)
  const read = useLoad(loadTrackerSettings, () => "The City tracker settings could not be loaded.", {
    onLoad: (loaded) => {
      setSaved(loaded)
      setForm(loaded)
    },
  })

  /**
   * Shows the change at once, and puts the old answer back if the save is
   * refused. `answerOf` picks the one answer being saved out of the settings,
   * so another box that is half typed is left alone.
   */
  const persist = (patch: TrackerSettingsPatch, answerOf: (settings: TrackerSettings) => TrackerSettingsPatch) => {
    const previous = saved
    if (!previous) return
    const show = (part: TrackerSettingsPatch) => setForm((now) => now && withTrackerAnswers(now, part))
    show(patch)
    void save(async () => {
      const next = await saveTrackerSettingsPart(patch)
      setSaved(next)
      show(answerOf(next))
    }).then((done) => {
      if (!done) show(answerOf(previous))
    })
  }

  return (
    <CollapsibleSettingsCard
      storageId="directory-city-tracker"
      title="City tracker"
      description="How its cards look, the newsletter box under them, and the words on its pages."
      contentClassName="space-y-6"
    >
      {!saved || !form ? (
        read.error ? (
          <ErrorRow message={read.error} onRetry={read.retry} />
        ) : (
          <LoadingRow label="Reading…" />
        )
      ) : (
        <>
          <div className="grid gap-2">
            <FieldLabel
              htmlFor="tracker-card-style"
              hint="For lists of several kinds, such as the City tracker page. A list of one kind uses the look picked on that kind, in City tracker, ⋮, Kinds."
            >
              Cards
            </FieldLabel>
            <Select
              value={form.cardStyle}
              disabled={saving}
              onValueChange={(value) => persist({ cardStyle: readTrackerCardStyle(value) }, ({ cardStyle }) => ({ cardStyle }))}
            >
              <SelectTrigger id="tracker-card-style" className="w-full sm:w-fit">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TRACKER_CARD_STYLES.map((style) => (
                  <SelectItem key={style} value={style}>
                    {TRACKER_CARD_STYLE_LABELS[style]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <SettingsSwitchRow
            id="tracker-newsletter"
            label="Newsletter box on the City tracker page"
            hint="Somebody who signs up there joins the site's subscribers, marked as coming from City tracker."
            checked={form.newsletterBox}
            disabled={saving}
            onCheckedChange={(newsletterBox) => persist({ newsletterBox }, (from) => ({ newsletterBox: from.newsletterBox }))}
          />
          <div className="grid max-w-xs gap-2">
            <FieldLabel htmlFor="tracker-city" hint="For the heading of a year's page, Toronto in 2026. Empty, it uses the site's name.">
              City
            </FieldLabel>
            <Input
              id="tracker-city"
              maxLength={TRACKER_CITY_MAX}
              placeholder="Toronto"
              value={form.cityName}
              onChange={(event) => setForm({ ...form, cityName: event.target.value })}
              onBlur={() => form.cityName !== saved.cityName && persist({ cityName: form.cityName }, ({ cityName }) => ({ cityName }))}
            />
          </div>
          {TRACKER_STATUSES.map((status) => (
            <div key={status} className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor={`tracker-intro-${status}`} hint="The line under the page's heading. Empty, the starting words come back.">
                  Introduction, {TRACKER_STATUS_PAGES[status].title}
                </FieldLabel>
                <CharacterCount value={form.intros[status]} max={TRACKER_INTRO_MAX} />
              </div>
              <Textarea
                id={`tracker-intro-${status}`}
                rows={2}
                maxLength={TRACKER_INTRO_MAX}
                value={form.intros[status]}
                onChange={(event) => setForm({ ...form, intros: { ...form.intros, [status]: event.target.value } })}
                onBlur={() =>
                  form.intros[status] !== saved.intros[status] &&
                  persist({ intros: { [status]: form.intros[status] } }, ({ intros }) => ({ intros: { [status]: intros[status] } }))
                }
              />
            </div>
          ))}
        </>
      )}
    </CollapsibleSettingsCard>
  )
}
