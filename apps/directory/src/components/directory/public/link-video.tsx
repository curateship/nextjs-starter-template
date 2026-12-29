import * as React from "react"
import { ExternalLinkIcon, PlayIcon } from "lucide-react"

import { focusRing } from "@/lib/layout/focus-ring"
import { VIDEO_SITE_LABEL, type VideoLink } from "@/lib/notes/video-links"
import { cn } from "@/lib/utils"

/**
 * A YouTube, TikTok or Instagram video on a public page: a still with a play
 * button, and the player only once it is clicked, so the page opens fast and
 * nothing is loaded from the video's site until the visitor asks. The player's
 * address comes from `readVideoLink`, never from what was pasted.
 *
 * A property's video tour (real-estate/01, Part 5) and a video in a post
 * (posts/01, Parts 12 and 22) are both this.
 */
export function LinkVideo({
  video,
  name = "video",
  play = "Play",
  still,
  className,
}: {
  video: VideoLink
  /** What it is, for a screen reader: "video tour". */
  name?: string
  play?: string
  /** A picture to show before it plays, in place of the site's own. */
  still?: string
  className?: string
}) {
  const [playing, setPlaying] = React.useState(false)
  const site = VIDEO_SITE_LABEL[video.site]
  // YouTube is wide; TikTok and Instagram are tall.
  const tall = video.site !== "youtube"
  const shape = cn("w-full", tall ? "aspect-[9/16]" : "aspect-video")
  const picture = still || video.stillUrl
  return (
    <div className={cn("grid w-full gap-2", tall && "max-w-80", className)}>
      {playing ? (
        <iframe
          src={video.playerUrl}
          title={`${site} ${name}`}
          className={cn(shape, "rounded-lg border bg-muted")}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
        />
      ) : (
        <button
          type="button"
          aria-label={`Play the ${name} on ${site}`}
          className={cn(
            shape,
            "relative flex cursor-pointer items-center justify-center overflow-hidden rounded-lg border bg-muted",
            focusRing
          )}
          onClick={() => setPlaying(true)}
        >
          {picture ? <img src={picture} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" /> : null}
          <span className="relative flex items-center gap-2 rounded-full bg-background/90 px-3 py-1.5 text-sm font-medium">
            <PlayIcon className="size-4" aria-hidden="true" />
            {play}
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
