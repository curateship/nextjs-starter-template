import * as React from "react"
import { mergeAttributes, Node } from "@tiptap/core"
import Placeholder from "@tiptap/extension-placeholder"
import {
  EditorContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  useEditor,
  useEditorState,
  type Editor,
  type ReactNodeViewProps,
} from "@tiptap/react"
import { BubbleMenu } from "@tiptap/react/menus"
import { NodeSelection } from "@tiptap/pm/state"
import StarterKit from "@tiptap/starter-kit"
import {
  BoldIcon,
  Heading2Icon,
  Heading3Icon,
  Heading4Icon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  StoreIcon,
  TextQuoteIcon,
  Trash2Icon,
} from "lucide-react"

import { PageFinder } from "@/components/posts/page-finder"
import { ListingPicker } from "@/components/directory/listing-picker"
import { FieldProblem } from "@/components/directory/public/field-problem"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { ListingChoice } from "@/lib/api/posts/posts"
import { LINK_ADDRESS_PROBLEM, linkAddress } from "@/lib/posts/link-address"
import {
  cleanPostBody,
  LISTING_CARD_NODE,
  postBodyText,
  type PostBody,
} from "@/lib/posts/post-body"
import { cn } from "@/lib/utils"

/**
 * The writing box for an event's Body: the shell's page editor plus a listing
 * card. A post had this box too until 29 Dec 2026, when it got its own with
 * more blocks (`post-document-editor.tsx`), which borrows the floating bar and
 * the Link box from here. Tyler, that day, on the new blocks: "Posts only".
 *
 * **Why this is a copy and not the shell's `DocumentEditor`.** The shell's
 * editor and its list of allowed blocks are closed, and an app never edits a
 * shell file. So CMS keeps its own editor with the same formatting and the same
 * floating bar, and adds one block. Tyler chose this on 17 Sep 2026 over a
 * stack of separate boxes. The cost is that a later change to the shell's
 * floating bar does not reach posts on its own.
 *
 * The card is placed with the "Listing card" button above the text, at the
 * cursor. It cannot live in the floating bar, which only appears over selected
 * text, and a card is not something you apply to a selection.
 */

/** The listings the cards point at, so each one can be named. */
export const ListingChoicesContext = React.createContext<Map<string, ListingChoice>>(
  new Map()
)

/** How words look while they are written, in an event's box and a post's. */
export const WRITING_STYLES = `
  .post-rte .tiptap { min-height: 260px; padding: 16px 18px; font-size: 1.0625rem; line-height: 1.7; outline: none; }
  .post-rte .tiptap p { margin: 0 0 0.8em 0; }
  .post-rte .tiptap h2 { font-size: 1.45em; font-weight: 700; margin: 0.8em 0 0.3em; }
  .post-rte .tiptap h3 { font-size: 1.2em; font-weight: 700; margin: 0.8em 0 0.3em; }
  .post-rte .tiptap h4 { font-size: 1.05em; font-weight: 700; margin: 0.8em 0 0.3em; }
  .post-rte .tiptap ul { list-style: disc; padding-left: 1.4em; margin: 0 0 0.8em 0; }
  .post-rte .tiptap ol { list-style: decimal; padding-left: 1.4em; margin: 0 0 0.8em 0; }
  .post-rte .tiptap li { margin: 0.2em 0; }
  .post-rte .tiptap blockquote { border-left: 3px solid var(--border); padding-left: 0.9em; color: var(--muted-foreground); margin: 0 0 0.8em 0; }
  .post-rte .tiptap a { color: var(--primary); text-decoration: underline; }
  .post-rte-flush .tiptap { padding: 0 16px 16px; }
  .post-rte .tiptap p.is-editor-empty:first-child::before { content: attr(data-placeholder); color: var(--muted-foreground); float: left; height: 0; pointer-events: none; }
`

