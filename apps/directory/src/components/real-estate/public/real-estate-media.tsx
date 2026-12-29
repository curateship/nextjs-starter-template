import { focusRing } from "@/lib/layout/focus-ring"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { cn } from "@/lib/utils"

/**
 * A property's pictures as a grid: its photos, and its floor plans (task
 * real-estate/01, Parts 1 and 4). A click opens the picture itself, full
 * size, in a new tab, as a listing's gallery does.
 */
export function RealEstatePictures({
  title,
  images,
  one,
  contain = false,
}: {
  title: string
  images: string[]
  /** What one picture is, for its words: "photo", "floor plan". */
  one: string
  /** Floor plans are shown whole, never cropped to the square's shape. */
  contain?: boolean
}) {
  if (!images.length) return null
  return (
    <ul aria-label={`${title}, ${one}s`} className="grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3">
      {images.map((image, index) => (
        <li key={image}>
          <a
            href={image}
            target="_blank"
            rel="noreferrer"
            aria-label={`Open ${one} ${index + 1} of ${title} full size`}
            className={cn("block overflow-hidden rounded-lg border bg-muted", focusRing)}
          >
            <img
              src={image}
              srcSet={mediaImageSrcSet(image)}
              // Two across on a phone, three in the wide column above that.
              sizes="(min-width: 1024px) 240px, (min-width: 768px) 33vw, 50vw"
              alt=""
              loading="lazy"
              decoding="async"
              className={cn("aspect-video w-full", contain ? "object-contain" : "object-cover")}
            />
          </a>
        </li>
      ))}
    </ul>
  )
}
