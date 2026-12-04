import { readOneOf, readSearchText } from "@/lib/nav/list-search"
import type { ThumbnailDesign } from "@/lib/video/thumbnails"

/**
 * The Editors block on the Projects dashboard's left page
 * (`workspace/docs/editors-block.md`; Tyler, 3 Dec 2026: "2 blocks. One
 * called "Editors" the other renamed to "Research""). A row per editor, each
 * opening at `/admin/projects?editor=video` on a table of projects, with No
 * project last (Tyler: "We're just adding an extra wrinkle to it so that users
 * can generate video or carousel thats off projects").
 */
export const EDITORS = ["video", "carousel", "thumbnail"] as const
export type EditorKey = (typeof EDITORS)[number]

/** Each row's name in the block and the list's heading. */
export const EDITOR_LABELS: Record<EditorKey, string> = {
  video: "Video editor",
  carousel: "Carousel editor",
  thumbnail: "Thumbnail editor",
}

/** What one editor makes, said of one and of many: "3 videos", "1 thumbnail". */
export const EDITOR_ITEMS: Record<EditorKey, { one: string; many: string; title: string }> = {
  video: { one: "video", many: "videos", title: "Videos" },
  carousel: { one: "carousel", many: "carousels", title: "Carousels" },
  thumbnail: { one: "thumbnail", many: "thumbnails", title: "Thumbnails" },
}

/**
 * Where an editor's back button goes: a project, or the person's No project,
 * which has no page of its own and goes back to its editor's list here.
 */
export type EditorBackTarget = { id: string; name: string; noProject?: boolean }

/** The address's word for the No project, as the trackers' own (`tools-search.ts`). */
export const NO_PROJECT = "none"

export type EditorSearch = {
  editor: EditorKey
  /** One project's list of what this editor made: its id, or `none`. Absent: the Projects table. */
  project?: string
  /** The row open on the right. */
  open?: string
  /** Words to find: projects by name on the table, items by name in a project. */
  q?: string
}

const ID = /^[A-Za-z0-9-]{1,36}$/

/** The address read safely, or null when it names no editor. */
export function readEditorSearch(search: Record<string, unknown>): EditorSearch | null {
  const editor = readOneOf(search.editor, EDITORS)
  if (!editor) return null
  const out: EditorSearch = { editor }
  const project = search.project === NO_PROJECT ? NO_PROJECT : typeof search.project === "string" && ID.test(search.project) ? search.project : undefined
  if (project) out.project = project
  if (typeof search.open === "string" && ID.test(search.open)) out.open = search.open
  const q = readSearchText(search.q)
  if (q) out.q = q
  return out
}

/** One project on an editor's Projects table. */
export type EditorProjectRow = {
  /** The project's id, or `none` for No project. */
  id: string
  /** The id its editors open under: the project's own, or the No project's real one. */
  projectId: string
  name: string
  /** How many this editor made in it, the archived left out. */
  count: number
  /** When the last of them was changed. */
  editedAt: string
  /** Its last few, newest first, drawn in the count's column (`STACK_PICTURES`). */
  pictures: EditorStackPicture[]
}

/** How many of a project's last items its Editors row draws before the tile with the total. */
export const STACK_PICTURES = 4

/** One of the last few on an Editors row: its picture, null with none yet, or a thumbnail's design, drawn instead. */
export type EditorStackPicture = { id: string; url: string | null; design?: ThumbnailDesign }

/** One project's list in an editor: the id its editors open under (null while No project was never made), and its items. */
export type EditorList = { projectId: string | null; name: string; items: EditorItemRow[] }

/** One video, carousel or thumbnail in a project's list. */
export type EditorItemRow = {
  id: string
  name: string
  /** Its picture, or null with none yet. A thumbnail is drawn from its layers instead. */
  pictureUrl: string | null
  /** A line under its name: "1:24 · 9:16", "6 slides · 4:5", "Wide · For Morning routine". */
  line: string
  editedAt: string
  /** A thumbnail's design, which its row draws. */
  design?: ThumbnailDesign
}
