import { describe, expect, it } from "vitest"

import { findAdBreaks } from "./ad-breaks"
import { formatClock } from "./timeline-utils"
import type { ProjectTimeline } from "./timeline-schema"

type Track = ProjectTimeline["tracks"][number]
type Clip = Track["clips"][number]

const S = 1_000
const MIN = 60 * S
const footage = (fromMs: number, toMs: number): Clip => ({
  id: `f-${fromMs}`, kind: "video", name: "Walk", mediaId: "walk", startMs: fromMs, durationMs: toMs - fromMs, trimStartMs: fromMs,
})
/** One walk, cut at each of these moments. */
const walk = (lengthMs: number, cuts: number[] = []): Track => ({
  id: "walk",
  muted: false,
  clips: [0, ...cuts].map((from, index) => footage(from, [...cuts, lengthMs][index])),
})
const line = (fromMs: number, toMs: number, text = "A bakery") => ({ id: `s-${fromMs}`, startMs: fromMs, endMs: toMs, text })
const place = (atMs: number, name: string) => line(atMs, atMs + 4 * S, `📍 ${name}\nToronto`)
const ad = (startMs: number, kind: "video" | "text" = "video"): Clip => ({
  id: `ad-${startMs}`, kind, name: "Sponsor", startMs, durationMs: 20 * S, trimStartMs: 0, ad: { mode: "over" }, ...(kind === "text" ? { fontId: "inter" as const, text: "Buy" } : { mediaId: "ad" }),
})
const ads = (...clips: Clip[]): Track => ({ id: "ads", muted: false, ads: true, clips })

type Asked = Parameters<typeof findAdBreaks>[0]
function rows(asked: Omit<Asked, "subtitles"> & { subtitles?: Asked["subtitles"] }) {
  const found = findAdBreaks({ subtitles: [], ...asked })
  if (found.kind !== "breaks") return found.kind
  // Whatever was found, no two are closer than half the minutes asked for.
  const times = found.breaks.flatMap((one) => (one.atMs === null ? [] : [one.atMs]))
  times.slice(1).forEach((at, index) => expect(at - times[index]).toBeGreaterThanOrEqual(((asked.minutes ?? 8) / 2) * MIN))
  times.forEach((at) => expect(at % 1000).toBe(0))
  return found.breaks.map((one) => (one.atMs === null ? one.why : `${formatClock(one.atMs)} ${one.why}`))
}

