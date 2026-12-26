import { describe, expect, it } from "vitest"

import {
  MUSIC_FADE_OUT_MS,
  MUSIC_NO_ROOM_MESSAGE,
  MUSIC_START_VOLUME,
  MUSIC_TOO_SHORT_TO_LOOP_MESSAGE,
  MUSIC_UNREADABLE_MESSAGE,
  musicRefusal,
  layAudioRepeats,
  laySongList,
  planMusicClips,
} from "./background-music"
import { MAX_TIMELINE_TRACKS, timelineSchema } from "./timeline-schema"

const source = (sourceDurationMs: number) => ({
  mediaId: "song",
  name: "Song.mp3",
  url: "https://media.example.test/song.mp3",
  sourceDurationMs,
})

const spans = (clips: ReturnType<typeof planMusicClips>) =>
  clips.map((clip) => [clip.startMs, clip.durationMs, clip.fadeOutMs ?? 0])

describe("laying music under a project", () => {
  it("cuts a longer track at the end of the project and fades it out", () => {
    expect(spans(planMusicClips(source(90_000), 30_000))).toEqual([
      [0, 30_000, MUSIC_FADE_OUT_MS],
    ])
  })

  it("plays a track that is exactly the right length once, with no fade", () => {
    expect(spans(planMusicClips(source(30_000), 30_000))).toEqual([
      [0, 30_000, 0],
    ])
  })

  it("repeats a shorter track and fades out the piece cut short at the end", () => {
    // 25s of video from a 10s track: two whole plays, then 5s faded out.
    expect(spans(planMusicClips(source(10_000), 25_000))).toEqual([
      [0, 10_000, 0],
      [10_000, 10_000, 0],
      [20_000, 5_000, MUSIC_FADE_OUT_MS],
    ])
  })

  it("drops a leftover piece too short to sound like anything", () => {
    // 21s from a 10s track leaves 1s, which is dropped: the second play ends
    // on its own last note one second before the video does.
    expect(spans(planMusicClips(source(10_000), 21_000))).toEqual([
      [0, 10_000, 0],
      [10_000, 10_000, 0],
    ])
  })

  it("lays a track at its own length when the project is still empty", () => {
    expect(spans(planMusicClips(source(12_000), 0))).toEqual([[0, 12_000, 0]])
  })

  it("fades over the whole clip when the project is shorter than the fade", () => {
    expect(spans(planMusicClips(source(60_000), 1_500))).toEqual([
      [0, 1_500, 1_500],
    ])
  })

  it("starts every piece at the top of the file, quieter, and saves cleanly", () => {
    const clips = planMusicClips(source(10_000), 25_000)
    for (const clip of clips) {
      expect(clip).toMatchObject({
        kind: "audio",
        mediaId: "song",
        trimStartMs: 0,
        sourceDurationMs: 10_000,
        volume: MUSIC_START_VOLUME,
      })
    }
    expect(new Set(clips.map((clip) => clip.id)).size).toBe(clips.length)
    expect(
      timelineSchema.safeParse({
        aspect: "9:16",
        tracks: [{ id: "music", muted: false, duck: true, clips }],
      }).success
    ).toBe(true)
  })

  it("gives nothing for a file whose length could not be read", () => {
    expect(planMusicClips(source(0), 25_000)).toEqual([])
    expect(planMusicClips(source(Number.NaN), 25_000)).toEqual([])
  })
})

describe("when music cannot be laid down", () => {
  const clips = planMusicClips(source(10_000), 25_000)

  it("says so when the timeline has no lanes left", () => {
    const tracks = Array.from({ length: MAX_TIMELINE_TRACKS }, (_, index) => ({
      id: `lane-${index}`,
      muted: false,
      clips: [],
    }))
    expect(musicRefusal(tracks, clips)).toBe(MUSIC_NO_ROOM_MESSAGE)
  })

  it("says so when the track would repeat more times than a lane holds", () => {
    // A one-second sound under ten minutes is 600 pieces; a lane holds 500.
    expect(musicRefusal([], planMusicClips(source(1_000), 600_000))).toBe(
      MUSIC_TOO_SHORT_TO_LOOP_MESSAGE
    )
  })

  it("stops making pieces once it is past what a lane holds", () => {
    const clips = planMusicClips(source(1), 600_000)
    expect(clips.length).toBeLessThan(510)
    expect(musicRefusal([], clips)).toBe(MUSIC_TOO_SHORT_TO_LOOP_MESSAGE)
  })

  it("says so when the file's length could not be read", () => {
    expect(musicRefusal([], [])).toBe(MUSIC_UNREADABLE_MESSAGE)
  })

  it("lets an ordinary track through", () => {
    expect(musicRefusal([], clips)).toBeNull()
  })

  it("says so when a blend's two lanes would not both fit", () => {
    const tracks = Array.from({ length: MAX_TIMELINE_TRACKS - 1 }, (_, index) => ({ id: `lane-${index}`, muted: false, clips: [] }))
    expect(musicRefusal(tracks, clips)).toBeNull()
    expect(musicRefusal(tracks, clips, clips)).toBe(MUSIC_NO_ROOM_MESSAGE)
  })
})

