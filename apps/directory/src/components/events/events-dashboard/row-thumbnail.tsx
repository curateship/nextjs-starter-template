import * as React from "react"
import type { LucideIcon } from "lucide-react"

/** The cover before a row's title, 28px, the same as a listing's thumbnail on the Listings row. */
export function RowThumbnail({ url, icon: Icon }: { url: string; icon: LucideIcon }) {
  const [broken, setBroken] = React.useState(false)
  return url && !broken ? (
    <img
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setBroken(true)}
      className="size-7 shrink-0 rounded-md bg-muted object-cover"
    />
  ) : (
    <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
      <Icon className="size-3.5" />
    </span>
  )
}
