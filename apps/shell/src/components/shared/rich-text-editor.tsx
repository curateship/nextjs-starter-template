import * as React from "react"
import Image from "@tiptap/extension-image"
import Placeholder from "@tiptap/extension-placeholder"
import { mergeAttributes } from "@tiptap/core"
import {
  EditorContent,
  useEditor,
  useEditorState,
  type Editor,
  type Extensions,
} from "@tiptap/react"
import { TextSelection } from "@tiptap/pm/state"
import { BubbleMenu } from "@tiptap/react/menus"
import StarterKit from "@tiptap/starter-kit"
import {
  BoldIcon,
  Heading2Icon,
  Heading3Icon,
  Heading4Icon,
  ImageIcon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  StrikethroughIcon,
  TextQuoteIcon,
} from "lucide-react"

import { MediaPicker } from "@/components/media/media-picker"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { focusRing } from "@/lib/layout/focus-ring"
import { showErrorToast } from "@/lib/toast/error-toast"
import {
  cleanWrittenPageBody,
  writtenPageBodyIsEmpty,
  type WrittenPageNode,
} from "@/lib/pages/written-page-body"

function ToolbarButton({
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
    <Button
      type="button"
      variant={active ? "secondary" : "ghost"}
      size="icon-sm"
      aria-label={label}
      title={label}
      // Keeps the text selection alive while the button is pressed, so the
      // formatting lands on what was selected rather than on nothing.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}

function UrlPopover({
  label,
  icon,
  words = false,
  active,
  initialUrl,
  buttonLabel,
  onSubmit,
  onRemove,
}: {
  label: string
  icon: React.ReactNode
  /** The trigger shows its label in words, as the picture bar's buttons do. */
  words?: boolean
  active?: boolean
  initialUrl?: string
  buttonLabel: string
  onSubmit: (url: string) => void
  onRemove?: () => void
}) {
  const [open, setOpen] = React.useState(false)
  const [url, setUrl] = React.useState("")

  // Enter and the button do the same thing. An empty box says what is
  // missing, since the button is never greyed out over it.
  const apply = () => {
    const typed = url.trim()
    if (!typed) {
      showErrorToast("Type or paste a link first.")
      return
    }
    onSubmit(typed)
    setOpen(false)
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) setUrl(initialUrl ?? "")
      }}
    >
      <PopoverTrigger asChild>
        {words ? (
          <Button
            type="button"
            variant={active ? "secondary" : "ghost"}
            size="sm"
            // Keeps the picture selected while the button is pressed.
            onMouseDown={(event) => event.preventDefault()}
          >
            {label}
          </Button>
        ) : (
          <Button
            type="button"
            variant={active ? "secondary" : "ghost"}
            size="icon-sm"
            aria-label={label}
            title={label}
          >
            {icon}
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-72 p-3" align="start">
        <div className="grid gap-2">
          <Label htmlFor={`url-${label}`}>{label}</Label>
          <Input
            id={`url-${label}`}
            value={url}
            placeholder="https://example.com"
            onChange={(event) => setUrl(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") apply()
            }}
          />
          <div className="flex justify-end gap-2">
            {onRemove ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  onRemove()
                  setOpen(false)
                }}
              >
                Remove
              </Button>
            ) : null}
            <Button type="button" size="sm" onClick={apply}>
              {buttonLabel}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

/**
 * The toolbar's Image: the media library, pictures only, the same window the
 * "/" list opens (Tyler, 30 Nov 2026: "the image block only works as url
 * input, it should allow media picker"). With a picture selected it replaces
 * that one; otherwise the picture goes in where the cursor is. It carries the
 * description the library holds for it.
 */
function ImageButton({ editor }: { editor: Editor }) {
  const [open, setOpen] = React.useState(false)
  const [replacing, setReplacing] = React.useState(false)
  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Image"
            onClick={() => {
              setReplacing(editor.isActive("image"))
              setOpen(true)
            }}
          >
            <ImageIcon className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Image</TooltipContent>
      </Tooltip>
      <MediaPicker
        open={open}
        onOpenChange={setOpen}
        // An inbox draws pictures only.
        showVideos={false}
        onSelectMedia={(src, alt) => {
          if (src && !editor.isDestroyed) {
            const image = { src, alt: alt ?? "" }
            const chain = editor.chain().focus()
            if (replacing) chain.updateAttributes("image", image).run()
            else chain.setImage(image).run()
          }
          setOpen(false)
        }}
      />
    </>
  )
}

