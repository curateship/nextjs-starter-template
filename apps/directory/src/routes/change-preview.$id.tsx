import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router"
import { EyeIcon } from "lucide-react"

import { ListingPage } from "@/components/directory/public/listing-page"
import { routeErrorComponent } from "@/components/shell/route-error"
import { Button } from "@/components/ui/button"
import { getClaimErrorMessage } from "@/lib/api/directory/claims"
import { loadChangePreview } from "@/lib/api/directory/public"
import { directoryTitle } from "@/lib/directory/public-seo"

/**
 * A listing as visitors would see it with its owner's waiting change made
 * (task directory/52, Part 23). Only that owner and the site's admins can open
 * it: the read checks on the server, and never uses the public page cache.
 * Answered or taken back, a change has no preview.
 */
export const Route = createFileRoute("/change-preview/$id")({
  loader: async ({ params, location }) => {
    const page = await loadChangePreview(params.id).catch((error: unknown) => {
      if (error instanceof Error && error.message === "AUTH_REQUIRED") {
        throw redirect({ to: "/login", search: { redirect: location.href }, replace: true })
      }
      throw error
    })
    if (!page) throw notFound()
    return { ...page, requestId: params.id }
  },
  staleTime: 0,
  gcTime: 0,
  head: ({ loaderData }) => ({
    meta: [
      { title: directoryTitle(loaderData?.listing.title || "Listing", "Preview") },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PreviewRoute,
  errorComponent: routeErrorComponent(getClaimErrorMessage),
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
        <p className="min-w-0 flex-1 font-medium">This is the page with the change made. It is not on the site until an admin approves it.</p>
        <Button asChild size="sm" variant="outline" className="text-foreground">
          {page.mine ? (
            <Link to="/my/business/listing" search={{ listing: page.listing.id }}>
              Back to your listing
            </Link>
          ) : (
            <Link to="/admin/listings" search={{ section: "changes", open: page.requestId }}>
              Back to Admin
            </Link>
          )}
        </Button>
      </div>
      <ListingPage data={page} preview />
    </>
  )
}
