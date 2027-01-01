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
import { ChevronLeftIcon, ChevronRightIcon, ImageIcon, ImagePlusIcon, PlusIcon, Trash2Icon } from "lucide-react"

import { CrmRowMenu } from "@/components/crm/crm-row"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import type { RecordAction } from "@/components/shared/record-footer"
import { deleteAction } from "@/components/shared/three-panel/record-actions"
import { useRowActions } from "@/components/shared/three-panel/row-actions"
import { CoverImage } from "@/components/travel/cover-image"
import { PhotoSource } from "@/components/travel/photo-source"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { PhotoCreditLine } from "@/components/travel/unsplash-picker"
import { useCardSaving } from "@/components/travel/use-save-activity"
import { useTripAction } from "@/components/travel/use-trip-action"
import { Button } from "@/components/ui/button"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { CardPhoto } from "@/lib/api/travel/activity-photos"
import { cardPhotos } from "@/lib/travel/card-photos"
import { getTravelErrorMessage, TRAVEL_ERRORS } from "@/lib/travel/errors"
import { isRepeatCard, type DrawnCard, type RepeatCard } from "@/lib/travel/repeat-cards"
import { useSwipe } from "@/lib/travel/swipe"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** A repeat's photos after its first come with it, not in the page's list. */
const ownPhotos = ({ id, repeat }: RepeatCard) => repeat.photos.map((photo) => ({ ...photo, activityId: id }))

/** What deleting one asks, in its window and on its right-click. */
const DELETE_PHOTO = { title: "Delete this photo?", description: "It comes off this activity. It stays in your media library." }

/** The most photos one activity holds, its picture included. Matches the server's limit. */
const MAX_PHOTOS = 30

/** An open activity's photos, its main one first. */
export function useShownPhotos(activity: DrawnCard) {
  const { page } = useTrip()
  return cardPhotos(activity, isRepeatCard(activity) ? ownPhotos(activity) : page.photos)
}

/**
 * The row of small photos, last in an open activity's Details (Travel features
 * 3, part 5; Tyler, 5 Nov 2026: "Row of small photos"). A click shows a photo
 * large. Dragging one to the front makes it the main photo, the one on the
 * Board, and a right-click does the same or deletes one (Travel trips 4, part
 * 24). The button after them offers Upload or Unsplash, as a place's does
 * (part 16), and is where the first photo is set since the Picture line went
 * (task "Misc 3": "The thumbnail and the + square act as a place to click to
 * add image"). At 30 photos it stays and says why it adds no more.
 */
