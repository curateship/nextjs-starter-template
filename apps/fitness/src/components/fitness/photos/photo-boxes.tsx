import { DndContext, MouseSensor, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core"
import { ArrowLeftRightIcon, ImageIcon, ImageUpIcon, Loader2Icon, PlusIcon, Trash2Icon } from "lucide-react"

import { ActionsMenu } from "@/components/fitness/actions-menu"
import { SLOT_LABELS, SLOTS } from "@/components/fitness/photos/measurements"
import { PrivatePhoto } from "@/components/fitness/photos/private-photo"
import { usePhotoDrop, type PhotoFiles } from "@/components/fitness/photos/use-photo-files"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { ActionQuestion } from "@/components/shared/action-question"
import type { RecordAction } from "@/components/shared/record-footer"
import { changePhotoSession, type PhotoSession, type PhotoSlot } from "@/lib/api/fitness/photos"
import { formatDay } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

type Props = {
  session: PhotoSession
  canEdit: boolean
  files: PhotoFiles
  /**
   * `large` is the middle panel's: the place's name inside the box with "or
   * browse files". `small` is the right panel's: "Add" inside and the name
   * under it. Both as Tyler drew them on 18 Oct 2026.
   */
  size: "large" | "small"
  /** Opens a photo in the viewer. */
  onView: (slot: PhotoSlot) => void
}

/** A day's front, side and back. A photo dragged onto another place swaps the two, and a click opens it large. */
export function PhotoBoxes(props: Props) {
  // The mouse only. A finger scrolls the list, and its way is the photo's ⋮.
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }))
  return (
    <DndContext
      id={`photos-${props.size}-${props.session.id}`}
      sensors={sensors}
      onDragEnd={({ active, over }) => {
        if (over && over.id !== active.id) props.files.swap(props.session, active.id as PhotoSlot, over.id as PhotoSlot)
      }}
    >
      <div className={cn("grid grid-cols-3 gap-2", props.size === "large" && "max-w-lg")}>
        {SLOTS.map((slot) => (
          <PhotoBox key={slot} {...props} slot={slot} />
        ))}
      </div>
    </DndContext>
  )
}

function PhotoBox({ session, slot, canEdit, files, size, onView }: Props & { slot: PhotoSlot }) {
  const address = session.photos[slot]
  const name = SLOT_LABELS[slot]
  const busy = files.isBusy(session, slot)
  const large = size === "large"
  const { over, drop } = usePhotoDrop(canEdit ? (dropped) => void files.put(session, dropped, slot) : null)
  const { setNodeRef: dragRef, listeners, transform, isDragging } = useDraggable({ id: slot, disabled: !canEdit || !address || busy })
  const { setNodeRef: placeRef, isOver } = useDroppable({ id: slot, disabled: !canEdit || busy })
  return (
    <figure className="grid content-start gap-1.5">
      <div
        ref={placeRef}
        className={cn(
          "relative aspect-[3/4] rounded-lg border",
          !address && "border-dashed border-muted-foreground/40 bg-background",
          (over || (isOver && !isDragging)) && "border-foreground bg-muted",
          isDragging && "z-10"
        )}
        {...drop}
      >
        {address ? (
          <button
            ref={dragRef}
            type="button"
            aria-label={`${name}, ${formatDay(session.day)}. Click to see it large.`}
            {...listeners}
            className={cn("block size-full cursor-pointer overflow-hidden rounded-[calc(var(--radius-lg)-1px)]", focusRing, isDragging && "opacity-90 shadow-lg")}
            style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
            onClick={(event) => {
              event.stopPropagation()
              onView(slot)
            }}
          >
            <PrivatePhoto small src={address} alt="" className="size-full object-cover" />
          </button>
        ) : canEdit ? (
          <button
            type="button"
            aria-label={`Add the ${name.toLowerCase()} photo`}
            className={cn(
              "flex size-full cursor-pointer flex-col items-center justify-center gap-1 rounded-lg text-muted-foreground transition-colors hover:bg-muted/60",
              focusRing
            )}
            // Left to reach the photo day's card, so adding a photo in the
            // middle panel also opens that day on the right.
            onClick={() => files.pick(session, slot)}
            disabled={busy}
          >
            {busy ? (
              <Loader2Icon className="size-5 animate-spin" />
            ) : large ? (
              <>
                <ImageIcon className="mb-2 size-7 stroke-[1.5]" />
                <span className="text-sm font-medium text-foreground">{name}</span>
                <span className="text-xs">
                  or <span className="underline underline-offset-2">browse files</span>
                </span>
              </>
            ) : (
              <>
                <PlusIcon className="size-4" />
                <span className="text-xs">Add</span>
              </>
            )}
          </button>
        ) : (
          <span className="flex size-full items-center justify-center text-xs text-muted-foreground">No photo</span>
        )}
        {address && canEdit && !isDragging ? <PhotoMenu session={session} slot={slot} files={files} busy={busy} /> : null}
      </div>
      {large && !address ? null : <figcaption className={cn("text-xs text-muted-foreground", !large && "text-center")}>{name}</figcaption>}
    </figure>
  )
}

/** What can be done to one photo, in the ⋮ on its corner. Removing asks first, as a single photo has no Bin. */
function PhotoMenu({ session, slot, files, busy }: { session: PhotoSession; slot: PhotoSlot; files: PhotoFiles; busy: boolean }) {
  const [act] = useProgramAction()
  const name = SLOT_LABELS[slot].toLowerCase()
  const actions: RecordAction[] = [
    { tick: "replace", label: "Replace", icon: ImageUpIcon, act: () => files.pick(session, slot) },
    ...SLOTS.filter((to) => to !== slot).map((to) => ({
      tick: to,
      label: session.photos[to] ? `Swap with ${SLOT_LABELS[to].toLowerCase()}` : `Move to ${SLOT_LABELS[to].toLowerCase()}`,
      icon: ArrowLeftRightIcon,
      act: () => files.swap(session, slot, to),
    })),
    {
      tick: "remove",
      label: "Remove",
      icon: Trash2Icon,
      destructive: true,
      view: (dropdown) => (
        <ActionQuestion
          {...dropdown}
          title={`Remove the ${name} photo?`}
          description={`The ${name} photo of ${formatDay(session.day)} is deleted for good.`}
          confirmLabel="Remove photo"
          destructive
          describeError={getFitnessErrorMessage}
          work={() => act(() => changePhotoSession({ action: "removePhoto", sessionId: session.id, slot }))}
        />
      ),
    },
  ]
  return (
    <div className="absolute top-1 right-1 rounded-md bg-background/80" onClick={(event) => event.stopPropagation()}>
      <ActionsMenu label={`More for the ${name} photo`} size="icon-sm" busy={busy} actions={actions} />
    </div>
  )
}
