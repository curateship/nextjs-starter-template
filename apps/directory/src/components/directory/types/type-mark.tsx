import type * as React from "react"

import { PropertyChip } from "@/components/shared/property-rows"
import { LISTING_TYPE_COLOR_CHIPS, LISTING_TYPE_COLOR_LABELS, LISTING_TYPE_COLORS, type ListingTypeColor } from "@/lib/directory/listing-types"
import { cn } from "@/lib/utils"

/** A type's icon on its own colour, before its name: the size of a row's picture. */
export function TypeMark({ icon, color }: { icon: React.ReactNode; color: ListingTypeColor }) {
  return (
    <span aria-hidden className={cn("flex size-7 shrink-0 items-center justify-center rounded-md [&_svg]:size-3.5", LISTING_TYPE_COLOR_CHIPS[color])}>
      {icon}
    </span>
  )
}

export function ColorChip({ color, small }: { color: ListingTypeColor; small?: boolean }) {
  return (
    <PropertyChip small={small} className={LISTING_TYPE_COLOR_CHIPS[color]}>
      {LISTING_TYPE_COLOR_LABELS[color]}
    </PropertyChip>
  )
}

export const COLOR_OPTIONS = LISTING_TYPE_COLORS.map((value) => ({ value, label: <ColorChip color={value} /> }))
