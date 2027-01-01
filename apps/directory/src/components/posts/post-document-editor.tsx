import * as React from "react"
import { DndContext, closestCenter, type Announcements } from "@dnd-kit/core"
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable"
import type { Editor } from "@tiptap/core"
import Placeholder from "@tiptap/extension-placeholder"
import { EditorContent, useEditor, useEditorState } from "@tiptap/react"
import { BubbleMenu } from "@tiptap/react/menus"
import StarterKit from "@tiptap/starter-kit"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BetweenHorizontalStartIcon,
  BetweenVerticalStartIcon,
  FoldHorizontalIcon,
  FoldVerticalIcon,
  GripVerticalIcon,
  Trash2Icon,
} from "lucide-react"

import {
  goToHeading,
  moveSection,
  outlineOf,
  placePostBlock,
  POST_ADD_BLOCKS,
  type PostOutlineRow,
} from "@/components/posts/post-block-list"
import {
  ListingChoicesContext,
  SelectionToolbar,
  ToolbarButton,
  ToolbarDivider,
  WRITING_STYLES,
} from "@/components/posts/post-editor"
import { PeopleChoicesContext } from "@/components/posts/post-person-node"
import { ListingPickedContext, POST_NODES } from "@/components/posts/post-editor-nodes"
import { useNavSensors, useSortableRow } from "@/components/settings/nav-editor-shared"
import { NoteBlocksMenu } from "@/components/shared/notes/note-blocks-menu"
import { useSlashList, type SlashList } from "@/components/shared/notes/use-note-blocks"
import { Button } from "@/components/ui/button"
import type { PickedPerson } from "@/lib/api/directory-people/listing-people"
import type { ListingChoice } from "@/lib/api/posts/posts"
import { plural } from "@/lib/format/plural"
import { focusRing, focusRingInset } from "@/lib/layout/focus-ring"
import { cleanPostDocument, isWrittenBlock, POST_TABLE_NODE, type PostDocument } from "@/lib/posts/post-blocks"
import { sectionMove } from "@/lib/posts/post-outline"
import { postWordCount, readMinutes } from "@/lib/posts/read-time"
import { cn } from "@/lib/utils"

/**
 * The writing box of a post and of a template (task posts/01, Parts 8 to 17).
 * An event keeps the plain one (`post-editor.tsx`).
 *
 * **One editor, two places.** `usePostEditor` makes the editor and holds the
 * words; `PostEditorWords` draws it. The open post draws it in the right panel
 * or in the big window, never in both, so there is one copy of the words, one
 * undo and one save (Part 2, "The trap").
 */
export type PostEditorHandle = {
  editor: Editor | null
  blocks: SlashList
}

/** What a table may hold, as `cleanPostDocument` keeps it. */
const MAX_COLUMNS = 12
const MAX_ROWS = 100

/**
 * What is saved of the words: only what a post may hold, without the empty
 * lines the editor keeps at the end to write on. Without that, opening a
 * published post that ends on a card would count as a change to it.
 */
function documentOf(value: unknown): PostDocument {
  const content = [...(cleanPostDocument(value).content ?? [])]
  for (let last = content.at(-1); last && isWrittenBlock(last) && last.type === "paragraph" && !last.content?.length; last = content.at(-1)) {
    content.pop()
  }
  return { type: "doc", content }
}

const NOTHING: readonly string[] = []

export function usePostEditor({
  value,
  onChange,
  disabled = false,
  placeholder = "Write, or type / to add something",
  leaveOut = NOTHING,
}: {
  /** The words as it opens. Later ones come from the editor itself. */
  value: PostDocument
  onChange: (value: PostDocument) => void
  disabled?: boolean
  placeholder?: string
  /** Blocks this one doesn't offer, by key: a template holds no cards, pictures or videos. */
  leaveOut?: readonly string[]
}): PostEditorHandle {
  const [offers] = React.useState(() => POST_ADD_BLOCKS.filter((block) => !leaveOut.includes(block.key)))
  const [opened] = React.useState(() => JSON.stringify(documentOf(value)))
  const textRef = React.useRef(opened)
  const { slash, ...blocks } = useSlashList(offers, (editor, match, key) => placePostBlock(editor, key, match))
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3, 4] }, link: { openOnClick: false } }),
      Placeholder.configure({ placeholder }),
      slash,
      ...POST_NODES,
    ],
    content: value,
    editable: !disabled,
    editorProps: { attributes: { "aria-label": "Words" } },
    onUpdate: ({ editor: current }) => {
      const next = documentOf(current.getJSON())
      const text = JSON.stringify(next)
      if (text === textRef.current) return
      textRef.current = text
      onChange(next)
    },
  })

  React.useEffect(() => {
    // Without an update of its own: switching writing off is no change to the words.
    editor?.setEditable(!disabled, false)
  }, [editor, disabled])

  return { editor, blocks }
}

