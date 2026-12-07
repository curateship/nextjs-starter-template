import { EDITOR_LABELS, EDITORS, type EditorKey } from "@/lib/content-app/editors"

/**
 * Where an editor was opened from, so its back arrow goes back there
 * (`workspace/docs/editors-block.md`, "Back goes where you came from"; Tyler,
 * 3 Dec 2026: "the back function should go back to where it came from NOT to
 * content tab"). The video editor, the carousel editor and the Thumbnail
 * editor each keep, per project, the address of the page that opened them,
 * in this tab's session storage so a reload keeps it.
 */

export type EditorPlace = { editor: EditorKey; projectId: string }

const EDITOR_ROUTES: Record<EditorKey, RegExp> = {
  // Actors lives under the video editor's address and is a page of its own.
  video: /^\/admin\/video-editor\/(?!actors\/?$)([A-Za-z0-9-]{1,36})\/?$/,
  carousel: /^\/admin\/video-carousels\/([A-Za-z0-9-]{1,36})\/?$/,
  thumbnail: /^\/admin\/thumbnails\/([A-Za-z0-9-]{1,36})\/?$/,
}

/** The editor and project an address opens, or null for any other page. */
export function editorAt(pathname: string): EditorPlace | null {
  for (const editor of EDITORS) {
    const found = EDITOR_ROUTES[editor].exec(pathname)
    if (found) return { editor, projectId: found[1] }
  }
  return null
}

function pathOf(href: string) {
  return new URL(href, "http://content.local").pathname
}

/**
 * What one move to a new page means for the editors: the editor it lands in
 * and the page it came from, when that page was another editor or no editor;
 * or, moving from one project to another in the same editor (Move to
 * project), the project whose page of origin carries over. Null when the move
 * says nothing new.
 */
export function cameFromChange(
  before: string | null,
  after: string
): { place: EditorPlace; href: string } | { place: EditorPlace; carryFrom: EditorPlace } | null {
  const place = editorAt(pathOf(after))
  if (!place || before === null) return null
  const from = editorAt(pathOf(before))
  if (!from || from.editor !== place.editor) return { place, href: before }
  if (from.projectId !== place.projectId) return { place, carryFrom: from }
  return null
}

/** The back arrow's hover: the page it goes back to, named. */
export function backLabel(href: string, projectName: string | null): string {
  const url = new URL(href, "http://content.local")
  const place = editorAt(url.pathname)
  if (place) {
    return place.editor === "video" ? "Back to the video" : place.editor === "carousel" ? "Back to the carousel" : "Back to the thumbnails"
  }
  if (url.pathname.startsWith("/admin/projects/")) return projectName ? `Back to ${projectName}` : "Back to the project"
  if (url.pathname === "/admin/projects" || url.pathname === "/admin/projects/") {
    const editor = url.searchParams.get("editor")
    if (editor && (EDITORS as readonly string[]).includes(editor)) return `Back to ${EDITOR_LABELS[editor as EditorKey]}`
    if (url.searchParams.get("section") === "overview") return "Back to Overview"
    return "Back to Projects"
  }
  return "Back"
}

const KEY = (place: EditorPlace) => `content-editor-came-from:${place.editor}:${place.projectId}`
const listeners = new Set<() => void>()

function storage() {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage
  } catch {
    return null
  }
}

export function readCameFrom(place: EditorPlace): string | null {
  return storage()?.getItem(KEY(place)) ?? null
}

function writeCameFrom(place: EditorPlace, href: string) {
  try {
    storage()?.setItem(KEY(place), href)
  } catch {
    // Storage full or blocked: the back arrow goes to the project instead.
  }
  for (const listener of listeners) listener()
}

export function subscribeCameFrom(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * The page the current one was pushed from, known only after a forward move:
 * a browser Back, Forward or the editor's own back arrow leaves it unknown, so
 * none of them is ever taken for where an editor came from.
 */
let previousEntry: string | null = null
let returning = false

/** Said by the back arrow just before it moves, so landing there records nothing. */
export function markReturning() {
  returning = true
}

/** One move of this tab's history, as the router's history reports it. */
export function noteMove(before: string, after: string, kind: "PUSH" | "REPLACE" | "BACK" | "FORWARD" | "GO") {
  if (kind === "PUSH") {
    previousEntry = returning ? null : before
  } else if (kind !== "REPLACE") {
    previousEntry = null
  }
  returning = false
  const change = cameFromChange(previousEntry, after)
  if (!change) return
  if ("href" in change) {
    if (readCameFrom(change.place) !== change.href) writeCameFrom(change.place, change.href)
    return
  }
  const carried = readCameFrom(change.carryFrom)
  if (carried && readCameFrom(change.place) !== carried) writeCameFrom(change.place, carried)
}

/**
 * Puts back the way back an editor had when Projects in the left menu returns
 * to it (coming-back.md), and makes the move that lands there record nothing,
 * so the page the left menu was pressed on never becomes the way back.
 */
export function restoreCameFrom(href: string, cameFrom: string | null) {
  previousEntry = null
  returning = true
  const place = editorAt(pathOf(href))
  if (place && cameFrom && readCameFrom(place) !== cameFrom) writeCameFrom(place, cameFrom)
}

/** For tests: forget the last move. */
export function resetMovesForTest() {
  previousEntry = null
  returning = false
}
