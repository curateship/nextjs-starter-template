import type * as React from "react"
import { createFileRoute, Link } from "@tanstack/react-router"

import { PeopleBrowse } from "@/components/directory-people/public/people-browse"
import { SuggestAPerson } from "@/components/directory-people/public/suggest-a-person"
import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { MissingRecord } from "@/components/directory/public/missing-record"
import { requirePageVisible } from "@/lib/api/content/pages"
import { forwardOldAddress } from "@/lib/api/directory/old-addresses"
import { loadPeopleRolePage } from "@/lib/api/directory-people/public"
import { readPeoplePageSearch, type PeoplePageSearch } from "@/lib/directory-people/people-page"
import { ROLE_PAGE_LISTED_FROM } from "@/lib/directory-people/person-roles"
import { missingHead } from "@/lib/directory/missing-record"
import { directoryDescription, directoryHead, directoryTitle } from "@/lib/directory/public-seo"

/**
 * One role's page, such as `/people/role/dentists` (task people/01, Part 28):
 * the People page with the role picked, under the role's own name and
 * introduction. With fewer than three people it opens and asks search engines
 * not to list it. A renamed role's old address forwards.
 */
export const Route = createFileRoute("/people_/role/$slug")({
  validateSearch: readPeoplePageSearch,
  loaderDeps: ({ search }) => readPeoplePageSearch(search),
  loader: async ({ params, deps }) => {
    const [, data] = await Promise.all([requirePageVisible("/people"), loadPeopleRolePage(params.slug, deps)])
    if (!data?.role) return forwardOldAddress("person-role", params.slug)
    return { ...data, role: data.role }
  },
  head: ({ loaderData, match }) => {
    if (!loaderData) return missingHead(match)
    const { role, site, roleTotal } = loaderData
    const head = directoryHead(
      directoryTitle(role.pluralName, site.name),
      directoryDescription(role.intro, `${role.pluralName} on ${site.name}.`)
    )
    return roleTotal < ROLE_PAGE_LISTED_FROM
      ? { ...head, meta: [...head.meta, { name: "robots", content: "noindex, follow" }] }
      : head
  },
  component: PeopleRoleRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
  notFoundComponent: MissingRecord,
})

const exact = { exact: true }

/** A link that stays on this role's page with a new address. */
function ListLink({ search, ...props }: { search: PeoplePageSearch } & Omit<React.ComponentProps<"a">, "href">) {
  const { slug } = Route.useParams()
  return <Link to="/people/role/$slug" params={{ slug }} search={search} activeOptions={exact} {...props} />
}

function PeopleRoleRoute() {
  const data = Route.useLoaderData()
  // A role in the address says nothing here: the page is the role.
  const { role: _role, ...search } = Route.useSearch()
  const navigate = Route.useNavigate()
  const { role, site } = data

  return (
    <PeopleBrowse
      // Another role's page starts with its own search box.
      key={role.slug}
      data={data}
      search={search}
      path={`/people/role/${role.slug}`}
      title={role.pluralName}
      intro={role.intro}
      crumbs={
        <DirectoryBreadcrumbs
          inBand
          crumbs={[{ label: site.name, home: true }, { label: "People", people: true }, { label: role.pluralName }]}
        />
      }
      actions={data.takesSuggestions ? <SuggestAPerson /> : null}
      rolePage
      ListLink={ListLink}
      onSearch={(next) => void navigate({ search: next })}
    />
  )
}
