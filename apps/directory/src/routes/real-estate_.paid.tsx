import { createFileRoute, Link, useRouter } from "@tanstack/react-router"

import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { titleHere } from "@/lib/api/directory/page-title"
import { loadPaidPage, type PaidPage } from "@/lib/api/real-estate/posting"

type PaidSearch = { s?: string }

function readPaidSearch(search: Record<string, unknown>): PaidSearch {
  return { s: typeof search.s === "string" && /^cs_(?:test_|live_)?[A-Za-z0-9]{1,240}$/.test(search.s) ? search.s : undefined }
}

/**
 * Where Stripe sends a poster back after paying for a property, or for
 * another stretch of one (task real-estate/01, Part 12). The page asks Stripe
 * whether the payment went through and puts the property up. Stripe's own
 * message does the same when the poster shuts the tab first, and the two
 * together still put it up once.
 */
export const Route = createFileRoute("/real-estate_/paid")({
  validateSearch: readPaidSearch,
  loaderDeps: ({ search }) => readPaidSearch(search),
  loader: async ({ deps }): Promise<PaidPage> => (deps.s ? loadPaidPage(deps.s) : { state: "unknown" }),
  head: async ({ matches }) => ({ meta: [await titleHere("Payment", matches), { name: "robots", content: "noindex" }] }),
  component: PaidRoute,
  errorComponent: DirectoryRouteError,
})

function PaidRoute() {
  const page = Route.useLoaderData()
  const router = useRouter()
  return (
    <DirectoryFrame>
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle as="h1">
            {page.state === "up" ? page.title : page.state === "waiting" ? "The payment is still going through" : "We could not find that payment"}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm">
          {page.state === "up" ? (
            <>
              <p role="status">
                Thanks, the payment arrived. {page.kept ? "It stays on the site" : "It is on the site"} until {page.endDay}.
              </p>
              <div>
                <Button asChild>
                  <a href={page.pageUrl}>See the property</a>
                </Button>
              </div>
            </>
          ) : page.state === "waiting" ? (
            <>
              <p role="status">Some payments take a minute. The property goes up by itself as soon as this one arrives.</p>
              <div>
                <Button type="button" variant="outline" onClick={() => void router.invalidate()}>
                  Check again
                </Button>
              </div>
            </>
          ) : (
            <>
              <p role="status">
                Nothing was changed. If you paid, the property goes up by itself within a few minutes, and we email you
                when it does.
              </p>
              <div>
                <Button asChild variant="outline">
                  <Link to="/real-estate" search={{}}>
                    See the Real estate page
                  </Link>
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </DirectoryFrame>
  )
}
