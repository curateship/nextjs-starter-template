import * as React from "react"

import { CollapsibleSettingsCard } from "@/components/settings/collapsible-settings-card"
import { SettingsSwitchRow } from "@/components/settings/settings-switch-row"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { loadPeopleSettings, savePeopleSettingsPart } from "@/lib/api/directory-people/settings"
import { describeAuthError } from "@/lib/api/error-message"
import type { PeopleSettings } from "@/lib/directory-people/people-settings"
import { PERSON_CARD_STYLE_LABELS, PERSON_CARD_STYLES, readPersonCardStyle } from "@/lib/directory-people/person-fields"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"

const errorMessage = (error: unknown) =>
  describeAuthError(error instanceof Error ? error.message : "") ?? "The People settings could not be saved. Please try again."

/** Settings → Directory → People (task people/01, Parts 20, 52, 54 and 56). Every answer saves itself. */
export function PeopleSettingsCard() {
  const [settings, setSettings] = React.useState<PeopleSettings | null>(null)
  const [save, saving] = useAsyncAction(errorMessage)
  const read = useLoad(loadPeopleSettings, () => "The People settings could not be loaded.", { onLoad: setSettings })

  /** Shows the change at once, and puts the old answer back if the save is refused. */
  const persist = (patch: Partial<PeopleSettings>) => {
    const previous = settings
    if (!previous) return
    setSettings({ ...previous, ...patch })
    void save(async () => setSettings(await savePeopleSettingsPart(patch))).then((done) => {
      if (!done) setSettings(previous)
    })
  }

  return (
    <CollapsibleSettingsCard
      storageId="directory-people"
      title="People"
      description="How people's cards look, and what visitors and the people themselves can do."
      contentClassName="space-y-6"
    >
      {!settings ? (
        read.error ? (
          <ErrorRow message={read.error} onRetry={read.retry} />
        ) : (
          <LoadingRow label="Reading…" />
        )
      ) : (
        <>
          <div className="grid gap-2">
            <FieldLabel
              htmlFor="people-card-style"
              hint="For lists of several roles, such as the home page. A list of one role uses the look picked on that role, in People, ⋮, Roles."
            >
              Cards
            </FieldLabel>
            <Select
              value={settings.cardStyle}
              disabled={saving}
              onValueChange={(value) => persist({ cardStyle: readPersonCardStyle(value) })}
            >
              <SelectTrigger id="people-card-style" className="w-full sm:w-fit">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PERSON_CARD_STYLES.map((style) => (
                  <SelectItem key={style} value={style}>
                    {PERSON_CARD_STYLE_LABELS[style]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <SettingsSwitchRow
            id="people-suggestions"
            label="Visitors can suggest a person"
            hint="The form is at /add-person. It also needs the Suggest a person page to be on, under Pages. What they send waits for you."
            checked={settings.suggestions}
            disabled={saving}
            onCheckedChange={(suggestions) => persist({ suggestions })}
          />
          <SettingsSwitchRow
            id="people-messages"
            label="Visitors can message somebody who looks after their own page"
            hint="The site emails it to them, and nobody sees their address. Each person can turn it off for their own page on My listings."
            checked={settings.messages}
            disabled={saving}
            onCheckedChange={(messages) => persist({ messages })}
          />
          <SettingsSwitchRow
            id="people-badges"
            label="People can put a badge on their own website"
            hint="Somebody who looks after their own page copies it on My listings. It links to their page here."
            checked={settings.badges}
            disabled={saving}
            onCheckedChange={(badges) => persist({ badges })}
          />
        </>
      )}
    </CollapsibleSettingsCard>
  )
}
