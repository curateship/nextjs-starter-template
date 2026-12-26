import { AD_CLEAR_END_MS, AD_CLEAR_START_MS, adsOf, timelineEndMs, YOUTUBE_AD_BREAK_MIN_MS } from "./ads"
import { isFootageClip } from "./close-gaps"
import { TRANSITION_ADJACENCY_EPS_MS } from "./clip-transitions"
import { routeStops } from "./route"
import type { Subtitle } from "./subtitles"
import type { ProjectTimeline } from "./timeline-schema"
import { formatClock } from "./timeline-utils"

/**
 * Good moments for YouTube's own ads (`workspace/docs/ads.md`, YouTube ad
 * breaks), worked out from the video as it is now and never saved. Tyler,
 * 26 Dec 2026: "Every 8 minutes", "Just before a new place" and "Away from
 * sponsor ads".
 *
 * Every time here is on the exported video's clock, the project's intro
 * counted first, and is a whole second, because that is what YouTube Studio
 * takes. A spot is checked at the second that is shown, not the moment it
 * was found at, so rounding can't put it back on a subtitle.
 */

type Track = ProjectTimeline["tracks"][number]

/** How many minutes apart a video starts at. */
export const AD_BREAK_MINUTES = 8
/** The furthest a break moves from its minute to reach a new place or a cut. */
const REACH_MS = 2 * 60_000
/** How long YouTube's ad stays away from each end of his own ads. */
const OWN_AD_CLEAR_MS = 2 * 60_000

export type AdBreak =
  | { targetMs: number; atMs: number; why: string }
  | { targetMs: number; atMs: null; why: string; ownAds: boolean }

export type AdBreaks =
  | { kind: "too-short" }
  /** His own ads leave no room for YouTube's anywhere. */
  | { kind: "no-room" }
  | { kind: "breaks"; breaks: AdBreak[] }

/** The last whole second before a moment, or the moment's own second for a cut. */
const secondBefore = (ms: number) => (Math.ceil(ms / 1000) - 1) * 1000
const secondOf = (ms: number) => Math.floor(ms / 1000) * 1000

export function findAdBreaks({
  tracks,
  subtitles,
  minutes = AD_BREAK_MINUTES,
  introMs = 0,
  outroMs = 0,
}: {
  tracks: Track[]
  subtitles: Subtitle[]
  minutes?: number
  introMs?: number
  outroMs?: number
}): AdBreaks {
  const videoToMs = introMs + timelineEndMs(tracks)
  const lengthMs = videoToMs + outroMs
  if (lengthMs < YOUTUBE_AD_BREAK_MIN_MS) return { kind: "too-short" }

  const everyMs = minutes * 60_000
  const apartMs = everyMs / 2
  const reachMs = Math.min(REACH_MS, apartMs)
  // Never in the first minute or the last 30 seconds, nor inside the intro or the outro.
  const firstMs = Math.max(AD_CLEAR_START_MS, introMs)
  const lastMs = Math.min(lengthMs - AD_CLEAR_END_MS, videoToMs)

  const targets: number[] = []
  for (let at = everyMs; at <= lastMs; at += everyMs) targets.push(at)
  // Long enough for one, with the first too near the end, gets it halfway.
  if (!targets.length) targets.push(secondOf(lengthMs / 2))

  const ownAds = adsOf(tracks).map(({ clip }) => ({
    fromMs: introMs + clip.startMs,
    toMs: introMs + clip.startMs + clip.durationMs,
  }))
  const lines = subtitles.map((line) => ({ fromMs: introMs + line.startMs, toMs: introMs + line.endMs }))
  const places = routeStops(subtitles).map((stop) => ({ atMs: secondBefore(introMs + stop.atMs), why: `Before ${stop.name}` }))
  const cuts = footageCuts(tracks).map((cutMs) => ({ atMs: secondOf(introMs + cutMs), why: "At a cut" }))

  const inVideo = (ms: number) => ms >= firstMs && ms <= lastMs
  const clearOfOwnAds = (ms: number) => ownAds.every((ad) => ms <= ad.fromMs - OWN_AD_CLEAR_MS || ms >= ad.toMs + OWN_AD_CLEAR_MS)
  const clearOfLines = (ms: number) => lines.every((line) => ms < line.fromMs || ms >= line.toMs)

  const breaks: AdBreak[] = []
  let lastBreakMs = Number.NEGATIVE_INFINITY
  for (const targetMs of targets) {
    const nearest = (spots: { atMs: number; why: string }[]) =>
      spots
        .filter(({ atMs }) => Math.abs(atMs - targetMs) <= reachMs && inVideo(atMs) && atMs - lastBreakMs >= apartMs)
        .sort((a, b) => Math.abs(a.atMs - targetMs) - Math.abs(b.atMs - targetMs))
        .find(({ atMs }) => clearOfOwnAds(atMs) && clearOfLines(atMs))
    const seconds: { atMs: number; why: string }[] = []
    for (let atMs = targetMs - reachMs; atMs <= targetMs + reachMs; atMs += 1000) {
      seconds.push({ atMs, why: "No subtitle on screen" })
    }
    const spot = nearest(places) ?? nearest(cuts) ?? nearest(seconds)
    if (spot) {
      breaks.push({ targetMs, ...spot })
      lastBreakMs = spot.atMs
      continue
    }
    const blockedByOwnAds = !seconds.some(({ atMs }) => inVideo(atMs) && clearOfOwnAds(atMs))
    const near = ownAds.filter((ad) => ad.toMs + OWN_AD_CLEAR_MS > targetMs - reachMs && ad.fromMs - OWN_AD_CLEAR_MS < targetMs + reachMs)
    breaks.push({
      targetMs,
      atMs: null,
      ownAds: blockedByOwnAds,
      why: `None near ${formatClock(targetMs)}. ${
        blockedByOwnAds
          ? near.length > 1
            ? "Your own ads are too close together."
            : "Your own ad is too close."
          : "Subtitles run through all of it."
      }`,
    })
  }

  const packed = ownAds.length > 1 && ownAds.every((ad, index) => index === 0 || ad.fromMs - ownAds[index - 1].toMs < 2 * OWN_AD_CLEAR_MS)
  if (packed && breaks.every((one) => one.atMs === null && one.ownAds)) return { kind: "no-room" }
  return { kind: "breaks", breaks }
}

/** Where one piece of footage meets the next, on the timeline's own clock. */
function footageCuts(tracks: Track[]): number[] {
  return tracks.flatMap((track) => {
    const footage = track.clips.filter((clip) => isFootageClip(clip, track)).sort((a, b) => a.startMs - b.startMs)
    return footage
      .slice(1)
      .filter((clip, index) => Math.abs(clip.startMs - (footage[index].startMs + footage[index].durationMs)) <= TRANSITION_ADJACENCY_EPS_MS)
      .map((clip) => clip.startMs)
  })
}
