import type * as React from "react"

import { CoverImage } from "@/components/travel/cover-image"
import { holdMark } from "@/components/travel/hold-rows"
import { RatingValue } from "@/components/travel/stars"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import type { ActivityType } from "@/lib/api/travel/types"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

type PlacePicture = {
  id: string
  title: string
  photoUrl: string | null
  type: ActivityType | null | undefined
  /** The day it is on, or its city. */
  line?: string | null
  rating?: number | null
  /** Its page's other pictures, such as more of one activity's, are open with it. */
  open?: boolean
  /** In place of its type's icon, for a picture that is not a place's. */
  icon?: React.ReactNode
  /** Nothing for a right-click on this one. */
  noMenu?: boolean
}

/** The heading over one group's pictures. */
export function PicturesHeading({ label, count, ...props }: { label: string; count: number } & React.ComponentProps<"h3">) {
  return (
    <h3 {...props} className="px-4 pt-3 text-sm font-medium">
      {label} <span className="font-normal text-muted-foreground tabular-nums">{count}</span>
    </h3>
  )
}

/**
 * Places as pictures (Travel features 11, part 20), on a trip's lists and on
 * the Places dashboard: the photo with the name, the day or the city, and the
 * stars. One with no photo is a plain card with its type's icon. Two across on
 * a phone, and more as there is room. The Photos tab of a trip has the same
 * ones (Travel trips 4, part 13). The arrow keys go from one to the next, and
 * up and down a row, through every group around them.
 */
export function PlacePictures({
  items,
  openId,
  onPick,
  onRightClick,
}: {
  items: readonly PlacePicture[]
  openId?: string
  onPick: (id: string) => void
  onRightClick?: (at: { id: string; x: number; y: number }) => void
}) {
  return (
    <ul onKeyDown={stepPictures} className="grid grid-cols-2 gap-3 px-4 pt-2 pb-4 @xl:grid-cols-3 @3xl:grid-cols-4 @5xl:grid-cols-5">
      {items.map(({ id, title, photoUrl, type, line, rating = null, open = id === openId, icon, noMenu }) => {
        const plain = (
          <span className="flex size-full items-center justify-center bg-muted/60">
            {icon ?? <ActivityTypeIcon type={type} className="size-6" />}
          </span>
        )
        return (
          <li key={id} className="min-w-0">
            <button
              type="button"
              data-picture=""
              {...(noMenu ? null : holdMark(id))}
              aria-current={open ? "true" : undefined}
              className={cn(
                "grid w-full min-w-0 content-start gap-2 rounded-lg border bg-card p-1.5 text-left hover:bg-muted/50 aria-[current]:border-foreground/40",
                focusRing
              )}
              onClick={() => onPick(id)}
              onContextMenu={(event: React.MouseEvent) => {
                if (!onRightClick || noMenu) return
                event.preventDefault()
                onRightClick({ id, x: event.clientX, y: event.clientY })
              }}
            >
              <span className="block aspect-[4/3] w-full overflow-hidden rounded-md">
                {photoUrl ? <CoverImage lazy small url={photoUrl} className="size-full object-cover" fallback={plain} /> : plain}
              </span>
              <span className="grid min-w-0 gap-0.5 px-1 pb-1">
                <span className="truncate text-sm font-medium">{title}</span>
                {line || rating !== null ? (
                  <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                    {line ? <span className="truncate">{line}</span> : null}
                    {rating === null ? null : <RatingValue rating={rating} className="shrink-0 text-xs" />}
                  </span>
                ) : null}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

const STEPS: Record<string, { by: -1 | 1; row: boolean }> = {
  ArrowLeft: { by: -1, row: false },
  ArrowRight: { by: 1, row: false },
  ArrowUp: { by: -1, row: true },
  ArrowDown: { by: 1, row: true },
}

/** Moves the keyboard from picture to picture. Up and down go to the nearest one in the next row, whichever group it is in. */
function stepPictures(event: React.KeyboardEvent<HTMLElement>) {
  const step = STEPS[event.key]
  const from = (event.target as Element).closest<HTMLElement>("[data-picture]")
  if (!step || !from || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
  event.preventDefault()
  const around = event.currentTarget.closest("[data-radix-scroll-area-viewport]") ?? event.currentTarget
  const all = [...around.querySelectorAll<HTMLElement>("[data-picture]")]
  const at = all.indexOf(from)
  if (!step.row) return all[at + step.by]?.focus()
  const { top, left } = from.getBoundingClientRect()
  const onward = (step.by > 0 ? all.slice(at + 1) : all.slice(0, at).reverse()).map((each) => ({ each, box: each.getBoundingClientRect() }))
  const next = onward.find(({ box }) => (step.by > 0 ? box.top > top + 1 : box.top < top - 1))
  const row = onward.filter(({ box }) => next && Math.abs(box.top - next.box.top) <= 1)
  const off = (box: DOMRect) => Math.abs(box.left - left)
  row.reduce<(typeof row)[number] | undefined>((best, each) => (best && off(best.box) <= off(each.box) ? best : each), undefined)?.each.focus()
}
