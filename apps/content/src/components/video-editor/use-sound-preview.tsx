import * as React from "react"

import type { VideoMediaItem } from "@/lib/api/video/media"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * A sound file's preview, the same in a sound card and a list row: one
 * hidden `<audio>`, its length once read, and how far it has played. One
 * preview plays at a time across the panel (`active`).
 */
export function useSoundPreview({
  item,
  active,
  onActiveChange,
}: {
  item: VideoMediaItem
  active: boolean
  onActiveChange: (mediaId: string | null) => void
}) {
  const audioRef = React.useRef<HTMLAudioElement>(null)
  const [durationMs, setDurationMs] = React.useState(0)
  const [progress, setProgress] = React.useState(0)

  React.useEffect(() => {
    if (!active) audioRef.current?.pause()
  }, [active])

  React.useEffect(() => {
    const audio = audioRef.current
    return () => audio?.pause()
  }, [])

  async function toggle() {
    const audio = audioRef.current
    if (!audio) return
    if (active) {
      audio.pause()
      onActiveChange(null)
      return
    }
    onActiveChange(item.id)
    try {
      await audio.play()
    } catch {
      onActiveChange(null)
      showErrorToast("Audio preview could not be played.")
    }
  }

  const audio = (
    <audio
      hidden
      ref={audioRef}
      src={item.playback_url}
      preload="metadata"
      onLoadedMetadata={(event) => {
        const seconds = event.currentTarget.duration
        setDurationMs(Number.isFinite(seconds) ? Math.round(seconds * 1000) : 0)
      }}
      onTimeUpdate={(event) => {
        const element = event.currentTarget
        setProgress(element.duration ? element.currentTime / element.duration : 0)
      }}
      onEnded={() => {
        setProgress(0)
        onActiveChange(null)
      }}
    />
  )

  return { audio, toggle, durationMs, progress }
}
