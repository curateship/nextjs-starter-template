import { SHORT_ASPECT } from "@/lib/archive/items"
import { readPageSize } from "@/lib/content-app/page-size"
import { readOneOf, readPage, readSearchText } from "@/lib/nav/list-search"
import type { CarouselFormat, CarouselSlide } from "@/lib/video/carousel-schema"
import { VIDEO_STATUSES, type VideoStatus } from "@/lib/video/project-videos"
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

/** What kind on the Video editor's list: Shorts are the tall videos and Videos the rest, as on a project's Content. */
export const VIDEO_LIST_KINDS = ["video", "short"] as const
export type VideoListKind = (typeof VIDEO_LIST_KINDS)[number]

export type EditorSearch = {
  editor: EditorKey
  /** One project's list of what this editor made: its id, or `none`. Absent: the Projects table. */
  project?: string
  /** The row open on the right. */
  open?: string
  /** A long list's page and how many rows it has, when not the setting's. */
  page?: number
  size?: number
  /** Words to find: projects by name on the table, items by name in a project. */
  q?: string
  /**
   * One project's videos: What kind, Status and Biggest first. Not Content's `kind` and `sort`: the Research tools
   * use those words in this dashboard's address.
   */
  only?: VideoListKind
  stage?: VideoStatus
  first?: "biggest"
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
  const page = readPage(search.page)
  if (page) out.page = page
  const size = readPageSize(search.size)
  if (size) out.size = size
  if (editor === "video" && project) {
    const only = readOneOf(search.only, VIDEO_LIST_KINDS)
    if (only) out.only = only
    const stage = readOneOf(search.stage, VIDEO_STATUSES)
    if (stage) out.stage = stage
    if (search.first === "biggest") out.first = "biggest"
  }
  return out
}

/**
 * Whether a video shows under the Video editor list's What kind and Status,
 * by the rules of a project's Content (`archive-items-panel.tsx`): one with a
 * posting copy of the other shape is under both kinds. `withCopy` holds the
 * videos with a copy of the kind picked.
 */
export function fitsVideoList(
  video: { id: string; aspect: string; status: VideoStatus },
  { only, stage }: Pick<EditorSearch, "only" | "stage">,
  withCopy: ReadonlySet<string>
): boolean {
  if (stage && video.status !== stage) return false
  return !only || (only === "short") === (video.aspect === SHORT_ASPECT) || withCopy.has(video.id)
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

/**
 * A draft's small picture, as its card on a project's Content draws it
 * (`project-thumbnails.md`): a picture to show, else a thumbnail's design or a
 * carousel's first slide drawn small, else nothing and its kind's icon shows.
 * A video's is its own thumbnail (the starred one, else the newest made), else
 * its first clip's frame; a carousel's its first picture, else its first slide.
 */
export type DraftPicture = {
  url: string | null
  /** A thumbnail's layers, drawn while it has no picture. */
  design?: ThumbnailDesign
  /** A carousel's first slide, its shape and how many slides it has, drawn while it has no picture. */
  cover?: { slide: CarouselSlide; format: CarouselFormat; count: number }
}

/** One of the last few on an Editors row: its picture, drawn as its card would. */
export type EditorStackPicture = { id: string } & DraftPicture

/** One project's list in an editor: the id its editors open under (null while No project was never made), and its items. */
export type EditorList = { projectId: string | null; name: string; items: EditorItemRow[] }

/** One video, carousel or thumbnail in a project's list. */
export type EditorItemRow = {
  id: string
  name: string
  /** Its picture, drawn as its card on a project's Content draws it. */
  picture: DraftPicture
  /** A line under its name: "1:24 · 9:16", "6 slides · 4:5", "Wide", or "Wide · For Morning routine" when its name does not say the video. */
  line: string
  editedAt: string
}
