import * as React from "react"
import { ExternalLinkIcon, PlayIcon } from "lucide-react"

import { focusRing } from "@/lib/layout/focus-ring"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { VIDEO_SITE_LABEL, type VideoLink } from "@/lib/notes/video-links"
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

/**
 * A property's video tour (Part 5): a still with a play button, and the
 * player only once it is clicked, so the page opens fast and nothing is
 * loaded from the video's site until the visitor asks. The player's address
 * comes from `readVideoLink`, never from what was pasted.
 */
export function RealEstateVideo({ video }: { video: VideoLink }) {
  const [playing, setPlaying] = React.useState(false)
  const site = VIDEO_SITE_LABEL[video.site]
  // YouTube is wide; TikTok and Instagram are tall.
  const tall = video.site !== "youtube"
  const shape = cn("w-full", tall ? "aspect-[9/16]" : "aspect-video")
  return (
    <div className={cn("grid w-full gap-2", tall && "max-w-80")}>
      {playing ? (
        <iframe
          src={video.playerUrl}
          title={`${site} video tour`}
          className={cn(shape, "rounded-lg border bg-muted")}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
        />
      ) : (
        <button
          type="button"
          aria-label={`Play the video tour on ${site}`}
          className={cn(
            shape,
            "relative flex cursor-pointer items-center justify-center overflow-hidden rounded-lg border bg-muted",
            focusRing
          )}
          onClick={() => setPlaying(true)}
        >
          {video.stillUrl ? (
            <img src={video.stillUrl} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
          ) : null}
          <span className="relative flex items-center gap-2 rounded-full bg-background/90 px-3 py-1.5 text-sm font-medium">
            <PlayIcon className="size-4" aria-hidden="true" />
            Play the tour
          </span>
        </button>
      )}
      {/* A player that will not load still leaves the way to the video. */}
      <a
        href={video.url}
        target="_blank"
        rel="noopener noreferrer"
        className={cn("inline-flex w-fit items-center gap-1.5 rounded-sm text-sm text-muted-foreground hover:underline", focusRing)}
      >
        <ExternalLinkIcon className="size-4" aria-hidden="true" />
        Open on {site}
      </a>
    </div>
  )
}
