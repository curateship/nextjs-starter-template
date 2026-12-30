import { createFileRoute } from "@tanstack/react-router"

import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { JsonLd } from "@/components/directory/public/json-ld"
import { EditPostButton } from "@/components/posts/public/edit-post-button"
import { PostPage } from "@/components/posts/public/post-page"
import { requirePageVisible } from "@/lib/api/content/pages"
import { forwardOldAddress } from "@/lib/api/directory/old-addresses"
import { loadPost } from "@/lib/api/posts/public"
import {
  directoryDescription,
  directoryHead,
  directoryTitle,
  postJsonLd,
  postPageShareImage,
} from "@/lib/directory/public-seo"
import { readVideoLink } from "@/lib/notes/video-links"

/**
 * One post's page at /posts/<address>. It follows the Posts page's on/off
 * switch, and is drawn by `post-page.tsx`.
 *
 * No such address, a draft, and another site's post all answer the same
 * not-found page, so a draft cannot be told apart from a post never written.
 */
export const Route = createFileRoute("/posts_/$slug")({
  loader: async ({ params }) => {
    const [, page] = await Promise.all([requirePageVisible("/posts"), loadPost(params.slug)])
    // An address the record used to have forwards to the one it has now.
    if (!page) return forwardOldAddress("post", params.slug)
    return page
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { post, site, shareImageVersion } = loaderData
    return directoryHead(
      directoryTitle(post.seoTitle, site.name),
      directoryDescription(post.seoDescription, `${post.title} on ${site.name}.`),
      postPageShareImage({
        picture: post.coverImage || (readVideoLink(post.coverVideo)?.stillUrl ?? ""),
        siteUrl: site.url,
        slug: post.slug,
        version: shareImageVersion,
      })
    )
  },
  component: PostRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
})

function PostRoute() {
  const page = Route.useLoaderData()
  const { site, post } = page
  return (
    <>
      <JsonLd
        data={postJsonLd({
          siteName: site.name,
          siteUrl: site.url,
          title: post.title,
          slug: post.slug,
          summary: post.seoDescription,
          image: post.coverImage,
          publishedAt: post.publishedAt,
          updatedAt: post.modifiedAt,
        })}
      />
      {/* Keyed, so going from one post to the next starts at its own state. */}
      <PostPage
        key={post.id}
        page={page}
        signUp={page.signUp}
        people={page.people}
        editButton={<EditPostButton href={page.editUrl} />}
      />
    </>
  )
}
