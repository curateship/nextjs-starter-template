import { Link } from "@tanstack/react-router"

import { CategoryPill } from "@/components/shared/card-chips"
import { Card, CardContent } from "@/components/ui/card"
import type { PublicPostCard } from "@/lib/api/posts/public"
import { publicCardHover } from "@/lib/layout/card-hover"
import { focusRing } from "@/lib/layout/focus-ring"
import { publicGridColumnsClassName } from "@/lib/layout/grid-columns"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { coverFocusStyle, coverSrcSet, POST_TAG_LABELS, postCardLabel } from "@/lib/posts/post-card"
import type { PostLook } from "@/lib/posts/post-settings"
import { cn } from "@/lib/utils"

/**
 * A list of posts: the Posts page, a kind's, a series', the posts under a
 * category, More to read, and a home page row. Three looks (task posts/01,
 * Part 53): photo cards, rows with a small photo, and titles only.
 *
 * The server writes each date, by the site's own clock, so the server and the
 * browser print the same day and the page never redraws itself after loading.
 */
export function PostGrid({
  posts,
  siteName,
  emptyMessage,
  columns,
  look = "photo",
  lead = false,
  parts = false,
}: {
  posts: PublicPostCard[]
  /** Printed under each photo card, where a byline would be. Posts have no author. */
  siteName: string
  emptyMessage: string
  /** A home page row's own column count. The Posts page names none. */
  columns?: number
  look?: PostLook
  /** The first post is large, with the rest under it (Part 52). */
  lead?: boolean
  /** A series: each post says which part it is in place of its kind. */
  parts?: boolean
}) {
  if (posts.length === 0) {
    return (
      <Card>
        <CardContent>
          <p className="py-6 text-center text-sm text-muted-foreground">{emptyMessage}</p>
        </CardContent>
      </Card>
    )
  }

  const rest = lead ? posts.slice(1) : posts
  const label = (post: PublicPostCard) => (parts ? `Part ${posts.indexOf(post) + 1}` : postCardLabel(post))
  return (
    <div className="flex w-full flex-col" style={{ gap: pageGutter }}>
      {lead ? <LeadPost post={posts[0]!} label={label(posts[0]!)} /> : null}
      {rest.length === 0 ? null : look === "photo" ? (
        <ul
          className={cn("grid w-full", publicGridColumnsClassName(columns, "sm:grid-cols-2 lg:grid-cols-3"))}
          // The site's own gutter from Settings → Styling, the same as every
          // other public grid.
          style={{ gap: pageGutter }}
        >
          {rest.map((post) => (
            <li key={post.id}>
              <PostPhotoCard post={post} label={label(post)} siteName={siteName} />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="grid w-full">
          {rest.map((post) => (
            <PostRow key={post.id} post={post} label={label(post)} photo={look === "row"} summary={parts} />
          ))}
        </ul>
      )}
    </div>
  )
}

/** "4 min read", over the top-right of the photo. */
function ReadTimeChip({ minutes }: { minutes: number }) {
  return (
    <span className="shrink-0 rounded-full bg-foreground/70 px-2.5 py-1 text-xs font-medium text-background">
      {minutes} min read
    </span>
  )
}

/** New for a week, then Updated for a week after an Update (Part 54). */
function PostTagChip({ post }: { post: PublicPostCard }) {
  if (!post.tag) return null
  return (
    <span className="shrink-0 rounded-full bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">
      {POST_TAG_LABELS[post.tag]}
    </span>
  )
}

function PostDate({ post }: { post: PublicPostCard }) {
  return <time dateTime={post.publishedAt.toISOString()}>{post.publishedOn}</time>
}

type PostViewProps = {
  post: PublicPostCard
  /** Its kind, or its category when it has none, or its part of a series. */
  label: string | null
}

/** The first post, large: its photo beside its words, or over them on a phone. */
function LeadPost({ post, label }: PostViewProps) {
  return (
    <Card className={cn("relative w-full gap-0 overflow-hidden py-0 md:flex-row", publicCardHover)}>
      {post.coverImage ? (
        <img
          src={post.coverImage}
          srcSet={coverSrcSet(post.coverImage)}
          sizes="(min-width: 1184px) 700px, (min-width: 768px) 60vw, 100vw"
          alt=""
          className="aspect-[3/2] w-full object-cover md:w-3/5"
          style={coverFocusStyle(post.coverFocus)}
        />
      ) : null}
      <div className="grid flex-1 content-center gap-3 p-5 md:p-7">
        <div className="flex flex-wrap items-center gap-2">
          {label ? <CategoryPill name={label} tone="plain" /> : null}
          <PostTagChip post={post} />
        </div>
        <h2 className="text-2xl leading-snug font-semibold text-pretty wrap-anywhere md:text-3xl">
          <PostTitleLink post={post} />
        </h2>
        {post.summary ? <p className="line-clamp-4 text-sm text-muted-foreground">{post.summary}</p> : null}
        <p className="text-sm text-muted-foreground">
          <PostDate post={post} /> · {post.readMinutes} min read
        </p>
      </div>
    </Card>
  )
}

/** The title is the link, stretched over the whole card, so a click anywhere on it opens the post. */
function PostTitleLink({ post }: { post: PublicPostCard }) {
  return (
    <Link to="/posts/$slug" params={{ slug: post.slug }} className={`after:absolute after:inset-0 ${focusRing}`}>
      {post.title}
    </Link>
  )
}

/** One line of a list: a small photo when the look has one, the title, and what is under it. */
function PostRow({ post, label, photo, summary }: PostViewProps & { photo: boolean; summary: boolean }) {
  return (
    <li className="relative flex items-center gap-4 border-b py-3.5 first:pt-0">
      {photo && post.coverImage ? (
        <img
          src={post.coverImage}
          srcSet={coverSrcSet(post.coverImage)}
          sizes="120px"
          alt=""
          loading="lazy"
          className="aspect-[3/2] w-24 shrink-0 rounded-lg object-cover sm:w-30"
          style={coverFocusStyle(post.coverFocus)}
        />
      ) : null}
      <div className="grid min-w-0 flex-1 gap-0.5">
        <h2 className="text-base leading-snug font-semibold text-pretty wrap-anywhere hover:underline sm:text-lg">
          <PostTitleLink post={post} />
        </h2>
        {summary && post.summary ? <p className="line-clamp-2 text-sm text-muted-foreground">{post.summary}</p> : null}
        <p className="text-sm text-muted-foreground">
          {label ? `${label} · ` : null}
          <PostDate post={post} /> · {post.readMinutes} min read
        </p>
      </div>
      <PostTagChip post={post} />
    </li>
  )
}

function PostPhotoCard({ post, label, siteName }: PostViewProps & { siteName: string }) {
  return (
    <Card
      className={cn(
        `relative w-full ${publicCardHover}`,
        // The photo runs to the card's edges with the title on it, so the card
        // keeps no padding of its own around the picture.
        post.coverImage && "gap-0 py-0"
      )}
    >
      {post.coverImage ? (
        // The link is the card, not the title inside it. Everything on the
        // photo sits in a positioned box at the bottom, and that box is what
        // an overlay on the title was measured against, so the click only
        // worked on a strip two lines tall. Wrapped this way the photo, the
        // shade and the chips are all inside the one link, and the link is
        // what they are positioned against.
        <Link to="/posts/$slug" params={{ slug: post.slug }} className={`relative block ${focusRing}`}>
          <img
            src={post.coverImage}
            srcSet={coverSrcSet(post.coverImage)}
            sizes="(min-width: 640px) 50vw, 100vw"
            alt={post.title}
            loading="lazy"
            className="aspect-[4/5] w-full object-cover"
            style={coverFocusStyle(post.coverFocus)}
          />
          {/*
           * The title is white and the photo under it is whatever was
           * uploaded, so this shade is what makes the words readable rather
           * than the photo happening to be dark. It rises from the bottom and
           * covers rather more than the title, because a two-line one needs
           * the room.
           */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent"
          />
          <div className="absolute inset-x-4 top-4 flex items-start justify-between gap-2">
            <div className="flex min-w-0 gap-1.5">
              {label ? <CategoryPill name={label} /> : null}
              <PostTagChip post={post} />
            </div>
            <ReadTimeChip minutes={post.readMinutes} />
          </div>
          <div className="absolute inset-x-0 bottom-0 grid gap-3 p-4">
            <h2 className="text-lg leading-snug font-semibold text-white">{post.title}</h2>
            {/* No line above the name and the date here. Every line on the
                site follows Settings → Styling → Divider lines, and that
                setting is a faint tint meant for a flat page background: on a
                photograph, under white text, it cannot be seen at all. The
                space does the separating instead. Tyler's call on
                1 Oct 2026, after seeing it. The card with no photo keeps its
                line, because there it is drawn on the card itself. */}
            <div className="flex items-baseline justify-between gap-2 pt-3 text-sm text-white/80">
              <span className="min-w-0 truncate">{siteName}</span>
              <PostDate post={post} />
            </div>
          </div>
        </Link>
      ) : (
        <CardContent className="grid gap-1">
          {/* A post with no photo has nowhere for the chips, so they go above
              the title rather than vanishing, and the summary takes the place
              the picture would have had. */}
          <div className="flex flex-wrap items-center gap-2">
            {label ? <CategoryPill name={label} tone="plain" /> : null}
            <PostTagChip post={post} />
            <ReadTimeChip minutes={post.readMinutes} />
          </div>
          <h2 className="text-lg leading-snug font-semibold">
            <PostTitleLink post={post} />
          </h2>
          {post.summary ? <p className="line-clamp-3 text-sm text-muted-foreground">{post.summary}</p> : null}
          <p className="flex items-baseline justify-between gap-2 border-t pt-3 text-sm text-muted-foreground">
            <span className="min-w-0 truncate">{siteName}</span>
            <PostDate post={post} />
          </p>
        </CardContent>
      )}
    </Card>
  )
}
