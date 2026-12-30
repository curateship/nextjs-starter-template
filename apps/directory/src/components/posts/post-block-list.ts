import { Fragment } from "@tiptap/pm/model"
import { AllSelection, NodeSelection, Selection, TextSelection } from "@tiptap/pm/state"
import type { Editor, JSONContent } from "@tiptap/core"
import {
  CircleHelpIcon,
  HeadingIcon,
  ImageIcon,
  ImagesIcon,
  MailIcon,
  PlayIcon,
  RectangleHorizontalIcon,
  SquareIcon,
  StoreIcon,
  TableIcon,
  UserRoundIcon,
} from "lucide-react"

import type { BlockDef } from "@/components/shared/notes/note-block-nodes"
import type { SlashMatch } from "@/components/shared/notes/note-slash"
import {
  POST_BOX_NODE,
  POST_BUTTON_NODE,
  POST_GALLERY_NODE,
  POST_IMAGE_NODE,
  POST_PERSON_NODE,
  POST_QUESTION_ANSWER_NODE,
  POST_QUESTION_NODE,
  POST_QUESTION_TITLE_NODE,
  POST_SIGN_UP_NODE,
  POST_TABLE_NODE,
  POST_VIDEO_NODE,
} from "@/lib/posts/post-blocks"
import { LISTING_CARD_NODE } from "@/lib/posts/post-body"
import type { OutlineHeading, SectionMove } from "@/lib/posts/post-outline"

/**
 * The blocks a post's "/" list offers (task posts/01, Part
 * 12), and how one is put in. "/" finds a block by the start of its name.
 */
export const POST_ADD_BLOCKS = [
  { key: "picture", label: "Picture", icon: ImageIcon, group: "basic" },
  { key: "gallery", label: "Gallery", icon: ImagesIcon, group: "basic" },
  { key: "video", label: "Video", icon: PlayIcon, group: "basic" },
  { key: "card", label: "Listing card", icon: StoreIcon, group: "basic" },
  { key: "person", label: "Person card", icon: UserRoundIcon, group: "basic" },
  { key: "heading", label: "Heading", icon: HeadingIcon, group: "basic" },
  { key: "question", label: "Questions and answers", icon: CircleHelpIcon, group: "basic" },
  { key: "box", label: "Highlighted box", icon: SquareIcon, group: "basic" },
  { key: "button", label: "Button", icon: RectangleHorizontalIcon, group: "basic" },
  { key: "table", label: "Table", icon: TableIcon, group: "basic" },
  { key: "signUp", label: "Sign-up box", icon: MailIcon, group: "basic" },
] as const satisfies readonly BlockDef[]

const LINE: JSONContent = { type: "paragraph" }
const row = (cell: "tableHeader" | "tableCell"): JSONContent => ({
  type: "tableRow",
  content: Array.from({ length: 3 }, () => ({ type: cell, content: [LINE] })),
})

/** What each block starts as. */
const STARTS: Record<string, JSONContent> = {
  picture: { type: POST_IMAGE_NODE },
  gallery: { type: POST_GALLERY_NODE },
  video: { type: POST_VIDEO_NODE },
  card: { type: LISTING_CARD_NODE },
  person: { type: POST_PERSON_NODE },
  heading: { type: "heading", attrs: { level: 2 } },
  question: {
    type: POST_QUESTION_NODE,
    content: [{ type: POST_QUESTION_TITLE_NODE }, { type: POST_QUESTION_ANSWER_NODE, content: [LINE] }],
  },
  box: { type: POST_BOX_NODE, content: [LINE] },
  button: { type: POST_BUTTON_NODE },
  table: { type: POST_TABLE_NODE, content: [row("tableHeader"), row("tableCell"), row("tableCell")] },
  signUp: { type: POST_SIGN_UP_NODE },
}

