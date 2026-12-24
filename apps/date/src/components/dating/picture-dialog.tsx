import * as React from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

import { DatingPicture } from "./picture"

/** A picture to open full size. `set` is every picture it is one of, in their order, for next and previous. */
export type OpenPicture = { id: string; title: string; description?: string; set?: string[] }

/**
 * One picture full size: a card's photo, or a step's screenshot. Read-only, so
 * it ends with Done. Opened from a set of photos it also has next and previous
 * on the photo, the left and right keys, and "2 of 5". It stops at both ends,
 * where that side's button is gone.
 */
export function PictureDialog({ picture, onClose }: { picture: OpenPicture | null; onClose: () => void }) {
  const [at, setAt] = React.useState(0)
  // Each opening starts at the picture clicked.
  const [openFor, setOpenFor] = React.useState<OpenPicture | null>(null)
  if (openFor !== picture) {
    setOpenFor(picture)
    setAt(Math.max(picture?.set?.indexOf(picture.id) ?? 0, 0))
  }
  const set = picture ? (picture.set ?? [picture.id]) : []
  const last = set.length - 1

  React.useEffect(() => {
    if (last < 1) return
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === "ArrowRight") setAt((now) => Math.min(now + 1, last))
      else if (event.key === "ArrowLeft") setAt((now) => Math.max(now - 1, 0))
      else return
      event.preventDefault()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [last])

  return (
    <Dialog open={picture !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent variant="admin">
        <DialogHeader>
          <DialogTitle>{picture?.title}</DialogTitle>
          {picture?.description ? <DialogDescription>{picture.description}</DialogDescription> : null}
        </DialogHeader>
        <DialogBody>
          {picture ? (
            <div className="relative">
              <DatingPicture
                pictureId={set[at] ?? picture.id}
                alt={last > 0 ? `${picture.title}, ${at + 1} of ${set.length}` : picture.title}
                fit="contain"
                // A set keeps one height, so the buttons stay put from photo to photo.
                className={last > 0 ? "h-[60vh] w-full rounded-md" : "max-h-[70vh] w-full rounded-md"}
              />
              {at > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="absolute top-1/2 left-2 -translate-y-1/2 bg-background/80"
                  aria-label="Previous photo"
                  onClick={() => setAt(at - 1)}
                >
                  <ChevronLeftIcon />
                </Button>
              ) : null}
              {at < last ? (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="absolute top-1/2 right-2 -translate-y-1/2 bg-background/80"
                  aria-label="Next photo"
                  onClick={() => setAt(at + 1)}
                >
                  <ChevronRightIcon />
                </Button>
              ) : null}
              {last > 0 ? (
                <span className="absolute right-2 bottom-2 rounded-md bg-background/80 px-1.5 text-xs tabular-nums" aria-live="polite">
                  {at + 1} of {set.length}
                </span>
              ) : null}
            </div>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" size="lg" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
