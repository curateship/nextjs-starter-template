import type { ProjectTimeline } from "./timeline-schema"

/**
 * Moving a clip onto its file's smooth copy while the video is open
 * (`workspace/docs/getting-media-ready.md`, "Swapped in place"). A clip added
 * before the copy was ready keeps the original's address, or a big file's
 * rough copy's, on the timeline. Only the preview plays the new one: nothing
 * on the timeline changes, so there is no save and no Undo step.
 */

type Clip = ProjectTimeline["tracks"][number]["clips"][number]

/** Files by id, with the address of the smooth copy each plays from. */
export type SmoothCopies = ReadonlyMap<string, string>

/** A player got ready out of sight on the smooth copy, to take over from the one on screen. */
export type WarmPlayer = { key: string; fromKey: string; mediaId: string; url: string }

/**
 * What to do about the copies that are ready and not played yet.
 *
 * - `now`: files no player on screen, or about to be, is showing. They swap at once.
 * - `warm`: a file being shown, while paused. Its next player loads hidden at
 *   the same spot first, so the picture never goes black.
 * - While the video plays, a file being shown is in neither: it waits for the
 *   pause, or for the playhead to leave it.
 */
export function smoothSwapPlan({
  clips,
  ready,
  swapped,
  players,
  playing,
}: {
  clips: Clip[]
  ready: SmoothCopies
  swapped: SmoothCopies
  /** The players in place, by key: a clip's address, with a mark after it for a file's second player. */
  players: Iterable<readonly [string, { clip: Clip }]>
  playing: boolean
}): { now: string[]; warm: WarmPlayer[] } {
  const waiting = new Map<string, Set<string>>()
  for (const clip of clips) {
    if (clip.kind !== "video" || !clip.mediaId || !clip.url) continue
    const url = ready.get(clip.mediaId)
    if (!url || url === clip.url || swapped.get(clip.mediaId) === url) continue
    waiting.set(clip.mediaId, (waiting.get(clip.mediaId) ?? new Set()).add(swapped.get(clip.mediaId) ?? clip.url))
  }
  const inPlace = new Map(players)
  const shown = new Set<string>()
  const warm: WarmPlayer[] = []
  for (const [key, { clip }] of inPlace) {
    // A steadied clip plays a copy of its own, which the smooth copy does not touch.
    if (!clip.mediaId || !clip.url || !waiting.get(clip.mediaId)?.has(clip.url)) continue
    shown.add(clip.mediaId)
    const url = ready.get(clip.mediaId)!
    const next = url + key.slice(clip.url.length)
    // Another clip of the file, added since, may be on that player already.
    if (!playing && !inPlace.has(next)) warm.push({ key: next, fromKey: key, mediaId: clip.mediaId, url })
  }
  const held = playing ? shown : new Set(warm.map((player) => player.mediaId))
  return { now: [...waiting.keys()].filter((id) => !held.has(id)), warm }
}
