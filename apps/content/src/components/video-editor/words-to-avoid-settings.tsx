import * as React from "react"

import { CollapsibleSettingsCard } from "@/components/settings/collapsible-settings-card"
import { useReportedSaveStatus } from "@/components/settings/use-reported-save-status"
import { CardGroup } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import { useSaveAfterTyping } from "@/components/video-editor/use-save-after-typing"
import { heldWordsToAvoid, holdWordsToAvoid } from "@/components/video-editor/use-words-to-avoid"
import { describeAuthError } from "@/lib/api/error-message"
import { loadWordsToAvoid, saveWordsToAvoidList } from "@/lib/api/video/words-to-avoid"
import { plural } from "@/lib/format/plural"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { parseBannedWords } from "@/lib/video/script-check"

/** How long after the last keystroke the list saves itself. */
const SAVE_AFTER_MS = 700

const readWords = (text: string) => parseBannedWords(text, "Words to avoid")

function problemMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  return describeAuthError(message) ?? "The words to avoid could not be saved."
}

/**
 * Settings → App settings → Words to avoid (`workspace/docs/words-to-avoid.md`):
 * the one list marked in a video's subtitles, description, name and text
 * clips. Saves itself as you type.
 */
export default function WordsToAvoidSettings() {
  const [text, setText] = React.useState(() => heldWordsToAvoid()?.words.join("\n") ?? "")
  const [anyYear, setAnyYear] = React.useState(() => heldWordsToAvoid()?.anyYear ?? true)
  const [ready, setReady] = React.useState(() => heldWordsToAvoid() !== null)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reloads, setReloads] = React.useState(0)
  // Set on leaving the box, so a half-typed word is never shouted about; the reason then stays until the list is right.
  const [told, setTold] = React.useState(false)
  const setSaveStatus = useReportedSaveStatus()
  const typing = useSaveAfterTyping(SAVE_AFTER_MS)

  React.useEffect(() => {
    if (heldWordsToAvoid()) return
    let cancelled = false
    loadWordsToAvoid()
      .then((loaded) => {
        holdWordsToAvoid(loaded)
        if (cancelled) return
        setText(loaded.words.join("\n"))
        setAnyYear(loaded.anyYear)
        setReady(true)
      })
      .catch((error) => {
        if (!cancelled) setLoadError(problemMessage(error))
      })
    return () => {
      cancelled = true
    }
  }, [reloads])

  async function save(typed: string, years: boolean) {
    const { words, problem } = readWords(typed)
    if (problem) return
    const before = heldWordsToAvoid()
    const list = { words, anyYear: years }
    if (!before || JSON.stringify(before) === JSON.stringify(list)) return
    holdWordsToAvoid(list)
    setSaveStatus("saving")
    dismissErrorToast()
    try {
      await saveWordsToAvoidList(list)
      setSaveStatus("saved")
    } catch (error) {
      // What was typed stays in the box, so a refused save loses nothing.
      holdWordsToAvoid(before)
      setSaveStatus("idle")
      showErrorToast(problemMessage(error))
    }
  }

  const read = readWords(text)
  const count = read.words.length
  const problem = told ? read.problem : null

  return (
    <CardGroup>
      <CollapsibleSettingsCard
        storageId="video-words-to-avoid"
        title="Words to avoid"
        description="Marked in a video's subtitles, description, name and text on the picture. It never stops an export or a post. Banned words, in Scripts, are only for a script an AI voice reads."
      >
        {loadError ? (
          <ErrorRow
            message={loadError}
            onRetry={() => {
              setLoadError(null)
              setReloads((reload) => reload + 1)
            }}
          />
        ) : !ready ? (
          <LoadingRow label="Reading the words to avoid" />
        ) : (
          <div className="grid gap-4">
            <div className="grid gap-2">
              <FieldLabel
                htmlFor="words-to-avoid"
                hint="One word or short phrase per line, or separated by commas. Capitals don't matter, except that May and March count only with one. An empty list marks nothing."
              >
                Words to mark
              </FieldLabel>
              <Textarea
                id="words-to-avoid"
                rows={8}
                value={text}
                aria-invalid={problem ? true : undefined}
                aria-describedby={problem ? "words-to-avoid-problem" : undefined}
                placeholder="coming soon"
                onChange={(event) => {
                  const next = event.target.value
                  setText(next)
                  if (!readWords(next).problem) setTold(false)
                  typing.later(() => void save(next, anyYear))
                }}
                onBlur={() => {
                  typing.cancel()
                  // Leaving the box tidies it to the list that was saved, or says why it was not.
                  if (read.problem) setTold(true)
                  else setText(read.words.join("\n"))
                  void save(text, anyYear)
                }}
              />
              {problem ? (
                <p id="words-to-avoid-problem" role="alert" className="text-sm [overflow-wrap:anywhere] text-destructive">
                  {problem}
                </p>
              ) : null}
              <p className="text-sm text-muted-foreground">
                {count} {plural(count, "word")} on the list.
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={anyYear}
                onCheckedChange={(on) => {
                  typing.cancel()
                  setAnyYear(on === true)
                  if (read.problem) setTold(true)
                  void save(text, on === true)
                }}
              />
              Any year, such as 2026
            </label>
          </div>
        )}
      </CollapsibleSettingsCard>
    </CardGroup>
  )
}
