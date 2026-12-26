import { describe, expect, it } from "vitest"

import { layAudioRepeats, laySongList, MUSIC_NO_ROOM_MESSAGE, MUSIC_START_VOLUME, planMusicClips } from "./background-music"
import { songClipIds, songsInVideo, swapSong, withoutClips } from "./songs-in-video"
import { MAX_TIMELINE_TRACKS, timelineSchema, type ProjectTimeline } from "./timeline-schema"

type Track = ProjectTimeline["tracks"][number]
type Clip = Track["clips"][number]

const MIN = 60_000
const song = (id: string, minutes: number) => ({ mediaId: id, name: `${id}.mp3`, url: `https://x/${id}.mp3`, sourceDurationMs: minutes * MIN })
const lane = (id: string, clips: Clip[], more: Partial<Track> = {}): Track => ({ id, muted: false, clips, ...more })
const music = (id: string, clips: Clip[]) => lane(id, clips, { duck: true })
const walk = lane("walk", [
  { id: "footage", kind: "video", name: "Walk", mediaId: "walk", startMs: 0, durationMs: 40 * MIN, trimStartMs: 0 },
])
const sound = (id: string, more: Partial<Clip> = {}): Clip => ({
  id, kind: "audio", name: id, mediaId: id, startMs: 0, durationMs: 5_000, trimStartMs: 0, sourceDurationMs: 5_000, ...more,
})
const NONE = new Set<string>()
let ids = 0
const newId = () => `new-${(ids += 1)}`

function swap(tracks: Track[], from: string, to: ReturnType<typeof song> & { levelDb?: number }, musicIds: ReadonlySet<string> = NONE) {
  const swapped = swapSong(tracks, from, to, musicIds, newId)
  if (!Array.isArray(swapped)) throw new Error(swapped.refusal)
  // Whatever the swap, it can be saved and no two clips on a track overlap.
  expect(timelineSchema.safeParse({ aspect: "16:9", tracks: swapped }).error).toBeUndefined()
  for (const track of swapped) {
    for (let at = 1; at < track.clips.length; at += 1) {
      expect(track.clips[at].startMs).toBeGreaterThanOrEqual(track.clips[at - 1].startMs + track.clips[at - 1].durationMs)
    }
  }
  return swapped
}
const spans = (track: Track) => track.clips.map((clip) => [clip.name, clip.startMs / MIN, clip.durationMs / MIN])

describe("the songs in a video", () => {
  const voice = sound("voice", {
    origin: { tool: "voice", model: "eleven", prompt: "Hello", voice: { id: "v", name: "Ann", speaker: "elevenlabs" } },
  })
  const tracks: Track[] = [
    lane("ads", [sound("ad", { ad: { mode: "over" } })], { ads: true }),
    walk,
    lane("voices", [voice, sound("upload", { startMs: 10_000 })]),
    lane("effects", [
      sound("click", { pressFor: "sticker" }),
      { ...sound("pop", { startMs: 6_000, stockSound: "pop" }), mediaId: undefined },
      sound("street", { startMs: 20_000, cover: true }),
    ]),
    lane("own", [sound("listed", { startMs: 30_000 })]),
    lane("preview", [sound("opening", { preview: "music" })]),
    music("music", [...planMusicClips(song("lofi", 5), 12 * MIN), sound("ai", { startMs: 13 * MIN, origin: voice.origin })]),
  ]

  it("counts a ducked track, the Music list and Clip preview's music, and nothing else", () => {
    expect(songsInVideo(tracks, new Set(["listed"])).map((one) => one.mediaId)).toEqual(["opening", "lofi", "listed"])
    expect(songsInVideo(tracks, NONE).find((one) => one.mediaId === "lofi")).toEqual({ mediaId: "lofi", name: "lofi.mp3", playsMs: 12 * MIN })
  })

  it("counts a blend once, where two repeats overlap", () => {
    const [first, second] = layAudioRepeats([song("lofi", 5)], { fromMs: 0, toMs: 20 * MIN })
    expect(songsInVideo([music("a", first), music("b", second)], NONE)[0].playsMs).toBe(20 * MIN)
  })

  it("takes out the music and leaves voices, starter sounds, ads, Cover and Clip preview's music", () => {
    const left = withoutClips(tracks, songClipIds(tracks, new Set(["listed"])))
    expect(left.map((track) => track.id)).toEqual(["ads", "walk", "voices", "effects", "preview", "music"])
    // The music track stays for the voice on it.
    expect(left.at(-1)!.clips.map((clip) => clip.id)).toEqual(["ai"])
  })
})