function Toolbar({
  editor,
  allowImages,
}: {
  editor: Editor
  allowImages: boolean
}) {
  // Read through `useEditorState`, the same as `SelectionToolbar` below.
  // `editor.isActive(...)` read while drawing only refreshed when the text
  // changed, so moving the cursor into bold text left Bold dark.
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current.isActive("bold"),
      italic: current.isActive("italic"),
      strike: current.isActive("strike"),
      h2: current.isActive("heading", { level: 2 }),
      h3: current.isActive("heading", { level: 3 }),
      bullet: current.isActive("bulletList"),
      ordered: current.isActive("orderedList"),
      quote: current.isActive("blockquote"),
      link: current.isActive("link"),
      href: (current.getAttributes("link").href as string | undefined) ?? "",
    }),
  })

  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b bg-muted/50 p-1">
      <ToolbarButton
        label="Bold"
        active={state.bold}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <BoldIcon className="size-3.5" />
      </ToolbarButton>
      <ToolbarButton
        label="Italic"
        active={state.italic}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <ItalicIcon className="size-3.5" />
      </ToolbarButton>
      <ToolbarButton
        label="Strikethrough"
        active={state.strike}
        onClick={() => editor.chain().focus().toggleStrike().run()}
      >
        <StrikethroughIcon className="size-3.5" />
      </ToolbarButton>
      <ToolbarButton
        label="Heading 2"
        active={state.h2}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        <Heading2Icon className="size-3.5" />
      </ToolbarButton>
      <ToolbarButton
        label="Heading 3"
        active={state.h3}
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
      >
        <Heading3Icon className="size-3.5" />
      </ToolbarButton>
      <ToolbarButton
        label="Bullet list"
        active={state.bullet}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <ListIcon className="size-3.5" />
      </ToolbarButton>
      <ToolbarButton
        label="Numbered list"
        active={state.ordered}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrderedIcon className="size-3.5" />
      </ToolbarButton>
      <ToolbarButton
        label="Quote"
        active={state.quote}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      >
        <TextQuoteIcon className="size-3.5" />
      </ToolbarButton>
      <UrlPopover
        label="Link"
        icon={<LinkIcon className="size-3.5" />}
        active={state.link}
        initialUrl={state.href}
        buttonLabel="Set link"
        onSubmit={(url) =>
          editor
            .chain()
            .focus()
            .extendMarkRange("link")
            .setLink({ href: url })
            .run()
        }
        onRemove={() => editor.chain().focus().unsetLink().run()}
      />
      {allowImages ? <ImageButton editor={editor} /> : null}
    </div>
  )
}

/**
 * The only three tokens the send loop actually swaps out per person. Adding a
 * fourth chip here without teaching `personalizeEmail` about it would mail
 * people the raw `{{whatever}}`.
 */
const MERGE_TAGS = ["firstName", "lastName", "email"] as const

const NO_EXTENSIONS: Extensions = []

/**
 * A picture that can carry a link, so a reader who taps it in the email goes
 * to that address (Tyler, 14 Dec 2026: "the image block in the email editor
 * should be linkable"). The link is the picture's own `href`, written as
 * `<a href><img></a>`, because a text link cannot sit on a picture: the
 * editor keeps a picture as a block of its own, and links only mark words.
 * Reading the email back, a picture inside a link takes that link's address.
 * The server's cleaner keeps the `<a>` and drops an address that is not
 * http, https or mailto, as it does for a text link.
 */
export const LinkedImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      href: {
        default: null,
        parseHTML: (element) => element.closest("a")?.getAttribute("href") || null,
        // Written on the `<a>` round the picture, below, not on the `<img>`.
        renderHTML: () => ({}),
      },
    }
  },
  renderHTML({ node, HTMLAttributes }) {
    const image = ["img", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes)] as const
    const href = node.attrs.href as string | null
    return href ? ["a", { href }, image] : image
  },
  // In the editor the picture is drawn alone, with no `<a>` round it. The
  // editor makes a picture not typeable, and a link there is a live one: a
  // press went to the address instead of selecting the picture. The saved
  // email still gets its `<a>` from renderHTML above.
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement("img")
      const draw = (current: typeof node) => {
        for (const name of ["src", "alt", "title", "width", "height"]) {
          const value = current.attrs[name] as string | number | null
          if (value === null || value === undefined || value === "") dom.removeAttribute(name)
          else dom.setAttribute(name, String(value))
        }
      }
      draw(node)
      return {
        dom,
        update: (updated) => {
          if (updated.type !== node.type) return false
          draw(updated)
          return true
        },
      }
    }
  },
})

