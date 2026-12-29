import * as React from "react"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Loader2Icon } from "lucide-react"

import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { titleHere } from "@/lib/api/directory/page-title"
import { cancelViewing, loadViewingCancelLink, type ViewingCancelLink } from "@/lib/api/real-estate/visitor-forms"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

type ViewingSearch = { b?: string; t?: string }

const text = (value: unknown, max: number) => (typeof value === "string" && value.length <= max ? value : undefined)

function readViewingSearch(search: Record<string, unknown>): ViewingSearch {
  return { b: text(search.b, 36), t: text(search.t, 64) }
}

const cancelErrorMessage = () => "That did not work. Please try again."

/**
 * The page the link in a viewing's email opens (task real-estate/01, Part
 * 36). Opening it changes nothing, because email scanners open links too:
 * the booking is cancelled only by the page's one button. A link for a
 * booking that is gone, or one nobody sent, says so and nothing else.
 */
export const Route = createFileRoute("/real-estate_/viewing")({
  validateSearch: readViewingSearch,
  loaderDeps: ({ search }) => readViewingSearch(search),
  loader: async ({ deps }): Promise<ViewingCancelLink> =>
    deps.b && deps.t ? loadViewingCancelLink({ b: deps.b, t: deps.t }) : { state: "gone" },
  // Private to whoever holds the email, so it is kept out of search engines.
  head: async ({ matches }) => ({ meta: [await titleHere("Your viewing", matches), { name: "robots", content: "noindex" }] }),
  component: ViewingRoute,
  errorComponent: DirectoryRouteError,
})

function ViewingRoute() {
  const first = Route.useLoaderData()
  const { b, t } = Route.useLoaderDeps()
  const [link, setLink] = React.useState(first)
  const [run, busy] = useAsyncAction(cancelErrorMessage)

  const cancel = async () => {
    if (!b || !t) return
    setLink(await cancelViewing({ b, t }))
  }

  return (
    <DirectoryFrame>
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle as="h1">{link.state === "gone" ? "This viewing is not booked" : `Your viewing of ${link.title}`}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm">
          {link.state === "ready" ? (
            <>
              <p>You booked {link.when}. Cancelling tells whoever posted the property, and the time opens up again.</p>
              <div>
                <Button type="button" disabled={busy} onClick={() => void run(cancel)}>
                  {busy ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
                  Cancel this viewing
                </Button>
              </div>
            </>
          ) : link.state === "cancelled" ? (
            <p role="status">Your viewing on {link.when} is cancelled. Whoever posted the property has been told.</p>
          ) : link.state === "passed" ? (
            <p role="status">This viewing was {link.when}. Its time has passed, so there is nothing to cancel.</p>
          ) : (
            <p role="status">It was already cancelled, or its time was taken off the property. There is nothing more to do here.</p>
          )}
          <div>
            {link.state === "gone" ? (
              <Button asChild variant="outline">
                <Link to="/real-estate" search={{}}>
                  See the Real estate page
                </Link>
              </Button>
            ) : (
              <Button asChild variant="outline">
                <Link to="/real-estate/$slug" params={{ slug: link.slug }}>
                  See the property
                </Link>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </DirectoryFrame>
  )
}