/** Where a top-level block starts, by its place in the post. */
function topBlockStart(editor: Editor, index: number): number {
  let at = 0
  for (let i = 0; i < index; i += 1) at += editor.state.doc.child(i).nodeSize
  return at
}

/**
 * Puts a block in where the cursor is. It takes the place of an empty line,
 * and goes under a line with words, or under the box, list or table the cursor
 * is in, because no block goes inside another. `slash` is the "/" that asked
 * for it, which goes first.
 */
export function placePostBlock(editor: Editor, key: string, slash?: SlashMatch) {
  const start = STARTS[key]
  if (!start) return
  const { state, view } = editor
  const { tr } = state
  if (slash) tr.delete(slash.from, slash.to)

  // One sign-up box in a post: asking for another shows the one there is.
  if (key === "signUp") {
    let there = -1
    tr.doc.forEach((node, offset) => {
      if (node.type.name === POST_SIGN_UP_NODE) there = offset
    })
    if (there >= 0) {
      view.focus()
      view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, there)).scrollIntoView())
      return
    }
  }

  // With everything selected the block goes at the end, and in place of the line when that is empty.
  const { $from, to } = tr.selection instanceof AllSelection ? Selection.atEnd(tr.doc) : tr.selection
  const inLine = $from.depth > 0
  const emptyLine = $from.depth === 1 && $from.parent.isTextblock && $from.parent.content.size === 0
  const end = inLine ? $from.after(1) : to
  const from = emptyLine ? $from.before(1) : end
  const node = state.schema.nodeFromJSON(start)
  tr.replaceWith(from, end, node)
  const after = from + node.nodeSize
  // Always a line to go on writing on.
  if (!tr.doc.nodeAt(after)?.isTextblock && key !== "heading") tr.insert(after, state.schema.nodes.paragraph!.create())
  tr.setSelection(
    node.isAtom ? TextSelection.create(tr.doc, after + 1) : Selection.near(tr.doc.resolve(from + 1), 1)
  ).scrollIntoView()
  // The editor first, so a block with a box of its own to type in can take the cursor after it.
  view.focus()
  view.dispatch(tr)
  // A question and a box are drawn by React a moment later, and until then the
  // browser has nowhere inside them to put the cursor and leaves it outside.
  if (node.isAtom || key === "heading") return
  const added = tr.doc
  requestAnimationFrame(() => {
    if (view.isDestroyed || !view.state.doc.eq(added)) return
    view.dispatch(view.state.tr.setSelection(Selection.near(view.state.doc.resolve(from + 1), 1)))
    view.focus()
  })
}

export type PostOutlineRow = OutlineHeading & { text: string }

/** The post's headings, with where each one is. */
export function outlineOf(editor: Editor): PostOutlineRow[] {
  const rows: PostOutlineRow[] = []
  editor.state.doc.forEach((node, _offset, index) => {
    if (node.type.name === "heading") rows.push({ index, level: node.attrs.level as number, text: node.textContent.trim() })
  })
  return rows
}

/** Moves a section in one step, so one undo puts it back. */
export function moveSection(editor: Editor, move: SectionMove) {
  const { state, view } = editor
  const from = topBlockStart(editor, move.start)
  const to = topBlockStart(editor, move.end)
  const blocks = Array.from({ length: move.end - move.start }, (_, i) => state.doc.child(move.start + i))
  const { tr } = state
  tr.delete(from, to)
  const at = tr.mapping.map(topBlockStart(editor, move.before))
  tr.insert(at, Fragment.from(blocks))
  tr.setSelection(TextSelection.create(tr.doc, at + 1))
  view.dispatch(tr.scrollIntoView())
}

/** Puts the cursor on a heading and brings it into view. */
export function goToHeading(editor: Editor, index: number) {
  const { state, view } = editor
  view.focus()
  view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, topBlockStart(editor, index) + 1)))
  const heading = view.nodeDOM(topBlockStart(editor, index))
  if (heading instanceof HTMLElement) heading.scrollIntoView({ block: "start" })
}
