import * as React from "react"

import { describeAuthError } from "@/lib/api/error-message"
import { requestSteadyCopy, type SteadyCopyState } from "@/lib/api/video/steady-copies"
import type { GrainStrength } from "@/lib/video/grain-clean"
import {
  copyKindsFor,
  sameKind,
  STEADY_ONLY,
  steadyCopyCovers,
  steadyCopyKey,
  steadySpan,
  type CopyKind,
  type SteadySpan,
} from "@/lib/video/steady-span"

/**
 * What the editor knows about each steadied copy (steady-shaky-footage.md),
 * kept outside React so the preview and the inspector read one answer and
 * only one of them asks the server. A copy covers the part of its file a
 * clip plays (steady-span.ts), so the answers are kept by file and part. A
 * copy still being made is asked about again every few seconds until it is
 * ready or gives up, the same way a cleaned sound is (sound-tool-store.ts).
 *
 * The preview's copies with their grain cleaned up (clean-up-grain.md) are kept
 * here too, each under what was done to it.
 */

const POLL_MS = 4000
// Half an hour of asking; a part of a clip is made in well under that.
const MAX_POLLS = 450
// A part is asked for once its clip has stopped changing for this long, so
// dragging a trim handle does not queue a copy at every step it passes.
const SETTLE_MS = 1000

type Wanted = { key: string; mediaId: string; span: SteadySpan | null; kind: CopyKind }

const workOf = (kind: CopyKind) => (kind.grain ? "Cleaning up the grain" : "Steadying the video")

const listeners = new Set<() => void>()
const states = new Map<string, SteadyCopyState>()
const wantedByKey = new Map<string, Wanted>()
const polls = new Map<string, number>()
const asking = new Set<string>()

/** A copy back from its key (`steadyCopyKey`): the file, its part unless it is the whole file, and what was done to it. */
function wantedFromKey(key: string): Wanted {
  const [place, done] = key.split("~")
  const [mediaId, part] = place.split(":")
  const [fromMs, toMs] = (part ?? "").split("-").map(Number)
  return {
    key,
    mediaId,
    span: part ? { fromMs, toMs } : null,
    kind: done ? { steady: done.startsWith("steady-"), grain: done.replace("steady-", "") as GrainStrength } : STEADY_ONLY,
  }
}

type KeyClip = Parameters<typeof steadySpan>[0] & { mediaId?: string; steady?: boolean; grain?: GrainStrength }

/** The key a clip's steadied copy is kept under: its file and the part it plays. */
export function clipSteadyKey(clip: KeyClip) {
  return steadyCopyKey(clip.mediaId ?? "", steadySpan(clip))
}

/** The key of the copy with its grain cleaned up, steadied too when the clip is. */
export function clipGrainKey(clip: KeyClip) {
  return steadyCopyKey(clip.mediaId ?? "", steadySpan(clip), { steady: !!clip.steady, grain: clip.grain ?? null })
}

/** The finished copy the preview plays for a clip: the one with everything its switches ask for, else the steadied one, else none. */
export function playedCopy<T>(clip: KeyClip, ready: Map<string, T>): T | undefined {
  if (!clip.mediaId) return undefined
  return (clip.grain && ready.get(clipGrainKey(clip))) || (clip.steady && ready.get(clipSteadyKey(clip))) || undefined
}

/**
 * A part's answer: its own, or a finished copy of the same file already
 * known to hold it, such as after a trim made the clip shorter.
 */
function stateFor({ key, mediaId, span, kind }: Wanted): SteadyCopyState | undefined {
  const own = states.get(key)
  if (own?.status === "ready") return own
  for (const [otherKey, state] of states) {
    const other = wantedByKey.get(otherKey)
    if (state.status !== "ready" || other?.mediaId !== mediaId || !sameKind(other.kind, kind)) continue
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
  const { key, mediaId, span, kind } = wanted
  if (asking.has(key)) return
  asking.add(key)
  const before = signature(states.get(key))
  try {
    states.set(key, await requestSteadyCopy(mediaId, span, kind, retry))
  } catch (error) {
    const message = error instanceof Error ? error.message : ""
    states.set(key, {
      status: "failed",
      // A sign-in that ran out reads as a sentence, never its code ("AUTH_REQUIRED").
      error: describeAuthError(message) ?? (message || `${workOf(kind)} failed`),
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
    states.set(key, { status: "failed", error: `${workOf(kind)} is taking too long` })
    changed()
  }
}

/** Put a copy that failed back in the worker's queue. */
export function retrySteadyCopy(clip: Parameters<typeof steadySpan>[0] & { mediaId: string }, kind: CopyKind = STEADY_ONLY) {
  const span = steadySpan(clip)
  const wanted = { key: steadyCopyKey(clip.mediaId, span, kind), mediaId: clip.mediaId, span, kind }
  wantedByKey.set(wanted.key, wanted)
  states.set(wanted.key, { status: "preparing" })
  polls.delete(wanted.key)
  changed()
  void ask(wanted, true)
}

type SteadyClip = KeyClip & { kind: string }

/**
 * Where every copy these clips need stands, by `clipSteadyKey` and
 * `clipGrainKey`. Until a part has an answer it reads as being made.
 */
export function useSteadyCopies(clips: SteadyClip[]) {
  const wanted = React.useMemo(() => {
    const byKey = new Map<string, Wanted>()
    for (const clip of clips) {
      if (clip.kind !== "video" || !clip.mediaId) continue
      for (const kind of copyKindsFor(clip)) {
        const span = steadySpan(clip)
        const key = steadyCopyKey(clip.mediaId, span, kind)
        byKey.set(key, { key, mediaId: clip.mediaId, span, kind })
      }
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
