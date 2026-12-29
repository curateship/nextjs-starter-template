import { createFileRoute } from "@tanstack/react-router"

import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { PostGrid } from "@/components/posts/public/post-grid"
import { PublicTitleBand } from "@/components/shared/public-title-band"
import { requirePageVisible } from "@/lib/api/content/pages"
import { forwardOldAddress } from "@/lib/api/directory/old-addresses"
import { loadPostSeriesPage } from "@/lib/api/posts/public"
import { directoryDescription, directoryHead, directoryTitle } from "@/lib/directory/public-seo"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"

/**
 * One series at /posts/series/<address>: its published parts in order (task
 * posts/01, Part 6). It follows the Posts page's switch, and there is no page
 * while none of its parts is published.
 */
export const Route = createFileRoute("/posts_/series/$slug")({
  loader: async ({ params }) => {
    const [, page] = await Promise.all([requirePageVisible("/posts"), loadPostSeriesPage(params.slug)])
    if (!page) return forwardOldAddress("series", params.slug)
    return page
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { series, site } = loaderData
    return directoryHead(
      directoryTitle(series.title, site.name),
      directoryDescription(series.intro, `${series.title} on ${site.name}.`),
      series.coverImage
    )
  },
  component: SeriesRoute,
  errorComponent: DirectoryRouteError,
})

function SeriesRoute() {
  const { site, pageName, look, series, posts } = Route.useLoaderData()
  return (
    <DirectoryFrame
      hero={
        <PublicTitleBand
          crumbs={
            <DirectoryBreadcrumbs
              crumbs={[{ label: site.name, home: true }, { label: pageName, posts: true }, { label: series.title }]}
              inBand
            />
          }
          title={series.title}
          intro={series.intro || undefined}
          picture={
            series.coverImage ? (
              <img
                src={series.coverImage}
                srcSet={mediaImageSrcSet(series.coverImage)}
                sizes="320px"
                alt=""
                className="aspect-[4/3] w-full max-w-xs rounded-xl object-cover"
              />
            ) : undefined
          }
        />
      }
    >
      <PostGrid posts={posts} siteName={site.name} emptyMessage="" look={look} parts />
    </DirectoryFrame>
  )
}
