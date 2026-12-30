import { createFileRoute } from "@tanstack/react-router"

import { MessagePerson } from "@/components/directory-people/public/message-person"
import { PersonClaimButton } from "@/components/directory-people/public/person-claim-button"
import { PersonPage } from "@/components/directory-people/public/person-page"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { MissingRecord } from "@/components/directory/public/missing-record"
import { requirePageVisible } from "@/lib/api/content/pages"
import { forwardOldAddress } from "@/lib/api/directory/old-addresses"
import { loadPublicPerson } from "@/lib/api/directory-people/public"
import { missingHead } from "@/lib/directory/missing-record"
import { directoryDescription, directoryHead, directoryTitle, personPageShareImage } from "@/lib/directory/public-seo"

/**
 * One person's page at `/people/<address>` (task people/01, Part 8). It
 * follows the People page's own switch. No such address, a draft and another
 * site's person all answer the same not-found page, and an address they used
 * to have forwards.
 */
export const Route = createFileRoute("/people_/$slug")({
  // An invitation's two links: claim the page, or ask for it to come down.
  validateSearch: (search: Record<string, unknown>): { claim?: "start"; report?: "start" } => ({
    ...(search.claim === "start" ? { claim: "start" } : {}),
    ...(search.report === "start" ? { report: "start" } : {}),
  }),
  loader: async ({ params }) => {
    const [, page] = await Promise.all([requirePageVisible("/people"), loadPublicPerson(params.slug)])
    if (!page) return forwardOldAddress("person", params.slug)
    return page
  },
  head: ({ loaderData, match }) => {
    if (!loaderData) return missingHead(match)
    const { person, site, shareImageVersion } = loaderData
    const role = person.roles[0]?.name
    const place = person.places.find((each) => !each.closed)?.name
    return directoryHead(
      directoryTitle(person.name, site.name),
      directoryDescription(person.tagline, [person.name, role, place].filter(Boolean).join(", ")),
      personPageShareImage({ siteUrl: site.url, slug: person.slug, version: shareImageVersion })
    )
  },
  component: PersonRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
  notFoundComponent: MissingRecord,
})

function PersonRoute() {
  const data = Route.useLoaderData()
  const { claim, report } = Route.useSearch()
  const { person, takesMessages, humanCheckSiteKey } = data
  // Afresh for each person: a photo left open belongs to the page it was opened on.
  return (
    <PersonPage
      key={person.id}
      data={data}
      events={data.events}
      posts={data.posts}
      openingNext={data.openingNext}
      takeDown={report === "start"}
      message={takesMessages ? <MessagePerson person={person} humanCheckSiteKey={humanCheckSiteKey} /> : null}
      aside={data.claim ? <PersonClaimButton person={person} door={data.claim} startOpen={claim === "start"} /> : null}
    />
  )
}
