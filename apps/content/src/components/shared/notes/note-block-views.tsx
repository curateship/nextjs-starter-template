import * as React from "react"
import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from "@tiptap/react"
import {
  ChevronRightIcon,
  CircleCheckIcon,
  ExternalLinkIcon,
  InfoIcon,
  LinkIcon,
  Loader2Icon,
  PencilIcon,
  PlayIcon,
  Trash2Icon,
  TriangleAlertIcon,
  type LucideIcon,
} from "lucide-react"

import { toggleFold, useFolded } from "@/components/shared/notes/note-folds"
import { ImageUpload } from "@/components/shared/image-upload"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { readLink } from "@/lib/api/notes/link-preview"
import {
  LINK_LABEL_MAX,
  LINKS_BLOCK_MAX,
  linkWords,
  type CalloutKind,
  type NoteImageAttrs,
  type NoteLink,
  type NoteLinkAttrs,
} from "@/lib/notes/note-blocks"
import { readVideoLink, VIDEO_SITE_LABEL, videoLinkProblem } from "@/lib/notes/video-links"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/**
 * How each basic "/" block on a page looks, copied from Trade and Travel's
 * (7 Nov 2026). A block that isn't filled in yet shows how to fill it, only while the
 * note can be written in; it's never saved, so a read-only note never shows
 * one. Each block's bin, "Delete block", shows while it's pointed at or focused.
 */

/**
 * "Delete block", the bin in a block's top corner, in the words every block
 * card's ⋮ uses. Shown while the block is pointed at or focused, and only
 * while the note can be written in. `placed` when it already sits in a row of
 * the block's buttons.
 */
export function DeleteBlock({ onDelete, placed = false }: { onDelete: () => void; placed?: boolean }) {
  return (
    <ToolTipped words="Delete block">
      <Button
        type="button"
        variant="secondary"
        size="icon-sm"
        aria-label="Delete block"
        className={placed ? undefined : "absolute top-2 right-2 opacity-0 group-hover/block:opacity-100 group-data-[selected]/block:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"}
        onClick={onDelete}
      >
        <Trash2Icon className="size-4" />
      </Button>
    </ToolTipped>
  )
}

/** The pencil beside the bin, on a block whose contents are changed in a form of its own. */
export function ChangeBlock({ label, onChange }: { label: string; onChange: () => void }) {
  return (
    <ToolTipped words={label}>
      <Button type="button" variant="secondary" size="icon-sm" aria-label={label} onClick={onChange}>
        <PencilIcon className="size-4" />
      </Button>
    </ToolTipped>
  )
}

function ToolTipped({ words, children }: { words: string; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{words}</TooltipContent>
    </Tooltip>
  )
}

/**
 * A selected block (clicked, ready for Backspace) is marked on its picture,
 * player, card or map only, following its rounded corners, not on a box drawn
 * round the whole block and its links (Tyler, 5 Nov 2026: "this ui outline
 * here is really ugly"). Its bin shows while it's selected.
 */
export const BLOCK_SELECTED = "group-data-[selected]/block:ring-2 group-data-[selected]/block:ring-primary/30"

/** The buttons in a block's top corner: shown while it's pointed at, focused or selected, and always on a phone. */
export function BlockTools({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "absolute top-2 right-2 flex gap-1 opacity-0 group-hover/block:opacity-100 group-data-[selected]/block:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100",
        className
      )}
    >
      {children}
    </div>
  )
}

export function BlockFrame({ selected, children }: { selected: boolean; children: React.ReactNode }) {
  return (
    <NodeViewWrapper
      data-selected={selected || undefined}
      data-note-block=""
      // The note's own link style (primary, underlined) is for links in the writing, not a block's small print.
      className="group/block relative [&_a]:text-inherit! [&_a:hover]:text-foreground!"
    >
      {children}
    </NodeViewWrapper>
  )
}

