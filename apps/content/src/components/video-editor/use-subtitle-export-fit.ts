import * as React from "react"

import { useEditorRuntime, useEditorStoreSelector } from "@/components/video-editor/editor-store"
import { useExportsChanged } from "@/components/video-editor/exports-changed"
import { loadSubtitleExport, type SubtitleExport } from "@/lib/api/video/subtitles"

/**
 * Goes up by one each time the open editor's save lands, so a panel that
 * reads the saved video can read it again.
 */
export function useEditorSaves() {
  const { store } = useEditorRuntime()
  const saveStatus = useEditorStoreSelector(store, (snapshot) => snapshot.saveStatus)
  const [saves, setSaves] = React.useState(0)
  const last = React.useRef(saveStatus)
  React.useEffect(() => {
    if (last.current === "saving" && saveStatus === "saved") setSaves((count) => count + 1)
    last.current = saveStatus
  }, [saveStatus])
  return saves
}

/**
 * Whether the newest finished export still fits the video in the open
 * editor (`workspace/docs/subtitles.md`, Part 9): read again after each save
 * and each time an export finishes.
 * Null until read, and when it cannot be, since it only adds a warning.
 */
export function useSubtitleExportFit(videoId: string): SubtitleExport | null {
  const saves = useEditorSaves()
  const [exportsRead, setExportsRead] = React.useState(0)
  useExportsChanged(videoId, () => setExportsRead((count) => count + 1))
  const [fit, setFit] = React.useState<SubtitleExport | null>(null)
  React.useEffect(() => {
    let live = true
    loadSubtitleExport(videoId)
      .then((read) => {
        if (live) setFit(read)
      })
      .catch(() => {
        if (live) setFit(null)
      })
    return () => {
      live = false
    }
  }, [videoId, saves, exportsRead])
  return fit
}