export function PostEditor({
  value,
  onChange,
  listings,
  onListingPicked,
  disabled,
  flush = false,
  placeholder = "Write…",
}: {
  value: PostBody
  onChange: (body: PostBody) => void
  /** Every listing the editor knows about by id. */
  listings: Map<string, ListingChoice>
  /** A listing was picked for a new card, so the form can remember its name. */
  onListingPicked: (listing: ListingChoice) => void
  disabled?: boolean
  /**
   * No box of its own: the text and the Listing card row run to the edges of
   * the panel card around it, as the event's Body card has them (Tyler, 20
   * Nov 2026: "remove the container so the editor is edge to edge"), and the
   * Listing card row sits under the text.
   */
  flush?: boolean
  /** The grey words in an empty editor. An event's Body says "Write about the event…". */
  placeholder?: string
}) {
  /** Same reason as the shell's editor: tidying "" is not an edit. */
  const untouched = React.useRef(postBodyText(value).trim() === "")

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        link: { openOnClick: false },
      }),
      Placeholder.configure({ placeholder }),
      ListingCardExtension,
    ],
    content: value,
    editable: !disabled,
    onUpdate: ({ editor: current }) => {
      if (untouched.current && current.isEmpty) return
      untouched.current = false
      onChange(cleanPostBody(current.getJSON()))
    },
  })

  React.useEffect(() => {
    editor?.setEditable(!disabled)
  }, [editor, disabled])

  const cardRow = editor ? (
    <div
      className={cn(
        "flex items-center gap-2",
        flush ? "border-t px-4 py-3" : "border-b p-2"
      )}
    >
      <ListingPicker
        label="Listing card"
        inputId="post-listing-card-search"
        size="sm"
        onPick={(listing) => {
          onListingPicked(listing)
          const card = { type: LISTING_CARD_NODE, attrs: { listingId: listing.id } }
          // A list or a quote can't hold a card, and a save would drop it, so
          // from inside one it goes under the whole of it.
          const { $from } = editor.state.selection
          const under = $from.depth > 1 ? $from.after(1) : null
          const chain = editor.chain().focus()
          if (under === null) chain.insertContent(card).run()
          else chain.insertContentAt(under, card).setNodeSelection(under).run()
          // A placed card is left selected, so the next letter typed
          // would replace it. Move the cursor to the line after the
          // card, making one when there is none.
          const after = editor.state.selection.to
          if (editor.state.doc.resolve(after).nodeAfter?.isTextblock) {
            editor.commands.setTextSelection(after + 1)
          } else {
            editor.commands.createParagraphNear()
          }
        }}
      />
    </div>
  ) : null

  return (
    <ListingChoicesContext.Provider value={listings}>
      <div
        className={cn(
          // Out past the panel card's 16px tile, to its sides and bottom.
          flush ? "post-rte-flush -mx-4 -mb-4" : "rounded-md border bg-background",
          disabled && "opacity-60"
        )}
      >
        {/* The shell's page editor sizes, so a post reads like a page. */}
        <style>{WRITING_STYLES}</style>
        {editor && !disabled ? (
          <>
            {flush ? null : cardRow}
            <SelectionToolbar editor={editor} />
          </>
        ) : null}
        <div className="post-rte">
          <EditorContent editor={editor} />
        </div>
        {/* Under the text in the event's Body card (Tyler, 20 Nov 2026: "add
            the listing card button below the editor"). */}
        {editor && !disabled && flush ? cardRow : null}
      </div>
    </ListingChoicesContext.Provider>
  )
}

/**
 * The listing card block. It stores the listing's id and nothing else; the
 * name and photo shown here come from the form, and the public page reads the
 * listing fresh when it draws the card.
 */
const ListingCardExtension = Node.create({
  name: LISTING_CARD_NODE,
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      listingId: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-listing-id"),
        renderHTML: (attributes) => ({
          "data-listing-id": attributes.listingId as string | null,
        }),
      },
    }
  },
  parseHTML() {
    return [{ tag: "div[data-listing-card]" }]
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes({ "data-listing-card": "" }, HTMLAttributes)]
  },
  addNodeView() {
    return ReactNodeViewRenderer(ListingCardView)
  },
})

