import * as React from "react"
import { Link, ScriptOnce } from "@tanstack/react-router"
import { ChevronRightIcon } from "lucide-react"

import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { ListingCustomSections } from "@/components/directory/public/listing-custom-sections"
import { NewsletterBox } from "@/components/newsletter/newsletter-box"
import { PictureViewer } from "@/components/posts/public/picture-viewer"
import { PostBody } from "@/components/posts/public/post-body"
import { PostContents } from "@/components/posts/public/post-contents"
import { coverIsFullWidth, coverPicture, PostCover } from "@/components/posts/public/post-cover"
import { PostGrid } from "@/components/posts/public/post-grid"
import { PostMap } from "@/components/posts/public/post-map"
import { PostShare } from "@/components/posts/public/post-share"
import { PhoneContents, ReadingLine } from "@/components/posts/public/reading"
import { Card, CardContent } from "@/components/ui/card"
import type { PostPageLoad, PublicPost, PublicPostCard, PublicPostPage } from "@/lib/api/posts/public"
import { usePublicHeader } from "@/lib/branding"
import { LISTING_TYPE_COLOR_CHIPS } from "@/lib/directory/listing-types"
import { focusRing } from "@/lib/layout/focus-ring"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { POST_SIGN_UP_NODE, postDocumentPictures } from "@/lib/posts/post-blocks"
import { coverFocusStyle, coverSrcSet } from "@/lib/posts/post-card"
import { postHeadings } from "@/lib/posts/post-headings"
import { placeAnchor, PLACES_AT_A_GLANCE_MIN, placesInPost } from "@/lib/posts/post-places"
import { seeAllPostsText } from "@/lib/posts/post-settings"
import { TEXT_SIZE_VAR, textSizeScript } from "@/lib/posts/text-size"
import { cn } from "@/lib/utils"

/** A button in the corner needs two headings to be worth opening. */
const PHONE_CONTENTS_MIN = 2

/**
 * How a post's words are drawn: a little larger than the rest of the page, in
 * a column about 70 letters wide, at the size the reader picked. The shell's
 * written page sets each block's own size, so each is set again here. The
 * column is measured in letters, so bigger words get a wider one.
 */
const WORDS = cn(
  "[&_p]:text-[1em] [&_p]:leading-[1.7] [&_ul]:text-[1em] [&_ol]:text-[1em] [&_blockquote]:text-[1em]",
  "[&_li]:leading-[1.7] [&_h2]:text-[1.4em] [&_h2]:leading-snug [&_h3]:text-[1.2em] [&_h4]:text-[1.05em]",
  "[&_h2]:pt-2 [&_h3]:pt-1"
)

/**
 * One post, as readers see it (task posts/01, Parts 39 to 48). The public
 * address and an admin's look at a draft both draw this, so what he sees
 * before publishing is what readers get after it.
 */
