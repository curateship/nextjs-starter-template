import { cn } from "@/lib/utils"

/** A grey tile with no border, as Elements and Sounds draw theirs (Tyler's pictures, 20 Dec 2026). */
export const GREY_TILE = "rounded-lg bg-muted"

/** The same tile when the whole of it is one button: it darkens under the pointer. */
export const GREY_TILE_BUTTON = cn(GREY_TILE, "cursor-pointer transition-colors hover:bg-foreground/8")
