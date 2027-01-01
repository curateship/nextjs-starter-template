import * as React from "react"
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react"
import { LinkIcon, NotebookPenIcon, Trash2Icon, WalletIcon } from "lucide-react"

import { CoverImage } from "@/components/travel/cover-image"
import { GoogleMap } from "@/components/travel/google-map"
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
import { BLOCK_SELECTED, BlockFrame, BlockTools, ChangeBlock, DeleteBlock } from "@/components/shared/notes/note-block-views"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { formatWhen } from "@/lib/travel/board"
import { cityOf } from "@/lib/travel/city"
import { DAY_COLORS, IDEAS_COLOR, repeatPinColor } from "@/lib/travel/day-colors"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { samePlace } from "@/lib/travel/same-place"
import { ALL_PLACES } from "@/lib/travel/trip-places"
import { readWebAddress } from "@/lib/travel/web-address"
import {
  LINK_LABEL_MAX,
  LINKS_BLOCK_MAX,
  linkWords,
  type NoteImageAttrs,
  type NoteLink,
  type NoteMapAttrs,
} from "@/lib/travel/note-blocks"
import { eachRepeat, isRepeatCard } from "@/lib/travel/repeat-cards"
import { kindWords } from "@/lib/travel/repeat-words"
import type { PhotoCredit } from "@/lib/travel/rules"
import { showErrorToast } from "@/lib/toast/error-toast"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * How Travel's own "/" blocks look. Video, Checklist, Callout, Divider, Fold
 * section and Web page are the shell's (`shared/notes/note-block-views.tsx`).
 * Image and Links are here because they do more than the shell's: Image has
 * Unsplash with its credit, a bare web address and Choose another, and a link
 * in Links can be changed. A block that isn't filled in yet shows how to fill
 * it, only while the note can be written in; it's never saved, so a read-only
 * note never shows one.
 */

/** The ways to choose a photo: upload one, Unsplash, or its web address. `onCancel` adds Cancel, where there is one to go back to. */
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
    <div className={cn("grid gap-3 rounded-md border bg-muted/40 p-3 pr-12", BLOCK_SELECTED)}>
      <ImageUpload
        label="Photo"
        showLabel={false}
        value=""
        aspect="video"
        fit="cover"
        emptyLabel="Upload a photo"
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
        <DeleteBlock onDelete={deleteNode} />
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
              BLOCK_SELECTED
            )}
          >
            This photo no longer loads.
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
            className={cn("max-h-96 w-full rounded-md border bg-muted object-contain", BLOCK_SELECTED)}
            onError={() => setBroken(true)}
          />
        )}
        {attrs.credit ? <PhotoCreditLine credit={attrs.credit} /> : null}
      </figure>
      {editable ? <DeleteBlock onDelete={deleteNode} /> : null}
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
  if (!card) return <PlaceGone view={view} words="Removed: this activity is no longer on the trip." />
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
      <p className={cn("rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground", editor.isEditable && "pr-12", BLOCK_SELECTED)}>{words}</p>
      {editor.isEditable ? <DeleteBlock onDelete={deleteNode} /> : null}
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
        className={cn("flex w-full min-w-0 items-center gap-3 rounded-md border bg-card p-2 pr-12 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none", BLOCK_SELECTED)}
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
      {editor.isEditable ? <DeleteBlock onDelete={deleteNode} /> : null}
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
          <GoogleMap className={cn("h-64 rounded-lg", BLOCK_SELECTED)} pins={pins} onPick={openOnBoard} emptyText="None of these activities has a place on the map." />
        ) : (
          <p className={cn("rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground", BLOCK_SELECTED)}>The activities on this map were removed.</p>
        )}
        <p className="text-xs text-muted-foreground">
          {cards.map((card, index) => `${index + 1}. ${card.title}`).join(" · ")}
        </p>
      </div>
      {editable ? (
        <BlockTools>
          <ChangeBlock label="Change the activities" onChange={() => setChanging(true)} />
          <DeleteBlock onDelete={deleteNode} placed />
        </BlockTools>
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
 * Links: labelled web addresses, one a line, each opening in a new tab. In
 * the editor the pencil opens the block's own add and remove controls; an empty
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
      <div className={cn("grid gap-3 rounded-md", open && "border bg-muted/40 p-3", editable && "pr-12", BLOCK_SELECTED)}>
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
                    <Trash2Icon className="size-3.5" />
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
        <BlockTools>
          {links.length && !changing ? <ChangeBlock label="Change the links" onChange={() => setChanging(true)} /> : null}
          <DeleteBlock onDelete={deleteNode} placed />
        </BlockTools>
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
