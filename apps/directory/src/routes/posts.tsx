import { createFileRoute, notFound } from "@tanstack/react-router"

import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { PostsListPage } from "@/components/posts/public/posts-list-page"
import { requirePageVisible } from "@/lib/api/content/pages"
import { loadPosts } from "@/lib/api/posts/public"
import { directoryDescription, directoryHead, directoryTitle } from "@/lib/directory/public-seo"
import { readPublicPostsSearch } from "@/lib/posts/public-posts-search"

/**
 * The Posts page: this site's published posts, featured ones first and then
 * the newest, a page at a time. Drafts are never selected, so they are not on
 * any page of it. The site can call the page something else, such as Stories.
 */
export const Route = createFileRoute("/posts")({
  validateSearch: readPublicPostsSearch,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const [, list] = await Promise.all([requirePageVisible("/posts"), loadPosts(deps)])
    if (!list) throw notFound()
    return list
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { pageName, pageLine, site } = loaderData
    return directoryHead(
      directoryTitle(pageName, site.name),
      directoryDescription(pageLine, `The latest posts from ${site.name}.`)
    )
  },
  component: PostsRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
})

function PostsRoute() {
  const navigate = Route.useNavigate()
  return (
    <PostsListPage
      data={Route.useLoaderData()}
      search={Route.useSearch()}
      path="/posts"
      onSearch={(search) => void navigate({ search })}
    />
  )
}
