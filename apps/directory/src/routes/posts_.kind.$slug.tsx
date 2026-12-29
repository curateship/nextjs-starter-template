import { createFileRoute } from "@tanstack/react-router"

import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { PostsListPage } from "@/components/posts/public/posts-list-page"
import { requirePageVisible } from "@/lib/api/content/pages"
import { forwardOldAddress } from "@/lib/api/directory/old-addresses"
import { loadPostKindPage } from "@/lib/api/posts/public"
import { directoryDescription, directoryHead, directoryTitle } from "@/lib/directory/public-seo"
import { readPublicPostsSearch, type PublicPostsSearch } from "@/lib/posts/public-posts-search"

/**
 * One kind of post at /posts/kind/<address> (task posts/01, Part 55), such as
 * every Best of. It follows the Posts page's switch, and there is no page
 * while the kind has no published post.
 */
export const Route = createFileRoute("/posts_/kind/$slug")({
  validateSearch: (search: Record<string, unknown>): PublicPostsSearch => ({ ...readPublicPostsSearch(search), kind: undefined }),
  loaderDeps: ({ search: { kind: _kind, ...rest } }) => rest,
  loader: async ({ params, deps }) => {
    const [, page] = await Promise.all([requirePageVisible("/posts"), loadPostKindPage({ ...deps, slug: params.slug })])
    if (!page) return forwardOldAddress("post-kind", params.slug)
    return page
  },
  head: ({ loaderData }) => {
    if (!loaderData?.kind) return {}
    const { kind, pageName, site } = loaderData
    return directoryHead(
      directoryTitle(kind.name, pageName, site.name),
      directoryDescription(`${kind.name}: posts from ${site.name}.`)
    )
  },
  component: KindRoute,
  errorComponent: DirectoryRouteError,
})

function KindRoute() {
  const navigate = Route.useNavigate()
  const { slug } = Route.useParams()
  return (
    <PostsListPage
      data={Route.useLoaderData()}
      search={Route.useSearch()}
      path={`/posts/kind/${slug}`}
      onSearch={(search) => void navigate({ search })}
    />
  )
}
