import * as React from "react"

import { SettingChoiceRow, type RowValue } from "@/components/content-app/app-settings/setting-rows"
import { SettingsWords } from "@/components/content-app/settings-words"
import { useReportedSaveStatus } from "@/components/settings/use-reported-save-status"
import { AI_PROVIDER_NAMES } from "@/lib/ai/ai-models"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { loadWriterSettings, saveWriterFn, type WriterSettings } from "@/lib/api/viral/viral-writer"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { canUseWriter, keyPhrase, WRITERS, writerById, type WriterId } from "@/lib/viral/writers"

/** The settings as last read, held for the life of the page, so coming back to it draws at once. */
let held: WriterSettings | null = null

/**
 * AI writer, a row in the ⋮ of Projects (`workspace/docs/ai-analysis.md`): which AI writes
 * Viral's words, picked once for every project (Tyler, 6 Nov 2026: "Once in
 * Settings"). It saves the moment it is picked. A writer whose key is missing
 * is listed greyed out with the key to add, as Video's writer choice does.
 */
export function WriterRow({ icon, open, onOpenChange }: { icon: React.ReactNode; open: boolean; onOpenChange: (open: boolean) => void }) {
  const [settings, setSettingsState] = React.useState<WriterSettings | null>(held)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reloads, setReloads] = React.useState(0)
  const setSaveStatus = useReportedSaveStatus()

  function setSettings(next: WriterSettings) {
    held = next
    setSettingsState(next)
  }

  React.useEffect(() => {
    let cancelled = false
    loadWriterSettings().then(
      (loaded) => {
        held = loaded
        if (!cancelled) setSettingsState(loaded)
      },
      (error: unknown) => {
        if (!cancelled) setLoadError(getViralErrorMessage(error))
      }
    )
    return () => {
      cancelled = true
    }
  }, [reloads])

  async function pick(next: WriterId) {
    if (!settings) return
    const before = settings
    // Shown at once; put back if the save is refused.
    setSettings({ ...settings, saved: next, using: next })
    setSaveStatus("saving")
    dismissErrorToast()
    try {
      setSettings(await saveWriterFn(next))
      setSaveStatus("saved")
    } catch (error) {
      setSettings(before)
      setSaveStatus("idle")
      showErrorToast(getViralErrorMessage(error))
    }
  }

  const lost = settings?.saved && settings.using !== settings.saved ? writerById(settings.saved) : null
  const using = settings?.using ? writerById(settings.using) : null

  const row: RowValue = loadError
    ? {
        failed: () => {
          setLoadError(null)
          setReloads((count) => count + 1)
        },
      }
    : !settings
      ? { reading: true }
      : { value: using?.label ?? "None", empty: !using }

  return (
    <SettingChoiceRow
      setting="writer"
      icon={icon}
      row={row}
      open={open}
      onOpenChange={onOpenChange}
      options={WRITERS.map((writer) => {
        const usable = !settings || canUseWriter(writer, settings.keys)
        return { value: writer.id, label: usable ? writer.label : `${writer.label}. Needs ${keyPhrase(writer.provider)} in Settings → AI.`, disabled: !usable }
      })}
      selected={settings?.using ?? null}
      onPick={(next) => void pick(next)}
      note={
        <SettingsWords
          words={
            !using
              ? "No AI key is saved. Add a Google Gemini, OpenAI or Anthropic key in Settings → AI."
              : lost
                ? `${lost.label} was chosen, but no ${AI_PROVIDER_NAMES[lost.provider]} key is saved any more, so ${using.label} is writing. Add the key in Settings → AI to switch back.`
                : "Writes every analysis, script, post, search line and keyword idea, in every project, at its own price. Gemini Flash still watches each video for its breakdown."
          }
        />
      }
    />
  )
}
