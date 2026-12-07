import { saveEditorView } from "@/lib/api/video/project-videos"
import { updateEditorView, type EditorView } from "@/lib/video/editor-view-memory"

/** How long the view has to sit still before the server's copy is written: a run of scrolls is one save. */
const SERVER_SAVE_MS = 2000

const timers = new Map<string, ReturnType<typeof setTimeout>>()

/**
 * Keeps part of a video's view in this browser at once, and on the server a
 * moment later (`remembered-view.md`), so another computer opens it the same
 * way. A guest's view stays in the browser: nothing reads a guest's copy.
 */
export function keepEditorView(key: string, part: EditorView) {
  const view = updateEditorView(key, part)
  const [, person = "", videoId = ""] = key.split(":")
  if (!person || person === "guest" || !videoId) return
  const waiting = timers.get(key)
  if (waiting) clearTimeout(waiting)
  timers.set(
    key,
    setTimeout(() => {
      timers.delete(key)
      saveEditorView(videoId, view).catch((error) => console.error("Keeping the timeline view failed", error))
    }, SERVER_SAVE_MS)
  )
}