export function PostPage({
  page,
  signUp,
  people,
  editButton,
  preview = false,
}: {
  page: PublicPostPage
  signUp: PostPageLoad["signUp"]
  people: PostPageLoad["people"]
  editButton?: React.ReactNode
  /** An admin's look: the sign-up box is drawn and takes nothing. */
  preview?: boolean
}) {
  const { site, pageName, shareUrl, post, listingCards, map, showCoverImage, extras, series, previous, next, mostRead, moreToRead } =
    page
  const headings = postHeadings(post.body)
  const cover = coverPicture(post, showCoverImage)
  const fullWidth = coverIsFullWidth(post, showCoverImage)
  const pictures = [...(cover ? [cover] : []), ...postDocumentPictures(post.body)]
  const [openPicture, setOpenPicture] = React.useState<number | null>(null)
  const places = extras.places ? placesInPost(post.body, listingCards) : []
  const words = React.useRef<HTMLDivElement>(null)
  const moreToReadId = React.useId()
  // Where the right column stops when it sticks. A site that keeps its header
  // on screen needs it below that, or its first line is drawn underneath.
  const stickyTop = usePublicHeader().sticky ? "lg:top-24" : "lg:top-4"
  const beside = headings.length > 0 || mostRead.length > 0

  const share = <PostShare title={post.title} url={shareUrl} extras={extras} />
  const box = signUp ? (
    <NewsletterBox
      siteName={site.name}
      heading={signUp.heading}
      line={signUp.line}
      source={`Post: ${post.title}`}
      humanCheckSiteKey={signUp.humanCheckSiteKey}
      inert={preview}
    />
  ) : null
  // A post with the box in its words shows it there only.
  const boxInWords = (post.body.content ?? []).some((block) => block.type === POST_SIGN_UP_NODE)

  const coverView = showCoverImage ? (
    <PostCover
      post={post}
      picture={cover}
      wide={beside}
      onOpenPicture={(picture) => setOpenPicture(pictures.indexOf(picture))}
    />
  ) : null

  const article = (
    <article className="grid gap-6">
      {fullWidth ? null : coverView}
      <header className="grid gap-3">
        <h1 className="text-3xl font-semibold text-pretty wrap-anywhere md:text-4xl">{post.title}</h1>
        <PostFacts post={post} />
        {series && series.of > 1 ? (
          <p className="text-sm">
            Part {series.part} of {series.of} in{" "}
            <Link
              to="/posts/series/$slug"
              params={{ slug: series.slug }}
              className={cn("rounded-sm font-medium underline underline-offset-2", focusRing)}
            >
              {series.title}
            </Link>
          </p>
        ) : null}
        {post.summary ? <p className="max-w-[65ch] text-base text-muted-foreground md:text-lg">{post.summary}</p> : null}
        {share}
        {editButton}
      </header>
      {places.length >= PLACES_AT_A_GLANCE_MIN ? <PlacesAtAGlance places={places} /> : null}
      {map ? <PostMap map={map} /> : null}
      <div
        ref={words}
        className="max-w-[65ch] min-w-0"
        style={{ fontSize: `calc(1.0625rem * var(${TEXT_SIZE_VAR}, 1))` }}
      >
        <PostBody
          body={post.body}
          listingCards={listingCards}
          people={people}
          signUp={box}
          wordsClassName={WORDS}
          onOpenPicture={(picture) => setOpenPicture(pictures.findIndex((each) => each === picture))}
        />
      </div>
      {post.customSections.length ? <ListingCustomSections sections={post.customSections} /> : null}
      <div className="grid gap-6">
        {share}
        {signUp?.atEnd && !boxInWords ? box : null}
        {extras.nextPrevious && (previous || next) ? (
          <Neighbours previous={previous} next={next} inSeries={series !== null} />
        ) : null}
      </div>
    </article>
  )

  return (
    <DirectoryFrame hero={fullWidth ? coverView : undefined}>
      {extras.biggerText ? <ScriptOnce>{textSizeScript}</ScriptOnce> : null}
      {extras.readingLine ? <ReadingLine words={words} /> : null}
      {extras.contentsOnPhone && headings.length >= PHONE_CONTENTS_MIN ? (
        <PhoneContents words={words} headings={headings} />
      ) : null}

      <DirectoryBreadcrumbs
        crumbs={[{ label: site.name, home: true }, { label: pageName, posts: true }, { label: post.title }]}
      />

      {beside ? (
        <div
          className="grid items-start lg:grid-cols-[minmax(0,1.36fr)_minmax(16rem,0.64fr)]"
          // The site's own spacing, like every other gap on a public page.
          style={{ gap: pageGutter }}
        >
          {/* First in the page and second on a wide screen: on a phone with
              no Contents button, the list sits above the post. */}
          <div className={cn("grid content-start lg:sticky lg:order-2", stickyTop)} style={{ gap: pageGutter }}>
            <div className={extras.contentsOnPhone ? "hidden lg:block" : undefined}>
              <PostContents headings={headings} />
            </div>
            {mostRead.length ? <MostRead posts={mostRead} /> : null}
          </div>
          <div className="min-w-0 lg:order-1">{article}</div>
        </div>
      ) : (
        // Nothing beside it, so the post keeps to one column in the middle.
        <div className="mx-auto w-full max-w-3xl">{article}</div>
      )}

      {/* Under both columns, at the page's full width. The server sends three or none. */}
      {moreToRead.length > 0 ? (
        <section className="grid gap-2 md:gap-3" aria-labelledby={moreToReadId}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id={moreToReadId} className="text-lg font-semibold">
              More to read
            </h2>
            <Link to="/posts" search={{}} className={cn("rounded-sm text-sm font-medium hover:underline", focusRing)}>
              {seeAllPostsText(pageName)}
            </Link>
          </div>
          <PostGrid posts={moreToRead} siteName={site.name} emptyMessage="" />
        </section>
      ) : null}

      <PictureViewer pictures={pictures} at={openPicture} onChange={setOpenPicture} />
    </DirectoryFrame>
  )
}