export function ImageBlockView({ node, editor, selected, updateAttributes, deleteNode }: NodeViewProps) {
  const attrs = node.attrs as Partial<NoteImageAttrs>
  const editable = editor.isEditable
  const [broken, setBroken] = React.useState(false)
  const [address, setAddress] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  const inputId = React.useId()

  function pick(src: string, alt = "") {
    setBroken(false)
    updateAttributes({ src, alt })
  }

  if (!attrs.src) {
    // A block with no picture yet is never saved, so a note that can't be written in never shows one.
    if (!editable) return <NodeViewWrapper />
    return (
      <BlockFrame selected={selected}>
        <div className={cn("grid gap-3 rounded-md border bg-muted/40 p-3 pr-12", BLOCK_SELECTED)}>
          <ImageUpload
            label="Photo"
            showLabel={false}
            value=""
            aspect="video"
            fit="cover"
            emptyLabel="Upload a photo"
            onChange={(url, altText) => {
              if (url) pick(url, altText ?? "")
            }}
          />
          <form
            className="grid gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              const text = address.trim()
              let ok = false
              try {
                ok = new URL(text).protocol === "https:"
              } catch {
                ok = false
              }
              if (!ok) {
                setInvalid(true)
                showErrorToast("Paste a photo's address that starts with https://")
                return
              }
              setInvalid(false)
              pick(text)
            }}
          >
            <Label htmlFor={inputId}>Web address</Label>
            <div className="flex gap-2">
              <Input
                id={inputId}
                value={address}
                placeholder="https://…"
                aria-invalid={invalid || undefined}
                onChange={(event) => setAddress(event.target.value)}
              />
              <Button type="submit" variant="outline">
                Add
              </Button>
            </div>
          </form>
        </div>
        <DeleteBlock onDelete={deleteNode} />
      </BlockFrame>
    )
  }

  return (
    <BlockFrame selected={selected}>
      <figure className="grid gap-1">
        {broken ? (
          <p className={cn("rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground", BLOCK_SELECTED)}>This photo no longer loads.</p>
        ) : (
          <img
            src={attrs.src}
            alt={attrs.alt ?? ""}
            loading="lazy"
            className={cn("max-h-96 w-full rounded-md border bg-muted object-contain", BLOCK_SELECTED)}
            onError={() => setBroken(true)}
          />
        )}
      </figure>
      {editable ? <DeleteBlock onDelete={deleteNode} /> : null}
    </BlockFrame>
  )
}