const POST_STYLES = `
  .post-doc .tiptap { min-height: 180px; padding: 0 16px 24px; }
  .post-doc .tiptap [data-post-block] [contenteditable=false] :is(p, ul, li) { margin: 0; padding: 0; list-style: none; }
  .post-doc .tiptap [data-post-block] [data-node-view-content-react] > *:last-child { margin-bottom: 0; }
  .post-doc .tiptap .tableWrapper { overflow-x: auto; margin: 0 0 0.8em; }
  .post-doc .tiptap table { width: 100%; border-collapse: collapse; font-size: 0.875rem; line-height: 1.5; }
  .post-doc .tiptap :is(th, td) { min-width: 6rem; border: 1px solid var(--border); padding: 6px 10px; text-align: left; vertical-align: top; }
  .post-doc .tiptap th { background: var(--muted); font-weight: 600; }
  .post-doc .tiptap :is(th, td) > *:last-child { margin-bottom: 0; }
  .post-doc .tiptap .selectedCell { background: var(--accent); }
  .post-doc .tiptap :is([data-post-question-title], [data-post-question-answer] > p:only-child):has(> br.ProseMirror-trailingBreak:only-child)::before { color: var(--muted-foreground); float: left; height: 0; pointer-events: none; font-weight: 400; }
  .post-doc .tiptap [data-post-question-title]:has(> br.ProseMirror-trailingBreak:only-child)::before { content: "Question"; }
  .post-doc .tiptap [data-post-question-answer] > p:only-child:has(> br.ProseMirror-trailingBreak:only-child)::before { content: "Answer"; }
`

/** The words themselves, with the floating bar and the "/" list. Draw it in one place at a time. */
export function PostEditorWords({
  handle: { editor, blocks },
  listings,
  onListingPicked,
  people,
  onPersonPicked,
  className,
}: {
  handle: PostEditorHandle
  /** The listings its cards point at, so each one can be named. */
  listings: Map<string, ListingChoice>
  onListingPicked: (listing: ListingChoice) => void
  /** The people its cards point at. */
  people: Map<string, PickedPerson>
  onPersonPicked: (person: PickedPerson) => void
  className?: string
}) {
  return (
    <ListingChoicesContext.Provider value={listings}>
      <ListingPickedContext.Provider value={onListingPicked}>
        <PeopleChoicesContext.Provider value={{ people, onPicked: onPersonPicked }}>
          <style>{WRITING_STYLES + POST_STYLES}</style>
          {editor?.isEditable ? (
            <>
              <SelectionToolbar editor={editor} findPages />
              <TableToolbar editor={editor} />
              <NoteBlocksMenu blocks={blocks} labels={{ basic: "Add" }} />
            </>
          ) : null}
          <div className={cn("post-rte post-doc", className)}>
            <EditorContent editor={editor} />
          </div>
        </PeopleChoicesContext.Provider>
      </ListingPickedContext.Provider>
    </ListingChoicesContext.Provider>
  )
}

/** Rows and columns, over the table the cursor is in. */
function TableToolbar({ editor }: { editor: Editor }) {
  const size = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const { $from } = current.state.selection
      for (let depth = $from.depth; depth > 0; depth -= 1) {
        const node = $from.node(depth)
        if (node.type.name === POST_TABLE_NODE) return { rows: node.childCount, columns: node.firstChild?.childCount ?? 0 }
      }
      return null
    },
  })
  return (
    <BubbleMenu
      editor={editor}
      pluginKey="postTable"
      shouldShow={({ editor: current, from, to }) => from === to && current.isActive(POST_TABLE_NODE)}
      options={{ placement: "top", offset: 10, shift: true, flip: true }}
      className="z-20 flex items-center gap-1 rounded-lg border bg-background/95 p-1 shadow-lg backdrop-blur"
    >
      {size && size.rows < MAX_ROWS ? (
        <ToolbarButton label="Add a row under this one" onClick={() => editor.chain().focus().addRowAfter().run()}>
          <BetweenVerticalStartIcon className="size-4" />
        </ToolbarButton>
      ) : null}
      {size && size.columns < MAX_COLUMNS ? (
        <ToolbarButton label="Add a column after this one" onClick={() => editor.chain().focus().addColumnAfter().run()}>
          <BetweenHorizontalStartIcon className="size-4" />
        </ToolbarButton>
      ) : null}
      {size && size.rows > 1 ? (
        <ToolbarButton label="Remove this row" onClick={() => editor.chain().focus().deleteRow().run()}>
          <FoldVerticalIcon className="size-4" />
        </ToolbarButton>
      ) : null}
      {size && size.columns > 1 ? (
        <ToolbarButton label="Remove this column" onClick={() => editor.chain().focus().deleteColumn().run()}>
          <FoldHorizontalIcon className="size-4" />
        </ToolbarButton>
      ) : null}
      <ToolbarDivider />
      <ToolbarButton label="Remove the table" onClick={() => editor.chain().focus().deleteTable().run()}>
        <Trash2Icon className="size-4" />
      </ToolbarButton>
    </BubbleMenu>
  )
}

