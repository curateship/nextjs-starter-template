import * as React from "react"

import { useReportedSaveStatus } from "@/components/settings/use-reported-save-status"
import { getAppSettingsErrorMessage, loadPomodoroSettings, savePomodoroSetting } from "@/lib/api/pomodoro/app-settings"
import type { AppSettingKey, AppSettingValue } from "@/lib/pomodoro/app-settings"
import type { MediaCatalog } from "@/lib/pomodoro/catalog"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Reading and saving the app's own settings in Flowfly's left ⋮. See
 * `workspace/docs/admin-settings.md`.
 *
 * Every change saves by itself (Tyler, 9 Oct 2026: "it has to be auto save"):
 * a pick at once, typing 700ms after the last key or when its box closes. The
 * page header says Saving…, Saved or Not saved with the reason.
 */

type Settings = { [K in AppSettingKey]: AppSettingValue<K> }
type Loaded = { settings: Settings; catalog: MediaCatalog }

/** Typing waits this long after the last key, the same as the shell's own Settings. */
const SAVE_DELAY_MS = 700

/**
 * The settings as the admin last left them, held while the page is open, so
 * the ⋮ draws at once every time it opens. Only ever filled in the browser.
 */
let held: Loaded | null = null
const listeners = new Set<() => void>()

function setHeld(next: Loaded) {
  held = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

const readHeld = () => held

/** One setting, as it is edited. Returns what it replaced, to put back if the save is refused. */
function hold<K extends AppSettingKey>(key: K, value: Settings[K]): Settings[K] | undefined {
  if (!held) return undefined
  const before = held.settings[key]
  setHeld({ ...held, settings: { ...held.settings, [key]: value } })
  return before
}

/** One setting as last edited here, or undefined until the ⋮ has read them. */
export function useHeldSetting<K extends AppSettingKey>(key: K): Settings[K] | undefined {
  return React.useSyncExternalStore(subscribe, readHeld, () => null)?.settings[key]
}

/**
 * Every setting, and the backgrounds and sounds they can name. Each open reads
 * the server again and takes only the lists from it, so a background made Live
 * a moment ago can be picked. The settings are read once: an edit made here is
 * already in them.
 */
export function useAppSettings() {
  const loaded = React.useSyncExternalStore(subscribe, readHeld, () => null)
  const [error, setError] = React.useState<string | null>(null)
  const [attempt, setAttempt] = React.useState(0)
  React.useEffect(() => {
    let live = true
    loadPomodoroSettings().then(
      (next) => setHeld(held ? { ...held, catalog: next.catalog } : next),
      (failure: unknown) => {
        // Already drawn from what is held: a failed quiet read changes nothing.
        if (live && !held) setError(getAppSettingsErrorMessage(failure))
      }
    )
    return () => {
      live = false
    }
  }, [attempt])
  return {
    loaded,
    error,
    retry: () => {
      setError(null)
      setAttempt((count) => count + 1)
    },
  }
}

type Pending = { timer: ReturnType<typeof setTimeout>; run: () => void }

/**
 * Saves one after another, so two quick edits reach the database in the order
 * they were made. A refused one says why in the header and the error toast.
 */
export function useAutoSave(describeError: (error: unknown) => string) {
  const setStatus = useReportedSaveStatus()
  const queue = React.useRef<Promise<unknown>>(Promise.resolve())
  const pending = React.useRef(new Map<string, Pending>())

  const cancel = React.useCallback((id: string) => {
    const waiting = pending.current.get(id)
    if (!waiting) return
    clearTimeout(waiting.timer)
    pending.current.delete(id)
  }, [])

  /** Saves now. Resolves true once it is stored; `undo` runs if it is refused. */
  const now = React.useCallback(
    (id: string, action: () => Promise<unknown>, undo?: () => void) => {
      cancel(id)
      const run = queue.current.then(async () => {
        setStatus("saving")
        try {
          await action()
          setStatus("saved")
          return true
        } catch (error) {
          undo?.()
          const message = describeError(error)
          setStatus({ blocked: message })
          showErrorToast(message)
          return false
        }
      })
      queue.current = run
      return run
    },
    [cancel, describeError, setStatus]
  )

  /** Saves once typing stops, replacing a save of the same thing still waiting. */
  const soon = React.useCallback(
    (id: string, action: () => Promise<unknown>, undo?: () => void) => {
      cancel(id)
      const run = () => {
        pending.current.delete(id)
        void now(id, action, undo)
      }
      pending.current.set(id, { timer: setTimeout(run, SAVE_DELAY_MS), run })
    },
    [cancel, now]
  )

  /** A waiting save goes at once, when its box closes or Enter is pressed. */
  const flush = React.useCallback((id: string) => {
    const waiting = pending.current.get(id)
    if (!waiting) return
    clearTimeout(waiting.timer)
    waiting.run()
  }, [])

  /** A value that fails its check is not sent, and the header says why. */
  const refuse = React.useCallback(
    (id: string, reason: string) => {
      cancel(id)
      setStatus({ blocked: reason })
    },
    [cancel, setStatus]
  )

  // Closing the ⋮ mid-typing still saves what was typed.
  React.useEffect(() => {
    const waiting = pending.current
    return () => {
      for (const save of waiting.values()) {
        clearTimeout(save.timer)
        save.run()
      }
    }
  }, [])

  return React.useMemo(() => ({ now, soon, flush, refuse, cancel }), [now, soon, flush, refuse, cancel])
}

/** One setting through `useAutoSave`. It shows at once, and goes back if the save is refused. */
export function useSettingSave() {
  const save = useAutoSave(getAppSettingsErrorMessage)
  /** What each setting was before typing began, so a refused save goes back to what is stored. */
  const stored = React.useRef(new Map<AppSettingKey, unknown>())
  return React.useMemo(() => {
    const send = <K extends AppSettingKey>(key: K, value: Settings[K]) => {
      const before = hold(key, value)
      if (!stored.current.has(key)) stored.current.set(key, before)
      return {
        action: async () => {
          await savePomodoroSetting(key, value)
          stored.current.set(key, value)
        },
        undo: () => {
          const was = stored.current.get(key) as Settings[K] | undefined
          if (was !== undefined) hold(key, was)
        },
      }
    }
    return {
      now: <K extends AppSettingKey>(key: K, value: Settings[K]) => {
        const { action, undo } = send(key, value)
        return save.now(key, action, undo)
      },
      soon: <K extends AppSettingKey>(key: K, value: Settings[K]) => {
        const { action, undo } = send(key, value)
        save.soon(key, action, undo)
      },
      flush: save.flush,
      refuse: save.refuse,
    }
  }, [save])
}

export type SettingSave = ReturnType<typeof useSettingSave>