export function VideoBlockView({ node, editor, selected, updateAttributes, deleteNode }: NodeViewProps) {
  const editable = editor.isEditable
  const video = typeof node.attrs.url === "string" ? readVideoLink(node.attrs.url) : null
  const [playing, setPlaying] = React.useState(false)
  const [link, setLink] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  const inputId = React.useId()

  if (!video) {
    if (!editable) return <NodeViewWrapper />
    return (
      <BlockFrame selected={selected}>
        <form
          className={cn("grid gap-2 rounded-md border bg-muted/40 p-3 pr-12", BLOCK_SELECTED)}
          onSubmit={(event) => {
            event.preventDefault()
            const found = readVideoLink(link)
            if (!found) {
              setInvalid(true)
              showErrorToast(videoLinkProblem(link))
              return
            }
            updateAttributes({ url: found.url })
          }}
        >
          <Label htmlFor={inputId}>Video link</Label>
          <div className="flex gap-2">
            <Input
              id={inputId}
              value={link}
              placeholder="A YouTube, TikTok or Instagram link"
              aria-invalid={invalid || undefined}
              onChange={(event) => {
                setLink(event.target.value)
                setInvalid(false)
              }}
            />
            <Button type="submit" variant="outline">
              Add
            </Button>
          </div>
        </form>
        <DeleteBlock onDelete={deleteNode} />
      </BlockFrame>
    )
  }

  const site = VIDEO_SITE_LABEL[video.site]
  // YouTube is wide; TikTok and Instagram are tall.
  const tall = video.site !== "youtube"
  const shape = cn("w-full", tall ? "aspect-[9/16]" : "aspect-video")
  return (
    <BlockFrame selected={selected}>
      {/* Sized to the video, so the buttons sit on its corner even when it's a tall one. */}
      <div className={cn("relative grid w-full", tall && "max-w-80")}>
        {playing ? (
          <iframe
            src={video.playerUrl}
            title={`${site} video`}
            className={cn(shape, "rounded-md border bg-muted", BLOCK_SELECTED)}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
          />
        ) : (
          // The player only loads once the still is clicked, so a note full of videos opens fast.
          <button
            type="button"
            aria-label={`Play the ${site} video`}
            className={cn(
              shape,
              "relative flex items-center justify-center overflow-hidden rounded-md border bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              BLOCK_SELECTED
            )}
            onClick={() => setPlaying(true)}
          >
            {video.stillUrl ? <img src={video.stillUrl} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" /> : null}
            <span className="relative flex items-center gap-2 rounded-full bg-background/90 px-3 py-1.5 text-sm font-medium">
              <PlayIcon className="size-4" aria-hidden />
              {site}
            </span>
          </button>
        )}
        {/* Shown on hover, like the bin: a player that won't load still leaves the way to the video. */}
        <BlockTools>
          <ToolTipped words={`Open on ${site}`}>
            <Button asChild variant="secondary" size="icon-sm">
              <a href={video.url} target="_blank" rel="noopener noreferrer" aria-label={`Open on ${site}`}>
                <ExternalLinkIcon className="size-4" />
              </a>
            </Button>
          </ToolTipped>
          {editable ? <DeleteBlock onDelete={deleteNode} placed /> : null}
        </BlockTools>
      </div>
    </BlockFrame>
  )
}

export function LinkBlockView({ node, editor, selected, updateAttributes, deleteNode }: NodeViewProps) {
  const editable = editor.isEditable
  const attrs = node.attrs as Partial<NoteLinkAttrs>
  const [link, setLink] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [brokenImage, setBrokenImage] = React.useState(false)
  const inputId = React.useId()

  if (!attrs.url) {
    if (!editable) return <NodeViewWrapper />
    return (
      <BlockFrame selected={selected}>
        <form
          className={cn("grid gap-2 rounded-md border bg-muted/40 p-3 pr-12", BLOCK_SELECTED)}
          onSubmit={async (event) => {
            event.preventDefault()
            if (busy) return
            setBusy(true)
            try {
              const card = await readLink(link)
              if (!editor.isDestroyed) updateAttributes(card)
            } catch (error) {
              setInvalid(true)
              showErrorToast(error instanceof Error ? error.message : "That page could not be read.")
            } finally {
              setBusy(false)
            }
          }}
        >
          <Label htmlFor={inputId}>Web address</Label>
          <div className="flex gap-2">
            <Input
              id={inputId}
              value={link}
              placeholder="example.com"
              aria-invalid={invalid || undefined}
              onChange={(event) => {
                setLink(event.target.value)
                setInvalid(false)
              }}
            />
            <Button type="submit" variant="outline" disabled={busy}>
              {busy ? <Loader2Icon className="size-4 animate-spin" aria-hidden /> : null}
              Add
            </Button>
          </div>
        </form>
        <DeleteBlock onDelete={deleteNode} />
      </BlockFrame>
    )
  }

  return (
    <BlockFrame selected={selected}>
      <a
        href={attrs.url}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          "flex w-full min-w-0 items-center gap-3 rounded-md border bg-card p-2 pr-12 no-underline! hover:bg-accent focus-visible:bg-accent focus-visible:outline-none",
          BLOCK_SELECTED
        )}
      >
        {attrs.image && !brokenImage ? (
          <img src={attrs.image} alt="" loading="lazy" className="size-12 shrink-0 rounded-md object-cover" onError={() => setBrokenImage(true)} />
        ) : (
          <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-muted">
            <LinkIcon className="size-4 text-muted-foreground" aria-hidden />
          </span>
        )}
        <span className="grid min-w-0">
          <span className="truncate text-sm font-medium">{attrs.title || attrs.site}</span>
          <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
            <span className="truncate">{attrs.title ? attrs.site : attrs.url}</span>
            <ExternalLinkIcon className="size-3 shrink-0" aria-hidden />
          </span>
        </span>
      </a>
      {editable ? <DeleteBlock onDelete={deleteNode} /> : null}
    </BlockFrame>
  )
}

