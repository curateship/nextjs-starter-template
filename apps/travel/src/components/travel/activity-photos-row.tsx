import * as React from "react"
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import { SortableContext, arrayMove, horizontalListSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon, Trash2Icon } from "lucide-react"

import { CoverImage } from "@/components/travel/cover-image"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { PhotoCreditLine, UnsplashPicker } from "@/components/travel/unsplash-picker"
import { useCardSaving } from "@/components/travel/use-save-activity"
import { useTripAction } from "@/components/travel/use-trip-action"
import { MediaPicker } from "@/components/media/media-picker"
import { Button } from "@/components/ui/button"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { CardPhoto } from "@/lib/api/travel/activity-photos"
import { cardPhotos } from "@/lib/travel/card-photos"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { isRepeatCard, type DrawnCard, type RepeatCard } from "@/lib/travel/repeat-cards"
import { useSwipe } from "@/lib/travel/swipe"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** A repeat's photos after its first come with it, not in the page's list. */
const ownPhotos = ({ id, repeat }: RepeatCard) => repeat.photos.map((photo) => ({ ...photo, activityId: id }))

/** The most photos one card holds, its picture included. Matches the server's limit. */
const MAX_PHOTOS = 30

/**
 * The row of small photos at the top of an open card (Travel features 3,
 * part 5; Tyler, 5 Nov 2026: "Row of small photos"). A click shows a photo
 * large. Dragging one to the front makes it the card's picture on the board.
 * "+" opens the media library straight away to add one (Tyler, 6 Nov 2026:
 * "this didnt need to open a dropdown. Just open it straight to the media
 * picker"), and Unsplash, when it is set up, is its own button beside it. The
 * row sits under the activity's details and always shows, a lone "+" on a card
 * with no photos: it is where the card's picture is set, since the Picture
 * line went (task "Misc 3": "The thumbnail and the + square act as a place to
 * click to add image"). The first photo added is the card's picture. At 30
 * photos both buttons stay and say why they add no more (Travel polish 6,
 * part 19).
 */
export function ActivityPhotosRow({ activity }: { activity: DrawnCard }) {
  const { page, typesById, refreshTrip, readOnly } = useTrip()
  const { savePhotos } = useCardSaving(activity.id)
  // The order a drag left them in, until its save ends, so a dropped photo stays put (Travel polish 5, part 2).
  const [dropped, setDropped] = React.useState<CardPhoto[] | null>(null)
  const photos = dropped ?? cardPhotos(activity, isRepeatCard(activity) ? ownPhotos(activity) : page.photos)
  const [viewing, setViewing] = React.useState<number | null>(null)
  const [adding, setAdding] = React.useState(false)
  const [run, busy] = useTripAction(getTravelErrorMessage)
  const sensors = useSensors(
    // A small move before dragging starts, so a click still opens the photo.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )
  // With no signal there is nothing to add, so a card with no photos shows no row.
  if (!photos.length && readOnly) return null
  // Shown in place of a photo that no longer loads.
  const icon = <ActivityTypeIcon type={typeOf(activity, typesById)} />
  const ids = photos.map((photo, index) => `${index}:${photo.url}`)

  function save(next: CardPhoto[]) {
    return run(async () => {
      await savePhotos(next)
      await refreshTrip()
    })
  }

  async function reorder(from: number, to: number) {
    const next = arrayMove(photos, from, to)
    setDropped(next)
    const ok = await save(next)
    // A transition, like the router's own, so the order never goes before the reloaded trip is drawn.
    React.startTransition(() => setDropped(null))
    return ok
  }

  function onDragEnd(event: DragEndEvent) {
    const from = ids.indexOf(String(event.active.id))
    const to = event.over ? ids.indexOf(String(event.over.id)) : -1
    if (from < 0 || to < 0 || from === to) return
    void reorder(from, to)
  }

  /** Whether the card takes one more photo, saying why when it doesn't. */
  function hasRoom() {
    if (photos.length < MAX_PHOTOS) return true
    showErrorToast(`An activity can have at most ${MAX_PHOTOS} photos. Remove one to add another.`)
    return false
  }

  function add(photo: CardPhoto) {
    setAdding(false)
    void save([...photos, photo])
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* A fixed id, so the page drawn on the server and in the browser name the drag area alike. */}
      <DndContext id={`card-photos-${activity.id}`} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={ids} strategy={horizontalListSortingStrategy} disabled={readOnly || busy}>
          {photos.map((photo, index) => (
            <PhotoThumb key={ids[index]} id={ids[index]} photo={photo} icon={icon} first={index === 0} onOpen={() => setViewing(index)} />
          ))}
        </SortableContext>
      </DndContext>
      {readOnly ? null : (
        <>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-14"
                aria-label="Add a photo"
                disabled={busy}
                onClick={() => (hasRoom() ? setAdding(true) : undefined)}
              >
                <PlusIcon className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Add a photo</TooltipContent>
          </Tooltip>
          <UnsplashPicker startQuery={activity.place?.name || activity.title} mayOpen={hasRoom} onPick={(photo) => add(photo)} />
          <MediaPicker
            open={adding}
            onOpenChange={setAdding}
            onSelectMedia={(url) => (url ? add({ url, credit: null }) : undefined)}
            showVideos={false}
            defaultCropAspect="wide"
          />
        </>
      )}
      <PhotoViewer
        photos={photos}
        at={viewing}
        title={activity.title}
        icon={icon}
        readOnly={readOnly}
        busy={busy}
        onMove={setViewing}
        onClose={() => setViewing(null)}
        onFirst={(index) => {
          setViewing(0)
          // Refused, the photo is back where it was, so the window goes back to it.
          void reorder(index, 0).then((ok) => (ok ? undefined : setViewing((at) => (at === 0 ? index : at))))
        }}
        onRemove={(index) => {
          setViewing(null)
          void save(
            photos.filter((_, each) => each !== index)
          )
        }}
      />
    </div>
  )
}

