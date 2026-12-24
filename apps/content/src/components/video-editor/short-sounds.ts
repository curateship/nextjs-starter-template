import { clipLoops, clipSpeed, sourceMsAt } from "@/lib/video/clip-playback"
import type { EditorClip } from "@/components/video-editor/editor-store"

/**
 * Plays the short sounds on the timeline, such as a click or a whoosh, from
 * memory (workspace/docs/editor-preview-playback.md).
 *
 * An `<audio>` element takes 0.1 to 0.3 seconds to start, and the playhead
 * waits for a sound that is starting. A 40 millisecond click held it for
 * longer than the click itself, the video ran on, and the player then jumped
 * the video back, so the picture froze for half a second (Tyler, 24 Dec 2026:
 * "when the mouse click the subscribe, the video pauses half a sec"). A sound
 * already read into memory starts at once, so the playhead never waits for it.
 */

/** The longest file read into memory. Every starter sound is under 2 seconds. */
const LONGEST_MS = 5_000
/** How early a sound is handed to the browser, which then starts it on time by itself. */
const START_AHEAD_MS = 100
/** A playhead that moved further than this between two frames was moved by hand. */
const JUMP_MS = 250

export class ShortSounds {
  private context: AudioContext | null = null
  /** Each file's sound, or null while it is read and for good when it can't be. */
  private sounds = new Map<string, AudioBuffer | null>()
  private started = new Map<string, { source: AudioBufferSourceNode; gain: GainNode; endMs: number }>()
  private lastMs: number | null = null
  private closed = false

  /** Reads a short sound ahead of its turn. Any other clip is left alone. */
  prepare(clip: EditorClip) {
    this.closed = false
    const url = clip.url
    if (!url || !isShortSound(clip) || this.sounds.has(url)) return
    this.sounds.set(url, null)
    void this.read(url)
  }

  private async read(url: string) {
    try {
      const response = await fetch(url)
      if (!response.ok) return
      const bytes = await response.arrayBuffer()
      // The editor was closed meanwhile: opening the sound output again would leave it open.
      if (this.closed) this.sounds.delete(url)
      else this.sounds.set(url, await this.ready().decodeAudioData(bytes))
    } catch {
      // The clip's own <audio> element plays it instead, as it does a long sound.
    }
  }

  /** Whether this clip plays from here. One still being read plays from its element. */
  plays(clip: EditorClip) {
    return !!clip.url && isShortSound(clip) && !!this.sounds.get(clip.url)
  }

  /** Called every frame with the sounds at the playhead and the ones coming up. */
  sync(clips: { clip: EditorClip; volume: number }[], timeMs: number, playing: boolean) {
    const jumped = this.lastMs !== null && (timeMs < this.lastMs || timeMs - this.lastMs > JUMP_MS)
    if (!playing || jumped) this.stop()
    this.lastMs = playing ? timeMs : null
    if (!playing) return

    const here = new Set(clips.map(({ clip }) => clip.id))
    // One whose clip is over ends by itself, so its last moment is never cut
    // off. One whose clip was deleted or moved away stops now.
    for (const [id, { source, endMs }] of this.started) {
      if (here.has(id)) continue
      if (timeMs < endMs) source.stop()
      this.started.delete(id)
    }

    for (const { clip, volume } of clips) {
      const running = this.started.get(clip.id)
      if (running) {
        running.gain.gain.value = volume
        continue
      }
      const intoMs = timeMs - clip.startMs
      if (intoMs < -START_AHEAD_MS || !this.plays(clip)) continue
      const context = this.ready()
      if (context.state === "suspended") void context.resume().catch(() => undefined)
      const source = context.createBufferSource()
      const gain = context.createGain()
      source.buffer = this.sounds.get(clip.url!)!
      gain.gain.value = volume
      source.connect(gain).connect(context.destination)
      const fromMs = Math.max(0, intoMs)
      source.start(
        context.currentTime + Math.max(0, -intoMs) / 1000,
        sourceMsAt(clip, fromMs) / 1000,
        Math.max(0, clip.durationMs - fromMs) / 1000
      )
      this.started.set(clip.id, { source, gain, endMs: clip.startMs + clip.durationMs })
    }
  }

  private stop() {
    for (const { source } of this.started.values()) source.stop()
    this.started.clear()
  }

  dispose() {
    this.closed = true
    this.stop()
    this.lastMs = null
    void this.context?.close().catch(() => undefined)
    this.context = null
  }

  private ready() {
    this.context ??= new AudioContext()
    return this.context
  }
}

/** A sped-up or slowed sound keeps its pitch only in an element, and a looped one has no end. */
function isShortSound(clip: EditorClip) {
  return (
    clip.kind === "audio" &&
    (clip.sourceDurationMs ?? Infinity) <= LONGEST_MS &&
    clipSpeed(clip) === 1 &&
    !clipLoops(clip)
  )
}
