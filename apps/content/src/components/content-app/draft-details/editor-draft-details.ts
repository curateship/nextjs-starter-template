import * as React from "react"

import { useEditorRuntime } from "@/components/video-editor/editor-store"
import { useProjectGuest } from "@/components/video-editor/project-guest"
import { standingWords, type VideoDraftDetails } from "@/lib/content-app/draft-details"
import type { useLoad } from "@/lib/hooks/use-load"

// The provider is EditorDraftDetailsProvider in editor-draft-cards.tsx: a file that exports a component may
// export only components, or fast refresh stops working.

type EditorDraftDetails = ReturnType<typeof useLoad<VideoDraftDetails>>

/** The open video's details, read once for the whole editor (draft-panel.md). */
export const EditorDraftDetailsContext = React.createContext<EditorDraftDetails | null>(null)

export function useEditorDraftDetails(): EditorDraftDetails {
  const details = React.useContext(EditorDraftDetailsContext)
  if (!details) throw new Error("The editor's draft details are read inside EditorDraftDetailsProvider")
  return details
}

/**
 * The words the editor's header shows beside the video's name, or null: lists in the editor read themselves
 * again when they change, so a finished export turns the video's row from Draft to Exported without a reload
 * (Polish/13 Part 1).
 */
export function useEditorStandingWords(): string | null {
  const { videoId } = useEditorRuntime()
  const guest = useProjectGuest() !== null
  const { data } = useEditorDraftDetails()
  return data && data.id === videoId ? standingWords(data.exports, data.wentOut, guest) : null
}
