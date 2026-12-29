import * as React from "react"

import { LinkVideo } from "@/components/directory/public/link-video"
import { PictureWords } from "@/components/posts/public/picture-credit"
import { PictureButton, type OpenPicture } from "@/components/posts/public/post-blocks"
import type { PublicPost } from "@/lib/api/posts/public"
import { usePublicTheme } from "@/lib/branding"
import { readVideoLink } from "@/lib/notes/video-links"
import type { PostPicture } from "@/lib/posts/post-blocks"
import { coverFocusStyle } from "@/lib/posts/post-card"
import { cn } from "@/lib/utils"

/** The cover as one of the post's pictures, first in the large viewer. Null with no photo, or with a video in its place. */
export function coverPicture(post: PublicPost, shown: boolean): PostPicture | null {
  if (!shown || !post.coverImage || readVideoLink(post.coverVideo)) return null
  return { src: post.coverImage, alt: post.title, caption: "", credit: post.coverCredit, creditUrl: post.coverCreditUrl }
}

/** Whether the cover runs the whole width of the page, over everything else. */
export function coverIsFullWidth(post: PublicPost, shown: boolean): boolean {
  return post.coverShape === "full" && coverPicture(post, shown) !== null
}

/** The top of a post: its photo in the shape he picked, or the video that plays in the photo's place (Parts 13, 21 and 22). */
export function PostCover({
  post,
  picture,
  wide,
  onOpenPicture,
}: {
  post: PublicPost
  picture: PostPicture | null
  /** Beside a contents list, or on its own. */
  wide: boolean
  onOpenPicture: OpenPicture
}) {
  const video = readVideoLink(post.coverVideo)
  if (!picture) {
    return video ? <LinkVideo video={video} still={post.coverImage || undefined} className="max-w-3xl" /> : null
  }
  const full = post.coverShape === "full"
  const photo = (
    <PictureButton
      picture={picture}
      onOpen={onOpenPicture}
      eager
      sizes={full ? "100vw" : wide ? "(min-width: 1184px) 784px, (min-width: 1024px) 68vw, 100vw" : "(min-width: 800px) 768px, 100vw"}
      className={cn(
        "w-full object-cover",
        full ? "aspect-[16/10] rounded-none md:aspect-[5/2]" : post.coverShape === "tall" ? "aspect-[3/2] rounded-xl" : "aspect-[3/1] rounded-xl"
      )}
      style={coverFocusStyle(post.coverFocus)}
    />
  )
  const credit = <PictureWords credit={picture.credit} creditUrl={picture.creditUrl} className="text-muted-foreground" />
  if (!full) {
    return (
      <div className="grid gap-1.5">
        {photo}
        {credit}
      </div>
    )
  }
  return (
    <FullWidth>
      {photo}
      {picture.credit ? <div className="mx-auto w-full max-w-6xl px-4 pt-1.5 text-left">{credit}</div> : null}
    </FullWidth>
  )
}

/** Runs both edges of the screen, flush under the header, the way the band on the Posts page does (`public-hero-band.tsx`). */
function FullWidth({ children }: { children: React.ReactNode }) {
  const theme = usePublicTheme()
  const [width, setWidth] = React.useState("100vw")
  React.useEffect(() => {
    // `100vw` counts a scrollbar that takes up room, and would scroll the page sideways.
    const measure = () => setWidth(`${document.documentElement.clientWidth}px`)
    measure()
    window.addEventListener("resize", measure)
    return () => window.removeEventListener("resize", measure)
  }, [])
  return (
    <div className="self-center" style={{ width, marginTop: -theme.mainSpacing }}>
      {children}
    </div>
  )
}