/**
 * The app's one rich-text editor, used by the newsletter and by pages an admin
 * writes.
 *
 * The two differ in three ways, which are the props below rather than a second
 * copy of this file: an email personalises itself and can hold an image, and a
 * written page does neither. What comes *out* differs too — an email needs
 * HTML because that is what an email is, and a written page keeps the editor's
 * own document so nothing on a public page is ever built from a string of
 * markup. `DocumentEditor` below is that second door onto the same editor.
 */
export function RichTextEditor({
  value,
  onChange,
  disabled,
  placeholder = "Write your email…",
  mergeTags = false,
  allowImages = false,
  inline = false,
  extensions = NO_EXTENSIONS,
  onReplaceImage,
}: {
  /**
   * Written straight into the thing it is part of, such as a Rich text block
   * in the CRM's email page (Tyler, 7 Nov 2026: "This block should let me
   * inline writes with tiptap"): no box, no fixed toolbar, no tag strip.
   * Selecting words shows the toolbar over them, as on a written page
   * (Tyler, 30 Nov 2026: "Selecting a text does not make the toolbar
   * appear"). Bold, headings and lists also come from the keyboard (Cmd+B,
   * "## ", "- "). A pressed picture shows Replace, Link and Remove. The empty line
   * the editor keeps under a last picture, to type on, takes no room until
   * the cursor is in the block: a sent email drops that line, and it read as
   * a gap under the picture (Tyler, 30 Nov 2026: "there is a gap here").
   */
  inline?: boolean
  /**
   * Behaviour the owner adds on top, such as the list "/" opens in an
   * email's Rich text block. They may not add kinds of content: what an
   * email keeps is what the server's cleaner allows. Pass the same array
   * every render.
   */
  extensions?: Extensions
  value: string
  onChange: (html: string) => void
  disabled?: boolean
  placeholder?: string
  /** Offer the per-person tokens. Email only — nothing else personalises. */
  mergeTags?: boolean
  /** Offer the image button. */
  allowImages?: boolean
  /**
   * Asked for another picture in place of the one pressed, from the bar a
   * picture shows in an inline editor. The owner picks it and changes the
   * picture, which is still selected. Without this the bar has Remove alone.
   */
  onReplaceImage?: (editor: Editor) => void
}) {
  /**
   * True until this editor reports a real edit.
   *
   * Starting on empty content, the editor tidies "" into "<p></p>" and reports
   * that as an edit before anyone has typed a character. That is not an edit:
   * on an email it marks a draft as changed the moment it is looked at, and in
   * the blocks panel it would quietly save a default nobody chose. Cleared on
   * the first genuine change, so emptying the box afterwards still counts.
   */
  const untouched = React.useRef(!value.trim())

  const editor = useEditor({
    // Off during server rendering: the editor writes into the DOM as it starts,
    // which the server has none of, and rendering it both places would make the
    // two disagree at hydration.
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4] },
        link: { openOnClick: false },
      }),
      LinkedImage,
      Placeholder.configure({ placeholder }),
      ...extensions,
    ],
    content: value,
    editable: !disabled,
    onUpdate: ({ editor: current }) => {
      if (untouched.current && current.isEmpty) return
      untouched.current = false
      onChange(current.getHTML())
    },
  })

  React.useEffect(() => {
    editor?.setEditable(!disabled)
  }, [editor, disabled])

  // Take on changes that came from somewhere else — a template applied, or the
  // server handing back cleaned-up markup after a save. Never while the cursor
  // is in here, which would yank the text out from under whoever is typing.
  React.useEffect(() => {
    if (!editor) return
    if (editor.getHTML() !== value && !editor.isFocused) {
      editor.commands.setContent(value)
    }
  }, [editor, value])

  return (
    <div
      className={cn(
        inline ? "broadcast-rte-inline" : "overflow-hidden rounded-md border bg-background",
        disabled && !inline && "opacity-60"
      )}
    >
      <style>{`
        .broadcast-rte .tiptap { min-height: 160px; padding: 10px 12px; font-size: 0.875rem; line-height: 1.6; outline: none; }
        .broadcast-rte .tiptap p { margin: 0 0 0.6em 0; }
        .broadcast-rte .tiptap h1 { font-size: 1.5em; font-weight: 700; margin: 0.4em 0; }
        .broadcast-rte .tiptap h2 { font-size: 1.3em; font-weight: 700; margin: 0.4em 0; }
        .broadcast-rte .tiptap h3 { font-size: 1.15em; font-weight: 700; margin: 0.4em 0; }
        .broadcast-rte .tiptap h4 { font-size: 1em; font-weight: 700; margin: 0.4em 0; }
        .broadcast-rte .tiptap ul { list-style: disc; padding-left: 1.25em; margin: 0 0 0.6em 0; }
        .broadcast-rte .tiptap ol { list-style: decimal; padding-left: 1.25em; margin: 0 0 0.6em 0; }
        .broadcast-rte .tiptap blockquote { border-left: 3px solid var(--border); padding-left: 0.75em; color: var(--muted-foreground); margin: 0 0 0.6em 0; }
        .broadcast-rte .tiptap a { color: var(--primary); text-decoration: underline; }
        .broadcast-rte .tiptap img { max-width: 100%; height: auto; border-radius: 6px; }
        .broadcast-rte-inline .broadcast-rte .tiptap { min-height: 1.6em; padding: 0; font-size: 15px; }
        .broadcast-rte .tiptap img.ProseMirror-selectednode, .broadcast-rte .tiptap a.ProseMirror-selectednode > img { outline: 2px solid var(--ring); outline-offset: 2px; }
        .broadcast-rte-inline .broadcast-rte .tiptap img { cursor: pointer; }
        .broadcast-rte-inline .broadcast-rte .tiptap:not(.ProseMirror-focused) > img + p:last-child:has(> br.ProseMirror-trailingBreak:only-child) { display: none; }
        .broadcast-rte .tiptap p.is-editor-empty:first-child::before { content: attr(data-placeholder); color: var(--muted-foreground); float: left; height: 0; pointer-events: none; }
      `}</style>
      {editor && !disabled && !inline ? (
        <Toolbar editor={editor} allowImages={allowImages} />
      ) : null}
      {/* On the page's body: the panel an inline editor sits in clips what it holds. */}
      {editor && !disabled && inline ? <SelectionToolbar editor={editor} onBody /> : null}
      {editor && !disabled && inline ? <ImageBar editor={editor} onReplace={onReplaceImage} /> : null}
      <div className="broadcast-rte">
        <EditorContent editor={editor} />
      </div>
      {editor && !disabled && mergeTags && !inline ? (
        <div className="border-t bg-muted/30 p-2">
          <p className="mb-1.5 px-0.5 text-xs text-muted-foreground">
            Drop one of these in and each person gets their own.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {MERGE_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                title={`Insert ${tag}`}
                // Keeps the cursor where it was, so the token lands in the
                // sentence rather than wherever the caret drifted to.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() =>
                  editor.chain().focus().insertContent(`{{${tag}}}`).run()
                }
                className={cn(
                  "rounded-md border bg-background px-2 py-1 font-mono text-xs text-foreground transition-colors hover:bg-muted",
                  focusRing
                )}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}

/**
 * True once the cursor has left the editor for somewhere other than one of
 * its own bars or a box a bar opened, such as Link's.
 *
 * A bar drawn on the page's body needs this. The library hides a bar when the
 * editor is left unless the next thing focused sits beside the bar, and beside
 * a bar on the body is the whole page, so the bar stayed up over the words
 * after a press on anything that takes focus.
 */
function useLeftEditor(editor: Editor) {
  const [left, setLeft] = React.useState(false)
  React.useEffect(() => {
    const onFocus = () => setLeft(false)
    const onBlur = ({ event }: { event: FocusEvent }) => {
      const next = event.relatedTarget
      setLeft(!(next instanceof Element && next.closest("[data-editor-bar], [data-slot=popover-content]")))
    }
    editor.on("focus", onFocus)
    editor.on("blur", onBlur)
    return () => {
      editor.off("focus", onFocus)
      editor.off("blur", onBlur)
    }
  }, [editor])
  return left
}

/**
 * The formatting a written page offers, as a bar that appears over whatever is
 * selected rather than sitting above the box.
 *
 * Copied from the Directory app's post editor, which is the house pattern for
 * writing prose: the page being written is what fills the window, and a toolbar
 * that is only there while there is something to format keeps it that way.
 *
 * `useEditorState` rather than `editor.isActive(...)` read during render — the
 * latter reads the editor while React is drawing, so a button lights up a beat
 * late or not at all.
 */
function SelectionToolbar({ editor, onBody = false }: { editor: Editor; onBody?: boolean }) {
  const left = useLeftEditor(editor)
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
      // On the page's body when asked, so a narrow panel that clips what it
      // holds cannot cut the toolbar off (a 180px side panel holds 333px of
      // toolbar). Not by default: inside a window, the body is behind it.
      appendTo={onBody ? () => document.body : undefined}
      // Only over selected words (Tyler, 7 Nov 2026: "the toolbar kept showing
      // up when I click around the blocks. It should only show up on selecting
      // a text"). Pressing a block selects the whole block, which the default
      // rule took as something to format.
      shouldShow={({ editor: current, state, from, to }) =>
        current.isEditable &&
        state.selection instanceof TextSelection &&
        from !== to &&
        state.doc.textBetween(from, to, " ").trim().length > 0
      }
      // 8px clear of the screen's edge, where a narrow right panel would
      // otherwise push the toolbar flush against it.
      options={{ placement: "top", offset: 10, shift: { padding: 8 }, flip: true }}
      data-editor-bar=""
      className={cn(
        "flex items-center gap-1 rounded-lg border bg-background/95 p-1 shadow-lg backdrop-blur",
        onBody ? "z-50" : "z-20",
        onBody && left && "hidden"
      )}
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

      {/*
       * Headings start at 2. The page's own title is its h1, so offering
       * another would give the page two competing top-level headings — and
       * every one of these lands inside the body, under that title.
       */}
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

      <UrlPopover
        label="Link"
        icon={<LinkIcon className="size-4" />}
        active={state?.link}
        initialUrl={(editor.getAttributes("link").href as string) ?? ""}
        buttonLabel="Set link"
        onSubmit={(url) =>
          editor
            .chain()
            .focus()
            .extendMarkRange("link")
            .setLink({ href: url })
            .run()
        }
        onRemove={() => editor.chain().focus().unsetLink().run()}
      />
    </BubbleMenu>
  )
}

/**
 * The bar a pressed picture shows in an inline editor: Replace, Link and
 * Remove (Tyler, 30 Nov 2026: "I cant click on the image to remove it or
 * replace it"; 14 Dec 2026: "the image block in the email editor should be
 * linkable"). A press on a picture selects it, and the ring round it says so.
 * Words, not icons, so no button needs a hint. Link opens the address box a
 * text link uses; it is shaded while the picture has a link, and its Remove
 * takes the link off and keeps the picture.
 */
function ImageBar({ editor, onReplace }: { editor: Editor; onReplace?: (editor: Editor) => void }) {
  const left = useLeftEditor(editor)
  const href = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      current.isActive("image") ? ((current.getAttributes("image").href as string | null) ?? "") : "",
  })
  return (
    <BubbleMenu
      editor={editor}
      // Its own key: an editor's two bars would otherwise share one, and the
      // second would take the first one's place.
      pluginKey="imageBar"
      appendTo={() => document.body}
      shouldShow={({ editor: current }) => current.isEditable && current.isActive("image")}
      options={{ placement: "top", offset: 10, shift: { padding: 8 }, flip: true }}
      data-editor-bar=""
      className={cn(
        "z-50 flex items-center gap-1 rounded-lg border bg-background/95 p-1 shadow-lg backdrop-blur",
        left && "hidden"
      )}
    >
      {onReplace ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          // Keeps the picture selected while the button is pressed.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onReplace(editor)}
        >
          Replace
        </Button>
      ) : null}
      <UrlPopover
        label="Link"
        icon={<LinkIcon className="size-4" />}
        words
        active={Boolean(href)}
        initialUrl={href ?? ""}
        buttonLabel="Set link"
        onSubmit={(url) => editor.chain().focus().updateAttributes("image", { href: url }).run()}
        onRemove={href ? () => editor.chain().focus().updateAttributes("image", { href: null }).run() : undefined}
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="text-destructive hover:text-destructive"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => editor.chain().focus().deleteSelection().run()}
      >
        Remove
      </Button>
    </BubbleMenu>
  )
}

