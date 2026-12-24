import * as React from "react"

import { useEditorSelector } from "@/components/video-editor/editor-store"
import { useWalkEditSettings } from "@/components/video-editor/use-walk-edit-settings"
import { readWalkScans, requestWalkScans, type WalkScanState } from "@/lib/api/video/walk-edit"
import { isFootageClip } from "@/lib/video/close-gaps"
import { reviewRows, type ReviewRow } from "@/lib/video/review-list"
import type { WalkScanMetrics } from "@/lib/video/walk-scan"

/**
 * The Review list's rows for the open video (`workspace/docs/review-list.md`),
 * and where each footage file's scan stands. One store for the editor, outside
 * React, so the Tools panel and the Export window share one read. A file being
 * scanned is asked about again every few seconds until it is done. A file not
 * scanned yet is asked about every 20 seconds while the list is open, because
 * the worker scans a file over 5 minutes by itself once its playback copy is
 * made, and the list would otherwise say "not scanned" until a reload.
 */

const SCAN_POLL_MS = 5_000
const NOT_SCANNED_POLL_MS = 20_000
const scans = new Map<string, WalkScanState>()
const asking = new Set<string>()
/** Files already asked to be scanned again for the Windy finder, so one that comes back without its numbers is not asked for ever. */
const askedForWind = new Set<string>()
const listeners = new Set<() => void>()
let version = 0
let pollTimer: number | null = null

function changed() {
  version++
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  // Opening the list again starts the asking again for files still waiting.
  schedulePoll()
  return () => listeners.delete(listener)
}

async function ask(mediaIds: string[]) {
  const wanted = mediaIds.filter((id) => !asking.has(id))
  if (!wanted.length) return
  for (const id of wanted) asking.add(id)
  try {
    const read = await readWalkScans(wanted)
    for (const id of wanted) scans.set(id, read[id] ?? { status: "none" })
    changed()
  } catch {
    // Nothing read: asked again on the next poll or the next open.
  } finally {
    for (const id of wanted) asking.delete(id)
  }
  schedulePoll()
}

/** Being scanned: for the first time, or again with the last scan's numbers still listed. */
function isScanning(state: WalkScanState | undefined) {
  return state?.status === "scanning" || (state?.status === "ready" && !!state.again)
}

function waiting(match: (state: WalkScanState) => boolean) {
  return [...scans].filter(([, state]) => match(state)).map(([id]) => id)
}

function schedulePoll() {
  if (pollTimer !== null || listeners.size === 0) return
  const scanning = waiting(isScanning)
  const unscanned = waiting((state) => state.status === "none")
  const delay = scanning.length ? SCAN_POLL_MS : unscanned.length ? NOT_SCANNED_POLL_MS : null
  if (delay === null) return
  pollTimer = window.setTimeout(() => {
    pollTimer = null
    void ask([...scanning, ...unscanned])
  }, delay)
}

/**
 * Files with sound scanned before the Windy finder (Features/15 Part 1) are
 * scanned again by themselves, once each. Their last scan stays listed until
 * the new one lands, and Windy lists nothing for them until then.
 */
function scanAgainForWind(mediaIds: string[]) {
  const wanted = mediaIds.filter((id) => {
    const state = scans.get(id)
    return state?.status === "ready" && !state.again && state.metrics.loud.length > 0 && !state.metrics.low && !askedForWind.has(id)
  })
  if (!wanted.length) return
  for (const id of wanted) askedForWind.add(id)
  void requestWalkScans(wanted, { wind: true })
    .then(() => ask(wanted))
    // Not asked: the next open of Trim clips asks again.
    .catch(() => wanted.forEach((id) => askedForWind.delete(id)))
}

/**
 * Scan, and Try again on a failed scan: queues them and shows them as scanning at once. A request that fails puts
 * each file back as it was, so its Scan or Try again shows beside the error rather than "Scanning".
 */
export async function startWalkScans(mediaIds: string[], retry = false, music = false) {
  const before = new Map(mediaIds.map((id) => [id, scans.get(id)]))
  for (const [id, state] of before) {
    // A file scanned once keeps its rows while it is scanned again.
    scans.set(id, state?.status === "ready" ? { ...state, again: true } : { status: "scanning" })
  }
  changed()
  try {
    await requestWalkScans(mediaIds, { retry, music })
  } catch (error) {
    for (const [id, state] of before) {
      if (state) scans.set(id, state)
      else scans.delete(id)
    }
    changed()
    throw error
  } finally {
    schedulePoll()
  }
}

export type FileScan = { mediaId: string; name: string; state: WalkScanState | undefined }

/** Whether a file's scan is under way, for the list's "Scanning" line. */
export function fileIsScanning(file: FileScan) {
  return isScanning(file.state)
}

/** Every footage file on the timeline, with where its scan stands, and the rows. */
export function useReviewRows(): { rows: ReviewRow[]; files: FileScan[] } {
  const tracks = useEditorSelector((state) => state.tracks)
  const marks = useEditorSelector((state) => state.marks)
  const kept = useEditorSelector((state) => state.reviewKept)
  const settings = useWalkEditSettings()
  const seen = React.useSyncExternalStore(subscribe, () => version, () => 0)

  const footage = React.useMemo(() => {
    const files = new Map<string, string>()
    for (const track of tracks) {
      for (const clip of track.clips) {
        if (clip.mediaId && isFootageClip(clip, track) && !files.has(clip.mediaId)) files.set(clip.mediaId, clip.name)
      }
    }
    return files
  }, [tracks])
  const key = [...footage.keys()].sort().join(",")

  React.useEffect(() => {
    const unread = [...footage.keys()].filter((id) => !scans.has(id))
    if (unread.length) void ask(unread)
    schedulePoll()
    // Only a new file on the timeline asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const windOn = settings.finders.windy.on
  React.useEffect(() => {
    if (windOn) scanAgainForWind([...footage.keys()])
    // A new file, or a scan that just landed, is looked at again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, seen, windOn])

  return React.useMemo(() => {
    void seen
    const ready = new Map<string, WalkScanMetrics>()
    for (const id of footage.keys()) {
      const state = scans.get(id)
      if (state?.status === "ready") ready.set(id, state.metrics)
    }
    return {
      rows: reviewRows({ tracks, scans: ready, settings, marks, kept }),
      files: [...footage].map(([mediaId, name]) => ({ mediaId, name, state: scans.get(mediaId) })),
    }
  }, [footage, kept, marks, seen, settings, tracks])
}
