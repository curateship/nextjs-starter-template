import * as React from "react"

import { useEditorRuntime } from "@/components/video-editor/editor-store"
import { useEditorPersonKey } from "@/components/video-editor/project-guest"
import { Hint } from "@/components/video-assets/hint"
import { subtitleAt } from "@/lib/video/subtitles"

/**
 * The CC button on the player's bar and the line it shows over the picture
 * (`workspace/docs/subtitles.md`, Part 6). The line under the playhead sits
 * over the foot of the picture as white words on a dark strip, the way
 * YouTube shows them. It is drawn over the player only: the export never
 * reads it, whatever the button says. The button is remembered per person,
 * in this browser.
 */

const listeners = new Set<() => void>()

function storageKey(person: string) {
  return `content:subtitles-on-player:${person}`
}

function readShown(person: string) {
  if (typeof window === "undefined") return false
  try {
    return window.localStorage.getItem(storageKey(person)) === "1"
  } catch {
    return false
  }
}

function writeShown(person: string, shown: boolean) {
  try {
    if (shown) window.localStorage.setItem(storageKey(person), "1")
    else window.localStorage.removeItem(storageKey(person))
  } catch {
    // A browser that keeps nothing still shows them until the page closes.
  }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key?.startsWith("content:subtitles-on-player:")) listener()
  }
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", onStorage)
  }
}

/** Whether this person shows the subtitles over the player, and the switch. */
function useSubtitlesOnPlayer() {
  const person = useEditorPersonKey()
  const shown = React.useSyncExternalStore(subscribe, () => readShown(person), () => false)
  const toggle = React.useCallback(() => writeShown(person, !readShown(person)), [person])
  return { shown, toggle }
}

export function SubtitlesOnPlayerButton({ style }: { style: React.CSSProperties }) {
  const { shown, toggle } = useSubtitlesOnPlayer()
  const label = shown ? "Hide the subtitles on the player" : "Show the subtitles on the player"
  return (
    <Hint label={label}>
      <button
        type="button"
        className="st-hovbg"
        aria-label={label}
        aria-pressed={shown}
        onClick={toggle}
        style={{ ...style, fontSize: 11, fontWeight: 700, letterSpacing: ".04em" }}
      >
        <span
          style={{
            padding: "2px 4px",
            borderRadius: 4,
            border: "1.5px solid currentColor",
            lineHeight: 1,
            color: shown ? "var(--ink)" : "var(--mut)",
            background: shown ? "color-mix(in oklch, var(--ink), transparent 88%)" : "transparent",
          }}
        >
          CC
        </span>
      </button>
    </Hint>
  )
}

/** The line under the playhead, over the foot of the picture, while CC is on. */
export function SubtitleOverlay() {
  const { shown } = useSubtitlesOnPlayer()
  if (!shown) return null
  return <SubtitleLine />
}

function SubtitleLine() {
  const { clock, store } = useEditorRuntime()
  const text = React.useSyncExternalStore(
    (listener) => {
      const offClock = clock.subscribe(listener)
      const offStore = store.subscribe(listener)
      return () => {
        offClock()
        offStore()
      }
    },
    () => subtitleAt(store.getSnapshot().state.subtitles, clock.getTime())?.text.trim() ?? "",
    () => ""
  )
  if (!text) return null
  return (
    <div
      aria-live="off"
      data-subtitle-overlay
      className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center"
      style={{ zIndex: 92, containerType: "size", top: 0 }}
    >
      <p
        className="self-end text-center whitespace-pre-line text-white"
        style={{
          maxWidth: "80%",
          marginBottom: "6cqh",
          padding: "0.15em 0.4em",
          fontSize: "max(11px, 4.2cqh)",
          lineHeight: 1.3,
          background: "rgba(8,8,8,.75)",
          borderRadius: 2,
          boxDecorationBreak: "clone",
          WebkitBoxDecorationBreak: "clone",
        }}
      >
        {text}
      </p>
    </div>
  )
}
