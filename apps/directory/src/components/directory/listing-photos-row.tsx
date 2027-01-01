import * as React from "react"
import { closestCenter, DndContext, type DragEndEvent, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core"
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { ImageIcon, ImagesIcon, PlusIcon, XIcon } from "lucide-react"

import { MediaPicker } from "@/components/media/media-picker"
import { MediaThumbnail } from "@/components/media/media-thumbnail"
import { BoxDropdown, PropertyLong } from "@/components/shared/property-rows"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { MAX_LISTING_GALLERY_IMAGES } from "@/lib/directory/listing-details"
import { cn } from "@/lib/utils"

/** What the picker is choosing: the main photo, one gallery photo by its place, or a new one. */
type Picking = "featured" | "new" | number

/**
 * A listing's photos as a line of its Details, one row of small squares (Tyler, 21
 * Dec 2026, of Travel's photos row): the main photo, then the gallery,
 * then a + that adds to the gallery. A click opens the media library on that
 * square, or the photo's own settings where it has some, and the × in its
 * corner takes the photo off.
 *
 * Gallery photos drag into order among themselves. The main photo stays
 * first and does not move: Directory keeps it apart from the gallery.
 *
 * A property's photos and its floor plans are the same row (task
 * real-estate/01, Parts 1 and 4): `max` is how many it takes, and a row with
 * no `onFeaturedImage` has no featured square, which is the floor plans.
 */
export function ListingPhotosRow({
  featuredImage = "",
  gallery,
  missing = false,
  max = MAX_LISTING_GALLERY_IMAGES,
  name = "Photos",
  one = "gallery photo",
  main = "main photo",
  tip,
  readOnly = false,
  settings,
  onFeaturedImage,
  onGallery,
}: {
  featuredImage?: string
  gallery: string[]
  /** A published listing with no main photo says so in amber, as the Needs work row does. */
  missing?: boolean
  /** How many the gallery takes. */
  max?: number
  /** What the row is called, and what one of its squares holds, for the labels. */
  name?: string
  one?: string
  /** What the first square holds. */
  main?: string
  tip?: string
  /** Something somebody sent, shown as it came: nothing in the row can be clicked. */
  readOnly?: boolean
  /**
   * A photo's own settings, such as who took it, by its place in the gallery.
   * A click on the photo then opens them, with "Change the photo" under them.
   */
  settings?: (photo: "featured" | number) => React.ReactNode
  onFeaturedImage?: (url: string) => void
  onGallery: (gallery: string[]) => void
}) {
  const [picking, setPicking] = React.useState<Picking | null>(null)
  const sensors = useSensors(
    // A small move before dragging starts, so a click still opens the picker.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    // Space lifts and drops a photo with the keyboard. Enter opens its picker.
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter", "Tab"] },
    })
  )

  function onDragEnd({ active, over }: DragEndEvent) {
    const from = gallery.indexOf(String(active.id))
    const to = over ? gallery.indexOf(String(over.id)) : -1
    if (from >= 0 && to >= 0 && from !== to) onGallery(arrayMove(gallery, from, to))
  }

  function pick(url: string) {
    if (!url || picking === null) return
    if (picking === "featured") {
      onFeaturedImage?.(url)
      return
    }
    // The gallery holds a photo once, so one that is already in it changes nothing.
    if (gallery.includes(url)) return
    onGallery(picking === "new" ? [...gallery, url] : gallery.map((each, index) => (index === picking ? url : each)))
  }

  return (
    <PropertyLong
      stacked
      icon={<ImagesIcon />}
      // How many fit is said once there is room for one more at most (Part 161 of task polish/40).
      label={max > 0 && gallery.length >= max - 1 ? `${name}, ${gallery.length} of ${max}` : name}
      tip={tip}
    >
    <div role="group" aria-label={name} className="flex flex-wrap items-center gap-2 whitespace-normal" inert={readOnly}>
      {!onFeaturedImage ? null : featuredImage ? (
        <Square>
          <PhotoSettings content={settings?.("featured")} label={`The ${main}`} onChangePhoto={() => setPicking("featured")}>
            <PhotoButton url={featuredImage} label={`Change the ${main}`} hint={`The ${main}`} />
          </PhotoSettings>
          <RemoveButton label={`Remove the ${main}`} onClick={() => onFeaturedImage("")} />
        </Square>
      ) : (
        <EmptySquare label={`Add the ${main}`} icon={<ImageIcon className="size-4" />} onClick={() => setPicking("featured")} />
      )}
      {/* A fixed id, so the page drawn on the server and in the browser name the drag area alike. One per row on a page. */}
      <DndContext id={`listing-gallery-${one.replace(/\s+/g, "-")}`} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={gallery} strategy={rectSortingStrategy}>
          {gallery.map((url, index) => (
            <GallerySquare
              key={url}
              url={url}
              number={index + 1}
              one={one}
              settings={settings?.(index)}
              onOpen={() => setPicking(index)}
              onRemove={() => onGallery(gallery.filter((each) => each !== url))}
            />
          ))}
        </SortableContext>
      </DndContext>
      {gallery.length < max ? (
        <EmptySquare label={`Add a ${one}`} icon={<PlusIcon className="size-4" />} onClick={() => setPicking("new")} />
      ) : null}
      {missing ? <span className="text-sm text-amber-700 dark:text-amber-300">Missing</span> : null}
      <MediaPicker
        open={picking !== null}
        onOpenChange={(open) => {
          if (!open) setPicking(null)
        }}
        onSelectMedia={pick}
        currentMediaUrl={picking === "featured" ? featuredImage : typeof picking === "number" ? (gallery[picking] ?? "") : ""}
        showVideos={false}
        defaultCropAspect={picking === "featured" ? "square" : "wide"}
      />
    </div>
    </PropertyLong>
  )
}

