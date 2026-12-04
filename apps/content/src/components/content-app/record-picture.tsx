import * as React from "react"
import { CropIcon, ImageIcon, Loader2Icon, Trash2Icon } from "lucide-react"
import ReactCrop, { centerCrop, makeAspectCrop, type PercentCrop } from "react-image-crop"
import "react-image-crop/dist/ReactCrop.css"

import { MediaPicker } from "@/components/media/media-picker"
import { FoldingMenu, MenuAction, MenuLine } from "@/components/shared/folding-menu"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useProjectPicture } from "@/lib/content-app/project-pictures"
import { pictureCropStyle, pictureLetter, type PictureCrop, type RecordPicture } from "@/lib/content-app/record-picture"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * A project's or a flow's own picture, a rounded square everywhere it shows,
 * and the grey tile with the name's first letter when it has none (Tyler,
 * 3 Dec 2026: "Rounded square", "One grey for all";
 * `workspace/docs/project-and-flow-pictures.md`).
 */

/** The sizes it is drawn at: a picker's line, a right panel's header, a table row, and a card that fills its width. */
const SIZES = {
  xs: "size-5 rounded text-[10px]",
  avatar: "size-6 rounded-md text-[11px]",
  sm: "size-8 rounded-md text-xs",
  card: "aspect-square w-full rounded-lg text-4xl",
} as const

export type RecordPictureSize = keyof typeof SIZES

export function RecordPictureTile({
  name,
  picture,
  size,
  className,
}: {
  /** The project's or flow's name, whose first letter shows when it has no picture. */
  name: string
  picture: RecordPicture
  size: RecordPictureSize
  className?: string
}) {
  // Kept as the address that failed, so a new address gets its own try.
  const [failed, setFailed] = React.useState<string | null>(null)
  const shown = picture.url && failed !== picture.url ? picture.url : null
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden bg-muted font-medium text-muted-foreground select-none",
        SIZES[size],
        className
      )}
    >
      {shown ? (
        <img
          src={shown}
          alt=""
          loading="lazy"
          draggable={false}
          onError={() => setFailed(shown)}
          className={picture.crop ? "absolute max-w-none" : "size-full object-cover"}
          style={picture.crop ? pictureCropStyle(picture.crop) : undefined}
        />
      ) : (
        pictureLetter(name)
      )}
    </span>
  )
}

/** A project's picture found by its id, for lists that hold only its id and name (`project-pictures.ts`). */
export function ProjectPictureTile({
  projectId,
  name,
  size,
  className,
}: {
  projectId: string
  name: string
  size: RecordPictureSize
  className?: string
}) {
  return <RecordPictureTile name={name} picture={useProjectPicture(projectId)} size={size} className={className} />
}

/** A project's name with its small picture before it, as a picker's choice shows it. */
export function ProjectChoice({ projectId, name }: { projectId: string; name: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <ProjectPictureTile projectId={projectId} name={name} size="xs" />
      <span className="truncate">{name}</span>
    </span>
  )
}

/**
 * The picture in a project's or a flow's right panel header, in place of its
 * icon, which changes it (Tyler, 3 Dec 2026: "replace the icon with the
 * picutre instead"). Pressed with no picture it opens the media library, where a picture is
 * uploaded or picked; with one it opens a menu of Change picture, Crop and
 * Remove picture. A picked picture opens the crop window before it is saved.
 * Remove takes it off and leaves the file in the media library.
 */