describe("YouTube ad breaks", () => {
  it("puts four in a 40 minute walk, each in the second before a new place", () => {
    const subtitles = [
      place(7 * MIN + 10 * S, "Kensington Market"),
      place(9 * MIN + 30 * S, "Too far on"),
      place(16 * MIN + 40.4 * S, "Chinatown"),
      place(23 * MIN, "Queen Street"),
      place(33 * MIN + 59 * S, "The lake"),
    ]
    expect(rows({ tracks: [walk(40 * MIN)], subtitles })).toEqual([
      "7:09 Before Kensington Market",
      "16:40 Before Chinatown",
      "22:59 Before Queen Street",
      "33:58 Before The lake",
    ])
  })

  it("uses the nearest cut with no new place within 2 minutes, and a moment with no subtitle with neither", () => {
    const tracks = [walk(20 * MIN, [7 * MIN, 8 * MIN + 30.7 * S])]
    expect(rows({ tracks, subtitles: [place(5 * MIN, "Far"), line(15 * MIN + 55 * S, 16 * MIN + 3 * S)] })).toEqual([
      "8:30 At a cut",
      "16:03 No subtitle on screen",
    ])
    // One long file with no cuts and no subtitles.
    expect(rows({ tracks: [walk(20 * MIN)] })).toEqual(["8:00 No subtitle on screen", "16:00 No subtitle on screen"])
  })

  it("never lands on a subtitle, checked at the whole second that is copied", () => {
    // The line before the place is still up in the second before it, so the next nearest place is used.
    const close = [line(7 * MIN + 55 * S, 8 * MIN + 0.6 * S), place(8 * MIN + 0.8 * S, "Straight after"), place(9 * MIN, "Clear of it")]
    expect(rows({ tracks: [walk(12 * MIN)], subtitles: close })).toEqual(["8:59 Before Clear of it"])
    // With no other place, a cut.
    expect(rows({ tracks: [walk(12 * MIN, [7 * MIN])], subtitles: close.slice(0, 2) })).toEqual(["7:00 At a cut"])
  })

  it("says so when subtitles run back to back", () => {
    const subtitles = Array.from({ length: 80 }, (_, index) => line(5 * MIN + index * 5 * S, 5 * MIN + (index + 1) * 5 * S))
    expect(rows({ tracks: [walk(12 * MIN)], subtitles })).toEqual(["None near 8:00. Subtitles run through all of it."])
  })

  it("gives a video just over 8 minutes one, halfway, and one under 8 none", () => {
    expect(rows({ tracks: [walk(8 * MIN + 20 * S)] })).toEqual(["4:10 No subtitle on screen"])
    expect(rows({ tracks: [walk(8 * MIN - 1)] })).toBe("too-short")
    // The intro and the outro count towards the 8 minutes.
    expect(rows({ tracks: [walk(7 * MIN + 50 * S)], introMs: 5 * S, outroMs: 5 * S })).toEqual(["4:00 No subtitle on screen"])
  })

  it("uses a place once at 3 minutes apart", () => {
    const found = rows({ tracks: [walk(12 * MIN)], minutes: 3, subtitles: [place(4 * MIN + 25 * S, "The one place")] })
    expect(found).toEqual(["4:24 Before The one place", "6:00 No subtitle on screen", "9:00 No subtitle on screen"])
  })

  it("stays 2 minutes from both ends of his own ads, text ads too", () => {
    const subtitles = [place(8 * MIN, "Beside the ad"), place(9 * MIN + 50 * S, "Clear of it")]
    for (const kind of ["video", "text"] as const) {
      expect(rows({ tracks: [ads(ad(7 * MIN + 20 * S, kind)), walk(12 * MIN)], subtitles })).toEqual(["9:49 Before Clear of it"])
    }
    // Two minutes exactly is far enough; a second less is not.
    expect(rows({ tracks: [ads(ad(8 * MIN)), walk(12 * MIN)] })).toEqual(["6:00 No subtitle on screen"])
    expect(rows({ tracks: [ads(ad(8 * MIN - S)), walk(20 * MIN)] })).toEqual([
      "None near 8:00. Your own ad is too close.",
      "16:00 No subtitle on screen",
    ])
    expect(rows({ tracks: [ads(ad(7 * MIN), ad(9 * MIN)), walk(12 * MIN)] })).toBe("no-room")
  })

  it("shows one line when his own ads every 4 minutes leave no room at all", () => {
    const every = Array.from({ length: 10 }, (_, index) => ad((index + 1) * 3.63 * MIN))
    expect(rows({ tracks: [ads(...every), walk(40 * MIN)] })).toBe("no-room")
    // Ads 8 minutes apart block every spot too, but that line would not be true of them.
    expect(rows({ tracks: [ads(ad(8 * MIN - S), ad(16 * MIN - S)), walk(20 * MIN)] })).toEqual([
      "None near 8:00. Your own ad is too close.",
      "None near 16:00. Your own ad is too close.",
    ])
  })

  it("counts an intro of 5.3 seconds before it rounds", () => {
    // On the exported video the place comes up at 8:05.7, so 8:05 is the second before it. Rounded first, it would be 8:04.
    expect(rows({ tracks: [walk(12 * MIN)], subtitles: [place(8 * MIN + 0.4 * S, "Bloor")], introMs: 5_300 })).toEqual(["8:05 Before Bloor"])
    // A line that ends at 8:05.4 there is still up at 8:05.
    const subtitles = [line(7 * MIN + 50 * S, 8 * MIN + 0.1 * S), place(8 * MIN + 0.4 * S, "Bloor")]
    expect(rows({ tracks: [walk(12 * MIN, [9 * MIN])], subtitles, introMs: 5_300 })).toEqual(["9:05 At a cut"])
  })

  it("writes hours in a video over an hour, and stays out of a long outro", () => {
    expect(rows({ tracks: [walk(70 * MIN)], minutes: 32 })).toEqual(["32:00 No subtitle on screen", "1:04:00 No subtitle on screen"])
    expect(rows({ tracks: [walk(15 * MIN)], outroMs: 3 * MIN })).toEqual(["8:00 No subtitle on screen"])
  })
})
