import * as React from "react"

import { useShellRuntime } from "@/components/shell/shell-layout"
import type { SaveStatus } from "@/components/shell/sticky-header/sticky-header"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/** Same rhythm as every other auto-save in this app. */
const SAVE_DEBOUNCE_MS = 700

/** How a draft that saves itself stands. "waiting" is typed and not sent yet. */
export type SaveState = "saved" | "waiting" | "saving" | "failed" | { blocked: string }

type SaveOptions<T> = {
  /** May answer `false` to say it refused without failing. The draft then stays unsaved. */
  save: (value: T) => Promise<unknown>
  describeError: (error: unknown) => string
  /** Stops a save before it starts, for a draft that cannot be saved yet, and says why. */
  blockedReason?: (value: T) => string | null
  delay?: number
}

/**
 * The one way anything typed here saves itself: a whole value, 700ms after the
 * last change. `useAutoSave` and `useFormAutoSave` are its two shapes.
 *
 * - **One save at a time**, each sending the value as it stands when its turn
 *   comes, so an older save can never land after a newer one.
 * - **A change made during a save** is sent after it, even one that only puts
 *   the old words back.
 * - **Closing the record sends the last change** rather than dropping it, and
 *   so does hiding the browser tab, which is often a tab about to be shut.
 *   When something typed can't be saved, closing says so.
 * - **A refused or failed save keeps what was typed**, and the next change, or
 *   closing, tries again.
 */
function useSaver<T>(initial: T, given: SaveOptions<T>, onState: (state: SaveState) => void) {
  const latest = React.useRef(initial)
  const savedText = React.useRef(JSON.stringify(initial))
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const queue = React.useRef<Promise<unknown>>(Promise.resolve())
  const again = React.useRef<() => void>(() => undefined)
  // The newest ones are always used, so callers may write them inline.
  const options = React.useRef(given)
  const told = React.useRef(onState)
  useEffectBeforePaint(() => {
    options.current = given
    told.current = onState
  })
  const state = React.useRef<SaveState>("saved")
  const report = React.useCallback((next: SaveState) => {
    state.current = next
    told.current(next)
  }, [])

  const isSaved = React.useCallback(() => JSON.stringify(latest.current) === savedText.current, [])

  const send = React.useCallback((closing = false): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const run = queue.current.then(async () => {
      const value = latest.current
      const text = JSON.stringify(value)
      if (text === savedText.current) {
        // Typed and put back before it was sent.
        if (state.current !== "saved") report("saved")
        return true
      }
      const blocked = options.current.blockedReason?.(value)
      if (blocked) {
        report({ blocked })
        if (closing) {
          showErrorToast("Your last changes there were not saved, because one field held something that could not be.")
        }
        return false
      }
      report("saving")
      try {
        if ((await options.current.save(value)) === false) {
          report("failed")
          return false
        }
      } catch (error) {
        report("failed")
        showErrorToast(options.current.describeError(error))
        return false
      }
      savedText.current = text
      if (JSON.stringify(latest.current) === text) report("saved")
      else {
        report("waiting")
        // Put back to what was saved before this save landed: nothing else would send it.
        timer.current ??= setTimeout(() => again.current(), options.current.delay ?? SAVE_DEBOUNCE_MS)
      }
      return true
    })
    queue.current = run
    return run
  }, [report])
  useEffectBeforePaint(() => {
    again.current = () => void send()
  }, [send])

  /** The draft changed: it is sent once the typing stops. */
  const change = React.useCallback(
    (next: T) => {
      latest.current = next
      if (timer.current) clearTimeout(timer.current)
      report("waiting")
      timer.current = setTimeout(() => {
        timer.current = null
        void send()
      }, options.current.delay ?? SAVE_DEBOUNCE_MS)
    },
    [report, send]
  )

  /** Takes a value the server already holds, throwing away the draft. */
  const reset = React.useCallback((next: T) => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    latest.current = next
    savedText.current = JSON.stringify(next)
  }, [])

  React.useEffect(() => {
    const hiding = () => {
      if (document.visibilityState === "hidden") void send()
    }
    document.addEventListener("visibilitychange", hiding)
    return () => {
      document.removeEventListener("visibilitychange", hiding)
      void send(true)
    }
  }, [send])

  return { latest, isSaved, send, change, reset }
}

