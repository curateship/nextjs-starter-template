import type { Transport } from "@/lib/video/playback-clock"

/** The events after which the time, the play state, the speed or the length may read differently. */
const VIDEO_EVENTS = ["play", "pause", "ended", "seeking", "seeked", "ratechange", "loadedmetadata", "durationchange", "timeupdate"] as const

/**
 * A Media panel file playing in the player on its own (media-preview.md),
 * behind the same few calls as the timeline's clock, so the bar under the
 * picture and its time bar drive either one. The `<video>` is the only
 * record of where it is: nothing is copied, so the bar can never disagree
 * with the picture.
 */
export class MediaPreviewTransport implements Transport {
  private video: HTMLVideoElement | null = null
  private listeners = new Set<() => void>()
  private frame = 0
  private release: (() => void) | null = null

  /** The `<video>` to drive: called with it once it is drawn, and with null when it goes. */
  attach(video: HTMLVideoElement | null) {
    this.release?.()
    this.release = null
    cancelAnimationFrame(this.frame)
    this.video = video
    if (video) {
      const changed = () => {
        this.emit()
        this.follow()
      }
      for (const name of VIDEO_EVENTS) video.addEventListener(name, changed)
      this.release = () => {
        for (const name of VIDEO_EVENTS) video.removeEventListener(name, changed)
      }
    }
    this.emit()
    // It may have started playing before it was handed over.
    this.follow()
  }

  get playing() {
    const video = this.video
    return Boolean(video && !video.paused && !video.ended)
  }

  get rate() {
    return this.video?.playbackRate ?? 1
  }

  /** How long the file runs, 0 until the browser has read it. */
  get durationMs() {
    const seconds = this.video?.duration
    return seconds && Number.isFinite(seconds) ? seconds * 1000 : 0
  }

  getTime() {
    return (this.video?.currentTime ?? 0) * 1000
  }

  seek(ms: number) {
    const video = this.video
    if (!video) return
    video.currentTime = Math.min(Math.max(0, ms), this.durationMs) / 1000
    this.emit()
  }

  play() {
    const video = this.video
    if (!video) return
    // Play at the very end starts it again, as the timeline does.
    if (video.ended) video.currentTime = 0
    // A refusal (the file will not play) shows on the `<video>`'s own error.
    video.play().catch(() => this.emit())
  }

  pause() {
    this.video?.pause()
  }

  toggle() {
    if (this.playing) this.pause()
    else this.play()
  }

  setRate(rate: number) {
    if (this.video) this.video.playbackRate = rate
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emit() {
    for (const listener of this.listeners) listener()
  }

  /**
   * While it plays, one update a frame, so the time bar moves smoothly: the
   * `<video>`'s own `timeupdate` comes only about four times a second.
   */
  private follow() {
    cancelAnimationFrame(this.frame)
    if (!this.playing) return
    const step = () => {
      this.emit()
      if (this.playing) this.frame = requestAnimationFrame(step)
    }
    this.frame = requestAnimationFrame(step)
  }
}
