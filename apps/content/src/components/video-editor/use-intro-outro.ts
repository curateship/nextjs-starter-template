import * as React from "react"

import { useProjectGuest } from "@/components/video-editor/project-guest"
import { readIntroOutroLengths } from "@/lib/api/video/project-videos"

export type IntroOutroLengths = { introMs: number; outroMs: number }
type ProjectFiles = { intro_media_id: string | null; outro_media_id: string | null }

// One read per video and its project's files, shared by the player, the Export
// popover's check and the tools, so opening the editor asks the server once.
const lengths = new Map<string, Promise<IntroOutroLengths>>()

/**
 * How long the intro and outro put round this video at export run
 * (intro-and-outro.md): null until they are read, and "failed" when they
 * can't be. Read again when the project's intro or outro is changed. A guest
 * sent from Project cannot read the video's files.
 */
export function useIntroOutro(
  videoId: string,
  project: ProjectFiles,
  wanted: boolean
): { lengths: IntroOutroLengths | "failed" | null; retry: () => void } {
  const guest = useProjectGuest() !== null
  const asked = wanted && !guest
  const key = `${videoId}:${project.intro_media_id ?? ""}:${project.outro_media_id ?? ""}`
  const [tries, setTries] = React.useState(0)
  const [read, setRead] = React.useState<{ key: string; lengths: IntroOutroLengths | "failed" } | null>(null)
  React.useEffect(() => {
    if (!asked) return
    let live = true
    let pending = lengths.get(key)
    if (!pending) {
      pending = readIntroOutroLengths(videoId)
      lengths.set(key, pending)
      // A failed read is tried again next time rather than kept.
      pending.catch(() => lengths.delete(key))
    }
    pending.then(
      (found) => {
        if (live) setRead({ key, lengths: found })
      },
      () => {
        if (live) setRead({ key, lengths: "failed" })
      }
    )
    return () => {
      live = false
    }
  }, [asked, key, tries, videoId])
  const retry = React.useCallback(() => {
    setRead(null)
    setTries((count) => count + 1)
  }, [])
  return { lengths: guest ? "failed" : wanted && read?.key === key ? read.lengths : null, retry }
}

/**
 * How long the outro put after this video at export runs, 0 with none or
 * until it is read (youtube/end-screen.md). Only asked for when `wide`,
 * because only a wide video has an end screen.
 */
export function useOutroLength(videoId: string, project: ProjectFiles, wide: boolean) {
  const { lengths: read } = useIntroOutro(videoId, project, wide)
  return read && read !== "failed" ? read.outroMs : 0
}
