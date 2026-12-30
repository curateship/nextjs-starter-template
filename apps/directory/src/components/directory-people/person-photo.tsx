import * as React from "react"

import { LISTING_TYPE_COLOR_CHIPS, type ListingTypeColor } from "@/lib/directory/listing-types"
import { personInitials, type PhotoFocus } from "@/lib/directory-people/person-fields"
import { photoFocusStyle } from "@/lib/directory-people/person-photo"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { cn } from "@/lib/utils"

export type PhotoOf = {
  firstName: string
  lastName: string
  photo: string
  photoFocus: PhotoFocus
}

/** In light, a chip's letters in these three colours are just under the 4.5 to 1 that small letters need. */
const DARKER_LETTERS: Partial<Record<ListingTypeColor, string>> = {
  orange: "text-orange-800",
  amber: "text-amber-800",
  green: "text-green-800",
}

/**
 * A person's photo, or their initials on their main role's colour (task
 * people/01, Parts 18 and 19). `className` gives the size, the shape and the
 * letters' size. It names nobody to a screen reader: the name is always
 * written beside it.
 */
export function PersonPhoto({
  person,
  color,
  sizes,
  eager = false,
  className,
}: {
  person: PhotoOf
  /** The main role's. Grey for somebody with no role. */
  color?: ListingTypeColor
  /** How wide it is drawn, for picking a smaller copy: "28px". */
  sizes: string
  eager?: boolean
  className: string
}) {
  // A photo that can't be read gives way to the initials, and a new one is tried again.
  const [broken, setBroken] = React.useState<string | null>(null)
  if (person.photo && broken !== person.photo) {
    return (
      <img
        src={person.photo}
        srcSet={mediaImageSrcSet(person.photo)}
        sizes={sizes}
        alt=""
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        onError={() => setBroken(person.photo)}
        className={cn("shrink-0 bg-muted object-cover", className)}
        style={photoFocusStyle(person.photoFocus)}
      />
    )
  }
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center font-medium select-none",
        LISTING_TYPE_COLOR_CHIPS[color ?? "slate"],
        DARKER_LETTERS[color ?? "slate"],
        className
      )}
    >
      {personInitials(person)}
    </span>
  )
}
