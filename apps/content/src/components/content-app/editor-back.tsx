import * as React from "react"
import { Link, useSearch } from "@tanstack/react-router"
import { ArrowLeftIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Hint } from "@/components/video-assets/hint"

/**
 * The project a video is being edited for, which the editor's header goes back
 * to (`workspace/docs/content-app.md`, "The video editor"; Tyler, 26 Nov 2026:
 * "Option 1: whole screen"). Null for a video project made outside a project.
 */
const EditorBack = React.createContext<{ id: string; name: string } | null>(null)

export const EditorBackProvider = EditorBack.Provider

export function useEditorBack() {
  return React.useContext(EditorBack)
}

/**
 * The button the editor's header starts with: an arrow going back to the
 * project's Content where the video was opened from: Drafts when the address
 * says so (`?from=drafts`), All content otherwise, as from a draft in All
 * content or Add → Create video (Tyler, 27 Nov 2026: "clicking back to content
 * archive shows a list ... but it was a grid before that?"). It is the arrow
 * alone at every width, with "Back to <project>" as its tooltip: beside the
 * video's name the project's name was cut to "Sa…" at 1440 and gone at 1280
 * (polish batch 14).
 */
export function EditorBackButton({ project }: { project: { id: string; name: string } }) {
  const { from } = useSearch({ strict: false }) as { from?: string }
  const label = `Back to ${project.name}`
  return (
    <Hint label={label}>
      <Button asChild variant="ghost" size="icon" className="shrink-0">
        <Link
          to="/admin/projects/$projectId"
          params={{ projectId: project.id }}
          search={from === "drafts" ? { archive: "1", stage: "draft" } : {}}
          aria-label={label}
        >
          <ArrowLeftIcon />
        </Link>
      </Button>
    </Hint>
  )
}
