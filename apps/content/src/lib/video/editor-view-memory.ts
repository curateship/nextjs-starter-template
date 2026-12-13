import { z } from "zod"


/**
 * Where somebody was when they last left a video: on the timeline how far it
 * was zoomed, where it was scrolled to, which clip was selected, the
 * moment of the video the playhead was on and the playback speed, and the
 * Media panel's Show row
 * (This video only, All files or a collection). Its types are the person's
 * across videos (`media-pick.ts`). The left panel is not kept: a
 * project always opens on its Videos tab (Tyler, 1 Nov 2026).
 *
 * It is kept in this browser's localStorage, the same place the editor's
 * panel sizes live, and on the server for the same person (polish batch 2,
 * 7 Dec 2026), so another computer opens the video the same way: the one
 * written last wins, by the time it carries. The key carries the person's id
 * as well as the video's, because signing out does not empty localStorage
 * and the next person on the same browser should open the video the
 * ordinary way.
 *
 * None of it is part of the video, and undo never touches it.
 */
export type EditorView = z.infer<typeof editorViewSchema>

// Read back from storage anything could have written to. A value that fails
// is treated as nothing remembered.
export const editorViewSchema = z.object({
  /** When it was written, in this browser's clock, so the newer of the browser's and the server's wins. */
  at: z.number().min(0).finite().optional(),
  timeline: z
    .object({
      pxPerSecond: z.number().positive().finite(),
      scrollLeft: z.number().min(0).finite(),
      scrollTop: z.number().min(0).finite(),
      // Every clip picked, the inspector's last (polish batch 2): a group picked with Shift or Cmd comes back whole.
      selectedClipIds: z.array(z.string().min(1).max(64)).max(500),
      playheadMs: z.number().min(0).finite(),
      // The playback speed, 1 when missing (Polish/14 Part 18). A bad one is
      // dropped on its own, so it never costs the timeline's place.
      playbackRate: z.number().min(0.25).max(4).finite().optional().catch(undefined),
    })
    .optional(),
  // A bad one is dropped on its own, so it never costs the timeline's place.
  media: z
    .object({ collection: z.string().min(1).max(36) })
    .optional()
    .catch(undefined),
})

export function editorViewStorageKey(userId: string, videoId: string) {
  return `video-editor-view:${userId}:${videoId}`
}

/** The server's copy of each person's view of each video, read with the video by the editor's route, by storage key. */
const serverViews = new Map<string, EditorView>()

export function noteServerView(key: string, view: EditorView) {
  // The route hands the same read over on every render: never over a newer copy written since.
  const known = serverViews.get(key)
  if (!known || (view.at ?? 0) > (known.at ?? 0)) serverViews.set(key, view)
}

/** For tests: forget the server's copies. */
export function forgetServerViewsForTest() {
  serverViews.clear()
}

function readLocal(key: string): EditorView {
  try {
    const saved = localStorage.getItem(key)
    if (!saved) return {}
    const parsed = editorViewSchema.safeParse(JSON.parse(saved))
    return parsed.success ? parsed.data : {}
  } catch {
    return {}
  }
}

/** The newer of this browser's view and the server's. */
export function readEditorView(key: string): EditorView {
  const local = readLocal(key)
  const server = serverViews.get(key)
  return server && (server.at ?? 0) > (local.at ?? 0) ? server : local
}

/** Writes part of the view in this browser and answers the whole of it, for the server's copy. */
export function updateEditorView(key: string, part: EditorView): EditorView {
  const next = { ...readEditorView(key), ...part, at: Date.now() }
  try {
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    // Storage may be blocked; the server's copy still keeps it.
  }
  serverViews.set(key, next)
  return next
}
