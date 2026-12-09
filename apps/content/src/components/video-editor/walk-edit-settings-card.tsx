import * as React from "react"

import { CollapsibleSettingsCard } from "@/components/settings/collapsible-settings-card"
import { useReportedSaveStatus } from "@/components/settings/use-reported-save-status"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  heldWalkEditSettings,
  holdWalkEditSettings,
  readWalkEditSettingsOnce,
} from "@/components/video-editor/use-walk-edit-settings"
import { useSaveAfterTyping } from "@/components/video-editor/use-save-after-typing"
import { saveWalkEditSettingsNow } from "@/lib/api/video/walk-edit"
import { describeAuthError } from "@/lib/api/error-message"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import {
  FINDER_IDS,
  FINDER_LEVEL_LABELS,
  FINDER_LEVELS,
  FINDERS,
  MAX_MUSIC_SECONDS,
  MAX_STILL_SECONDS,
  MIN_MUSIC_SECONDS,
  MIN_STILL_SECONDS,
  walkEditSettingsSchema,
  type FinderId,
  type FinderLevel,
  type WalkEditSettings,
} from "@/lib/video/walk-edit-settings"

/** How long after the last keystroke the seconds box saves itself. */
const SAVE_AFTER_MS = 700

/** The two finders with seconds of their own: Still's least stillness, and Music's shortest stretch (Features/08 Part 5). */
type SecondsField = "stillSeconds" | "musicSeconds"
const INVALID_MESSAGE: Record<SecondsField, string> = {
  stillSeconds: `Still needs whole seconds from ${MIN_STILL_SECONDS} to ${MAX_STILL_SECONDS}.`,
  musicSeconds: `Music needs whole seconds from ${MIN_MUSIC_SECONDS} to ${MAX_MUSIC_SECONDS}.`,
}

function problemMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  return describeAuthError(message) ?? "The walk editing settings could not be saved."
}

/**
 * The Walk editing card on Settings → App settings → YouTube: Smooth every
 * cut (`workspace/docs/smooth-cuts.md`) and what each finder in the editor's
 * Review list looks for (`workspace/docs/review-list.md`). One for every
 * video. Saves itself as you change it.
 */