export function RecordPictureEditor({
  name,
  picture,
  onSave,
}: {
  name: string
  picture: RecordPicture
  /** Saves the picture and its crop, or an empty address to take it off. Throws to say it was refused. */
  onSave: (picture: { url: string; crop: PictureCrop | null }) => Promise<void>
}) {
  const [menuOpen, setMenuOpen] = React.useState(false)
  const [pickerOpen, setPickerOpen] = React.useState(false)
  /** The picture in the crop window: just picked, or the one it has. */
  const [cropping, setCropping] = React.useState<RecordPicture | null>(null)
  const [busy, setBusy] = React.useState(false)

  async function save(next: { url: string; crop: PictureCrop | null }) {
    setBusy(true)
    try {
      await onSave(next)
      return true
    } catch {
      // The caller has said why in the error toast.
      return false
    } finally {
      setBusy(false)
    }
  }

  const tile = (
    <button
      type="button"
      className={cn("group relative block rounded-md", focusRing)}
      aria-label={picture.url ? `Change ${name}'s picture` : `Add a picture for ${name}`}
      disabled={busy}
      onClick={picture.url ? undefined : () => setPickerOpen(true)}
    >
      <RecordPictureTile name={name} picture={picture} size="avatar" />
      <span className="absolute inset-0 flex items-center justify-center rounded-md bg-black/40 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 group-aria-expanded:opacity-100 [&_svg]:size-3.5">
        {busy ? <Loader2Icon className="animate-spin" /> : <ImageIcon />}
      </span>
    </button>
  )

  return (
    <>
      {picture.url ? (
        <FoldingMenu label={`${name}'s picture`} fit align="start" open={menuOpen} onOpenChange={setMenuOpen} trigger={tile}>
          <MenuAction
            icon={<ImageIcon className="size-4" />}
            onClick={() => {
              setMenuOpen(false)
              setPickerOpen(true)
            }}
          >
            Change picture
          </MenuAction>
          <MenuAction
            icon={<CropIcon className="size-4" />}
            onClick={() => {
              setMenuOpen(false)
              setCropping(picture)
            }}
          >
            Crop
          </MenuAction>
          <MenuLine />
          <MenuAction
            icon={<Trash2Icon className="size-4" />}
            destructive
            onClick={() => {
              setMenuOpen(false)
              void save({ url: "", crop: null })
            }}
          >
            Remove picture
          </MenuAction>
        </FoldingMenu>
      ) : (
        tile
      )}
      <MediaPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        showVideos={false}
        defaultCropAspect="square"
        currentMediaUrl={picture.url || undefined}
        onSelectMedia={(url) => {
          setPickerOpen(false)
          // The library's own Remove hands back no address: the same as Remove picture.
          if (!url) void save({ url: "", crop: null })
          else setCropping({ url, crop: null })
        }}
      />
      <PictureCropDialog
        key={cropping?.url ?? "closed"}
        picture={cropping}
        busy={busy}
        onCancel={() => setCropping(null)}
        onSave={async (crop) => {
          if (cropping && (await save({ url: cropping.url, crop }))) setCropping(null)
        }}
      />
    </>
  )
}

/**
 * The crop window: the picture with a square on it, dragged to move and
 * pulled at its corners to zoom. It opens on the square saved before, or the
 * middle square for a picture with none.
 */
function PictureCropDialog({
  picture,
  busy,
  onCancel,
  onSave,
}: {
  picture: RecordPicture | null
  busy: boolean
  onCancel: () => void
  onSave: (crop: PictureCrop) => void
}) {
  // Set once the picture loads; the window is drawn afresh for each picture (its `key`).
  const [crop, setCrop] = React.useState<PercentCrop>()

  function startCrop(image: HTMLImageElement) {
    if (!picture) return
    const saved = picture.crop
    setCrop(
      saved
        ? { unit: "%", x: saved.x * 100, y: saved.y * 100, width: saved.width * 100, height: saved.height * 100 }
        : centerCrop(makeAspectCrop({ unit: "%", width: 100 }, 1, image.width, image.height), image.width, image.height)
    )
  }

  return (
    <Dialog
      open={picture !== null}
      onOpenChange={(open) => {
        if (!open && !busy) onCancel()
      }}
    >
      <DialogContent variant="admin">
        <DialogHeader>
          <DialogTitle>Crop the picture</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <Card size="sm">
            <CardHeader>
              <CardTitle>The square that shows</CardTitle>
              <CardDescription>Drag the square to move it, and pull its corners to zoom in or out.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="flex justify-center rounded-lg border bg-muted/30 p-3">
                {picture ? (
                  <ReactCrop
                    crop={crop}
                    onChange={(_, percent) => setCrop(percent)}
                    aspect={1}
                    keepSelection
                    minWidth={16}
                    minHeight={16}
                    className="max-h-[clamp(240px,calc(100vh_-_25rem),420px)]"
                  >
                    <img
                      src={picture.url}
                      alt="The picture to crop"
                      onLoad={(event) => startCrop(event.currentTarget)}
                    />
                  </ReactCrop>
                ) : null}
              </div>
            </CardContent>
          </Card>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={busy}
            onClick={() => {
              if (!crop) return
              const clamp = (value: number) => Math.min(1, Math.max(0, value / 100))
              onSave({ x: clamp(crop.x), y: clamp(crop.y), width: clamp(crop.width), height: clamp(crop.height) })
            }}
          >
            {busy ? <Loader2Icon className="animate-spin" /> : null}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