/** Its kind, when it went out, whether it was looked at since, how long it takes, and its categories. */
function PostFacts({ post }: { post: PublicPost }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
      {post.kind ? (
        <Link
          to="/posts/kind/$slug"
          params={{ slug: post.kind.slug }}
          search={{}}
          className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", LISTING_TYPE_COLOR_CHIPS[post.kind.color], focusRing)}
        >
          {post.kind.name}
        </Link>
      ) : null}
      <time dateTime={post.publishedAt.toISOString()}>{post.publishedOn}</time>
      {post.checkedOn ? <span>Checked {post.checkedOn}</span> : post.updatedOn ? <span>Updated {post.updatedOn}</span> : null}
      <span>{post.readMinutes} min read</span>
      {post.categories.map((category) => (
        <Link
          key={category.slug}
          to="/directory/category/$slug"
          params={{ slug: category.slug }}
          search={{}}
          className={cn("rounded-sm hover:text-foreground hover:underline", focusRing)}
        >
          {category.name}
        </Link>
      ))}
    </div>
  )
}

/** The places the post shows, folded away. A line jumps to its card. */
function PlacesAtAGlance({ places }: { places: PublicPostPage["listingCards"] }) {
  return (
    <details className="group max-w-[65ch] rounded-xl border px-4 py-3">
      <summary
        className={cn(
          "flex cursor-pointer list-none items-center gap-2 rounded-sm text-sm font-medium [&::-webkit-details-marker]:hidden",
          focusRing
        )}
      >
        <ChevronRightIcon
          aria-hidden="true"
          className="size-4 shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none"
        />
        The {places.length} places in this post
      </summary>
      <ul className="grid gap-1 pt-3 pl-6">
        {places.map((place) => (
          <li key={place.id} className="text-sm wrap-anywhere">
            <a
              href={`#${placeAnchor(place.slug)}`}
              className={cn("rounded-sm font-medium underline-offset-2 hover:underline", focusRing)}
            >
              {place.title}
            </a>
            {place.neighbourhood ? <span className="text-muted-foreground"> {place.neighbourhood.name}</span> : null}
          </li>
        ))}
      </ul>
    </details>
  )
}

function Neighbours({
  previous,
  next,
  inSeries,
}: Pick<PublicPostPage, "previous" | "next"> & { inSeries: boolean }) {
  return (
    <nav aria-label={inSeries ? "Parts before and after" : "Older and newer posts"} className="grid gap-3 sm:grid-cols-2">
      {previous ? <Neighbour post={previous} label={inSeries ? "Part before" : "Older post"} /> : null}
      {next ? (
        <Neighbour post={next} label={inSeries ? "Next part" : "Newer post"} className="sm:col-start-2 sm:text-right" />
      ) : null}
    </nav>
  )
}

function Neighbour({ post, label, className }: { post: { title: string; slug: string }; label: string; className?: string }) {
  return (
    <Link
      to="/posts/$slug"
      params={{ slug: post.slug }}
      className={cn("grid gap-0.5 rounded-xl border p-4 transition-colors hover:bg-muted", focusRing, className)}
    >
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm font-semibold wrap-anywhere">{post.title}</span>
    </Link>
  )
}

/** Up to five posts read most in the last 7 days, on a wide screen only (Part 47). */
function MostRead({ posts }: { posts: PublicPostCard[] }) {
  return (
    <Card className="hidden lg:flex">
      <CardContent className="grid gap-3">
        <h2 className="text-lg font-semibold">Most read this week</h2>
        <ol className="grid gap-3">
          {posts.map((post) => (
            <li key={post.id} className="relative flex items-center gap-3">
              {post.coverImage ? (
                <img
                  src={post.coverImage}
                  srcSet={coverSrcSet(post.coverImage)}
                  sizes="48px"
                  alt=""
                  loading="lazy"
                  className="size-12 shrink-0 rounded-md object-cover"
                  style={coverFocusStyle(post.coverFocus)}
                />
              ) : null}
              <Link
                to="/posts/$slug"
                params={{ slug: post.slug }}
                className={cn("min-w-0 text-sm font-medium wrap-anywhere after:absolute after:inset-0 hover:underline", focusRing)}
              >
                {post.title}
              </Link>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  )
}
