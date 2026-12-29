import * as React from "react"
import { mergeAttributes, Node, type Editor } from "@tiptap/core"
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table"
import { TextSelection } from "@tiptap/pm/state"
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  useEditorState,
  type ReactNodeViewProps,
} from "@tiptap/react"
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  MailIcon,
  PlayIcon,
  SettingsIcon,
  StoreIcon,
  Trash2Icon,
} from "lucide-react"

import { ListingPicker } from "@/components/directory/listing-picker"
import { PageFinder } from "@/components/posts/page-finder"
import { ListingChoicesContext } from "@/components/posts/post-editor"
import { CharacterCount } from "@/components/shared/character-count"
import { ImageUpload } from "@/components/shared/image-upload"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { ListingChoice } from "@/lib/api/posts/posts"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { readVideoLink, VIDEO_SITE_LABEL, videoLinkProblem } from "@/lib/notes/video-links"
import { LINK_ADDRESS_PROBLEM, linkAddress } from "@/lib/posts/link-address"
import {
  GALLERY_MAX,
  GALLERY_MIN,
  POST_ALT_MAX,
  POST_BOX_NODE,
  POST_BUTTON_LABEL_MAX,
  POST_BUTTON_NODE,
  POST_CAPTION_MAX,
  POST_CREDIT_MAX,
  POST_CREDIT_URL_MAX,
  POST_GALLERY_NODE,
  POST_IMAGE_NODE,
  POST_QUESTION_ANSWER_NODE,
  POST_QUESTION_NODE,
  POST_QUESTION_TITLE_NODE,
  POST_SIGN_UP_NODE,
  POST_VIDEO_NODE,
  type PostPicture,
} from "@/lib/posts/post-blocks"
import { LISTING_CARD_NODE } from "@/lib/posts/post-body"
import { cn } from "@/lib/utils"

/**
 * The blocks a post's editor holds that an event's doesn't (task posts/01,
 * Parts 12 to 17), and its listing card with a size and a number. What each
 * one may save is in `lib/posts/post-blocks.ts`: a block that isn't filled in
 * yet stays in the editor and is left out of the save.
 */

/** Words allowed inside a box, an answer and a table's cells. Never another block. */
const INSIDE = "(paragraph | bulletList | orderedList | blockquote)+"

/** A listing was picked for a card, so the form can remember its name. */
export const ListingPickedContext = React.createContext<(listing: ListingChoice) => void>(() => undefined)

/**
 * One of a block's values. It is written into the copied HTML too, so a block
 * that is cut and pasted, or dragged to another tab, keeps what it holds. What
 * comes back is cleaned with everything else when the post saves.
 */
function kept(name: string, fallback: unknown) {
  const attribute = `data-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`
  return {
    default: fallback,
    parseHTML: (element: HTMLElement) => {
      try {
        const value: unknown = JSON.parse(element.getAttribute(attribute) ?? "null")
        // Only the kind of value this one holds, so a page's own markup can't break the block that draws it.
        const same = fallback === null || (typeof value === typeof fallback && Array.isArray(value) === Array.isArray(fallback))
        return value === null || !same ? fallback : value
      } catch {
        return fallback
      }
    },
    renderHTML: (attributes: Record<string, unknown>) => ({ [attribute]: JSON.stringify(attributes[name] ?? null) }),
  }
}

/** Every value of a block, from what each one starts as. */
function values(starts: Record<string, unknown>) {
  return () => Object.fromEntries(Object.entries(starts).map(([name, start]) => [name, kept(name, start)]))
}

function Block({
  selected,
  className,
  children,
}: {
  selected: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <NodeViewWrapper
      data-post-block=""
      data-drag-handle=""
      className={cn("my-3 overflow-hidden rounded-lg border bg-card text-sm leading-normal", selected && "ring-2 ring-ring", className)}
    >
      {children}
    </NodeViewWrapper>
  )
}

