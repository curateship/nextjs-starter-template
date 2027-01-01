import * as React from "react"

import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { focusRing } from "@/lib/layout/focus-ring"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { cn } from "@/lib/utils"

const STEP = 5
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-STEP, 0],
  ArrowRight: [STEP, 0],
  ArrowUp: [0, -STEP],
  ArrowDown: [0, STEP],
}
const within = (value: number) => Math.min(100, Math.max(0, Math.round(value)))

/** The spot every crop keeps in view: a dot dragged on the photo, or moved with the arrow keys. */
export function PhotoFocusPicker({
  url,
  x,
  y,
  start = { x: 50, y: 50 },
  startLabel = "Back to the middle",
  previews,
  onChange,
}: {
  url: string
  x: number
  y: number
  /** Where the dot sits until somebody moves it, and the button that puts it back. */
  start?: { x: number; y: number }
  startLabel?: string
  /** The crops shown below: how wide each one is, and its shape. */
  previews: { label: string; className: string; shape: string }[]
  onChange: (x: number, y: number) => void
}) {
  const box = React.useRef<HTMLDivElement>(null)
  const follow = (event: React.PointerEvent) => {
    const edges = box.current?.getBoundingClientRect()
    if (!edges?.width || !edges.height) return
    onChange(
      within(((event.clientX - edges.left) / edges.width) * 100),
      within(((event.clientY - edges.top) / edges.height) * 100)
    )
  }
  const position = { objectPosition: `${x}% ${y}%` }
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <FieldLabel hint="Every place that crops the photo keeps this spot in view.">Drag the dot to what matters</FieldLabel>
        <div
          ref={box}
          className="relative cursor-crosshair touch-none overflow-hidden rounded-md"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId)
            follow(event)
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) follow(event)
          }}
        >
          {/* Holds room while the photo loads, so a dropdown opens where the whole of it fits. */}
          <img src={url} srcSet={mediaImageSrcSet(url)} sizes="296px" alt="" draggable={false} className="block w-full [aspect-ratio:auto_4/3]" />
          <button
            type="button"
            aria-label={`Focus, ${x}% across and ${y}% down. Move it with the arrow keys.`}
            className={cn(
              "absolute size-6 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-2 border-white bg-black/40 shadow-md",
              focusRing
            )}
            style={{ left: `${x}%`, top: `${y}%` }}
            onKeyDown={(event) => {
              const by = ARROWS[event.key]
              if (!by) return
              event.preventDefault()
              onChange(within(x + by[0]), within(y + by[1]))
            }}
          />
        </div>
      </div>
      <div className="flex items-end gap-3">
        {previews.map((preview) => (
          <figure key={preview.label} className={cn("grid gap-1", preview.className)}>
            <img src={url} alt="" className={cn("w-full object-cover", preview.shape)} style={position} />
            <figcaption className="text-xs text-muted-foreground">{preview.label}</figcaption>
          </figure>
        ))}
      </div>
      {x === start.x && y === start.y ? null : (
        <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => onChange(start.x, start.y)}>
          {startLabel}
        </Button>
      )}
    </div>
  )
}
