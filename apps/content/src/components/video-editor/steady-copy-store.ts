import * as React from "react"

import { describeAuthError } from "@/lib/api/error-message"
import { requestSteadyCopy, type SteadyCopyState } from "@/lib/api/video/steady-copies"
import { steadyCopyCovers, steadyCopyKey, steadySpan, type SteadySpan } from "@/lib/video/steady-span"

/**
 * What the editor knows about each steadied copy (steady-shaky-footage.md),
 * kept outside React so the preview and the inspector read one answer and
 * only one of them asks the server. A copy covers the part of its file a
 * clip plays (steady-span.ts), so the answers are kept by file and part. A
 * copy still being made is asked about again every few seconds until it is
 * ready or gives up, the same way a cleaned sound is (sound-tool-store.ts).
 */

const POLL_MS = 4000
// Half an hour of asking; a part of a clip is made in well under that.
const MAX_POLLS = 450
const TOO_LONG_MESSAGE = "Steadying the video is taking too long"
// A part is asked for once its clip has stopped changing for this long, so
// dragging a trim handle does not queue a copy at every step it passes.
const SETTLE_MS = 1000

type Wanted = { key: string; mediaId: string; span: SteadySpan | null }

const listeners = new Set<() => void>()
const states = new Map<string, SteadyCopyState>()
const wantedByKey = new Map<string, Wanted>()
const polls = new Map<string, number>()
const asking = new Set<string>()

/** A part back from its key, "file id:from-to", or the file's id alone for the whole file. */
function wantedFromKey(key: string): Wanted {
  const [mediaId, part] = key.split(":")
  const [fromMs, toMs] = (part ?? "").split("-").map(Number)
  return { key, mediaId, span: part ? { fromMs, toMs } : null }
}

/** The key a clip's steadied copy is kept under: its file and the part it plays. */
export function clipSteadyKey(clip: Parameters<typeof steadySpan>[0] & { mediaId?: string }) {
  return steadyCopyKey(clip.mediaId ?? "", steadySpan(clip))
}

/**
 * A part's answer: its own, or a finished copy of the same file already
 * known to hold it, such as after a trim made the clip shorter.
 */
function stateFor({ key, mediaId, span }: Wanted): SteadyCopyState | undefined {
  const own = states.get(key)
  if (own?.status === "ready") return own
  for (const [otherKey, state] of states) {
    if (state.status !== "ready" || wantedByKey.get(otherKey)?.mediaId !== mediaId) continue
    if (steadyCopyCovers(state, span)) return state
  }
  return own
}

function signature(state: SteadyCopyState | undefined) {
  if (!state || state.status === "preparing") return "preparing"
  return state.status === "ready" ? `ready ${state.url} ${state.fromMs}` : `failed ${state.error}`
}

function changed() {
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

async function ask(wanted: Wanted, retry = false) {
  const { key, mediaId, span } = wanted
  if (asking.has(key)) return
  asking.add(key)
  const before = signature(states.get(key))
  try {
    states.set(key, await requestSteadyCopy(mediaId, span, retry))
  } catch (error) {
    const message = error instanceof Error ? error.message : ""
    states.set(key, {
      status: "failed",
      // A sign-in that ran out reads as a sentence, never its code ("AUTH_REQUIRED").
      error: describeAuthError(message) ?? (message || "Steadying the video failed"),
    })
  } finally {
    asking.delete(key)
  }
  if (signature(states.get(key)) !== before) changed()
  if (states.get(key)?.status !== "preparing") return
  const count = (polls.get(key) ?? 0) + 1
  polls.set(key, count)
  if (count < MAX_POLLS) {
    setTimeout(() => void ask(wanted), POLL_MS)
  } else {
    states.set(key, { status: "failed", error: TOO_LONG_MESSAGE })
    changed()
  }
}

/** Put a copy that failed back in the worker's queue. */
export function retrySteadyCopy(clip: Parameters<typeof steadySpan>[0] & { mediaId: string }) {
  const span = steadySpan(clip)
  const wanted = { key: steadyCopyKey(clip.mediaId, span), mediaId: clip.mediaId, span }
  wantedByKey.set(wanted.key, wanted)
  states.set(wanted.key, { status: "preparing" })
  polls.delete(wanted.key)
  changed()
  void ask(wanted, true)
}

type SteadyClip = Parameters<typeof steadySpan>[0] & { kind: string; mediaId?: string; steady?: boolean }

/**
 * Where the steadied copy of every part these clips steady stands, by
 * `clipSteadyKey`. Until a part has an answer it reads as being made.
 */
export function useSteadyCopies(clips: SteadyClip[]) {
  const wanted = React.useMemo(() => {
    const byKey = new Map<string, Wanted>()
    for (const clip of clips) {
      if (clip.kind !== "video" || !clip.steady || !clip.mediaId) continue
      const span = steadySpan(clip)
      const key = steadyCopyKey(clip.mediaId, span)
      byKey.set(key, { key, mediaId: clip.mediaId, span })
    }
    return [...byKey.values()]
  }, [clips])
  // Keyed by the parts, not the list, so an edit elsewhere on the timeline
  // does not restart the wait for a part already waiting.
  const parts = wanted.map((each) => each.key).join("|")
  React.useEffect(() => {
    const wanted = parts ? parts.split("|").map(wantedFromKey) : []
    for (const each of wanted) wantedByKey.set(each.key, each)
    const fresh = wanted.filter((each) => !states.has(each.key) && !asking.has(each.key) && stateFor(each)?.status !== "ready")
    if (!fresh.length) return
    const timer = setTimeout(() => {
      for (const each of fresh) {
        if (states.has(each.key) || asking.has(each.key)) continue
        states.set(each.key, { status: "preparing" })
        void ask(each)
      }
    }, SETTLE_MS)
    return () => clearTimeout(timer)
  }, [parts])
  const read = () => wanted.map((each) => `${each.key} ${signature(stateFor(each))}`).join("|")
  const seen = React.useSyncExternalStore(subscribe, read, read)
  return React.useMemo(() => {
    void seen
    return new Map(wanted.map((each) => [each.key, stateFor(each) ?? { status: "preparing" as const }]))
  }, [wanted, seen])
}