/*
 * Checklist, Callout, Divider, Fold section and Links: Project's basic blocks,
 * copied from `apps/project/src/components/project/notes/note-block-drawings.tsx`
 * (Tyler, 6 Nov 2026: "travel is missing some basic blocks"). A Checklist is
 * the editor's own ticked list and a Divider its own line, so only these three
 * have views.
 */

const CALLOUTS: Record<CalloutKind, { label: string; icon: LucideIcon; box: string; mark: string }> = {
  note: { label: "Note", icon: InfoIcon, box: "bg-muted", mark: "text-muted-foreground" },
  warning: { label: "Warning", icon: TriangleAlertIcon, box: "bg-amber-500/15", mark: "text-amber-700 dark:text-amber-300" },
  decision: { label: "Decision", icon: CircleCheckIcon, box: "bg-green-600/10", mark: "text-green-700 dark:text-green-300" },
}

/**
 * Callout: a tinted box of words with its kind's icon, Note, Warning or
 * Decision. In the editor the icon opens the menu that changes the kind, and
 * the bin is the only button in the corner.
 */
export function CalloutBlockView({ node, editor, selected, updateAttributes, deleteNode }: NodeViewProps) {
  const kind = (node.attrs.kind as CalloutKind) ?? "note"
  const look = CALLOUTS[kind] ?? CALLOUTS.note
  const Icon = look.icon
  const editable = editor.isEditable
  return (
    <BlockFrame selected={selected}>
      <div className={cn("flex gap-2.5 rounded-md px-3 py-2.5", editable && "pr-11", look.box, BLOCK_SELECTED)}>
        {editable ? (
          <DropdownMenu>
            <ToolTipped words="Note, Warning or Decision">
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  contentEditable={false}
                  aria-label={`${look.label}. Change the kind of callout`}
                  className="-m-1 mt-0 h-fit shrink-0 rounded-sm p-1 outline-none hover:bg-background/60 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Icon className={cn("size-4", look.mark)} aria-hidden />
                </button>
              </DropdownMenuTrigger>
            </ToolTipped>
            <DropdownMenuContent align="start">
              {(Object.keys(CALLOUTS) as CalloutKind[]).map((each) => {
                const { label, icon: KindIcon, mark } = CALLOUTS[each]
                return (
                  <DropdownMenuCheckboxItem key={each} checked={each === kind} onCheckedChange={() => updateAttributes({ kind: each })}>
                    <KindIcon className={mark} aria-hidden />
                    {label}
                  </DropdownMenuCheckboxItem>
                )
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <Icon className={cn("mt-1 size-4 shrink-0", look.mark)} aria-label={look.label} />
        )}
        {/* The box's own words: its last paragraph's gap would make the box look bottom-heavy. */}
        <NodeViewContent className="min-w-0 flex-1 [&_ol]:mb-0! [&_p:last-child]:mb-0! [&_ul]:mb-0!" />
      </div>
      {editable ? <DeleteBlock onDelete={deleteNode} /> : null}
    </BlockFrame>
  )
}

/** Fold section: a heading line with an arrow that hides or shows what's under it, for this reader only. */
export function FoldBlockView({ node, editor, selected, deleteNode }: NodeViewProps) {
  const id = String(node.attrs.id)
  const folded = useFolded(id)
  const editable = editor.isEditable
  return (
    <BlockFrame selected={selected}>
      <div className={cn("flex items-start gap-1 rounded-md", editable && "pr-10", BLOCK_SELECTED)}>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          contentEditable={false}
          aria-expanded={!folded}
          aria-label={folded ? "Show what's under this heading" : "Hide what's under this heading"}
          className="mt-0.5 shrink-0"
          // Pressing the arrow must not move the cursor into the heading.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => toggleFold(id)}
        >
          <ChevronRightIcon className={cn("size-4 transition-transform motion-reduce:transition-none", !folded && "rotate-90")} />
        </Button>
        <NodeViewContent className="min-w-0 flex-1 text-[1.1em] leading-snug font-semibold [&>*]:py-1" />
      </div>
      {editable ? (
        <BlockTools className="top-0.5">
          <DeleteBlock onDelete={deleteNode} placed />
        </BlockTools>
      ) : null}
    </BlockFrame>
  )
}

/**
 * Links: labelled web addresses, one a line, each opening in a new tab. In
 * the editor the pencil opens the block's own add and remove controls; an empty
 * block opens with them. A block with no links is never saved.
 */
export function LinksBlockView({ node, editor, selected, updateAttributes, deleteNode }: NodeViewProps) {
  const links = (Array.isArray(node.attrs.links) ? node.attrs.links : []) as NoteLink[]
  const editable = editor.isEditable
  const [changing, setChanging] = React.useState(false)
  const [words, setWords] = React.useState("")
  const [address, setAddress] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  const wordsId = React.useId()
  const addressId = React.useId()
  const open = editable && (changing || links.length === 0)
  if (!links.length && !editable) return <NodeViewWrapper />

  function add(event: React.FormEvent) {
    event.preventDefault()
    event.stopPropagation()
    let url: string | null = null
    try {
      const parsed = new URL(address.trim())
      url = parsed.protocol === "https:" && parsed.href.length <= 1000 ? parsed.href : null
    } catch {
      url = null
    }
    if (!url) {
      setInvalid(true)
      showErrorToast("Paste an address that starts with https://")
      return
    }
    if (links.length >= LINKS_BLOCK_MAX) {
      showErrorToast(`A Links block holds up to ${LINKS_BLOCK_MAX} links. Start another for the rest.`)
      return
    }
    setInvalid(false)
    setWords("")
    setAddress("")
    updateAttributes({ links: [...links, { label: words.trim().slice(0, LINK_LABEL_MAX), url }] })
  }

  return (
    <BlockFrame selected={selected}>
      <div className={cn("grid gap-3 rounded-md", open && "border bg-muted/40 p-3", editable && "pr-12", BLOCK_SELECTED)}>
        {links.length ? (
          <ul className="m-0! grid list-none! gap-1.5 pl-0!" aria-label="Links">
            {links.map((link, index) => (
              <li key={`${index}-${link.url}`} className="m-0! flex min-w-0 items-center gap-2 text-sm">
                <LinkIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <a href={link.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate no-underline! hover:underline!">
                  {linkWords(link)}
                </a>
                {open ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Remove ${linkWords(link)}`}
                    onClick={() => updateAttributes({ links: links.filter((_, at) => at !== index) })}
                  >
                    <Trash2Icon className="size-3.5" />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        {open ? (
          <form className="grid gap-2" onSubmit={add}>
            <div className="grid gap-2">
              <Label htmlFor={wordsId}>Words to show</Label>
              <Input id={wordsId} value={words} maxLength={LINK_LABEL_MAX} placeholder="Ryokan booking" onChange={(event) => setWords(event.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor={addressId}>Web address</Label>
              <div className="flex gap-2">
                <Input
                  id={addressId}
                  value={address}
                  placeholder="https://…"
                  aria-invalid={invalid || undefined}
                  onChange={(event) => setAddress(event.target.value)}
                />
                <Button type="submit" variant="outline">
                  Add
                </Button>
              </div>
            </div>
            {links.length ? (
              <div>
                <Button type="button" variant="ghost" size="sm" onClick={() => setChanging(false)}>
                  Done
                </Button>
              </div>
            ) : null}
          </form>
        ) : null}
      </div>
      {editable ? (
        <BlockTools>
          {links.length && !changing ? <ChangeBlock label="Change the links" onChange={() => setChanging(true)} /> : null}
          <DeleteBlock onDelete={deleteNode} placed />
        </BlockTools>
      ) : null}
    </BlockFrame>
  )
}