function PhotoThumb({
  id,
  photo,
  icon,
  first,
  onOpen,
}: {
  id: string
  photo: CardPhoto
  icon: React.ReactNode
  first: boolean
  onOpen: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
  const label = first ? "Open the card's picture" : "Open this photo"
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          ref={setNodeRef}
          type="button"
          aria-label={label}
          style={{ transform: CSS.Transform.toString(transform), transition }}
          className={cn(
            "group/thumb relative size-14 shrink-0 overflow-hidden rounded-md border bg-muted outline-none",
            isDragging && "opacity-60"
          )}
          {...attributes}
          {...listeners}
          onClick={onOpen}
        >
          <CoverImage
            url={photo.url}
            lazy
            small
            className="size-full object-cover"
            fallback={<span className="flex size-full items-center justify-center">{icon}</span>}
          />
          {/* The keyboard ring, drawn inside the photo and over it so the panel never cuts it off. The card's
              picture has no ring of its own (Tyler, 20 Dec 2026: "remove the black border"); its hover hint says
              which it is. */}
          <span
            aria-hidden
            data-photo-ring=""
            className="pointer-events-none absolute inset-0 rounded-[inherit] group-focus-visible/thumb:ring-2 group-focus-visible/thumb:ring-ring group-focus-visible/thumb:ring-inset"
          />
        </button>
      </TooltipTrigger>
      <TooltipContent>{first ? "The card's picture. Drag another here to swap." : "Drag to reorder"}</TooltipContent>
    </Tooltip>
  )
}

/**
 * One photo, large. Remove asks first, in the window's own foot, the way the
 * Bin asks on its row (Travel polish 3, part 15): Cancel, Escape or another
 * photo drops the question. Any photo but the first can become the card's
 * picture, and the left and right arrow keys step through them (Travel polish
 * 6, part 5), as a sideways swipe does on a phone (Travel polish 8, part 12).
 */
function PhotoViewer({
  photos,
  at,
  title,
  icon,
  readOnly,
  busy,
  onMove,
  onClose,
  onFirst,
  onRemove,
}: {
  photos: CardPhoto[]
  at: number | null
  title: string
  icon: React.ReactNode
  readOnly: boolean
  busy: boolean
  onMove: (index: number) => void
  onClose: () => void
  /** Makes this photo the card's picture. */
  onFirst: (index: number) => void
  onRemove: (index: number) => void
}) {
  const photo = at === null ? null : photos[at]
  const [asking, setAsking] = React.useState(false)
  const [shownAt, setShownAt] = React.useState(at)
  if (at !== shownAt) {
    setShownAt(at)
    setAsking(false)
  }
  function move(by: -1 | 1) {
    if (at !== null && !asking && photos[at + by]) onMove(at + by)
  }
  const swipe = useSwipe(move)
  // Heard on the window: at the last photo Next goes off and lets the focus go, and a key pressed then still counts.
  const step = React.useEffectEvent((event: KeyboardEvent) => {
    const by = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0
    if (!by || at === null || asking || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    move(by)
  })
  const showing = photo !== null
  React.useEffect(() => {
    if (!showing) return
    window.addEventListener("keydown", step)
    return () => window.removeEventListener("keydown", step)
  }, [showing])
  return (
    <Dialog open={photo !== null} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent
        variant="admin"
        className="sm:max-w-3xl"
        onEscapeKeyDown={(event) => {
          if (!asking) return
          event.preventDefault()
          setAsking(false)
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Photo {(at ?? 0) + 1} of {photos.length}
            {at === 0 ? ", the card's picture" : ""}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {photo ? (
            <figure className="grid gap-1" {...swipe}>
              <CoverImage
                url={photo.url}
                className="max-h-[70vh] w-full rounded-md bg-muted object-contain"
                fallback={<span className="flex h-56 w-full items-center justify-center rounded-md bg-muted">{icon}</span>}
              />
              {photo.credit ? <PhotoCreditLine credit={photo.credit} /> : null}
            </figure>
          ) : null}
        </DialogBody>
        <DialogFooter>
          {readOnly || at === null ? null : asking ? (
            <div className="flex flex-wrap items-center gap-2 sm:mr-auto">
              <span className="text-sm text-muted-foreground">Remove this photo?</span>
              <Button type="button" variant="destructive" disabled={busy} onClick={() => onRemove(at)}>
                Remove
              </Button>
              <Button type="button" variant="ghost" autoFocus onClick={() => setAsking(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button type="button" variant="destructive" className="sm:mr-auto" disabled={busy} onClick={() => setAsking(true)}>
              <Trash2Icon className="size-4" />
              Remove
            </Button>
          )}
          {readOnly || !at || asking ? null : (
            <Button type="button" variant="outline" disabled={busy} onClick={() => onFirst(at)}>
              Use as the card&apos;s picture
            </Button>
          )}
          {photos.length > 1 ? (
            <>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                aria-label="Previous photo"
                disabled={at === null || at === 0}
                onClick={() => at !== null && onMove(at - 1)}
              >
                <ChevronLeftIcon className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Previous photo</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                aria-label="Next photo"
                disabled={at === null || at >= photos.length - 1}
                onClick={() => at !== null && onMove(at + 1)}
              >
                <ChevronRightIcon className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Next photo</TooltipContent>
          </Tooltip>
            </>
          ) : null}
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
