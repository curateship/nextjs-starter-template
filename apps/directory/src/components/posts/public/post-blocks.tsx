import * as React from "react"
import { Link } from "@tanstack/react-router"
import { ChevronRightIcon } from "lucide-react"

import { LinkVideo } from "@/components/directory/public/link-video"
import { ListingCard } from "@/components/directory/public/listing-grid"
import { WrittenPageBody } from "@/components/pages/written-page-body"
import { PictureWords } from "@/components/posts/public/picture-credit"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import type { PublicListingCard } from "@/lib/api/directory/public"
import { publicCardHover } from "@/lib/layout/card-hover"
import { focusRing } from "@/lib/layout/focus-ring"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { readVideoLink } from "@/lib/notes/video-links"
import {
  POST_BOX_NODE,
  POST_BUTTON_NODE,
  POST_GALLERY_NODE,
  POST_IMAGE_NODE,
  POST_QUESTION_NODE,
  POST_TABLE_NODE,
  POST_VIDEO_NODE,
  type PostOnlyBlock,
  type PostPicture,
  type PostSignUpBlock,
} from "@/lib/posts/post-blocks"
import type { WrittenPageNode } from "@/lib/pages/written-page-body"
import { cn } from "@/lib/utils"

/**
 * The blocks only a post may hold, as readers see them (task posts/01, Parts
 * 12 to 16). Like the shell's written page, each is built from stored values
 * and never from a string of markup.
 */

/** Opens one of the post's pictures large. Absent where there is no viewer. */
export type OpenPicture = (picture: PostPicture) => void

/** Written words inside a box, an answer or a cell. */
const inner = (content: WrittenPageNode[] | undefined): WrittenPageNode => ({ type: "doc", content: content ?? [] })

