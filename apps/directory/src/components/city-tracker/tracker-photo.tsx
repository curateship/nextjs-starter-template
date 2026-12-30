import * as React from "react"

import { TrackerKindIcon } from "@/components/city-tracker/tracker-icon"
import { TRACKER_STATUS_COLORS, type TrackerFace } from "@/lib/city-tracker/tracker-fields"
import { photoFocusStyle } from "@/lib/directory-people/person-photo"
import { LISTING_TYPE_COLOR_CHIPS } from "@/lib/directory/listing-types"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { cn } from "@/lib/utils"

/**
 * A place's photo, or its kind's icon on its status's colour (task
 * city-tracker/01, Parts 26 and 30). `className` gives the size and the shape.
 * It says nothing to a screen reader: the name and the status are always
 * written beside it.
 */
export function TrackerPhoto({
  place,
  sizes,
  eager = false,
  iconClassName = "size-1/3",
  className,
}: {
  place: TrackerFace
  /** How wide it is drawn, for picking a smaller copy: "28px". */
  sizes: string
  eager?: boolean
  iconClassName?: string
  className: string
}) {
  // A photo that can't be read gives way to the icon, and a new one is tried again.
  const [broken, setBroken] = React.useState<string | null>(null)
  if (place.photo && broken !== place.photo) {
    return (
      <img
        src={place.photo}
        srcSet={mediaImageSrcSet(place.photo)}
        sizes={sizes}
        alt=""
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        onError={() => setBroken(place.photo)}
        className={cn("shrink-0 bg-muted object-cover", className)}
        style={photoFocusStyle(place.photoFocus)}
      />
    )
  }
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center",
        LISTING_TYPE_COLOR_CHIPS[TRACKER_STATUS_COLORS[place.status ?? "closed"]],
        className
      )}
    >
      <TrackerKindIcon icon={place.kind?.icon ?? "building"} className={iconClassName} />
    </span>
  )
}
