import { createFileRoute, Link, notFound } from "@tanstack/react-router"

import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { PublicTitleBand } from "@/components/shared/public-title-band"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { requirePageVisible } from "@/lib/api/content/pages"
import { loadAwards } from "@/lib/api/directory/awards"
import { awardStageLine } from "@/lib/directory/awards"
import { directoryDescription, directoryHead, directoryTitle } from "@/lib/directory/public-seo"
import { publicCardHover } from "@/lib/layout/card-hover"
import { focusRing } from "@/lib/layout/focus-ring"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { cn } from "@/lib/utils"

/**
 * The Awards page: every published readers' choice vote on the site, the ones
 * open now first, then the ones coming up, then the finished ones with their
 * results. A draft is never selected, so it is not here.
 */
export const Route = createFileRoute("/awards")({
  loader: async () => {
    const [, list] = await Promise.all([requirePageVisible("/awards"), loadAwards()])
    if (!list) throw notFound()
    return list
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    return directoryHead(
      directoryTitle(loaderData.words.title, loaderData.site.name),
      directoryDescription(`Readers' choice awards from ${loaderData.site.name}.`)
    )
  },
  component: AwardsRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
})

const STAGE_WORD = { upcoming: "Coming up", open: "Voting now", closed: "Results" } as const

function AwardsRoute() {
  const { site, awards, words } = Route.useLoaderData()
  return (
    <DirectoryFrame
      hero={
        <PublicTitleBand
          crumbs={<DirectoryBreadcrumbs crumbs={[{ label: site.name, home: true }, { label: words.title }]} inBand />}
          title={words.title}
          intro={words.intro || undefined}
        />
      }
    >
      {awards.length === 0 ? (
        <Card>
          <CardContent>
            <p className="py-6 text-center text-sm text-muted-foreground">No awards have been published yet.</p>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid w-full sm:grid-cols-2 lg:grid-cols-3" style={{ gap: pageGutter }}>
          {awards.map((award) => (
            <li key={award.id}>
              <Card className={cn("relative h-full w-full", publicCardHover)}>
                <CardContent className="grid gap-2">
                  <Badge variant="secondary" className="w-fit">
                    {STAGE_WORD[award.stage]}
                  </Badge>
                  <h2 className="font-heading text-lg leading-snug font-medium wrap-anywhere">
                    <Link
                      to="/awards/$slug"
                      params={{ slug: award.slug }}
                      search={{}}
                      className={cn("rounded-sm after:absolute after:inset-0", focusRing)}
                    >
                      {award.title}
                    </Link>
                  </h2>
                  {award.intro ? <p className="line-clamp-3 text-sm text-muted-foreground">{award.intro}</p> : null}
                  <p className="text-sm text-muted-foreground">{awardStageLine(award)}</p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </DirectoryFrame>
  )
}