function ToolbarDivider() {
  return <div className="mx-1 h-5 w-px bg-border" />
}

/**
 * The same editor, keeping the editor's own document instead of HTML.
 *
 * This is what an admin-written page uses. The public page draws that document
 * by turning named nodes into React elements, so no string of markup is ever
 * stored or handed to a browser — see `lib/pages/written-page-body.ts`. An
 * email cannot work that way (an email *is* HTML), which is why both doors
 * exist onto one editor rather than one door and a converter.
 */
export function DocumentEditor<Body extends { type: string } = WrittenPageNode>({
  value,
  onChange,
  disabled,
  placeholder = "Write the page…",
  extensions = NO_EXTENSIONS,
  clean = cleanWrittenPageBody as unknown as (value: unknown) => Body,
  toolbarOnBody = false,
}: {
  value: Body
  onChange: (body: Body) => void
  disabled?: boolean
  placeholder?: string
  /**
   * Puts the toolbar over selected words on the page's body, for an editor in
   * a narrow panel that clips what it holds, such as a side panel's page.
   * Never inside a window, where the body sits behind it.
   */
  toolbarOnBody?: boolean
  /**
   * Behaviour an app adds on top, such as a list that opens on a key. They
   * may not add new kinds of content unless `clean` keeps them: what is saved
   * is cleaned to what a written page may hold. Pass the same array every
   * render.
   */
  extensions?: Extensions
  /**
   * What the document may hold, in place of a written page's rules, for an
   * app whose extensions add kinds of content (Travel's "/" blocks). It must
   * drop anything it doesn't know, the way `cleanWrittenPageBody` does.
   */
  clean?: (value: unknown) => Body
}) {
  const untouched = React.useRef(writtenPageBodyIsEmpty(value as unknown as WrittenPageNode))

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      // No image extension: a written page's body is words. Pictures are the
      // page's own image slot, which keeps this from drifting into a layout
      // tool one extension at a time.
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        link: { openOnClick: false },
      }),
      Placeholder.configure({ placeholder }),
      ...extensions,
    ],
    content: value,
    editable: !disabled,
    onUpdate: ({ editor: current }) => {
      if (untouched.current && current.isEmpty) return
      untouched.current = false
      // Cleaned on the way out as well as on the way in, so what the form
      // holds is already only what a page may contain.
      onChange(clean(current.getJSON()))
    },
  })

  React.useEffect(() => {
    editor?.setEditable(!disabled)
  }, [editor, disabled])

  return (
    <div
      className={cn(
        "rounded-md border bg-background",
        disabled && "opacity-60"
      )}
    >
      {/*
       * Bigger and airier than the newsletter's box: this is somebody writing a
       * page rather than filling in a field, and the words are the whole thing
       * on screen. Same structural rules as the email editor, one size up.
       */}
      <style>{`
        .page-rte .tiptap { min-height: 260px; padding: 16px 18px; font-size: 1.0625rem; line-height: 1.7; outline: none; }
        .page-rte .tiptap p { margin: 0 0 0.8em 0; }
        .page-rte .tiptap h2 { font-size: 1.45em; font-weight: 700; margin: 0.8em 0 0.3em; }
        .page-rte .tiptap h3 { font-size: 1.2em; font-weight: 700; margin: 0.8em 0 0.3em; }
        .page-rte .tiptap h4 { font-size: 1.05em; font-weight: 700; margin: 0.8em 0 0.3em; }
        .page-rte .tiptap ul { list-style: disc; padding-left: 1.4em; margin: 0 0 0.8em 0; }
        .page-rte .tiptap ol { list-style: decimal; padding-left: 1.4em; margin: 0 0 0.8em 0; }
        .page-rte .tiptap li { margin: 0.2em 0; }
        .page-rte .tiptap blockquote { border-left: 3px solid var(--border); padding-left: 0.9em; color: var(--muted-foreground); margin: 0 0 0.8em 0; }
        .page-rte .tiptap a { color: var(--primary); text-decoration: underline; }
        .page-rte .tiptap p.is-editor-empty:first-child::before { content: attr(data-placeholder); color: var(--muted-foreground); float: left; height: 0; pointer-events: none; }
      `}</style>
      {editor && !disabled ? <SelectionToolbar editor={editor} onBody={toolbarOnBody} /> : null}
      <div className="page-rte">
        <EditorContent editor={editor} />
      </div>
    </div>
  )
}
