import { createFileRoute, Link, notFound } from "@tanstack/react-router"

import { PeopleBrowse, type PeopleListLink } from "@/components/directory-people/public/people-browse"
import { SuggestAPerson } from "@/components/directory-people/public/suggest-a-person"
import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { requirePageVisible } from "@/lib/api/content/pages"
import { loadPeoplePage } from "@/lib/api/directory-people/public"
import { readPeoplePageSearch } from "@/lib/directory-people/people-page"
import { directoryDescription, directoryHead, directoryTitle } from "@/lib/directory/public-seo"

/**
 * The People page (task people/01, Parts 8 and 24 to 27): the site's people
 * under a heading for each role, with a search bar, filters, an order and a
 * map. It follows its own switch on the Pages screen, and starts off.
 *
 * Everything picked lives in the address, so a narrowed page can be sent to
 * somebody and survives a reload.
 */
export const Route = createFileRoute("/people")({
  validateSearch: readPeoplePageSearch,
  loaderDeps: ({ search }) => readPeoplePageSearch(search),
  loader: async ({ deps }) => {
    const [, data] = await Promise.all([requirePageVisible("/people"), loadPeoplePage(deps)])
    if (!data) throw notFound()
    return data
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { name } = loaderData.site
    return directoryHead(directoryTitle("People", name), directoryDescription(introFor(name)))
  },
  component: PeopleRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
})

const introFor = (siteName: string) => `The people behind the places on ${siteName}.`

const exact = { exact: true }

/** A link that stays on this page with a new address. */
const ListLink: PeopleListLink = ({ search, ...props }) => (
  <Link to="/people" search={search} activeOptions={exact} {...props} />
)

function PeopleRoute() {
  const data = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()

  return (
    <PeopleBrowse
      data={data}
      search={search}
      path="/people"
      title="People"
      intro={introFor(data.site.name)}
      crumbs={<DirectoryBreadcrumbs inBand crumbs={[{ label: data.site.name, home: true }, { label: "People" }]} />}
      actions={data.takesSuggestions ? <SuggestAPerson /> : null}
      ListLink={ListLink}
      onSearch={(next) => void navigate({ search: next })}
    />
  )
}
