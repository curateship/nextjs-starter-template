import { createFileRoute, notFound } from "@tanstack/react-router"

import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { FestivalGrid } from "@/components/events/public/festival-grid"
import { PublicTitleBand } from "@/components/shared/public-title-band"
import { Card, CardContent } from "@/components/ui/card"
import { requirePageVisible } from "@/lib/api/content/pages"
import { loadPublicFestivals } from "@/lib/api/events/public-festivals"
import { directoryDescription, directoryHead, directoryTitle } from "@/lib/directory/public-seo"
import { FESTIVAL_GROUP_LABELS, FESTIVAL_GROUPS } from "@/lib/events/festivals"

/**
 * The Festivals page: every published festival with an event to show, in three
 * groups. On now, Coming up, then Past, and a group with nothing in it is left
 * out. It is not found while the Events page is off, because every link on it
 * would lead to a closed page.
 */
export const Route = createFileRoute("/festivals")({
  loader: async () => {
    const [, , list] = await Promise.all([
      requirePageVisible("/festivals"),
      requirePageVisible("/events"),
      loadPublicFestivals(),
    ])
    if (!list) throw notFound()
    return list
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    return directoryHead(
      directoryTitle(loaderData.words.title, loaderData.site.name),
      directoryDescription(`Festivals and what is on at each, from ${loaderData.site.name}.`)
    )
  },
  component: FestivalsRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
})

function FestivalsRoute() {
  const { site, festivals, words } = Route.useLoaderData()
  const groups = FESTIVAL_GROUPS.map((group) => ({
    group,
    festivals: festivals.filter((festival) => festival.group === group),
  })).filter((each) => each.festivals.length > 0)

  return (
    <DirectoryFrame
      hero={
        <PublicTitleBand
          crumbs={
            <DirectoryBreadcrumbs crumbs={[{ label: site.name, home: true }, { label: words.title }]} inBand />
          }
          title={words.title}
          intro={words.intro || undefined}
        />
      }
    >
      {groups.length ? (
        <div className="flex flex-col gap-10">
          {groups.map((each) => (
            <section key={each.group} className="flex flex-col gap-4">
              <h2 className="text-xl font-semibold">{FESTIVAL_GROUP_LABELS[each.group]}</h2>
              <FestivalGrid festivals={each.festivals} />
            </section>
          ))}
        </div>
      ) : (
        <Card>
          <CardContent>
            <p className="py-6 text-center text-sm text-muted-foreground">
              No festivals have been published yet.
            </p>
          </CardContent>
        </Card>
      )}
    </DirectoryFrame>
  )
}