export function PostOnlyBlockView({
  block,
  onOpenPicture,
}: {
  block: Exclude<PostOnlyBlock, PostSignUpBlock>
  onOpenPicture?: OpenPicture
}) {
  switch (block.type) {
    case POST_IMAGE_NODE:
      return (
        <figure className="grid gap-1.5">
          <PictureButton
            picture={block.attrs}
            onOpen={onOpenPicture}
            sizes="(min-width: 768px) 44rem, 100vw"
            className="w-full"
          />
          <Caption picture={block.attrs} />
        </figure>
      )
    case POST_GALLERY_NODE: {
      const { images } = block.attrs
      return (
        <ul
          aria-label="Photos"
          // Two, and four, sit two across. Anything else is three.
          className={cn("grid grid-cols-2 gap-2", images.length !== 2 && images.length !== 4 && "sm:grid-cols-3")}
        >
          {images.map((picture, index) => (
            <li key={`${index}-${picture.src}`}>
              <figure className="grid gap-1.5">
                <PictureButton
                  picture={picture}
                  onOpen={onOpenPicture}
                  sizes="(min-width: 768px) 24rem, 50vw"
                  className="aspect-square w-full object-cover"
                />
                <Caption picture={picture} />
              </figure>
            </li>
          ))}
        </ul>
      )
    }
    case POST_VIDEO_NODE: {
      const video = readVideoLink(block.attrs.url)
      if (!video) return null
      return (
        <figure className="grid gap-1.5">
          <LinkVideo video={video} />
          {block.attrs.caption ? (
            <figcaption className="text-xs text-muted-foreground">{block.attrs.caption}</figcaption>
          ) : null}
        </figure>
      )
    }
    case POST_QUESTION_NODE: {
      const [title, answer] = block.content
      return (
        <details className="group border-b pb-3">
          <summary
            className={cn(
              "flex cursor-pointer list-none items-start gap-2 rounded-sm font-semibold [&::-webkit-details-marker]:hidden",
              focusRing
            )}
          >
            <ChevronRightIcon
              aria-hidden="true"
              className="mt-1 size-4 shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none"
            />
            <span className="min-w-0 wrap-anywhere">
              <WrittenPageBody body={inner([{ type: "paragraph", content: title.content }])} />
            </span>
          </summary>
          <div className="pt-2 pl-6">
            <WrittenPageBody body={inner(answer.content)} />
          </div>
        </details>
      )
    }
    case POST_BOX_NODE:
      return (
        <aside className="rounded-lg bg-muted p-4">
          <WrittenPageBody body={inner(block.content)} />
        </aside>
      )
    case POST_BUTTON_NODE: {
      const { label, href } = block.attrs
      return (
        <div>
          <Button asChild className="h-auto min-h-8 max-w-full whitespace-normal">
            <a href={href} rel="noreferrer nofollow">
              {label}
            </a>
          </Button>
        </div>
      )
    }
    case POST_TABLE_NODE:
      return (
        // The table scrolls in its own box on a phone, never the page. The box
        // takes the keyboard, so somebody without a pointer can scroll it too.
        <div
          role="region"
          aria-label="Table"
          tabIndex={0}
          className={cn("max-w-full overflow-x-auto rounded-sm", focusRing)}
        >
          <table className="w-full min-w-max text-left md:min-w-full">
            <tbody>
              {block.content.map((row, rowIndex) => (
                <tr key={rowIndex} className="border-b">
                  {row.content.map((cell, cellIndex) => {
                    const Cell = cell.type === "tableHeader" ? "th" : "td"
                    return (
                      <Cell
                        key={cellIndex}
                        scope={cell.type === "tableHeader" ? (rowIndex === 0 ? "col" : "row") : undefined}
                        className={cn(
                          "max-w-72 py-2.5 pr-4 align-top last:pr-0",
                          cell.type === "tableHeader" && "font-semibold"
                        )}
                      >
                        <WrittenPageBody body={inner(cell.content)} />
                      </Cell>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
  }
}

function Caption({ picture }: { picture: PostPicture }) {
  if (!picture.caption && !picture.credit) return null
  return (
    <figcaption>
      <PictureWords {...picture} className="text-muted-foreground" />
    </figcaption>
  )
}

/** A picture that opens large when it is clicked. */
export function PictureButton({
  picture,
  onOpen,
  sizes,
  className,
  style,
  eager = false,
}: {
  picture: PostPicture
  onOpen?: OpenPicture
  sizes: string
  className: string
  style?: React.CSSProperties
  /** The cover opens the page, so it doesn't wait for the scroll. */
  eager?: boolean
}) {
  const words = picture.alt || picture.caption
  const image = (
    <img
      src={picture.src}
      srcSet={mediaImageSrcSet(picture.src)}
      sizes={sizes}
      alt={words}
      loading={eager ? undefined : "lazy"}
      decoding="async"
      className={cn("rounded-lg", className)}
      style={style}
    />
  )
  if (!onOpen) return image
  return (
    <button
      type="button"
      aria-label={words ? `See the photo large: ${words}` : "See the photo large"}
      onClick={() => onOpen(picture)}
      className={cn("block w-full cursor-zoom-in rounded-lg", focusRing)}
    >
      {image}
    </button>
  )
}

/** A listing in a post: the directory's own card, or one row with a small photo (Part 16). */
export function PostListingCardView({
  listing,
  small,
  number,
}: {
  listing: PublicListingCard
  small: boolean
  /** Its place among the numbered cards readers can see, or null. */
  number: number | null
}) {
  if (!small) {
    return (
      <div className="relative w-full sm:max-w-sm">
        {number === null ? null : (
          // Half off the corner, clear of the category and the rating.
          <CardNumber number={number} className="absolute -top-2 -left-2 z-10 shadow-sm" />
        )}
        <ListingCard listing={listing} />
      </div>
    )
  }
  const about = [listing.category?.name, listing.address].filter(Boolean).join(" · ")
  return (
    <Card className={cn("relative w-full flex-row items-stretch gap-0 overflow-hidden py-0", publicCardHover)}>
      {listing.featuredImage ? (
        <img
          src={listing.featuredImage}
          srcSet={mediaImageSrcSet(listing.featuredImage)}
          sizes="104px"
          alt=""
          loading="lazy"
          className="w-24 shrink-0 self-stretch object-cover sm:w-28"
        />
      ) : null}
      <div className="grid min-h-20 min-w-0 flex-1 content-center gap-1 p-3">
        <p className="flex items-center gap-2 text-base leading-snug font-semibold">
          {number === null ? null : <CardNumber number={number} />}
          <Link
            to="/directory/$slug"
            params={{ slug: listing.slug }}
            search={{}}
            className={cn("min-w-0 wrap-anywhere after:absolute after:inset-0", focusRing)}
          >
            {listing.title}
          </Link>
        </p>
        {about ? <p className="text-sm text-muted-foreground">{about}</p> : null}
      </div>
    </Card>
  )
}

function CardNumber({ number, className }: { number: number; className?: string }) {
  return (
    <span
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground text-xs font-semibold text-background tabular-nums",
        className
      )}
    >
      {number}
    </span>
  )
}
