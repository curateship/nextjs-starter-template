import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/** What is under a picture: its caption, then "Photo: Jane Lee" (task posts/01, Part 13). Nothing with neither. */
export function PictureWords({
  caption = "",
  credit,
  creditUrl,
  className,
}: {
  caption?: string
  credit: string
  creditUrl: string
  className?: string
}) {
  if (!caption && !credit) return null
  return (
    <span className={cn("block text-xs leading-relaxed wrap-anywhere", className)}>
      {caption}
      {caption && credit ? " " : null}
      {credit ? (
        <span className="opacity-80">
          Photo:{" "}
          {creditUrl ? (
            <a
              href={creditUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className={cn("rounded-sm underline underline-offset-2", focusRing)}
            >
              {credit}
            </a>
          ) : (
            credit
          )}
        </span>
      ) : null}
    </span>
  )
}
