import { createFileRoute, notFound } from "@tanstack/react-router"

import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { PostPropertyForm } from "@/components/real-estate/public/post-property-form"
import { PublicTitleBand } from "@/components/shared/public-title-band"
import { requirePageVisible } from "@/lib/api/content/pages"
import { loadPostPropertyForm } from "@/lib/api/real-estate/posting"
import { directoryDescription, directoryHead, directoryTitle } from "@/lib/directory/public-seo"

/**
 * The public form an owner or a landlord posts a property through (task
 * real-estate/01, Part 13).
 *
 * It follows two switches, and both have to be on: this page's own and the
 * Real estate page's. It is also off while the site has no price for a
 * property or no Stripe keys, because everybody here pays from their first
 * one. The endpoint behind the form checks all of that again.
 */
export const Route = createFileRoute("/post-a-property")({
  loader: async () => {
    const [, , form] = await Promise.all([
      requirePageVisible("/post-a-property"),
      requirePageVisible("/real-estate"),
      loadPostPropertyForm(),
    ])
    if (!form) throw notFound()
    return form
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    return directoryHead(
      directoryTitle("Post a property", loaderData.siteName),
      directoryDescription("", `Post a property for sale or for rent on ${loaderData.siteName}. Each one is read before it goes up.`)
    )
  },
  component: PostPropertyRoute,
  errorComponent: DirectoryRouteError,
})

function PostPropertyRoute() {
  const form = Route.useLoaderData()
  return (
    <DirectoryFrame
      hero={
        <PublicTitleBand
          crumbs={
            <DirectoryBreadcrumbs
              crumbs={[{ label: form.siteName, home: true }, { label: "Real estate", realEstate: true }, { label: "Post a property" }]}
              inBand
            />
          }
          title="Post a property"
          intro="For owners and landlords. An agent claims their listing instead, and posts from their dashboard."
        />
      }
    >
      <PostPropertyForm form={form} />
    </DirectoryFrame>
  )
}
