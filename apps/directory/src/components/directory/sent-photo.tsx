import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/** A photo somebody sent in. A click opens it full size in a new tab, to check it before it goes on the site. */
export function SentPhoto({ url, small }: { url: string; /** One of several, or beside its old one. */ small?: boolean }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      aria-label="Open the photo full size"
      className={cn("block overflow-hidden rounded-md border bg-muted/50", small && "size-16", focusRing)}
    >
      <img src={url} alt="" loading="lazy" className={small ? "size-full object-cover" : "aspect-video w-full object-cover"} />
    </a>
  )
}