describe("swap a song", () => {
  it("covers the same 12 minutes: a 5 minute song twice in full, then 2 minutes with a fade out", () => {
    const tracks = [walk, music("music", planMusicClips(song("old", 4), 12 * MIN))]
    const [footage, swapped] = swap(tracks, "old", song("new", 5))
    expect(spans(swapped)).toEqual([["new.mp3", 0, 5], ["new.mp3", 5, 5], ["new.mp3", 10, 2]])
    expect(swapped.clips.map((clip) => clip.fadeOutMs)).toEqual([undefined, undefined, 2_000])
    expect(swapped.clips.every((clip) => clip.volume === MUSIC_START_VOLUME && clip.trimStartMs === 0)).toBe(true)
    expect(swapped).toMatchObject({ id: "music", duck: true })
    expect(footage).toBe(walk)
  })

  it("cuts a longer song where the old one ended, and keeps its fades and mute", () => {
    const old = { ...sound("old", { durationMs: 3 * MIN, sourceDurationMs: 3 * MIN }), startMs: MIN, volume: 0.6, fadeInMs: 1_000, fadeOutMs: 4_000, muted: true }
    const [track] = swap([music("music", [old])], "old", song("new", 10))
    expect(track.clips).toHaveLength(1)
    expect(track.clips[0]).toMatchObject({ mediaId: "new", startMs: MIN, durationMs: 3 * MIN, volume: 0.6, fadeInMs: 1_000, fadeOutMs: 4_000, muted: true })
  })

  it("starts from the top again after a gap", () => {
    const old = (id: string, startMs: number) => sound("old", { id, startMs, durationMs: 2 * MIN, sourceDurationMs: 2 * MIN })
    const [track] = swap([music("music", [old("a", 0), old("b", 5 * MIN)])], "old", song("new", 10))
    expect(spans(track)).toEqual([["new.mp3", 0, 2], ["new.mp3", 5, 2]])
    expect(track.clips.every((clip) => clip.trimStartMs === 0)).toBe(true)
  })

  it("blends its repeats when the old ones blended across two tracks", () => {
    const [first, second] = layAudioRepeats([song("old", 5)], { fromMs: 0, toMs: 20 * MIN })
    const [a, b] = swap([music("a", first), music("b", second)], "old", song("new", 8))
    const all = [...a.clips, ...b.clips].sort((one, two) => one.startMs - two.startMs)
    expect(all.map((clip) => clip.startMs)).toEqual([0, 8 * MIN - 3_000, 16 * MIN - 6_000])
    expect(all[1].fadeInMs).toBe(3_000)
    expect(all.at(-1)!.startMs + all.at(-1)!.durationMs).toBe(20 * MIN)
  })

  it("plays a looped clip's whole length", () => {
    const [track] = swap([music("music", [sound("old", { durationMs: 12 * MIN, loop: true })])], "old", song("new", 5))
    expect(spans(track)).toEqual([["new.mp3", 0, 5], ["new.mp3", 5, 5], ["new.mp3", 10, 2]])
  })

  it("changes volume at the moment the old song did", () => {
    const old = (id: string, startMs: number, volume: number) => sound("old", { id, startMs, durationMs: 3 * MIN, trimStartMs: startMs, sourceDurationMs: 6 * MIN, volume })
    const [track] = swap([music("music", [old("a", 0, 0.25), old("b", 3 * MIN, 0.1)])], "old", song("new", 10))
    expect(track.clips.map((clip) => [clip.startMs, clip.durationMs, clip.trimStartMs, clip.volume])).toEqual([
      [0, 3 * MIN, 0, 0.25],
      [3 * MIN, 3 * MIN, 3 * MIN, 0.1],
    ])
    expect(track.clips.map((clip) => clip.fadeOutMs)).toEqual([undefined, 2_000])
  })

  it("swaps the middle song of a list, and the songs either side still blend into it", () => {
    const [first, second] = laySongList([song("one", 5), song("two", 5), song("three", 5)], 14 * MIN)
    const before = [music("a", first), music("b", second)]
    const [a, b] = swap(before, "two", song("new", 2))
    expect(a).toBe(before[0])
    const two = second[0]
    expect(b.clips[0]).toMatchObject({ name: "new.mp3", startMs: two.startMs, fadeInMs: two.fadeInMs })
    const last = b.clips.at(-1)!
    expect(last.startMs + last.durationMs).toBe(two.startMs + two.durationMs)
    expect(last.fadeOutMs).toBe(two.fadeOutMs)
    // Its repeats sit back to back on its own track.
    expect(b.clips).toHaveLength(3)
  })

  it("changes Clip preview's music too, at the same place and length, and it stays the preview's", () => {
    const opening = sound("old", { id: "opening", preview: "music", durationMs: 20_000, trimStartMs: 7_000, fadeOutMs: 1_000, sourceDurationMs: 4 * MIN })
    const tracks = [lane("preview", [opening]), music("music", planMusicClips(song("old", 4), 4 * MIN))]
    const [preview] = swap(tracks, "old", song("new", 5))
    expect(preview.clips[0]).toMatchObject({ id: "opening", mediaId: "new", preview: "music", startMs: 0, durationMs: 20_000, trimStartMs: 0, fadeOutMs: 1_000 })
  })

  it("leaves another song, and the same file used as something else, alone", () => {
    const other = music("other", planMusicClips(song("other", 4), 4 * MIN))
    const street = lane("street", [sound("old", { id: "street", cover: true })])
    const tracks = [street, other, music("music", planMusicClips(song("old", 4), 4 * MIN))]
    const swapped = swap(tracks, "old", song("new", 5))
    expect(swapped[0]).toBe(street)
    expect(swapped[1]).toBe(other)
  })

  it("treats the same song laid twice on top of itself as two songs", () => {
    const tracks = [music("a", planMusicClips(song("old", 4), 8 * MIN)), music("b", planMusicClips(song("old", 4), 8 * MIN).map((clip) => ({ ...clip, id: `${clip.id}-b` })))]
    const [a, b] = swap(tracks, "old", song("new", 10))
    expect([spans(a), spans(b)]).toEqual([[["new.mp3", 0, 8]], [["new.mp3", 0, 8]]])
  })

  it("keeps the even loudness a dropped song had, measured for the new one", () => {
    const [track] = swap([music("music", [sound("old", { levelDb: -6 })])], "old", { ...song("new", 5), levelDb: -2 })
    expect(track.clips[0].levelDb).toBe(-2)
    const [plain] = swap([music("music", [sound("old")])], "old", { ...song("new", 5), levelDb: -2 })
    expect(plain.clips[0].levelDb).toBeUndefined()
  })

  it("gives the song a track of its own when something else sits where it repeats, or refuses with no track left", () => {
    const tracks = [
      music("a", [sound("old", { id: "p1" }), sound("words", { id: "in-the-way", startMs: 6_000 })]),
      music("b", [sound("old", { id: "p2", startMs: 5_000, durationMs: 5_000 })]),
    ]
    const swapped = swap(tracks, "old", song("new", 5))
    expect(swapped).toHaveLength(3)
    expect(swapped[2]).toMatchObject({ duck: true, clips: [{ startMs: 0, durationMs: 10_000 }] })
    const full = [...tracks, ...Array.from({ length: MAX_TIMELINE_TRACKS - 2 }, (_, index) => lane(`l${index}`, []))]
    expect(swapSong(full, "old", song("new", 5), NONE, newId)).toEqual({ refusal: MUSIC_NO_ROOM_MESSAGE })
  })
})
