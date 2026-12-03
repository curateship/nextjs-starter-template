import * as React from "react"
import { Link, useRouter, useRouterState, useSearch } from "@tanstack/react-router"
import { ArrowLeftIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Hint } from "@/components/video-assets/hint"
import {
  backLabel,
  editorAt,
  markReturning,
  noteMove,
  readCameFrom,
  subscribeCameFrom,
} from "@/lib/content-app/editor-came-from"
import { NO_PROJECT, type EditorBackTarget, type EditorKey } from "@/lib/content-app/editors"

/**
 * The project a video is being edited for, which the editor's header goes back
 * to (`workspace/docs/content-app.md`, "The video editor"; Tyler, 26 Nov 2026:
 * "Option 1: whole screen"). Null for a video project made outside a project.
 */
const EditorBack = React.createContext<EditorBackTarget | null>(null)

export const EditorBackProvider = EditorBack.Provider

export function useEditorBack() {
  return React.useContext(EditorBack)
}

/**
 * Notes every move of this tab's history, so each editor knows the page it was
 * opened from (`src/lib/content-app/editor-came-from.ts`). Called once, from
 * Content's top left, which the shell draws on every admin page.
 */
export function useNoteEditorMoves() {
  const router = useRouter()
  React.useEffect(() => {
    let last = router.history.location.href
    return router.history.subscribe(({ location, action }) => {
      noteMove(last, location.href, action.type)
      last = location.href
    })
  }, [router])
}

function useCameFrom() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const place = editorAt(pathname)
  return React.useSyncExternalStore(
    subscribeCameFrom,
    () => (place ? readCameFrom(place) : null),
    () => null
  )
}

/**
 * The button the editor's header starts with: an arrow going back to the page
 * the editor was opened from, whatever it was: the Editors block's list, the
 * project's Content, Overview, or the video editor for a thumbnail (Tyler,
 * 3 Dec 2026: "the back function should go back to where it came from NOT to
 * content tab"). Its tooltip names that page. Opened with no page before it,
 * from a link or a new tab, it goes to the project's Content: Drafts when the
 * address says so (`?from=drafts`), All content otherwise (Tyler, 27 Nov 2026:
 * "clicking back to content archive shows a list ... but it was a grid before
 * that?"); No project goes to its editor's list, and no project at all to
 * Projects. It is the arrow alone at every width: beside the video's name the
 * project's name was cut to "Sa…" at 1440 and gone at 1280 (polish batch 14).
 */
export function EditorBackButton({ project, editor = "video" }: { project: EditorBackTarget | null; editor?: EditorKey }) {
  const { from } = useSearch({ strict: false }) as { from?: string }
  const router = useRouter()
  const cameFrom = useCameFrom()
  if (cameFrom) {
    const label = backLabel(cameFrom, project?.name ?? null)
    return (
      <Hint label={label}>
        <Button asChild variant="ghost" size="icon" className="shrink-0">
          <a
            href={cameFrom}
            aria-label={label}
            onClick={(event) => {
              // A new tab or window by modifier key or middle click stays the browser's.
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
              event.preventDefault()
              markReturning()
              router.history.push(cameFrom)
            }}
          >
            <ArrowLeftIcon />
          </a>
        </Button>
      </Hint>
    )
  }
  if (!project) {
    return (
      <Hint label="Back to Projects">
        <Button asChild variant="ghost" size="icon" className="shrink-0">
          <Link to="/admin/projects" search={editor === "video" ? {} : { editor }} aria-label="Back to Projects">
            <ArrowLeftIcon />
          </Link>
        </Button>
      </Hint>
    )
  }
  const label = `Back to ${project.name}`
  if (project.noProject) {
    return (
      <Hint label={label}>
        <Button asChild variant="ghost" size="icon" className="shrink-0">
          <Link to="/admin/projects" search={{ editor, project: NO_PROJECT }} aria-label={label}>
            <ArrowLeftIcon />
          </Link>
        </Button>
      </Hint>
    )
  }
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