/** The square's room: a photo and, over its corner while it is pointed at, its ×. */
function Square({ children }: { children: React.ReactNode }) {
  return <div className="group/photo relative size-14 shrink-0">{children}</div>
}

function EmptySquare({ label, icon, onClick }: { label: string; icon: React.ReactNode; onClick: () => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="outline" size="icon" className="size-14 text-muted-foreground" aria-label={label} onClick={onClick}>
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

const PhotoButton = React.forwardRef<
  HTMLButtonElement,
  { url: string; label: string; hint: string } & React.ComponentProps<"button">
>(function PhotoButton({ url, label, hint, className, ...props }, ref) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          ref={ref}
          type="button"
          aria-label={label}
          className={cn("group/thumb relative block size-14 cursor-pointer overflow-hidden rounded-md border bg-muted outline-none", className)}
          {...props}
        >
          <MediaThumbnail url={url} fileType="image" alt="" fit="cover" compact sizes="56px" className="size-full" />
          {/* The keyboard ring, drawn inside the photo so the panel never cuts it off. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-[inherit] group-focus-visible/thumb:ring-2 group-focus-visible/thumb:ring-ring group-focus-visible/thumb:ring-inset"
          />
        </button>
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  )
})

function GallerySquare({
  url,
  number,
  one,
  settings,
  onOpen,
  onRemove,
}: {
  url: string
  number: number
  one: string
  settings: React.ReactNode
  onOpen: () => void
  onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: url })
  return (
    <Square>
      <PhotoSettings content={settings} label={`${one} ${number}`} onChangePhoto={onOpen}>
        <PhotoButton
          ref={setNodeRef}
          url={url}
          label={`Change ${one} ${number}`}
          hint="Drag to reorder"
          style={{ transform: CSS.Transform.toString(transform), transition }}
          className={cn(isDragging && "z-10 opacity-60")}
          {...attributes}
          {...listeners}
        />
      </PhotoSettings>
      {isDragging ? null : <RemoveButton label={`Remove ${one} ${number}`} onClick={onRemove} />}
    </Square>
  )
}

/** Opens the photo's settings where it has some, and the media library where it has none. */
function PhotoSettings({
  content,
  label,
  onChangePhoto,
  children,
}: {
  content: React.ReactNode
  label: string
  onChangePhoto: () => void
  children: React.ReactElement<React.ComponentProps<"button">>
}) {
  const [open, setOpen] = React.useState(false)
  if (!content) return React.cloneElement(children, { onClick: onChangePhoto })
  return (
    <BoxDropdown label={label} align="end" open={open} onOpenChange={setOpen} trigger={() => children}>
      <div className="grid gap-4">
        {content}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit"
          onClick={() => {
            setOpen(false)
            onChangePhoto()
          }}
        >
          Change the photo
        </Button>
      </div>
    </BoxDropdown>
  )
}

/** Shown while its square is pointed at or holds the keyboard, and always on a screen with no pointer to hover. */
function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="secondary"
      size="icon"
      aria-label={label}
      className="absolute top-0.5 right-0.5 size-5 rounded-full opacity-0 shadow-sm group-focus-within/photo:opacity-100 group-hover/photo:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
      onClick={onClick}
    >
      <XIcon className="size-3" />
    </Button>
  )
}
