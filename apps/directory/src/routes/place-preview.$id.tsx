import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router"
import { EyeIcon } from "lucide-react"

import { TrackerPlacePage } from "@/components/city-tracker/public/tracker-place-page"
import { routeErrorComponent } from "@/components/shell/route-error"
import { Button } from "@/components/ui/button"
import { getTrackerErrorMessage } from "@/lib/api/city-tracker/places"
import { loadTrackerPreview } from "@/lib/api/city-tracker/public"
import { directoryTitle } from "@/lib/directory/public-seo"

/**
 * An admin's look at a draft place as visitors will see it (task
 * city-tracker/01, Part 16), the way a draft person is looked at.
 *
 * It stands outside the signed-in frame because it is drawn as a public page.
 * What keeps it an admin's is the read itself, which checks for one on the
 * server and never goes through the public page cache.
 */
export const Route = createFileRoute("/place-preview/$id")({
  loader: async ({ params, location }) => {
    const page = await loadTrackerPreview(params.id).catch((error: unknown) => {
      if (error instanceof Error && error.message === "AUTH_REQUIRED") {
        throw redirect({ to: "/login", search: { redirect: location.href }, replace: true })
      }
      // Anybody else is told there is nothing here.
      if (error instanceof Error && error.message === "FORBIDDEN") throw notFound()
      throw error
    })
    if (!page) throw notFound()
    return page
  },
  // Read again each time it is opened or gone back to: they have been typing since.
  staleTime: 0,
  gcTime: 0,
  head: ({ loaderData }) => ({
    meta: [
      { title: directoryTitle(loaderData?.place.name || "Place", "Preview") },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PreviewRoute,
  errorComponent: routeErrorComponent(getTrackerErrorMessage),
})

function PreviewRoute() {
  const page = Route.useLoaderData()
  return (
    <>
      <div
        role="note"
        className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-amber-100 px-4 py-2.5 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100"
      >
        <EyeIcon className="size-4 shrink-0" aria-hidden="true" />
        <p className="min-w-0 flex-1 font-medium">Only admins can see this.</p>
        <Button asChild size="sm" variant="outline" className="text-foreground">
          <Link to="/admin/city-tracker" search={{ tab: "draft", open: page.place.id }}>
            Back to Admin
          </Link>
        </Button>
      </div>
      <TrackerPlacePage data={page} preview />
    </>
  )
}