/**
 * A draft that saves itself (`useSaver`) and says so in the sticky header, for
 * the email editor and the automation editor. "Saved" clears itself after two
 * seconds.
 */
export function useAutoSave<T>(initial: T, options: SaveOptions<T>) {
  const { reportSaveStatus } = useShellRuntime()
  const [value, setValue] = React.useState(initial)
  const [saveStatus, setSaveStatus] = React.useState<SaveStatus>("idle")
  const saver = useSaver(initial, options, (state) => {
    // The header says nothing of a change until it is on its way.
    if (state !== "waiting") setSaveStatus(state === "failed" ? "idle" : state)
  })
  const { latest: latestRef, send, change: changed, reset: resetSaver, isSaved } = saver

  const change = React.useCallback(
    (updater: (current: T) => T) => {
      // Worked out eagerly from the ref rather than inside a functional
      // setState: the ref has to move synchronously, because the save reads
      // it, and a setState updater must stay pure — React may run it twice.
      const next = updater(latestRef.current)
      setValue(next)
      dismissErrorToast()
      changed(next)
    },
    [changed, latestRef]
  )
  const saveNow = React.useCallback(() => send(), [send])
  const reset = React.useCallback(
    (next: T) => {
      resetSaver(next)
      setValue(next)
    },
    [resetSaver]
  )
  /** The draft as it stands this instant, for event handlers. */
  const latest = React.useCallback(() => latestRef.current, [latestRef])

  React.useEffect(() => {
    if (saveStatus !== "saved") return
    const timer = setTimeout(() => setSaveStatus("idle"), 2000)
    return () => clearTimeout(timer)
  }, [saveStatus])

  // The editors have no bar of their own, so saving shows in the sticky header
  // alongside every other auto-save. Clearing on the way out matters, or
  // "Saved" would still be sitting there on the next page.
  React.useEffect(() => {
    reportSaveStatus(saveStatus)
  }, [reportSaveStatus, saveStatus])
  React.useEffect(() => {
    return () => reportSaveStatus(null)
  }, [reportSaveStatus])

  return { value, latest, change, saveNow, reset, isSaved }
}

/**
 * An open record that saves itself (`useSaver`) while it is typed in. The
 * record keeps its own fields and hands over the whole `value` on each render;
 * the first one is the record as it opened, already saved, so key the form by
 * the record's id. `state` is for Details' Changes line (`PropertySaveRow`).
 */
export function useFormAutoSave<T>({
  value,
  ready,
  ...options
}: Omit<SaveOptions<T>, "blockedReason"> & {
  value: T
  /** False while a field holds something the server would refuse. */
  ready: boolean
}): {
  state: SaveState
  /**
   * Saves what was typed now, before something that must come after it, such
   * as a post's Update. Answers false when something typed is still not saved.
   */
  flush: () => Promise<boolean>
} {
  const [state, setState] = React.useState<SaveState>("saved")
  const { send, change, isSaved } = useSaver(
    value,
    { ...options, blockedReason: () => (ready ? null : "Not saved yet") },
    setState
  )
  // A field put right can be all that changed, and what waited for it goes then.
  const text = `${ready} ${JSON.stringify(value)}`
  const seen = React.useRef(text)
  useEffectBeforePaint(() => {
    if (seen.current === text) return
    seen.current = text
    change(value)
  })
  const flush = React.useCallback(async () => {
    await send()
    return isSaved()
  }, [send, isSaved])
  return { state, flush }
}
