import {
  BanIcon,
  ChartColumnIcon,
  ClapperboardIcon,
  HardDriveIcon,
  ListTodoIcon,
  MessageSquareIcon,
  SearchIcon,
  UsersIcon,
  WorkflowIcon,
  type LucideIcon,
} from "lucide-react"

import type { WidgetLayout, WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"
import { withFixedBlock } from "@/lib/notes/fixed-block"
import type { NoteNode } from "@/lib/notes/note-blocks"

/**
 * The Projects dashboard's left page, one per person, and its Overview
 * widgets (Tyler, 12 Nov 2026). The page's own "/" blocks keep no values:
 * each draws what the dashboard already knows. The editor and the server
 * both clean a page with this list, so a block missing here is dropped on
 * save.
 */
export const PROJECTS_PAGE_BLOCK_TYPES = ["notePromoSections", "contentCommenting", "contentTools", "contentEditors"] as const

/**
 * The Commenting block (`workspace/docs/commenting.md`; Tyler, 28 Nov 2026:
 * "comebine all the commenting block to one block called "Commenting" and
 * just have one link "Reddit, X, Linkedin, Mediun""): a row per commenting
 * network a project uses, each opening that network's lists. Not fixed: its
 * ⋮ moves it and Delete block hides it, and "/" puts it back. The four
 * blocks of one network each it replaced (`contentRedditCommenting` and the
 * like) are not in the list above, so a page saved with them is read without
 * them.
 */
export const COMMENTING_BLOCK_NODE = "contentCommenting"

/**
 * The page with the Commenting block put in after the Dashboards block, and
 * after the Research block when it is there, unless it is there already. The server does this once, the first time any
 * project uses a commenting network (Tyler, 27 Nov 2026: "Only networks in
 * use"), so a block deleted afterwards stays deleted.
 */
export function withCommentingBlock(body: NoteNode): NoteNode {
  const content = body.content ?? []
  if (content.some((node) => node.type === COMMENTING_BLOCK_NODE)) return body
  const tools = content.findIndex((node) => node.type === TOOLS_BLOCK_NODE)
  const at = (tools >= 0 ? tools : content.findIndex((node) => node.type === PROJECTS_SECTIONS_NODE)) + 1
  return { ...body, content: [...content.slice(0, at), { type: COMMENTING_BLOCK_NODE }, ...content.slice(at)] }
}

/**
 * The Research block, called Tools until 3 Dec 2026 (`workspace/docs/tools.md`;
 * Tyler, 28 Nov 2026: "Create a new block called "Tools" what this block does
 * is that it has various mini tools", then 3 Dec 2026: "the other renamed to
 * "Research""): a row per tool, YT Channel Tracker the first. Its stored node
 * keeps the old name, so every page keeps it. Not fixed: its ⋮ moves it and
 * Delete block hides it, and "/" puts it back.
 */
export const TOOLS_BLOCK_NODE = "contentTools"

/**
 * The page with the Research block put in straight after the Dashboards
 * block, and after the Editors block when it is there, unless it is there
 * already (Tyler: under Dashboards). The server does this once per page
 * (`toolsBlockAdded`), so a block deleted afterwards stays deleted.
 */
export function withToolsBlock(body: NoteNode): NoteNode {
  const content = body.content ?? []
  if (content.some((node) => node.type === TOOLS_BLOCK_NODE)) return body
  const editors = content.findIndex((node) => node.type === EDITORS_BLOCK_NODE)
  const at = (editors >= 0 ? editors : content.findIndex((node) => node.type === PROJECTS_SECTIONS_NODE)) + 1
  return { ...body, content: [...content.slice(0, at), { type: TOOLS_BLOCK_NODE }, ...content.slice(at)] }
}

/**
 * The Editors block (`workspace/docs/editors-block.md`; Tyler, 3 Dec 2026:
 * "2 blocks. One called "Editors" the other renamed to "Research""): Video
 * editor, Carousel editor and Thumbnail editor, one row each. Not fixed: its
 * ⋮ moves it and Delete block hides it, and "/" puts it back.
 */
export const EDITORS_BLOCK_NODE = "contentEditors"

/**
 * The page with the Editors block put in straight after the Dashboards block,
 * so before Research, unless it is there already. The server does this once
 * per page (`editorsBlockAdded`), a page written before the block existed
 * too, so a block deleted afterwards stays deleted.
 */
export function withEditorsBlock(body: NoteNode): NoteNode {
  const content = body.content ?? []
  if (content.some((node) => node.type === EDITORS_BLOCK_NODE)) return body
  const at = content.findIndex((node) => node.type === PROJECTS_SECTIONS_NODE) + 1
  return { ...body, content: [...content.slice(0, at), { type: EDITORS_BLOCK_NODE }, ...content.slice(at)] }
}

/**
 * The Dashboards block: Overview, Projects, Accounts, Messages and Viral, one
 * row each. Fixed, as the Admin, CRM and Trips pages' are: never offered in the
 * "/" list, the editor refuses to take it off, the server puts it back at the
 * top of a page saved without it, and its ⋮ moves it up and down.
 */
export const PROJECTS_SECTIONS_NODE = "notePromoSections"

/*
 * The Projects block (`notePromoProjects`), which narrowed the sections to one
 * project, is gone (Tyler, 27 Nov 2026: "Remove projects block. List row
 * only"), and so is the Viral block (`contentViralSections`), now the Viral
 * row of Dashboards ("remove the viral block and add a "Viral" link in the
 * dashboard"). Neither is in the list above, so a page saved with one is read
 * and saved without it, as any block the page does not know.
 */

/** What a refused save of the page says. */
export const PROJECTS_PAGE_ERRORS = {
  tooLong: "The page is too long to save. Take some of it out and try again.",
  locked: "The page is locked. Unlock the notes in its ⋮ first.",
} as const

/** A page nobody has written on: the Dashboards block, then Editors, then Research. */
export function defaultProjectsPage(): NoteNode {
  return {
    type: "doc",
    content: [{ type: PROJECTS_SECTIONS_NODE }, { type: EDITORS_BLOCK_NODE }, { type: TOOLS_BLOCK_NODE }, { type: "paragraph" }],
  }
}

/** The page with its one Dashboards block (`withFixedBlock`). */
export function withProjectsSectionsBlock(body: NoteNode): NoteNode {
  return withFixedBlock(body, PROJECTS_SECTIONS_NODE)
}

/**
 * Overview's widgets, Tyler's picks of 12 Nov 2026: Posts that need you,
 * Messages waiting, Accounts by status, and "Bans and archive room" as two
 * widgets of their own; and Results, picked on 18 Nov 2026, which a person
 * adds from Manage widgets.
 */
const PROJECTS_WIDGETS = [
  // Content's two, one for each of its other jobs (`workspace/docs/content-app.md`).
  { id: "found-today", label: "Found today", icon: SearchIcon },
  { id: "videos-in-progress", label: "Drafts in progress", icon: ClapperboardIcon },
  // Flow's runs that need you (Tyler, 28 Nov 2026: "Runs waiting on you", "Yes, on top").
  { id: "runs-waiting", label: "Runs waiting on you", icon: WorkflowIcon },
  { id: "posts-need-you", label: "Posts that need you", icon: ListTodoIcon },
  { id: "messages-waiting", label: "Messages waiting", icon: MessageSquareIcon },
  { id: "accounts-by-status", label: "Accounts by status", icon: UsersIcon },
  { id: "bans", label: "Bans in the last 30 days", icon: BanIcon },
  // The id stays, so saved layouts keep the widget where it was (Tyler, 16 Dec 2026: "Project storage").
  { id: "archive-room", label: "Project storage", icon: HardDriveIcon },
  // Tyler picked it on 18 Nov 2026 (part 4 of workspace/tasks/New features/new-features-18-nov.md).
  { id: "results", label: "Results", icon: ChartColumnIcon },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[]

export type ProjectsWidgetId = (typeof PROJECTS_WIDGETS)[number]["id"]

export const PROJECTS_WIDGET_IDS: readonly string[] = PROJECTS_WIDGETS.map((widget) => widget.id)

export const PROJECTS_WIDGET_OFFER: WidgetOffer = { choices: PROJECTS_WIDGETS }

export function findProjectsWidget(id: string) {
  return PROJECTS_WIDGETS.find((widget) => widget.id === id)
}

/**
 * What Overview starts with in Content: one widget for each job on top (what
 * Research found, the videos being made, the Flow runs waiting on you, the
 * posts that need you), then messages, accounts and the Archive. Bans and
 * Results are a Manage widgets away.
 */
export const DEFAULT_PROJECTS_WIDGETS: WidgetLayout = {
  top: { columns: 4, spots: ["found-today", "videos-in-progress", "runs-waiting", "posts-need-you"] },
  bottom: { columns: 3, spots: ["messages-waiting", "accounts-by-status", "archive-room"] },
}
