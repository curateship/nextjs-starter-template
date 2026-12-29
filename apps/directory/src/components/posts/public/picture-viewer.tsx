import * as React from "react"
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react"
import { Dialog as DialogPrimitive } from "radix-ui"

import { PictureWords } from "@/components/posts/public/picture-credit"
import { focusRing } from "@/lib/layout/focus-ring"
import type { PostPicture } from "@/lib/posts/post-blocks"
import { cn } from "@/lib/utils"

/** How far a finger goes sideways before it turns the page. */
const SWIPE_PX = 48

/**
 * One of the post's pictures, large (task posts/01, Part 14): the caption, the
 * credit, "3 of 9", and the way to the others by arrow, arrow key or swipe.
 * Escape and a click beside the picture close it.
 */
export function PictureViewer({
  pictures,
  at,
  onChange,
}: {
  pictures: PostPicture[]
  /** Which one is open, or null for none. */
  at: number | null
  onChange: (at: number | null) => void
}) {
  const picture = at === null ? undefined : pictures[at]
  const many = pictures.length > 1
  const start = React.useRef<number | null>(null)
  const step = (by: number) => {
    if (at !== null && many) onChange((at + by + pictures.length) % pictures.length)
  }
  return (
    <DialogPrimitive.Root open={Boolean(picture)} onOpenChange={(open) => (open ? undefined : onChange(null))}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/90" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 p-4 text-white outline-none"
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") step(-1)
            if (event.key === "ArrowRight") step(1)
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) onChange(null)
          }}
          onTouchStart={(event) => {
            // Two fingers are zooming, not turning the page.
            start.current = event.touches.length === 1 ? event.touches[0]!.clientX : null
          }}
          onTouchEnd={(event) => {
            const moved = start.current === null ? 0 : event.changedTouches[0]!.clientX - start.current
            start.current = null
            if (Math.abs(moved) >= SWIPE_PX) step(moved < 0 ? 1 : -1)
          }}
        >
          <DialogPrimitive.Title className="sr-only">
            {picture?.alt || picture?.caption || "Photo"}
          </DialogPrimitive.Title>
          {picture ? (
            <img
              key={picture.src}
              src={picture.src}
              alt={picture.alt || picture.caption}
              className="max-h-[calc(100svh-9rem)] max-w-full rounded-lg object-contain"
            />
          ) : null}
          {picture ? <PictureWords {...picture} className="max-w-2xl text-center text-sm" /> : null}
          <div className="flex items-center gap-3">
            {many ? <ViewerButton label="Photo before" onClick={() => step(-1)} icon={ChevronLeftIcon} /> : null}
            {many ? (
              <span aria-live="polite" className="min-w-14 text-center text-sm tabular-nums">
                {(at ?? 0) + 1} of {pictures.length}
              </span>
            ) : null}
            {many ? <ViewerButton label="Next photo" onClick={() => step(1)} icon={ChevronRightIcon} /> : null}
            <ViewerButton label="Close" onClick={() => onChange(null)} icon={XIcon} />
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function ViewerButton({ label, onClick, icon: Icon }: { label: string; onClick: () => void; icon: typeof XIcon }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      // 44px, because on a phone these are pressed with a thumb.
      className={cn("flex size-11 cursor-pointer items-center justify-center rounded-md bg-white/15 hover:bg-white/25", focusRing)}
    >
      <Icon className="size-5" aria-hidden="true" />
    </button>
  )
}
