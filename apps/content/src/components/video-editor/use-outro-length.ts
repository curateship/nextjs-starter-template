import * as React from "react"

import { useProjectGuest } from "@/components/video-editor/project-guest"
import { readOutroLength } from "@/lib/api/video/project-videos"

// One read per video and outro, shared by the player's end screen guide and
// the Export popover's check, so opening the editor asks the server once.
const lengths = new Map<string, Promise<number>>()

/**
 * How long the outro put after this video at export runs, 0 with none or
 * until it is read (youtube/end-screen.md). Only asked for when `wanted`, a
 * wide video, because only a wide one has an end screen, and never for a
 * guest sent from Project, who cannot read the video's files. `outroKey`
 * changes when the project's outro is changed, so the length is read again.
 */
export function useOutroLength(videoId: string, outroKey: string | null, wide: boolean) {
  const guest = useProjectGuest()
  const wanted = wide && guest === null
  const key = `${videoId}:${outroKey ?? ""}`
  const [read, setRead] = React.useState<{ key: string; ms: number } | null>(null)
  React.useEffect(() => {
    if (!wanted) return
    let live = true
    let pending = lengths.get(key)
    if (!pending) {
      pending = readOutroLength(videoId)
      lengths.set(key, pending)
      // A failed read is tried again next time rather than kept.
      pending.catch(() => lengths.delete(key))
    }
    pending.then(
      (ms) => {
        if (live) setRead({ key, ms })
      },
      () => undefined
    )
    return () => {
      live = false
    }
  }, [key, videoId, wanted])
  return wanted && read?.key === key ? read.ms : 0
}