/** "23 words", for a heading with no room for how long it takes to read. */
export function wordsText(body: PostDocument): string {
  const words = postWordCount(body)
  return `${words.toLocaleString()} ${plural(words, "word", "words")}`
}

/** "640 words, 3 min read", by the same rule as a card's reading time. */
export function PostWordCount({ body, className }: { body: PostDocument; className?: string }) {
  return (
    <span className={cn("text-xs text-muted-foreground tabular-nums", className)}>
      {wordsText(body)}, {readMinutes(body)} min read
    </span>
  )
}

/**
 * The post's headings (Part 8). A click goes to one. Dragging one, or its
 * arrows, moves its whole section: everything down to the next heading of the
 * same or a higher level.
 */
export function PostOutline({ editor, onGo }: { editor: Editor | null; onGo?: () => void }) {
  if (!editor) return null
  return <OutlineList editor={editor} onGo={onGo} />
}

function OutlineList({ editor, onGo }: { editor: Editor; onGo?: () => void }) {
  const rows = useEditorState({ editor, selector: ({ editor: current }) => outlineOf(current) })
  const sensors = useNavSensors()
  if (!rows.length) {
    return <p className="px-1 text-sm text-muted-foreground">No headings yet. Add one, and it shows here.</p>
  }
  const ids = rows.map((_, index) => String(index))
  const nameOf = (id: string | number) => rows[Number(id)]?.text || "Heading"
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}, number ${Number(active.id) + 1}.`,
    onDragOver: ({ active, over }) => (over ? `${nameOf(active.id)} is over number ${Number(over.id) + 1}.` : undefined),
    onDragEnd: ({ active }) => `${nameOf(active.id)} dropped.`,
    onDragCancel: ({ active }) => `${nameOf(active.id)} put back where it was.`,
  }
  const moveTo = (from: number, to: number) => {
    const move = sectionMove(rows, from, to, editor.state.doc.childCount)
    if (move) moveSection(editor, move)
  }
  return (
    <DndContext
      id="post-outline"
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{ announcements }}
      onDragEnd={({ active, over }) => {
        if (over) moveTo(Number(active.id), Number(over.id))
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol className="grid gap-0.5" aria-label="Outline">
          {rows.map((row, index) => (
            <OutlineRow
              key={ids[index]}
              id={ids[index]!}
              row={row}
              canMove={editor.isEditable}
              up={neighbour(rows, index, -1)}
              down={neighbour(rows, index, 1)}
              onGo={() => {
                onGo?.()
                goToHeading(editor, row.index)
              }}
              onMove={(to) => moveTo(index, to)}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  )
}

/** The section an arrow moves past: the next one up or down at the same level, and never out of its own parent. */
function neighbour(rows: PostOutlineRow[], index: number, by: 1 | -1): number | null {
  const { level } = rows[index]!
  for (let at = index + by; at >= 0 && at < rows.length; at += by) {
    if (rows[at]!.level === level) return at
    if (rows[at]!.level < level) return null
  }
  return null
}

function OutlineRow({
  id,
  row,
  canMove,
  up,
  down,
  onGo,
  onMove,
}: {
  id: string
  row: PostOutlineRow
  canMove: boolean
  up: number | null
  down: number | null
  onGo: () => void
  onMove: (to: number) => void
}) {
  const { attributes, listeners, setNodeRef, style } = useSortableRow(id)
  const name = row.text || "Heading"
  return (
    <li
      ref={setNodeRef}
      style={{ ...style, paddingLeft: (row.level - 2) * 14 }}
      className="group/outline flex min-w-0 items-center gap-0.5 rounded-md hover:bg-muted"
    >
      {canMove ? (
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Move the section ${name}`}
          className={cn(
            "flex size-7 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground active:cursor-grabbing",
            focusRing
          )}
        >
          <GripVerticalIcon className="size-4" />
        </button>
      ) : null}
      <button
        type="button"
        className={cn("min-w-0 flex-1 cursor-pointer truncate rounded-sm py-1.5 text-left text-sm", focusRingInset)}
        onClick={onGo}
      >
        {name}
      </button>
      {canMove ? (
        <span className="flex shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={up === null}
            aria-label={`Move the section ${name} up`}
            onClick={() => up !== null && onMove(up)}
          >
            <ArrowUpIcon className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={down === null}
            aria-label={`Move the section ${name} down`}
            onClick={() => down !== null && onMove(down)}
          >
            <ArrowDownIcon className="size-4" />
          </Button>
        </span>
      ) : null}
    </li>
  )
}