export function ActivityPhotosRow({ activity }: { activity: DrawnCard }) {
  const { typesById, refreshTrip, readOnly } = useTrip()
  const { savePhotos } = useCardSaving(activity.id)
  // The order a drag left them in, until its save ends, so a dropped photo stays put (Travel polish 5, part 2).
  const [dropped, setDropped] = React.useState<CardPhoto[] | null>(null)
  const saved = useShownPhotos(activity)
  const photos = dropped ?? saved
  const [viewing, setViewing] = React.useState<number | null>(null)
  const [menu, setMenu] = React.useState<{ index: number; x: number; y: number } | null>(null)
  const rowActions = useRowActions()
  const [run, busy] = useTripAction(getTravelErrorMessage)
  const sensors = useSensors(
    // A small move before dragging starts, so a click still opens the photo.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )
  // Shown in place of a photo that no longer loads.
  const icon = <ActivityTypeIcon type={typeOf(activity, typesById)} />
  const ids = photos.map((photo, index) => `${index}:${photo.url}`)

  async function send(next: CardPhoto[]) {
    await savePhotos(next)
    await refreshTrip()
  }
  const save = (next: CardPhoto[]) => run(() => send(next))
  const without = (index: number) => photos.filter((_, each) => each !== index)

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

  /** Whether the activity takes one more photo, saying why when it doesn't. */
  function hasRoom() {
    if (photos.length < MAX_PHOTOS) return true
    showErrorToast(TRAVEL_ERRORS.tooManyPhotos)
    return false
  }

  const actionsOf = (index: number): RecordAction[] => [
    ...(index ? [{ tick: "main", label: "Use as the main photo", icon: ImageIcon, act: () => void reorder(index, 0) }] : []),
    deleteAction({ ...DELETE_PHOTO, describeError: getTravelErrorMessage, work: () => send(without(index)) }),
  ]
  const [main] = photos

  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {/* A fixed id, so the page drawn on the server and in the browser name the drag area alike. */}
        <DndContext id={`card-photos-${activity.id}`} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={ids} strategy={horizontalListSortingStrategy} disabled={readOnly || busy}>
            {photos.map((photo, index) => (
              <PhotoThumb
                key={ids[index]}
                id={ids[index]}
                photo={photo}
                icon={icon}
                first={index === 0}
                onOpen={() => setViewing(index)}
                onMenu={readOnly ? undefined : (at) => setMenu({ index, ...at })}
              />
            ))}
          </SortableContext>
        </DndContext>
        {readOnly ? null : (
          <PhotoSource
            searchWords={activity.place?.name || activity.title}
            mayOpen={hasRoom}
            tip={photos.length ? "Add a photo" : undefined}
            onPick={(photo) => void save([...photos, photo])}
          >
            {(onClick) =>
              photos.length ? (
                <Button type="button" variant="outline" size="icon" className="size-14" aria-label="Add a photo" disabled={busy} onClick={onClick}>
                  <PlusIcon className="size-4" />
                </Button>
              ) : (
                <Button type="button" variant="outline" disabled={busy} onClick={onClick}>
                  <ImagePlusIcon className="size-4" />
                  Add a photo
                </Button>
              )
            }
          </PhotoSource>
        )}
      </div>
      {/* A credited photo says whose it is wherever it shows, as its licence asks. */}
      {main?.credit ? <PhotoCreditLine credit={main.credit} /> : null}
      {menu && photos[menu.index] ? (
        <CrmRowMenu at={menu} massSelect={null} items={rowActions.items(actionsOf(menu.index))} onClose={() => setMenu(null)} />
      ) : null}
      {rowActions.asked}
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
        onDelete={(index) => {
          setViewing(null)
          void save(without(index))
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
  onMenu,
}: {
  id: string
  photo: CardPhoto
  icon: React.ReactNode
  first: boolean
  onOpen: () => void
  onMenu?: (at: { x: number; y: number }) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
  const label = first ? "Open the main photo" : "Open this photo"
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
          onContextMenu={(event) => {
            if (!onMenu) return
            event.preventDefault()
            onMenu({ x: event.clientX, y: event.clientY })
          }}
        >
          <CoverImage
            url={photo.url}
            lazy
            small
            className="size-full object-cover"
            fallback={<span className="flex size-full items-center justify-center">{icon}</span>}
          />
          {/* The keyboard ring, drawn inside the photo and over it so the panel never cuts it off. The main
              photo has no ring of its own (Tyler, 20 Dec 2026: "remove the black border"); its hover hint says
              which it is. */}
          <span
            aria-hidden
            data-photo-ring=""
            className="pointer-events-none absolute inset-0 rounded-[inherit] group-focus-visible/thumb:ring-2 group-focus-visible/thumb:ring-ring group-focus-visible/thumb:ring-inset"
          />
        </button>
      </TooltipTrigger>
      <TooltipContent>{first ? "The main photo. Drag another here to swap." : "Drag to reorder"}</TooltipContent>
    </Tooltip>
  )
}

/**
 * One photo, large. Delete asks first, in a dropdown from its button (Travel
 * trips 4, part 15). Any photo but the first can become the main one, and the left and right arrow keys step through them (Travel polish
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
  onDelete,
}: {
  photos: CardPhoto[]
  at: number | null
  title: string
  icon: React.ReactNode
  readOnly: boolean
  busy: boolean
  onMove: (index: number) => void
  onClose: () => void
  /** Makes this photo the main one. */
  onFirst: (index: number) => void
  onDelete: (index: number) => void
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
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Photo {(at ?? 0) + 1} of {photos.length}
            {at === 0 ? ", the main photo" : ""}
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
          {readOnly || at === null ? null : (
            <Button type="button" variant="destructive" className="sm:mr-auto" disabled={busy} onClick={() => setAsking(true)}>
              <Trash2Icon className="size-4" />
              Delete
            </Button>
          )}
          {readOnly || !at ? null : (
            <Button type="button" variant="outline" disabled={busy} onClick={() => onFirst(at)}>
              Use as the main photo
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
        <QuestionDropdown
          open={asking && at !== null}
          onOpenChange={setAsking}
          title={DELETE_PHOTO.title}
          description={DELETE_PHOTO.description}
          confirmLabel="Delete"
          destructive
          onConfirm={() => at !== null && onDelete(at)}
        />
      </DialogContent>
    </Dialog>
  )
}