/** The grey row at a block's foot: its own controls, and the bin last. */
function BlockFoot({ label, onRemove, children }: { label: string; onRemove: () => void; children?: React.ReactNode }) {
  return (
    <div contentEditable={false} className="flex min-h-10 flex-wrap items-center gap-2 border-t bg-muted/40 px-2 py-1">
      {children}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button type="button" variant="ghost" size="icon-sm" className="ml-auto" aria-label={label} onClick={onRemove}>
            <Trash2Icon className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    </div>
  )
}

function Kind({ children }: { children: React.ReactNode }) {
  return <span className="px-1 text-xs text-muted-foreground">{children}</span>
}

// Listing card

/** The number a card shows: its place among the numbered cards readers can see. */
function cardNumber(editor: Editor, at: number | undefined, isShown: (id: string) => boolean): number | null {
  if (at === undefined) return null
  let count = 0
  let mine: number | null = null
  editor.state.doc.forEach((node, offset) => {
    if (node.type.name !== LISTING_CARD_NODE || !node.attrs.numbered || !isShown(node.attrs.listingId as string)) return
    count += 1
    if (offset === at) mine = count
  })
  return mine
}

function ListingCardView({ node, deleteNode, editor, getPos, selected, updateAttributes }: ReactNodeViewProps) {
  const listings = React.useContext(ListingChoicesContext)
  const onPicked = React.useContext(ListingPickedContext)
  const pickerId = React.useId()
  const listingId = node.attrs.listingId as string | null
  const listing = listingId ? listings.get(listingId) : undefined
  const small = node.attrs.size === "small"
  // Counted again with every change, because a card above this one moving or going changes it.
  const number = useEditorState({
    editor,
    selector: ({ editor: current }) => cardNumber(current, getPos(), (id) => listings.get(id)?.status === "published"),
  })

  if (!listingId) {
    return (
      <Block selected={selected}>
        <div contentEditable={false} className="flex items-center gap-3 p-3">
          <StoreIcon className="size-5 shrink-0 text-muted-foreground" />
          {editor.isEditable ? (
            <ListingPicker
              label="Pick a listing"
              inputId={`${pickerId}-listing`}
              size="sm"
              defaultOpen
              onPick={(picked) => {
                onPicked(picked)
                updateAttributes({ listingId: picked.id })
              }}
            />
          ) : null}
        </div>
        <BlockFoot label="Remove this card" onRemove={deleteNode}>
          <Kind>Listing card</Kind>
        </BlockFoot>
      </Block>
    )
  }

  const hidden = !listing
    ? "It was deleted, so readers don't see this card"
    : listing.status === "draft"
      ? "A draft, so readers don't see this card yet"
      : listing.status === "closed"
        ? "Closed for good, so readers don't see this card"
        : null
  const photo = listing?.featuredImage
  return (
    <Block selected={selected}>
      <div contentEditable={false} className={cn(small ? "flex items-center gap-3 p-2" : "grid")}>
        {photo ? (
          <img
            src={photo}
            srcSet={mediaImageSrcSet(photo)}
            sizes={small ? "48px" : "660px"}
            alt=""
            draggable={false}
            className={cn("object-cover", small ? "size-12 shrink-0 rounded-md" : "aspect-[3/1] w-full")}
          />
        ) : small ? (
          <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-muted">
            <StoreIcon className="size-5 text-muted-foreground" />
          </span>
        ) : null}
        <div className={cn("grid min-w-0 gap-0.5", !small && "p-3")}>
          <p className="flex min-w-0 items-center gap-2 font-medium">
            {number === null ? null : (
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground text-xs text-background tabular-nums">
                {number}
              </span>
            )}
            <span className="min-w-0 truncate">{listing?.title ?? "Listing not found"}</span>
          </p>
          <p className={cn("text-xs", hidden ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground")}>
            {hidden ?? listing?.address ?? "Listing card"}
          </p>
        </div>
      </div>
      {editor.isEditable ? (
        <BlockFoot label={`Remove the ${listing?.title ?? "listing"} card`} onRemove={deleteNode}>
          <Tabs value={small ? "small" : "large"} onValueChange={(size) => updateAttributes({ size: size === "small" ? "small" : null })}>
            <TabsList aria-label="Card size" className="h-8">
              <TabsTrigger value="large">Large</TabsTrigger>
              <TabsTrigger value="small">Small</TabsTrigger>
            </TabsList>
          </Tabs>
          <label className="flex items-center gap-2 px-1 text-sm">
            <Switch
              checked={Boolean(node.attrs.numbered)}
              onCheckedChange={(numbered) => updateAttributes({ numbered: numbered || null })}
            />
            Number
          </label>
        </BlockFoot>
      ) : null}
    </Block>
  )
}

const ListingCard = Node.create({
  name: LISTING_CARD_NODE,
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes: values({ listingId: null, size: null, numbered: null }),
  parseHTML: () => [{ tag: "div[data-listing-card]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes({ "data-listing-card": "" }, HTMLAttributes)],
  addNodeView: () => ReactNodeViewRenderer(ListingCardView),
})

// Pictures

const NEW_PICTURE = { alt: "", caption: "", credit: "", creditUrl: "" }

/** What is said about one picture: under it, to a screen reader, and who took it. */
function PictureFields({ picture, onChange }: { picture: PostPicture; onChange: (change: Partial<PostPicture>) => void }) {
  const id = React.useId()
  const badLink = Boolean(picture.creditUrl.trim()) && !/^https?:\/\//i.test(picture.creditUrl.trim())
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor={`${id}-caption`}>Caption</FieldLabel>
          <CharacterCount value={picture.caption} max={POST_CAPTION_MAX} />
        </div>
        <Input
          id={`${id}-caption`}
          value={picture.caption}
          maxLength={POST_CAPTION_MAX}
          onChange={(event) => onChange({ caption: event.target.value })}
        />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-alt`} hint="What the picture shows, in a few words. A screen reader says it in the picture's place.">
          Description
        </FieldLabel>
        <Input
          id={`${id}-alt`}
          value={picture.alt}
          maxLength={POST_ALT_MAX}
          onChange={(event) => onChange({ alt: event.target.value })}
        />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-credit`} hint='Shown small under the picture, as "Photo: Jane Lee".'>
          Photo by
        </FieldLabel>
        <Input
          id={`${id}-credit`}
          value={picture.credit}
          maxLength={POST_CREDIT_MAX}
          onChange={(event) => onChange({ credit: event.target.value })}
        />
      </div>
      {picture.credit.trim() ? (
        <div className="grid gap-2">
          <FieldLabel htmlFor={`${id}-link`}>Their link</FieldLabel>
          <Input
            id={`${id}-link`}
            value={picture.creditUrl}
            maxLength={POST_CREDIT_URL_MAX}
            placeholder="https://"
            aria-invalid={badLink || undefined}
            aria-describedby={badLink ? `${id}-link-problem` : undefined}
            onChange={(event) => onChange({ creditUrl: event.target.value })}
          />
          {badLink ? (
            <p id={`${id}-link-problem`} className="text-xs text-destructive">
              Start it with https:// to keep it.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function PictureMenu({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={label}>
              <SettingsIcon className="size-4" />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      <PopoverContent align="end" collisionPadding={16} className="w-72 p-3">
        {children}
      </PopoverContent>
    </Popover>
  )
}

/** The words under a picture, as readers get them. */
function captionLine(picture: Pick<PostPicture, "caption" | "credit">): string {
  return [picture.caption.trim(), picture.credit.trim() ? `Photo: ${picture.credit.trim()}` : ""].filter(Boolean).join(" · ")
}

function ImageView({ node, editor, selected, updateAttributes, deleteNode }: ReactNodeViewProps) {
  const picture = node.attrs as PostPicture
  return (
    <Block selected={selected}>
      <div contentEditable={false}>
        {picture.src ? (
          <img src={picture.src} srcSet={mediaImageSrcSet(picture.src)} sizes="660px" alt={picture.alt} draggable={false} className="max-h-96 w-full object-cover" />
        ) : (
          <div className="p-3">
            <ImageUpload
              label="Picture"
              showLabel={false}
              value=""
              emptyLabel="Pick a picture"
              onChange={(src, alt) => {
                if (src) updateAttributes({ ...NEW_PICTURE, src, alt: alt ?? "" })
              }}
            />
          </div>
        )}
      </div>
      {editor.isEditable ? (
        <BlockFoot label="Remove this picture" onRemove={deleteNode}>
          <span className="min-w-0 flex-1 truncate px-1 text-xs text-muted-foreground">
            {picture.src ? captionLine(picture) || "No caption" : "Picture"}
          </span>
          {picture.src ? (
            <PictureMenu label="Caption and credit">
              <PictureFields picture={picture} onChange={updateAttributes} />
            </PictureMenu>
          ) : null}
        </BlockFoot>
      ) : null}
    </Block>
  )
}

const PostImage = Node.create({
  name: POST_IMAGE_NODE,
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: values({ src: "", alt: "", caption: "", credit: "", creditUrl: "" }),
  parseHTML: () => [{ tag: "div[data-post-image]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes({ "data-post-image": "" }, HTMLAttributes)],
  addNodeView: () => ReactNodeViewRenderer(ImageView),
})

function GalleryView({ node, editor, selected, updateAttributes, deleteNode }: ReactNodeViewProps) {
  const images = node.attrs.images as PostPicture[]
  const change = (next: PostPicture[]) => updateAttributes({ images: next })
  const move = (from: number, by: 1 | -1) => {
    const next = [...images]
    const [picture] = next.splice(from, 1)
    if (picture) next.splice(from + by, 0, picture)
    change(next)
  }
  return (
    <Block selected={selected}>
      <div contentEditable={false} className="@container p-2">
        <ul className="m-0! grid list-none! grid-cols-2 gap-2 p-0! @md:grid-cols-3">
          {images.map((picture, index) => (
            <li key={`${picture.src}-${index}`} className="relative m-0!">
              <img
                src={picture.src}
                srcSet={mediaImageSrcSet(picture.src)}
                sizes="220px"
                alt={picture.alt}
                draggable={false}
                className="aspect-square w-full rounded-md object-cover"
              />
              {editor.isEditable ? (
                <span className="absolute right-1 bottom-1 flex rounded-md bg-background/90">
                  <PictureMenu label={`Picture ${index + 1}: caption, credit and place`}>
                    <div className="grid gap-4">
                      <PictureFields
                        picture={picture}
                        onChange={(part) => change(images.map((each, at) => (at === index ? { ...each, ...part } : each)))}
                      />
                      <div className="flex flex-wrap gap-2">
                        {index > 0 ? (
                          <Button type="button" variant="outline" size="sm" onClick={() => move(index, -1)}>
                            <ArrowLeftIcon className="size-4" />
                            Earlier
                          </Button>
                        ) : null}
                        {index < images.length - 1 ? (
                          <Button type="button" variant="outline" size="sm" onClick={() => move(index, 1)}>
                            Later
                            <ArrowRightIcon className="size-4" />
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </PictureMenu>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Take picture ${index + 1} out`}
                    onClick={() => change(images.filter((_, at) => at !== index))}
                  >
                    <Trash2Icon className="size-4" />
                  </Button>
                </span>
              ) : null}
            </li>
          ))}
          {editor.isEditable && images.length < GALLERY_MAX ? (
            <li className="m-0!">
              <ImageUpload
                label="Gallery picture"
                showLabel={false}
                value=""
                aspect="square"
                emptyLabel="Add a picture"
                onChange={(src, alt) => {
                  if (src) change([...images, { ...NEW_PICTURE, src, alt: alt ?? "" }])
                }}
              />
            </li>
          ) : null}
        </ul>
      </div>
      {editor.isEditable ? (
        <BlockFoot label="Remove this gallery" onRemove={deleteNode}>
          <Kind>
            Gallery
            {images.length < GALLERY_MIN ? `, ${GALLERY_MIN} to ${GALLERY_MAX} pictures` : `, ${images.length} pictures`}
          </Kind>
        </BlockFoot>
      ) : null}
    </Block>
  )
}

const PostGallery = Node.create({
  name: POST_GALLERY_NODE,
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: values({ images: [] }),
  parseHTML: () => [{ tag: "div[data-post-gallery]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes({ "data-post-gallery": "" }, HTMLAttributes)],
  addNodeView: () => ReactNodeViewRenderer(GalleryView),
})

// Video

function VideoView({ node, editor, selected, updateAttributes, deleteNode }: ReactNodeViewProps) {
  const id = React.useId()
  const [typed, setTyped] = React.useState("")
  const [problem, setProblem] = React.useState<string | null>(null)
  const video = readVideoLink(node.attrs.url as string)
  const add = () => {
    const found = readVideoLink(typed)
    if (found) updateAttributes({ url: found.url })
    else setProblem(videoLinkProblem(typed))
  }
  return (
    <Block selected={selected}>
      <div contentEditable={false}>
        {video ? (
          <div className="relative flex aspect-video items-center justify-center bg-muted">
            {video.stillUrl ? <img src={video.stillUrl} alt="" draggable={false} className="absolute inset-0 size-full object-cover" /> : null}
            <span className="relative flex size-12 items-center justify-center rounded-full bg-background/90">
              <PlayIcon className="size-5" />
            </span>
          </div>
        ) : (
          <div className="grid gap-2 p-3">
            <FieldLabel htmlFor={`${id}-video`}>Video link</FieldLabel>
            <div className="flex gap-2">
              <Input
                id={`${id}-video`}
                value={typed}
                autoFocus
                placeholder="YouTube, TikTok or Instagram"
                aria-invalid={problem ? true : undefined}
                aria-describedby={problem ? `${id}-problem` : undefined}
                onChange={(event) => {
                  setTyped(event.target.value)
                  setProblem(null)
                }}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return
                  event.preventDefault()
                  add()
                }}
              />
              <Button type="button" variant="outline" onClick={add}>
                Add
              </Button>
            </div>
            {problem ? (
              <p id={`${id}-problem`} role="alert" className="text-xs text-destructive">
                {problem}
              </p>
            ) : null}
          </div>
        )}
      </div>
      {editor.isEditable ? (
        <BlockFoot label="Remove this video" onRemove={deleteNode}>
          {video ? (
            <Input
              aria-label="Caption"
              className="min-w-32 flex-1"
              value={node.attrs.caption as string}
              maxLength={POST_CAPTION_MAX}
              placeholder={`Caption for this ${VIDEO_SITE_LABEL[video.site]} video`}
              onChange={(event) => updateAttributes({ caption: event.target.value })}
            />
          ) : (
            <Kind>Video</Kind>
          )}
        </BlockFoot>
      ) : null}
    </Block>
  )
}

const PostVideo = Node.create({
  name: POST_VIDEO_NODE,
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: values({ url: "", caption: "" }),
  parseHTML: () => [{ tag: "div[data-post-video]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes({ "data-post-video": "" }, HTMLAttributes)],
  addNodeView: () => ReactNodeViewRenderer(VideoView),
})

// Questions and boxes

/**
 * Enter on the empty last line of a box or an answer leaves it, the way it
 * leaves a list. A box with one empty line keeps it.
 */
function leaveOnEmptyLine(editor: Editor, container: string): boolean {
  const { $from, empty } = editor.state.selection
  if (!empty || !$from.parent.isTextblock || $from.parent.content.size > 0) return false
  const inside = $from.depth - 1
  if ($from.node(inside).type.name !== container || $from.node(inside).childCount < 2) return false
  if ($from.index(inside) !== $from.node(inside).childCount - 1) return false
  return editor
    .chain()
    .command(({ tr }) => {
      const after = $from.after(1)
      const next = editor.schema.nodes.paragraph!.create()
      tr.insert(after, next)
      tr.setSelection(TextSelection.create(tr.doc, after + 1))
      tr.delete($from.before(), $from.after())
      return true
    })
    .scrollIntoView()
    .run()
}

function WrittenBlockView({ kind, label, className, ...props }: ReactNodeViewProps & { kind: string; label: string; className?: string }) {
  return (
    <Block selected={props.selected}>
      <NodeViewContent className={cn("px-4 py-3", className)} />
      {props.editor.isEditable ? (
        <BlockFoot label={label} onRemove={props.deleteNode}>
          <Kind>{kind}</Kind>
        </BlockFoot>
      ) : null}
    </Block>
  )
}

const PostQuestion = Node.create({
  name: POST_QUESTION_NODE,
  group: "block",
  content: `${POST_QUESTION_TITLE_NODE} ${POST_QUESTION_ANSWER_NODE}`,
  isolating: true,
  parseHTML: () => [{ tag: "div[data-post-question]" }],
  renderHTML: () => ["div", { "data-post-question": "" }, 0],
  addNodeView: () =>
    ReactNodeViewRenderer((props: ReactNodeViewProps) => (
      <WrittenBlockView {...props} kind="Question and answer" label="Remove this question" />
    )),
  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { $from } = editor.state.selection
        if ($from.parent.type.name !== POST_QUESTION_TITLE_NODE) return leaveOnEmptyLine(editor, POST_QUESTION_ANSWER_NODE)
        // From the question into its answer.
        return editor.commands.setTextSelection($from.after() + 2)
      },
    }
  },
})

const PostQuestionTitle = Node.create({
  name: POST_QUESTION_TITLE_NODE,
  content: "text*",
  defining: true,
  parseHTML: () => [{ tag: "div[data-post-question-title]" }],
  renderHTML: () => ["div", { "data-post-question-title": "", class: "font-semibold" }, 0],
})

const PostQuestionAnswer = Node.create({
  name: POST_QUESTION_ANSWER_NODE,
  content: INSIDE,
  parseHTML: () => [{ tag: "div[data-post-question-answer]" }],
  renderHTML: () => ["div", { "data-post-question-answer": "" }, 0],
})

const PostBox = Node.create({
  name: POST_BOX_NODE,
  group: "block",
  content: INSIDE,
  isolating: true,
  parseHTML: () => [{ tag: "div[data-post-box]" }],
  renderHTML: () => ["div", { "data-post-box": "" }, 0],
  addNodeView: () =>
    ReactNodeViewRenderer((props: ReactNodeViewProps) => (
      <WrittenBlockView {...props} kind="Highlighted box" label="Remove this box" className="bg-muted/60" />
    )),
  addKeyboardShortcuts() {
    return { Enter: ({ editor }) => leaveOnEmptyLine(editor, POST_BOX_NODE) }
  },
})

// Button

function ButtonView({ node, editor, selected, updateAttributes, deleteNode }: ReactNodeViewProps) {
  const id = React.useId()
  const label = node.attrs.label as string
  const href = node.attrs.href as string
  /** Words in the link box that are no address yet. */
  const [typed, setTyped] = React.useState<string | null>(null)
  const [refused, setRefused] = React.useState(false)
  const set = (address: string) => {
    const link = linkAddress(address)
    if (link === null) {
      setRefused(true)
      return
    }
    setTyped(null)
    setRefused(false)
    updateAttributes({ href: link })
  }
  const missing = !label.trim() ? "Give the button its words, and it shows." : !href ? "Give the button a link, and it shows." : null
  return (
    <Block selected={selected}>
      <div contentEditable={false} className="grid gap-3 p-3">
        <span className="inline-flex h-10 max-w-full items-center justify-self-start rounded-md bg-primary px-4 font-medium text-primary-foreground">
          <span className="truncate">{label.trim() || "Button"}</span>
        </span>
        {editor.isEditable ? (
          <>
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor={`${id}-label`}>Words</FieldLabel>
                <CharacterCount value={label} max={POST_BUTTON_LABEL_MAX} />
              </div>
              <Input
                id={`${id}-label`}
                value={label}
                autoFocus={!label}
                maxLength={POST_BUTTON_LABEL_MAX}
                placeholder="Book a table"
                onChange={(event) => updateAttributes({ label: event.target.value })}
              />
            </div>
            <div
              className="grid gap-2"
              onBlur={(event) => {
                // Left for good, not for a page in the list under it.
                if (typed !== null && !event.currentTarget.contains(event.relatedTarget)) set(typed)
              }}
            >
              <FieldLabel htmlFor={`${id}-link`}>Link</FieldLabel>
              <PageFinder
                id={`${id}-link`}
                value={typed ?? href}
                problem={refused ? `${id}-problem` : undefined}
                onChange={(next) => {
                  setTyped(next)
                  setRefused(false)
                }}
                onPick={set}
                onEnter={() => set(typed ?? href)}
              />
              {refused ? (
                <p id={`${id}-problem`} role="alert" className="text-xs text-destructive">
                  {LINK_ADDRESS_PROBLEM}
                </p>
              ) : null}
            </div>
          </>
        ) : null}
      </div>
      {editor.isEditable ? (
        <BlockFoot label="Remove this button" onRemove={deleteNode}>
          <Kind>{missing ?? "Button"}</Kind>
        </BlockFoot>
      ) : null}
    </Block>
  )
}

const PostButton = Node.create({
  name: POST_BUTTON_NODE,
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: values({ label: "", href: "" }),
  parseHTML: () => [{ tag: "div[data-post-button]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes({ "data-post-button": "" }, HTMLAttributes)],
  addNodeView: () => ReactNodeViewRenderer(ButtonView),
})

// Sign-up box

function SignUpView({ editor, selected, deleteNode }: ReactNodeViewProps) {
  return (
    <Block selected={selected}>
      <div contentEditable={false} className="flex items-center gap-3 p-3">
        <MailIcon className="size-5 shrink-0 text-muted-foreground" />
        <div className="grid min-w-0">
          <p className="font-medium">Get the next post by email</p>
          <p className="text-xs text-muted-foreground">Readers type their email here. With this block, the box at the end of the post goes.</p>
        </div>
      </div>
      {editor.isEditable ? (
        <BlockFoot label="Remove the sign-up box" onRemove={deleteNode}>
          <Kind>Sign-up box</Kind>
        </BlockFoot>
      ) : null}
    </Block>
  )
}

const PostSignUp = Node.create({
  name: POST_SIGN_UP_NODE,
  group: "block",
  atom: true,
  draggable: true,
  parseHTML: () => [{ tag: "div[data-post-sign-up]" }],
  renderHTML: () => ["div", { "data-post-sign-up": "" }],
  addNodeView: () => ReactNodeViewRenderer(SignUpView),
})

// Table

/** Cells hold words only, as a box does. The table scrolls inside its own frame. */
const postTable = [
  Table.configure({ resizable: false, renderWrapper: true }),
  TableRow,
  TableHeader.extend({ content: INSIDE }),
  TableCell.extend({ content: INSIDE }),
]

export const POST_NODES = [
  ListingCard,
  PostImage,
  PostGallery,
  PostVideo,
  PostQuestion,
  PostQuestionTitle,
  PostQuestionAnswer,
  PostBox,
  PostButton,
  PostSignUp,
  ...postTable,
]