describe("blended repeats", () => {
  const source = { mediaId: "lofi", name: "Lofi", url: "https://x/lofi.mp3", sourceDurationMs: 300_000 }

  it("alternates the copies between two lanes, each fading into the next", () => {
    const [first, second] = layAudioRepeats([source], { fromMs: 0, toMs: 1_500_000, crossfadeMs: 3_000, volume: 0.6 })
    const all = [...first, ...second].sort((a, b) => a.startMs - b.startMs)
    expect(all.map((clip) => clip.startMs)).toEqual([0, 297_000, 594_000, 891_000, 1_188_000, 1_485_000].slice(0, all.length))
    // Every copy after the first fades in while the one before fades out.
    for (const [index, clip] of all.entries()) {
      if (index > 0) expect(clip.fadeInMs).toBe(3_000)
      expect(clip.volume).toBe(0.6)
    }
    // Neighbours on the same lane never overlap.
    for (const lane of [first, second]) {
      for (let at = 1; at < lane.length; at += 1) {
        expect(lane[at].startMs).toBeGreaterThanOrEqual(lane[at - 1].startMs + lane[at - 1].durationMs)
      }
    }
    // It covers the stretch and fades out at its end.
    const end = all.at(-1)!
    expect(end.startMs + end.durationMs).toBe(1_500_000)
    expect(end.fadeOutMs).toBe(MUSIC_FADE_OUT_MS)
  })

  it("lays one copy when the track covers the stretch", () => {
    const [first, second] = layAudioRepeats([source], { fromMs: 60_000, toMs: 120_000 })
    expect(first).toHaveLength(1)
    expect(second).toEqual([])
    expect(first[0]).toMatchObject({ startMs: 60_000, durationMs: 60_000 })
  })
})

describe("music one after another", () => {
  const song = (name: string, seconds: number) => ({
    mediaId: name,
    name,
    url: `https://x/${name}.mp3`,
    sourceDurationMs: seconds * 1000,
  })
  const inOrder = ([first, second]: ReturnType<typeof laySongList>) => {
    for (const lane of [first, second]) {
      for (let at = 1; at < lane.length; at += 1) {
        expect(lane[at].startMs).toBeGreaterThanOrEqual(lane[at - 1].startMs + lane[at - 1].durationMs)
      }
    }
    return [...first, ...second].sort((a, b) => a.startMs - b.startMs)
  }
  const five = ["one", "two", "three", "four"].map((name) => song(name, 300))

  it("plays four songs in the order given under a 40 minute walk, and starts again from the first", () => {
    const all = inOrder(laySongList(five, 2_400_000))
    expect(all.map((clip) => clip.name)).toEqual(["one", "two", "three", "four", "one", "two", "three", "four", "one"])
    // Each fades into the next over 3 seconds.
    for (let at = 1; at < all.length; at += 1) {
      expect(all[at - 1].startMs + all[at - 1].durationMs - all[at].startMs).toBe(3_000)
      expect(all[at - 1].fadeOutMs).toBe(3_000)
      expect(all[at].fadeInMs).toBe(3_000)
    }
    expect(all[0].fadeInMs).toBeUndefined()
    const end = all.at(-1)!
    expect(end.startMs + end.durationMs).toBe(2_400_000)
    expect(end.fadeOutMs).toBe(MUSIC_FADE_OUT_MS)
    expect(all.every((clip) => clip.volume === MUSIC_START_VOLUME && clip.trimStartMs === 0)).toBe(true)
  })

  it("cuts the list where a shorter video ends", () => {
    const all = inOrder(laySongList(five, 400_000))
    expect(all.map((clip) => [clip.name, clip.startMs, clip.durationMs])).toEqual([
      ["one", 0, 300_000],
      ["two", 297_000, 103_000],
    ])
  })

  it("never blends for more than a third of the shorter of the two songs", () => {
    const all = inOrder(laySongList([song("long", 300), song("short", 6)], 900_000))
    expect(all[0].fadeOutMs).toBe(2_000)
    expect(all[1]).toMatchObject({ name: "short", startMs: 298_000, durationMs: 6_000, fadeInMs: 2_000, fadeOutMs: 2_000 })
    expect(all[2].name).toBe("long")
  })

  it("cuts to the next song when one is too short for any fade", () => {
    const all = inOrder(laySongList([song("long", 10), song("blip", 0.3)], 25_000))
    expect(all[1]).toMatchObject({ name: "blip", startMs: 10_000, durationMs: 300 })
    expect(all[1].fadeInMs).toBeUndefined()
  })

  it("plays each song once under an empty video", () => {
    const all = inOrder(laySongList(five.slice(0, 3), 0))
    expect(all.map((clip) => [clip.name, clip.durationMs])).toEqual([["one", 300_000], ["two", 300_000], ["three", 300_000]])
  })

  it("drops a leftover too short to be worth playing, and ends on the song before it", () => {
    // The third song would play for one second past its fade in.
    const all = inOrder(laySongList(five, 598_000))
    expect(all.map((clip) => clip.name)).toEqual(["one", "two"])
    expect(all[1].fadeOutMs).toBe(MUSIC_FADE_OUT_MS)
  })

  it("lays nothing when a song's length could not be read", () => {
    expect(laySongList([five[0], song("broken", 0)], 60_000)).toEqual([[], []])
  })

  it("saves cleanly", () => {
    const [first, second] = laySongList(five, 2_400_000)
    expect(
      timelineSchema.safeParse({ aspect: "16:9", tracks: [first, second].map((clips, index) => ({ id: `m${index}`, muted: false, duck: true, clips })) }).success
    ).toBe(true)
  })
})
