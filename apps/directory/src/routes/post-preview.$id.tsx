import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router"
import { EyeIcon } from "lucide-react"

import { PostPage } from "@/components/posts/public/post-page"
import { routeErrorComponent } from "@/components/shell/route-error"
import { Button } from "@/components/ui/button"
import { getPostErrorMessage, loadPostPreview } from "@/lib/api/posts/posts"
import { directoryTitle } from "@/lib/directory/public-seo"

/**
 * An admin's look at a post as readers will see it (task posts/01, Part 7): a
 * draft, or a published post with the change that is waiting.
 *
 * It stands outside the signed-in frame because it is drawn as a public page.
 * What keeps it an admin's is the read itself, which checks for one on the
 * server and never goes through the public page cache.
 */
export const Route = createFileRoute("/post-preview/$id")({
  loader: async ({ params, location }) => {
    const page = await loadPostPreview(params.id).catch((error: unknown) => {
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
  // Read again each time it is opened or gone back to: he has been writing since.
  staleTime: 0,
  gcTime: 0,
  head: ({ loaderData }) => ({
    meta: [
      { title: directoryTitle(loaderData?.post.title || "Post", "Preview") },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PreviewRoute,
  errorComponent: routeErrorComponent(getPostErrorMessage),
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
        <div className="grid min-w-0 flex-1 gap-0.5">
          <p className="font-medium">Only admins can see this.</p>
          {page.notes.map((note) => (
            <p key={note} className="wrap-anywhere">
              {note}
            </p>
          ))}
        </div>
        <Button asChild size="sm" variant="outline" className="text-foreground">
          <Link to="/admin/posts" search={{ open: page.post.id }}>
            Back to Admin
          </Link>
        </Button>
      </div>
      <PostPage page={page} signUp={page.signUp} people={page.people} preview />
    </>
  )
}