function ListingCardView({
  node,
  deleteNode,
  editor,
  selected,
}: ReactNodeViewProps) {
  const listings = React.useContext(ListingChoicesContext)
  const listingId = node.attrs.listingId as string | null
  const listing = listingId ? listings.get(listingId) : undefined

  return (
    <NodeViewWrapper
      className={cn(
        "my-3 flex items-center gap-3 rounded-md border bg-muted/40 p-2",
        selected && "ring-2 ring-ring"
      )}
      data-drag-handle
    >
      {listing?.featuredImage ? (
        <img
          src={listing.featuredImage}
          alt=""
          className="size-12 shrink-0 rounded object-cover"
        />
      ) : (
        <div className="flex size-12 shrink-0 items-center justify-center rounded bg-muted">
          <StoreIcon className="size-5 text-muted-foreground" />
        </div>
      )}
      <div className="grid min-w-0 flex-1 gap-0.5">
        <p className="truncate text-sm font-medium">
          {listing ? listing.title : "Listing not found"}
        </p>
        <p className="text-xs text-muted-foreground">
          {!listing
            ? "It was deleted. The post skips this card."
            : listing.status === "draft"
              ? "Listing card · a draft, so the post skips it until it is published"
              : listing.status === "closed"
                ? "Listing card · closed for good, so the post skips it"
                : "Listing card"}
        </p>
      </div>
      {editor.isEditable ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Remove the ${listing?.title ?? "listing"} card`}
          onClick={deleteNode}
        >
          <Trash2Icon className="size-4" />
        </Button>
      ) : null}
    </NodeViewWrapper>
  )
}

/** One button of a floating bar. */
export function ToolbarButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string
  active?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant={active ? "secondary" : "ghost"}
          size="icon-sm"
          aria-label={label}
          // Keeps the selection alive while the button is pressed.
          onMouseDown={(event) => event.preventDefault()}
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/**
 * The Link box. It adds the https:// or mailto: that is missing, and says so
 * under the box when what was typed is no address, because a post drops a
 * link it cannot keep without a word (polish/21, Part 12).
 */
function LinkPopover({ editor, active, findPages }: { editor: Editor; active?: boolean; findPages: boolean }) {
  const [open, setOpen] = React.useState(false)
  const [url, setUrl] = React.useState("")
  const [refused, setRefused] = React.useState(false)
  const problem = refused && linkAddress(url) === null ? LINK_ADDRESS_PROBLEM : null

  const apply = (address = url) => {
    const href = linkAddress(address)
    if (href === null) {
      setRefused(true)
      return
    }
    editor
      .chain()
      .focus()
      .extendMarkRange("link")
      .setLink({ href })
      .run()
    setOpen(false)
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) return
        setUrl((editor.getAttributes("link").href as string) ?? "")
        setRefused(false)
      }}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant={active ? "secondary" : "ghost"}
              size="icon-sm"
              aria-label="Link"
            >
              <LinkIcon className="size-4" />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Link</TooltipContent>
      </Tooltip>
      <PopoverContent className="w-72 p-3" align="start">
        <div className="grid gap-4">
          <div className="relative grid gap-2">
            <Label htmlFor="post-link-url">Link</Label>
            {findPages ? (
              <PageFinder
                id="post-link-url"
                value={url}
                problem={problem ? "post-link-url-problem" : undefined}
                onChange={setUrl}
                onPick={apply}
                onEnter={() => apply()}
              />
            ) : (
              <Input
                id="post-link-url"
                value={url}
                placeholder="https://example.com"
                aria-invalid={Boolean(problem)}
                aria-describedby={problem ? "post-link-url-problem" : undefined}
                onChange={(event) => setUrl(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") apply()
                }}
              />
            )}
            <FieldProblem id="post-link-url" problem={problem} />
          </div>
          <div className="flex justify-end gap-2">
            {active ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  editor.chain().focus().extendMarkRange("link").unsetLink().run()
                  setOpen(false)
                }}
              >
                Remove
              </Button>
            ) : null}
            <Button type="button" size="sm" onClick={() => apply()}>
              Set link
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

/**
 * The shell's floating formatting bar, over whatever text is selected.
 * `findPages` is for a post, whose Link box also takes a page's name.
 */
export function SelectionToolbar({ editor, findPages = false }: { editor: Editor; findPages?: boolean }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current.isActive("bold"),
      italic: current.isActive("italic"),
      h2: current.isActive("heading", { level: 2 }),
      h3: current.isActive("heading", { level: 3 }),
      h4: current.isActive("heading", { level: 4 }),
      bullet: current.isActive("bulletList"),
      ordered: current.isActive("orderedList"),
      quote: current.isActive("blockquote"),
      link: current.isActive("link"),
    }),
  })

  return (
    <BubbleMenu
      editor={editor}
      // A selected card is a whole block, not text, so there is nothing to
      // format.
      shouldShow={({ editor: current, from, to }) =>
        from !== to &&
        !current.isActive(LISTING_CARD_NODE) &&
        !(findPages && current.state.selection instanceof NodeSelection)
      }
      options={{ placement: "top", offset: 10, shift: true, flip: true }}
      className="z-20 flex items-center gap-1 rounded-lg border bg-background/95 p-1 shadow-lg backdrop-blur"
    >
      <ToolbarButton
        label="Bold"
        active={state?.bold}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <BoldIcon className="size-4" />
      </ToolbarButton>
      <ToolbarButton
        label="Italic"
        active={state?.italic}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <ItalicIcon className="size-4" />
      </ToolbarButton>
      <ToolbarDivider />
      {/* Headings start at 2, because the post's title is its h1. */}
      <ToolbarButton
        label="Heading 2"
        active={state?.h2}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        <Heading2Icon className="size-4" />
      </ToolbarButton>
      <ToolbarButton
        label="Heading 3"
        active={state?.h3}
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
      >
        <Heading3Icon className="size-4" />
      </ToolbarButton>
      <ToolbarButton
        label="Heading 4"
        active={state?.h4}
        onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()}
      >
        <Heading4Icon className="size-4" />
      </ToolbarButton>
      <ToolbarDivider />
      <ToolbarButton
        label="Bullet list"
        active={state?.bullet}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <ListIcon className="size-4" />
      </ToolbarButton>
      <ToolbarButton
        label="Numbered list"
        active={state?.ordered}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrderedIcon className="size-4" />
      </ToolbarButton>
      <ToolbarButton
        label="Quote"
        active={state?.quote}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      >
        <TextQuoteIcon className="size-4" />
      </ToolbarButton>
      <ToolbarDivider />
      <LinkPopover editor={editor} active={state?.link} findPages={findPages} />
    </BubbleMenu>
  )
}

export function ToolbarDivider() {
  return <div className="mx-1 h-5 w-px bg-border" />
}
