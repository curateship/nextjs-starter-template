import * as React from "react"
import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from "@tiptap/react"
import {
  ChevronRightIcon,
  CircleCheckIcon,
  ExternalLinkIcon,
  InfoIcon,
  LinkIcon,
  Loader2Icon,
  NotebookPenIcon,
  PlayIcon,
  SettingsIcon,
  Trash2Icon,
  TriangleAlertIcon,
  WalletIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react"

import { CoverImage } from "@/components/travel/cover-image"
import { GoogleMap } from "@/components/travel/google-map"
import { toggleFold, useFolded } from "@/components/travel/note-folds"
import { NoteCardPicker } from "@/components/travel/note-card-picker"
import { BudgetMoney } from "@/components/travel/trip-budget-card"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { TripNotesList } from "@/components/travel/trip-notes-list"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { NotePhotoWords } from "@/components/travel/note-photo-words"
import { PhotoCreditLine, UnsplashPicker } from "@/components/travel/unsplash-picker"
import { useDayLabel } from "@/components/travel/use-day-label"
import { ImageUpload } from "@/components/shared/image-upload"
import { blockView } from "@/components/shared/notes/block-card"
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
import { formatWhen } from "@/lib/travel/board"
import { cityOf } from "@/lib/travel/city"
import { DAY_COLORS, IDEAS_COLOR, repeatPinColor } from "@/lib/travel/day-colors"
import { readLink } from "@/lib/api/travel/link-preview"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { samePlace } from "@/lib/travel/same-place"
import { ALL_PLACES } from "@/lib/travel/trip-places"
import { readWebAddress } from "@/lib/travel/web-address"
import {
  LINK_LABEL_MAX,
  LINKS_BLOCK_MAX,
  linkWords,
  type CalloutKind,
  type NoteImageAttrs,
  type NoteLink,
  type NoteLinkAttrs,
  type NoteMapAttrs,
} from "@/lib/travel/note-blocks"
import { eachRepeat, isRepeatCard } from "@/lib/travel/repeat-cards"
import { kindWords } from "@/lib/travel/repeat-words"
import type { PhotoCredit } from "@/lib/travel/rules"
import { readVideoLink, VIDEO_SITE_LABEL, videoLinkProblem } from "@/lib/travel/video-links"
import { showErrorToast } from "@/lib/toast/error-toast"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * How each "/" block in a Travel note looks (Travel features 3, parts 1 to
 * 4). A block that isn't filled in yet shows how to fill it, only while the
 * note can be written in; it's never saved, so a read-only note never shows
 * one. Each block's bin shows while it's pointed at or focused; Budget and
 * Notes are the shell's block card, whose ⋮ deletes them.
 */

/** The bin on a block, shown while it's pointed at or focused, and only while the note can be written in. */
/** The bin in a block's top corner. `placed` when it already sits in a row of the block's buttons. */
function RemoveBlock({ label, onRemove, placed = false }: { label: string; onRemove: () => void; placed?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="secondary"
          size="icon-sm"
          aria-label={label}
          className={placed ? undefined : "absolute top-2 right-2 opacity-0 group-hover/block:opacity-100 group-data-[selected]/block:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"}
          onClick={onRemove}
        >
          <Trash2Icon className="size-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/**
 * A selected block (clicked, ready for Backspace) is marked on its picture,
 * player, card or map only, following its rounded corners, not on a box drawn
 * round the whole block and its links (Tyler, 5 Nov 2026: "this ui outline
 * here is really ugly"). Its bin shows while it's selected.
 */
const SELECTED = "group-data-[selected]/block:ring-2 group-data-[selected]/block:ring-primary/30"

/** The buttons in a block's top corner: shown while it's pointed at, focused or selected, and always on a phone. */
const BLOCK_TOOLS =
  "absolute top-2 right-2 flex gap-1 opacity-0 group-hover/block:opacity-100 group-data-[selected]/block:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100"

function BlockFrame({ selected, children }: { selected: boolean; children: React.ReactNode }) {
  return (
    <NodeViewWrapper
      data-selected={selected || undefined}
      // The note's own link style (primary, underlined) is for links in the writing, not a block's small print.
      className="group/block relative my-2 [&_a]:text-inherit! [&_a:hover]:text-foreground!"
    >
      {children}
    </NodeViewWrapper>
  )
}

/** The ways to choose a picture: upload one, Unsplash, or its web address. `onCancel` adds Cancel, where there is one to go back to. */
function ImageChoices({
  onPick,
  onCancel,
}: {
  onPick: (src: string, credit: PhotoCredit | null, alt?: string) => void
  onCancel?: () => void
}) {
  const photoWords = React.useContext(NotePhotoWords)
  const [address, setAddress] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  const inputId = React.useId()
  return (
    <div className={cn("grid gap-3 rounded-md border bg-muted/40 p-3 pr-12", SELECTED)}>
      <ImageUpload
        label="Picture"
        showLabel={false}
        value=""
        aspect="video"
        fit="cover"
        emptyLabel="Upload a picture"
        onChange={(url, altText) => {
          if (url) onPick(url, null, altText ?? "")
        }}
      />
      <div>
        <UnsplashPicker startQuery={photoWords} onPick={(photo) => onPick(photo.url, photo.credit)} />
      </div>
      <form
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          let src: string
          try {
            src = readWebAddress(address).href
          } catch (error) {
            setInvalid(true)
            showErrorToast(getTravelErrorMessage(error))
            return
          }
          setInvalid(false)
          onPick(src, null)
        }}
      >
        <Label htmlFor={inputId}>Web address</Label>
        <div className="flex gap-2">
          <Input
            id={inputId}
            value={address}
            placeholder="example.com/photo.jpg"
            aria-invalid={invalid || undefined}
            onChange={(event) => {
              setAddress(event.target.value)
              setInvalid(false)
            }}
          />
          <Button type="submit" variant="outline">
            Add
          </Button>
        </div>
      </form>
      {onCancel ? (
        <div>
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      ) : null}
    </div>
  )
}

export function ImageBlockView({ node, editor, selected, updateAttributes, deleteNode }: NodeViewProps) {
  const attrs = node.attrs as Partial<NoteImageAttrs>
  const editable = editor.isEditable
  const [broken, setBroken] = React.useState(false)
  // Choose another, on a picture that no longer loads (Travel polish 3, part 31).
  const [replacing, setReplacing] = React.useState(false)

  function pick(src: string, credit: PhotoCredit | null, alt = "") {
    setBroken(false)
    setReplacing(false)
    updateAttributes({ src, alt, credit })
  }

  // A block with no picture yet is never saved, so a note that can't be written in never shows one.
  if (!attrs.src && !editable) return <NodeViewWrapper />
  if (editable && (!attrs.src || replacing)) {
    return (
      <BlockFrame selected={selected}>
        <ImageChoices onPick={pick} onCancel={attrs.src ? () => setReplacing(false) : undefined} />
        <RemoveBlock label="Remove image" onRemove={deleteNode} />
      </BlockFrame>
    )
  }

  return (
    <BlockFrame selected={selected}>
      <figure className="grid gap-1">
        {broken ? (
          <div
            className={cn(
              "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground",
              editable && "pr-12",
              SELECTED
            )}
          >
            This picture no longer loads.
            {editable ? (
              <Button type="button" variant="outline" size="sm" onClick={() => setReplacing(true)}>
                Choose another
              </Button>
            ) : null}
          </div>
        ) : (
          <img
            src={attrs.src}
            alt={attrs.alt ?? ""}
            loading="lazy"
            className={cn("max-h-96 w-full rounded-md border bg-muted object-contain", SELECTED)}
            onError={() => setBroken(true)}
          />
        )}
        {attrs.credit ? <PhotoCreditLine credit={attrs.credit} /> : null}
      </figure>
      {editable ? <RemoveBlock label="Remove image" onRemove={deleteNode} /> : null}
    </BlockFrame>
  )
}

/** A card of the trip, or since Travel features 11, part 36, a saved place. */
export function PlaceBlockView(view: NodeViewProps) {
  return view.node.attrs.savedPlaceId ? <SavedPlaceBlock {...view} /> : <CardBlock {...view} />
}

function CardBlock({ node, ...view }: NodeViewProps) {
  const dayLabel = useDayLabel()
  const { page, openActivity, openOnBoard = openActivity } = useTrip()
  const card = [...page.activities, ...eachRepeat(page)].find((each) => each.id === node.attrs.activityId)
  if (!card) return <PlaceGone view={view} words="Removed: this card is no longer on the trip." />
  const when = formatWhen(card)
  const where = isRepeatCard(card) ? kindWords(card.repeat.rule) : card.day === null || card.day > page.trip.days ? "Ideas" : dayLabel(card.day, page.trip.startDate)
  return <PlaceLink view={view} card={card} line={when ? `${where} · ${when}` : where} onOpen={() => openOnBoard(card.id)} />
}

/** It opens in All places: the saved place, or its card once it is on the trip. */
function SavedPlaceBlock({ node, ...view }: NodeViewProps) {
  const { yours, places, typesById, list } = useTrip()
  const saved = yours?.saved.find((place) => place.id === node.attrs.savedPlaceId)
  if (!saved) return <PlaceGone view={view} words={yours ? "This place is no longer in Places." : "Your saved places could not be read."} />
  const line = [saved.typeId ? typesById.get(saved.typeId)?.name : null, cityOf(saved)?.name].filter(Boolean).join(" · ")
  const onTrip = places.onTrip.find((item) => samePlace(item.card, saved))
  return <PlaceLink view={view} card={saved} line={line} onOpen={() => list?.show(ALL_PLACES, undefined, onTrip?.id ?? saved.id)} />
}

type BlockTools = Pick<NodeViewProps, "editor" | "selected" | "deleteNode">

function PlaceGone({ view: { editor, selected, deleteNode }, words }: { view: BlockTools; words: string }) {
  return (
    <BlockFrame selected={selected}>
      <p className={cn("rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground", editor.isEditable && "pr-12", SELECTED)}>{words}</p>
      {editor.isEditable ? <RemoveBlock label="Remove place" onRemove={deleteNode} /> : null}
    </BlockFrame>
  )
}

function PlaceLink({
  view: { editor, selected, deleteNode },
  card,
  line,
  onOpen,
}: {
  view: BlockTools
  card: { title: string; photoUrl: string | null; typeId: string | null }
  line: string
  onOpen: () => void
}) {
  const { typesById } = useTrip()
  return (
    <BlockFrame selected={selected}>
      <button
        type="button"
        className={cn("flex w-full min-w-0 items-center gap-3 rounded-md border bg-card p-2 pr-12 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none", SELECTED)}
        onClick={onOpen}
      >
        <CoverImage
          url={card.photoUrl}
          lazy
          small
          className="size-12 shrink-0 rounded-md object-cover"
          fallback={
            <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-muted">
              <ActivityTypeIcon type={typeOf(card, typesById)} />
            </span>
          }
        />
        <span className="grid min-w-0">
          <span className="truncate text-sm font-medium">{card.title}</span>
          {line ? <span className="truncate text-xs text-muted-foreground">{line}</span> : null}
        </span>
      </button>
      {editor.isEditable ? <RemoveBlock label="Remove place" onRemove={deleteNode} /> : null}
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
          className={cn("grid gap-2 rounded-md border bg-muted/40 p-3 pr-12", SELECTED)}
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
        <RemoveBlock label="Remove video" onRemove={deleteNode} />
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
            className={cn(shape, "rounded-md border bg-muted", SELECTED)}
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
              SELECTED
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
        <div className={BLOCK_TOOLS}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button asChild variant="secondary" size="icon-sm">
                <a href={video.url} target="_blank" rel="noopener noreferrer" aria-label={`Open on ${site}`}>
                  <ExternalLinkIcon className="size-4" />
                </a>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Open on {site}</TooltipContent>
          </Tooltip>
          {editable ? <RemoveBlock label="Remove video" onRemove={deleteNode} placed /> : null}
        </div>
      </div>
    </BlockFrame>
  )
}

export function MapBlockView({ node, editor, selected, updateAttributes, deleteNode }: NodeViewProps) {
  const { page, openActivity, openOnBoard = openActivity } = useTrip()
  const editable = editor.isEditable
  const [changing, setChanging] = React.useState(false)
  const ids = ((node.attrs as Partial<NoteMapAttrs>).activityIds ?? []) as string[]
  const byId = new Map([...page.activities, ...eachRepeat(page)].map((card) => [card.id, card]))
  const cards = ids.flatMap((id) => {
    const card = byId.get(id)
    return card && typeof card.place?.lat === "number" && typeof card.place?.lng === "number" ? [card] : []
  })
  const pins = cards.map((card, index) => ({
    id: card.id,
    lat: card.place!.lat!,
    lng: card.place!.lng!,
    label: String(index + 1),
    title: card.title,
    color: isRepeatCard(card) ? repeatPinColor(card.repeat) : card.day === null ? IDEAS_COLOR : DAY_COLORS[(card.day - 1) % DAY_COLORS.length],
  }))
  return (
    <BlockFrame selected={selected}>
      <div className="grid gap-1">
        {cards.length ? (
          <GoogleMap className={cn("h-64 rounded-lg", SELECTED)} pins={pins} onPick={openOnBoard} emptyText="None of these cards has a place on the map." />
        ) : (
          <p className={cn("rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground", SELECTED)}>The cards on this map were removed.</p>
        )}
        <p className="text-xs text-muted-foreground">
          {cards.map((card, index) => `${index + 1}. ${card.title}`).join(" · ")}
        </p>
      </div>
      {editable ? (
        <div className={BLOCK_TOOLS}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button type="button" variant="secondary" size="icon-sm" aria-label="Change the cards on the map" onClick={() => setChanging(true)}>
                <SettingsIcon className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Change the cards</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button type="button" variant="secondary" size="icon-sm" aria-label="Remove map" onClick={deleteNode}>
                <Trash2Icon className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Remove map</TooltipContent>
          </Tooltip>
        </div>
      ) : null}
      <NoteCardPicker
        open={changing}
        mode="map"
        picked={cards.map((card) => card.id)}
        onClose={() => setChanging(false)}
        onPick={(activityIds) => {
          setChanging(false)
          updateAttributes({ activityIds })
        }}
      />
    </BlockFrame>
  )
}

/**
 * A web page as a small card (Travel features 4, part 5; Tyler, 6 Nov 2026:
 * "Title, picture, site"). Pasting an address asks the server to read the
 * page once; the card keeps what it found and opens the page in a new tab.
 */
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
          className={cn("grid gap-2 rounded-md border bg-muted/40 p-3 pr-12", SELECTED)}
          onSubmit={async (event) => {
            event.preventDefault()
            if (busy) return
            setBusy(true)
            try {
              const card = await readLink(link)
              if (!editor.isDestroyed) updateAttributes(card)
            } catch (error) {
              setInvalid(true)
              showErrorToast(getTravelErrorMessage(error))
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
        <RemoveBlock label="Remove link" onRemove={deleteNode} />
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
          SELECTED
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
      {editable ? <RemoveBlock label="Remove link" onRemove={deleteNode} /> : null}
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
      <div className={cn("flex gap-2.5 rounded-md px-3 py-2.5", editable && "pr-11", look.box, SELECTED)}>
        {editable ? (
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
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
              </TooltipTrigger>
              <TooltipContent>Note, Warning or Decision</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="start">
              {(Object.keys(CALLOUTS) as CalloutKind[]).map((each) => (
                <DropdownMenuCheckboxItem key={each} checked={each === kind} onCheckedChange={() => updateAttributes({ kind: each })}>
                  {CALLOUTS[each].label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <Icon className={cn("mt-1 size-4 shrink-0", look.mark)} aria-label={look.label} />
        )}
        {/* The box's own words: its last paragraph's gap would make the box look bottom-heavy. */}
        <NodeViewContent className="min-w-0 flex-1 [&_ol]:mb-0! [&_p:last-child]:mb-0! [&_ul]:mb-0!" />
      </div>
      {editable ? <RemoveBlock label="Remove callout" onRemove={deleteNode} /> : null}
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
      <div className={cn("flex items-start gap-1 rounded-md", editable && "pr-10", SELECTED)}>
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
        <div className={cn(BLOCK_TOOLS, "top-0.5")}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button type="button" variant="secondary" size="icon-sm" aria-label="Remove fold section" onClick={deleteNode}>
                <Trash2Icon className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Remove fold section</TooltipContent>
          </Tooltip>
        </div>
      ) : null}
    </BlockFrame>
  )
}

/**
 * Links: labelled web addresses, one a line, each opening in a new tab. In
 * the editor the cog opens the block's own add and remove controls; an empty
 * block opens with them. While they are open, clicking a link puts it in the
 * two boxes to change (Travel polish 7, part 11). A block with no links is
 * never saved.
 */
export function LinksBlockView({ node, editor, selected, updateAttributes, deleteNode }: NodeViewProps) {
  const links = (Array.isArray(node.attrs.links) ? node.attrs.links : []) as NoteLink[]
  const editable = editor.isEditable
  const [changing, setChanging] = React.useState(false)
  const [words, setWords] = React.useState("")
  const [address, setAddress] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  // The link in the boxes, by its place in the list; with none, the boxes hold a new one.
  const [inBoxes, setInBoxes] = React.useState<number | null>(null)
  const wordsId = React.useId()
  const addressId = React.useId()
  const open = editable && (changing || links.length === 0)
  if (!links.length && !editable) return <NodeViewWrapper />

  function fill(index: number | null) {
    setInBoxes(index)
    setWords(index === null ? "" : links[index].label)
    setAddress(index === null ? "" : links[index].url)
    setInvalid(false)
  }

  function remove(index: number) {
    updateAttributes({ links: links.filter((_, at) => at !== index) })
    if (inBoxes === index) fill(null)
    else if (inBoxes !== null && index < inBoxes) setInBoxes(inBoxes - 1)
  }

  function save(event: React.FormEvent) {
    event.preventDefault()
    event.stopPropagation()
    let url: string
    try {
      url = readWebAddress(address).href
    } catch (error) {
      setInvalid(true)
      showErrorToast(getTravelErrorMessage(error))
      return
    }
    if (inBoxes === null && links.length >= LINKS_BLOCK_MAX) {
      showErrorToast(`A Links block holds up to ${LINKS_BLOCK_MAX} links. Start another for the rest.`)
      return
    }
    const link = { label: words.trim().slice(0, LINK_LABEL_MAX), url }
    fill(null)
    updateAttributes({ links: inBoxes === null ? [...links, link] : links.map((each, at) => (at === inBoxes ? link : each)) })
  }

  return (
    <BlockFrame selected={selected}>
      <div className={cn("grid gap-3 rounded-md", open && "border bg-muted/40 p-3", editable && "pr-12", SELECTED)}>
        {links.length ? (
          <ul className="m-0! grid list-none! gap-1.5 pl-0!" aria-label="Links">
            {links.map((link, index) => (
              <li key={`${index}-${link.url}`} className="m-0! flex min-w-0 items-center gap-2 text-sm">
                <LinkIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                {open ? (
                  <button
                    type="button"
                    aria-label={`Change ${linkWords(link)}`}
                    aria-pressed={inBoxes === index}
                    className={cn("min-w-0 flex-1 truncate rounded-sm text-left hover:underline", focusRingInset, inBoxes === index && "font-medium")}
                    // The one in the boxes, clicked again, is left as it was.
                    onClick={() => fill(inBoxes === index ? null : index)}
                  >
                    {linkWords(link)}
                  </button>
                ) : (
                  <a href={link.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate no-underline! hover:underline!">
                    {linkWords(link)}
                  </a>
                )}
                {open ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Remove ${linkWords(link)}`}
                    onClick={() => remove(index)}
                  >
                    <XIcon className="size-3.5" />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        {open ? (
          <form className="grid gap-2" onSubmit={save}>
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
                  placeholder="example.com"
                  aria-invalid={invalid || undefined}
                  onChange={(event) => {
                    setAddress(event.target.value)
                    setInvalid(false)
                  }}
                />
                <Button type="submit" variant="outline">
                  {inBoxes === null ? "Add" : "Save"}
                </Button>
              </div>
            </div>
            {links.length ? (
              <div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    fill(null)
                    setChanging(false)
                  }}
                >
                  Done
                </Button>
              </div>
            ) : null}
          </form>
        ) : null}
      </div>
      {editable ? (
        <div className={BLOCK_TOOLS}>
          {links.length && !changing ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button type="button" variant="secondary" size="icon-sm" aria-label="Change the links" onClick={() => setChanging(true)}>
                  <SettingsIcon className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Change the links</TooltipContent>
            </Tooltip>
          ) : null}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button type="button" variant="secondary" size="icon-sm" aria-label="Remove links" onClick={deleteNode}>
                <Trash2Icon className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Remove links</TooltipContent>
          </Tooltip>
        </div>
      ) : null}
    </BlockFrame>
  )
}

/** Whether the note around a Budget block can be written in, which the block's own drawing isn't told. */
const NoteEditable = React.createContext(true)

const BudgetBlock = blockView({
  kind: "noteBudget",
  title: "Budget",
  icon: <WalletIcon />,
  Draw: function BudgetBlockMoney() {
    return <BudgetMoney editable={React.useContext(NoteEditable)} />
  },
})

/**
 * Budget: the trip's money, the Money card that sat in the left panel's
 * footer (Tyler, 7 Nov 2026: "turn this bottom card into a budget block"), on
 * the shell's standard block card (Tyler, 19 Dec 2026: "should use the standard
 * block ui"). Its heading is "Budget" alone (the same day: "remove the
 * amounts"). One per note.
 */
export function BudgetBlockView(view: NodeViewProps) {
  return (
    <NoteEditable.Provider value={view.editor.isEditable}>
      <BudgetBlock {...view} />
    </NoteEditable.Provider>
  )
}

/**
 * Notes: the trip's notes, pinned first, with New note (Tyler, 19 Dec 2026:
 * "Remove the notes in the left panel top header and conver that to a block
 * instead"), on the same card. In the trip's description only, once at most.
 * Pressing a note opens it in the panel. The notes aren't the description, so
 * they open and change while Lock blocks is on.
 */
export const NotesBlockView = blockView({
  kind: "noteNotes",
  title: "Notes",
  icon: <NotebookPenIcon />,
  Draw: TripNotesList,
})