export function WalkEditSettingsCard() {
  const [settings, setSettings] = React.useState<WalkEditSettings | null>(() => heldWalkEditSettings())
  const [seconds, setSeconds] = React.useState(() => String(heldWalkEditSettings()?.stillSeconds ?? ""))
  const [musicSeconds, setMusicSeconds] = React.useState(() => String(heldWalkEditSettings()?.musicSeconds ?? ""))
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reloads, setReloads] = React.useState(0)
  const [invalid, setInvalid] = React.useState<Record<SecondsField, boolean>>({ stillSeconds: false, musicSeconds: false })
  const setSaveStatus = useReportedSaveStatus()
  const typing = useSaveAfterTyping(SAVE_AFTER_MS)

  React.useEffect(() => {
    if (heldWalkEditSettings()) return
    let cancelled = false
    readWalkEditSettingsOnce()
      .then((loaded) => {
        if (cancelled) return
        setSettings(loaded)
        setSeconds(String(loaded.stillSeconds))
        setMusicSeconds(String(loaded.musicSeconds))
      })
      .catch((error) => {
        if (!cancelled) setLoadError(problemMessage(error))
      })
    return () => {
      cancelled = true
    }
  }, [reloads])

  async function save(next: WalkEditSettings) {
    const before = heldWalkEditSettings()
    if (!before || JSON.stringify(before) === JSON.stringify(next)) return
    holdWalkEditSettings(next)
    setSaveStatus("saving")
    dismissErrorToast()
    try {
      await saveWalkEditSettingsNow(next)
      setSaveStatus("saved")
    } catch (error) {
      holdWalkEditSettings(before)
      setSettings(before)
      setSaveStatus("idle")
      showErrorToast(problemMessage(error))
    }
  }

  /** A switch or a pick saves the moment it changes. */
  function pick(next: WalkEditSettings) {
    setSettings(next)
    void save(next)
  }

  function finder(id: FinderId, patch: Partial<WalkEditSettings["finders"][FinderId]>) {
    if (!settings) return
    pick({ ...settings, finders: { ...settings.finders, [id]: { ...settings.finders[id], ...patch } } })
  }

  function saveSeconds(field: SecondsField, text: string, sayProblem: boolean) {
    if (!settings) return
    const value = /^\d+$/.test(text.trim()) ? Number(text.trim()) : NaN
    const parsed = walkEditSettingsSchema.shape[field].safeParse(value)
    if (!parsed.success) {
      setInvalid((was) => ({ ...was, [field]: true }))
      if (sayProblem) showErrorToast(INVALID_MESSAGE[field])
      return
    }
    setInvalid((was) => ({ ...was, [field]: false }))
    const next = { ...settings, [field]: parsed.data }
    setSettings(next)
    void save(next)
  }

  return (
    <CollapsibleSettingsCard
      storageId="video-walk-edit"
      title="Walk editing"
      description="How the editor smooths the cuts in your footage, and what Trim clips in the editor's Tools looks for."
    >
      {loadError ? (
        <ErrorRow
          message={loadError}
          onRetry={() => {
            setLoadError(null)
            setReloads((reload) => reload + 1)
          }}
        />
      ) : !settings ? (
        <LoadingRow label="Reading the walk editing settings…" />
      ) : (
        <div className="grid gap-5">
          <div className="flex items-center justify-between gap-4">
            <span className="grid gap-0.5">
              <Label htmlFor="walk-edit-smooth">Smooth every cut</Label>
              <span className="text-sm text-muted-foreground">
                A short sound fade and a short crossfade where two pieces of footage meet, in the editor and the export. A fade
                or a blend set on a clip by hand stays as it is.
              </span>
            </span>
            <Switch id="walk-edit-smooth" checked={settings.smoothCuts} onCheckedChange={(on) => pick({ ...settings, smoothCuts: on })} />
          </div>

          <div className="grid gap-3">
            <h3 className="text-sm font-medium">What Trim clips finds</h3>
            {FINDER_IDS.map((id) => (
              <div key={id} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-center">
                <FieldLabel htmlFor={`walk-edit-${id}`} hint={FINDERS[id].hint}>
                  {FINDERS[id].label}
                </FieldLabel>
                {id === "still" ? (
                  <Input
                    id={`walk-edit-${id}`}
                    inputMode="numeric"
                    aria-label="Still for at least, in seconds"
                    value={seconds}
                    disabled={!settings.finders.still.on}
                    aria-invalid={invalid.stillSeconds || undefined}
                    onChange={(event) => {
                      setSeconds(event.target.value)
                      const text = event.target.value
                      typing.later(() => saveSeconds("stillSeconds", text, false))
                    }}
                    onBlur={() => {
                      typing.cancel()
                      saveSeconds("stillSeconds", seconds, true)
                    }}
                  />
                ) : (
                  <Select
                    value={settings.finders[id].level}
                    disabled={!settings.finders[id].on}
                    onValueChange={(level) => finder(id, { level: level as FinderLevel })}
                  >
                    <SelectTrigger id={`walk-edit-${id}`} className="w-full" aria-label={`${FINDERS[id].label}: how much it finds`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FINDER_LEVELS.map((level) => (
                        <SelectItem key={level} value={level}>
                          {FINDER_LEVEL_LABELS[level]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <Switch
                  aria-label={`Find ${FINDERS[id].label.toLowerCase()}`}
                  checked={settings.finders[id].on}
                  onCheckedChange={(on) => finder(id, { on })}
                />
              </div>
            ))}
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-center">
              <FieldLabel htmlFor="walk-edit-music-seconds" hint="A stretch of music shorter than this is not listed, such as a car passing with its radio on.">
                Shortest music listed
              </FieldLabel>
              <Input
                id="walk-edit-music-seconds"
                inputMode="numeric"
                aria-label="Shortest music listed, in seconds"
                value={musicSeconds}
                disabled={!settings.finders.music.on}
                aria-invalid={invalid.musicSeconds || undefined}
                onChange={(event) => {
                  setMusicSeconds(event.target.value)
                  const text = event.target.value
                  typing.later(() => saveSeconds("musicSeconds", text, false))
                }}
                onBlur={() => {
                  typing.cancel()
                  saveSeconds("musicSeconds", musicSeconds, true)
                }}
              />
            </div>
            <p className="text-sm text-muted-foreground">
              Still counts a stretch of this many seconds or more, and Music lists a stretch this long or longer.
            </p>
          </div>
        </div>
      )}
    </CollapsibleSettingsCard>
  )
}
