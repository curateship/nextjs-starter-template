import * as React from "react"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Loader2Icon } from "lucide-react"

import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { titleHere } from "@/lib/api/directory/page-title"
import { keepPropertyUp, loadKeepLink, type KeepLink } from "@/lib/api/real-estate/public"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

type KeepSearch = { p?: string; t?: string }

const text = (value: unknown, max: number) => (typeof value === "string" && value.length <= max ? value : undefined)

function readKeepSearch(search: Record<string, unknown>): KeepSearch {
  return { p: text(search.p, 36), t: text(search.t, 200) }
}

const keepErrorMessage = () => "That did not work. Please try again."

/**
 * The page the reminder email's `Keep it up` link opens (task real-estate/01,
 * Part 7). Opening it changes nothing, because email scanners open links too:
 * the days are added only by the page's one button. A link that was already
 * used, or one nobody sent, says so and nothing else.
 */
export const Route = createFileRoute("/real-estate_/keep")({
  validateSearch: readKeepSearch,
  loaderDeps: ({ search }) => readKeepSearch(search),
  loader: async ({ deps }): Promise<KeepLink> =>
    deps.p && deps.t ? loadKeepLink({ p: deps.p, t: deps.t }) : { state: "used" },
  // Private to whoever holds the email, so it is kept out of search engines.
  head: async ({ matches }) => ({ meta: [await titleHere("Keep it up", matches), { name: "robots", content: "noindex" }] }),
  component: KeepRoute,
  errorComponent: DirectoryRouteError,
})

function KeepRoute() {
  const first = Route.useLoaderData()
  const { p, t } = Route.useLoaderDeps()
  const [link, setLink] = React.useState(first)
  const [problem, setProblem] = React.useState("")
  const [run, busy] = useAsyncAction(keepErrorMessage)
  // The two answers that leave the page as it is: a payment to go to, and a refusal in words.
  const shown = link.state === "pay" || link.state === "problem" ? first : link

  const keep = async () => {
    if (!p || !t) return
    const answer = await keepPropertyUp({ p, t })
    if (answer.state === "pay") {
      // Stripe's own page. The days are added when the payment arrives.
      window.location.assign(answer.url)
      return
    }
    setProblem(answer.state === "problem" ? answer.words : "")
    setLink(answer)
  }

  return (
    <DirectoryFrame>
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle as="h1">
            {shown.state === "ready" || shown.state === "kept" ? shown.title : "This link has been used"}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm">
          {shown.state === "ready" ? (
            <>
              <p>
                It ends on {shown.endDay}. Keeping it up adds {shown.days} days, so it stays on the site until{" "}
                {shown.newEndDay}.
                {shown.price ? ` That costs ${shown.price}, paid on the next page.` : ""}
              </p>
              {problem ? (
                <p role="alert" className="text-destructive">
                  {problem}
                </p>
              ) : null}
              <div>
                <Button type="button" disabled={busy} onClick={() => void run(keep)}>
                  {busy ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
                  {shown.price ? `Keep it up for ${shown.price}` : "Keep it up"}
                </Button>
              </div>
            </>
          ) : shown.state === "kept" ? (
            <p role="status">It stays on the site until {shown.newEndDay}.</p>
          ) : (
            <p role="status">
              The property was already kept up, or it has sold, been rented or been taken down. There is nothing more
              to do here.
            </p>
          )}
          <div>
            <Button asChild variant="outline">
              <Link to="/real-estate" search={{}}>
                See the Real estate page
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </DirectoryFrame>
  )
}
