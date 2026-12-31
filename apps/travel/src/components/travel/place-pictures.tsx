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
  line: string | null
  rating: number | null
}

/** The heading over one group's pictures. */
export function PicturesHeading({ label, count }: { label: string; count: number }) {
  return (
    <h3 className="px-4 pt-3 text-sm font-medium">
      {label} <span className="font-normal text-muted-foreground tabular-nums">{count}</span>
    </h3>
  )
}

/**
 * Places as pictures (Travel features 11, part 20), on a trip's lists and on
 * the Places dashboard: the photo with the name, the day or the city, and the
 * stars. One with no photo is a plain card with its type's icon. Two across on
 * a phone, and more as there is room.
 */
export function PlacePictures({
  items,
  openId,
  onPick,
  onRightClick,
}: {
  items: readonly PlacePicture[]
  openId: string | undefined
  onPick: (id: string) => void
  onRightClick?: (at: { id: string; x: number; y: number }) => void
}) {
  return (
    <ul className="grid grid-cols-2 gap-3 px-4 pt-2 pb-4 @xl:grid-cols-3 @3xl:grid-cols-4 @5xl:grid-cols-5">
      {items.map(({ id, title, photoUrl, type, line, rating }) => {
        const plain = (
          <span className="flex size-full items-center justify-center bg-muted/60">
            <ActivityTypeIcon type={type} className="size-6" />
          </span>
        )
        return (
          <li key={id} className="min-w-0">
            <button
              type="button"
              {...holdMark(id)}
              aria-current={id === openId ? "true" : undefined}
              className={cn(
                "grid w-full min-w-0 content-start gap-2 rounded-lg border bg-card p-1.5 text-left hover:bg-muted/50 aria-[current]:border-foreground/40",
                focusRing
              )}
              onClick={() => onPick(id)}
              onContextMenu={(event: React.MouseEvent) => {
                if (!onRightClick) return
                event.preventDefault()
                onRightClick({ id, x: event.clientX, y: event.clientY })
              }}
            >
              <span className="block aspect-[4/3] w-full overflow-hidden rounded-md">
                {photoUrl ? <CoverImage lazy small url={photoUrl} className="size-full object-cover" fallback={plain} /> : plain}
              </span>
              <span className="grid min-w-0 gap-0.5 px-1 pb-1">
                <span className="truncate text-sm font-medium">{title}</span>
                <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                  {line ? <span className="truncate">{line}</span> : null}
                  {rating === null ? null : <RatingValue rating={rating} className="shrink-0 text-xs" />}
                </span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
