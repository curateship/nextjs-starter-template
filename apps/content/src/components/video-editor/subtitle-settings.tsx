import * as React from "react"

import { CollapsibleSettingsCard } from "@/components/settings/collapsible-settings-card"
import { useReportedSaveStatus } from "@/components/settings/use-reported-save-status"
import { CardGroup } from "@/components/ui/card"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { useSaveAfterTyping } from "@/components/video-editor/use-save-after-typing"
import { describeAuthError } from "@/lib/api/error-message"
import { loadSubtitleCheck, saveSubtitleCheckSetting } from "@/lib/api/video/subtitles"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { subtitleCheckSchema, type SubtitleCheck } from "@/lib/video/subtitle-check"
import { holdSubtitleCheck, heldSubtitleCheck } from "@/components/video-editor/use-subtitle-check"

/** How long after the last keystroke the numbers save themselves. */
const SAVE_AFTER_MS = 700

type Draft = Record<keyof SubtitleCheck, string>

function draftOf(check: SubtitleCheck): Draft {
  return {
    charsPerLine: String(check.charsPerLine),
    linesPerSubtitle: String(check.linesPerSubtitle),
    charsPerSecond: String(check.charsPerSecond),
    secondsAfterOpening: String(check.secondsAfterOpening),
  }
}

function checkOf(draft: Draft): SubtitleCheck | null {
  const parsed = subtitleCheckSchema.safeParse({
    charsPerLine: Number(draft.charsPerLine),
    linesPerSubtitle: Number(draft.linesPerSubtitle),
    charsPerSecond: Number(draft.charsPerSecond),
    // An empty box is not 0, which switches the check off.
    secondsAfterOpening: draft.secondsAfterOpening.trim() ? Number(draft.secondsAfterOpening) : NaN,
  })
  return parsed.success ? parsed.data : null
}

function problemMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  return describeAuthError(message) ?? "The subtitle check could not be saved."
}

const FIELDS: { key: keyof SubtitleCheck; label: string; hint: string }[] = [
  {
    key: "charsPerLine",
    label: "Characters a line",
    hint: "Where a subtitle's words wrap onto a new line. 42 is what most subtitle guides ask for.",
  },
  {
    key: "linesPerSubtitle",
    label: "Lines a subtitle",
    hint: "A subtitle whose words need more lines than this is marked as too long.",
  },
  {
    key: "charsPerSecond",
    label: "Characters a second",
    hint: "How fast a viewer can read. At 20, a 60 character subtitle needs 3 seconds on screen.",
  },
  {
    key: "secondsAfterOpening",
    label: "Seconds after the opening",
    hint: "How long the first subtitle waits after the Turn on CC text and the Subscribe button are gone, and how long the button waits after the text comes in. 0 switches this off.",
  },
]

/**
 * Settings → App settings → Subtitles (`workspace/docs/subtitles.md`, Part 10):
 * the numbers the subtitle check marks lines against. One set for the
 * whole install. Saves itself as you type.
 */
export default function SubtitleSettings() {
  const [draft, setDraft] = React.useState<Draft | null>(() => {
    const held = heldSubtitleCheck()
    return held ? draftOf(held) : null
  })
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reloads, setReloads] = React.useState(0)
  const [invalid, setInvalid] = React.useState(false)
  const setSaveStatus = useReportedSaveStatus()
  const typing = useSaveAfterTyping(SAVE_AFTER_MS)

  React.useEffect(() => {
    if (heldSubtitleCheck()) return
    let cancelled = false
    loadSubtitleCheck()
      .then((loaded) => {
        holdSubtitleCheck(loaded)
        if (!cancelled) setDraft(draftOf(loaded))
      })
      .catch((error) => {
        if (!cancelled) setLoadError(problemMessage(error))
      })
    return () => {
      cancelled = true
    }
  }, [reloads])

  async function save(value: Draft, sayProblem: boolean) {
    const check = checkOf(value)
    if (!check) {
      setInvalid(true)
      if (sayProblem) {
        showErrorToast("Characters a line is 10 to 200, lines a subtitle 1 to 5, characters a second 5 to 100, and seconds after the opening 0 to 10.")
      }
      return
    }
    setInvalid(false)
    const before = heldSubtitleCheck()
    if (!before || JSON.stringify(before) === JSON.stringify(check)) return
    holdSubtitleCheck(check)
    setSaveStatus("saving")
    dismissErrorToast()
    try {
      await saveSubtitleCheckSetting(check)
      setSaveStatus("saved")
    } catch (error) {
      holdSubtitleCheck(before)
      setSaveStatus("idle")
      showErrorToast(problemMessage(error))
    }
  }

  return (
    <CardGroup>
      <CollapsibleSettingsCard
        storageId="video-subtitle-check"
        title="Subtitle check"
        description="When a subtitle line is marked as too long, too fast to read or too soon after the opening. The check only warns; a download never waits for it."
      >
        {loadError ? (
          <ErrorRow
            message={loadError}
            onRetry={() => {
              setLoadError(null)
              setReloads((reload) => reload + 1)
            }}
          />
        ) : !draft ? (
          <LoadingRow label="Reading the subtitle check" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map((field) => (
              <div key={field.key} className="grid gap-2">
                <FieldLabel htmlFor={`subtitle-check-${field.key}`} hint={field.hint}>
                  {field.label}
                </FieldLabel>
                <Input
                  id={`subtitle-check-${field.key}`}
                  inputMode="decimal"
                  value={draft[field.key]}
                  aria-invalid={invalid || undefined}
                  onChange={(event) => {
                    const next = { ...draft, [field.key]: event.target.value }
                    setDraft(next)
                    typing.later(() => void save(next, false))
                  }}
                  onBlur={() => {
                    typing.cancel()
                    void save(draft, true)
                  }}
                />
              </div>
            ))}
          </div>
        )}
      </CollapsibleSettingsCard>
    </CardGroup>
  )
}
