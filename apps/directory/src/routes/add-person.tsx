import { createFileRoute, notFound } from "@tanstack/react-router"

import { SuggestPersonForm } from "@/components/directory-people/public/suggest-person-form"
import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { PublicTitleBand } from "@/components/shared/public-title-band"
import { requirePageVisible } from "@/lib/api/content/pages"
import { loadSuggestPersonForm } from "@/lib/api/directory-people/suggestions"
import { directoryDescription, directoryHead, directoryTitle } from "@/lib/directory/public-seo"

/**
 * The public form for suggesting a person (task people/01, Part 52). It needs
 * this page on, the People page on, and the switch in Settings → Directory →
 * People. The endpoint behind the form checks all three again.
 */
export const Route = createFileRoute("/add-person")({
  loader: async () => {
    const [, , form] = await Promise.all([
      requirePageVisible("/add-person"),
      requirePageVisible("/people"),
      loadSuggestPersonForm(),
    ])
    if (!form) throw notFound()
    return form
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    return directoryHead(
      directoryTitle("Suggest a person", loaderData.siteName),
      directoryDescription("", `Suggest somebody for ${loaderData.siteName}, or send in your own details. Each one is read before it goes up.`)
    )
  },
  component: AddPersonRoute,
  errorComponent: DirectoryRouteError,
})

function AddPersonRoute() {
  const form = Route.useLoaderData()
  return (
    <DirectoryFrame
      hero={
        <PublicTitleBand
          crumbs={
            <DirectoryBreadcrumbs
              crumbs={[{ label: form.siteName, home: true }, { label: "People", people: true }, { label: "Suggest a person" }]}
              inBand
            />
          }
          title="Suggest a person"
        />
      }
    >
      <SuggestPersonForm form={form} />
    </DirectoryFrame>
  )
}
