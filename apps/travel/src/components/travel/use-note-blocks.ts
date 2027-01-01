import * as React from "react"
import type { Editor, Extensions } from "@tiptap/core"
import { TextSelection } from "@tiptap/pm/state"

import { BASIC_NODES, TRIP_BLOCKS, TRIP_PAGE_BLOCKS } from "@/components/travel/note-block-nodes"
import { pageBlocks, type BlockKey } from "@/components/shared/notes/note-block-nodes"
import { dismissSlash, type SlashMatch } from "@/components/shared/notes/note-slash"
import { useSlashList } from "@/components/shared/notes/use-note-blocks"
import { newFoldId } from "@/lib/notes/note-blocks"

/** Place and Map pick their activities from a dropdown first, then the block goes where the "/" was. */
export type PickingCards = { mode: "place" | "map"; match: SlashMatch; editor: Editor }

/** Hands a line ticked while the words are locked to whoever listens now. Made once per note, as the editor's pieces are. */
class TickRelay {
  private ticking: ((mark: string, checked: boolean) => void) | undefined
  listen(ticking: ((mark: string, checked: boolean) => void) | undefined) {
    this.ticking = ticking
  }
  /** Answers whether the tick stays. */
  onTick = (mark: string, checked: boolean) => {
    this.ticking?.(mark, checked)
    return this.ticking !== undefined
  }
}

/** Blocks with no writing inside, put in whole where the "/" was. A Divider is the editor's own line. */
const ATOMS: Partial<Record<BlockKey, string>> = {
  image: "noteImage",
  video: "noteVideo",
  link: "noteLink",
  links: "noteLinks",
  budget: "noteBudget",
  notes: "noteNotes",
  divider: "horizontalRule",
}

/** Blocks a note holds once at most, as Project's Daily card: a trip has one budget and one list of notes. */
const ONE_PER_NOTE: Partial<Record<BlockKey, string>> = { budget: "noteBudget", notes: "noteNotes" }

function hasNode(editor: Editor, type: string) {
  let found = false
  editor.state.doc.descendants((node) => {
    if (node.type.name === type) found = true
    return !found
  })
  return found
}

/**
 * Puts the picked block where the "/" was typed, as Project's notes do. A
 * block with no writing inside goes in whole, with the cursor on the line under
 * it. A Checklist, Callout or Fold section takes over the line, keeping the
 * cursor in it.
 */
function place(editor: Editor, match: SlashMatch, key: BlockKey) {
  const range = { from: match.from, to: match.to }
  // Picking Budget in a note that already has one takes away the "/" and shows the one already there.
  const single = ONE_PER_NOTE[key]
  if (single && hasNode(editor, single)) {
    editor.chain().focus().deleteRange(range).run()
    editor.view.dom.querySelector(`[data-page-block="${single}"]`)?.scrollIntoView({ block: "nearest" })
    return
  }
  const atom = ATOMS[key]
  if (atom) {
    editor.chain().focus().insertContentAt(range, { type: atom }).run()
    // The cursor goes to the line under the block, made if there is none, so typing on never replaces it.
    const { selection, doc } = editor.state
    if (!selection.$from.parent.isTextblock) {
      const after = selection.to
      const next = doc.nodeAt(after)
      editor
        .chain()
        .command(({ tr }) => {
          if (!next?.isTextblock) tr.insert(after, editor.schema.nodes.paragraph.create())
          tr.setSelection(TextSelection.create(tr.doc, after + 1))
          return true
        })
        .run()
    }
    return
  }
  editor.chain().focus().deleteRange(range).run()
  // Words already on the line stay where they are, and the new block starts on the next line.
  if (editor.state.selection.$from.parent.textContent.trim()) editor.chain().splitBlock().run()
  const chain = editor.chain().focus()
  if (key === "checklist") chain.toggleTaskList().run()
  else if (key === "callout") chain.wrapIn("noteCallout", { kind: "note" }).run()
  else if (key === "fold") chain.setNode("noteFold", { id: newFoldId() }).run()
  // A Callout or Fold heading is drawn by React a moment later, so the browser's cursor is put
  // inside it again once it's there. Without this the next letters typed land on the line below.
  if (key === "callout" || key === "fold") {
    window.requestAnimationFrame(() => {
      if (!editor.isDestroyed) editor.view.focus()
    })
  }
}

/**
 * The "/" blocks for one note (Travel features 3, part 1): the shell's list
 * over the basic blocks and Travel's own, and the picker Place and Map open.
 * The shell's own `useNoteBlocks` puts each app block in once and asks
 * nothing first, which is right for Budget and Notes and not for Place and
 * Map. The editor's pieces are made once, since it asks for the same ones
 * every render.
 *
 * With `cards` off, for a note that belongs to no trip (a saved place's,
 * Travel features 4, part 11), Travel's blocks aren't offered and aren't known
 * to the editor at all, so one pasted in from a trip's note is dropped rather
 * than drawn without its trip. Notes and Places are the trip's own page's alone
 * (`tripNotes`).
 */
export function useNoteBlocks({
  cards = true,
  tripNotes = false,
  onLockedTick,
}: {
  cards?: boolean
  tripNotes?: boolean
  /** Lets a line be ticked while the words are locked, for a repeat's notes on one day. */
  onLockedTick?: (mark: string, checked: boolean) => void
} = {}) {
  const [own] = React.useState(() => (tripNotes ? TRIP_PAGE_BLOCKS : cards ? TRIP_BLOCKS : []))
  const [list] = React.useState(() => pageBlocks(own))
  const [ticks] = React.useState(() => new TickRelay())
  React.useEffect(() => ticks.listen(onLockedTick))
  const [picking, setPicking] = React.useState<PickingCards | null>(null)

  const { slash, ...blocks } = useSlashList(list, (editor, match, key) => {
    if (key !== "place" && key !== "map") return place(editor, match, key)
    // The "/" stays as typed if it is closed without picking.
    dismissSlash(editor)
    setPicking({ mode: key as PickingCards["mode"], match, editor })
  })

  const [extensions] = React.useState<Extensions>(() => {
    const onReadOnlyChecked = (node: { attrs: { mark?: unknown } }, checked: boolean) => ticks.onTick(String(node.attrs.mark), checked)
    return [
      slash,
      ...BASIC_NODES.map((node) => (node.name === "taskItem" ? node.configure({ onReadOnlyChecked }) : node)),
      ...own.map((block) => block.extension),
    ]
  })

  /** The cards picked, or with `saved` a saved place, which only Place offers. */
  function placePicked(ids: string[], saved = false) {
    const was = picking
    setPicking(null)
    if (!was || was.editor.isDestroyed || !ids.length) return
    was.editor
      .chain()
      .focus()
      .insertContentAt(
        { from: was.match.from, to: was.match.to },
        was.mode === "place"
          ? { type: "notePlace", attrs: saved ? { savedPlaceId: ids[0] } : { activityId: ids[0] } }
          : { type: "noteMap", attrs: { activityIds: ids } }
      )
      .run()
  }

  return { ...blocks, extensions, picking, cancelPicking: () => setPicking(null), placePicked }
}
