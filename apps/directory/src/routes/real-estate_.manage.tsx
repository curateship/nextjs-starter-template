import * as React from "react"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Loader2Icon } from "lucide-react"

import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { titleHere } from "@/lib/api/directory/page-title"
import { loadManagedProperty, manageMyProperty, type ManageAction, type ManagedProperty } from "@/lib/api/real-estate/posting"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { focusRing } from "@/lib/layout/focus-ring"
import { DEAL_LABELS, posterStatusWords } from "@/lib/real-estate/real-estate-fields"
import { showErrorToast } from "@/lib/toast/error-toast"

type ManageSearch = { p?: string; t?: string }

const text = (value: unknown, max: number) => (typeof value === "string" && value.length <= max ? value : undefined)

function readManageSearch(search: Record<string, unknown>): ManageSearch {
  return { p: text(search.p, 36), t: text(search.t, 200) }
}

const manageErrorMessage = () => "That did not work. Please try again."

/**
 * A poster's private page (task real-estate/01, Part 13): where somebody with
 * no account sees how their property stands, pays for it, marks it as sold or
 * rented, takes it down, and withdraws it while it waits. The link in their
 * emails is the only key to it, so the page is kept out of search engines, and
 * a link that no longer works says so and nothing else.
 */
export const Route = createFileRoute("/real-estate_/manage")({
  validateSearch: readManageSearch,
  loaderDeps: ({ search }) => readManageSearch(search),
  loader: async ({ deps }): Promise<ManagedProperty | null> =>
    deps.p && deps.t ? loadManagedProperty({ p: deps.p, t: deps.t }) : null,
  head: async ({ matches }) => ({ meta: [await titleHere("Your property", matches), { name: "robots", content: "noindex" }] }),
  component: ManageRoute,
  errorComponent: DirectoryRouteError,
})

function ManageRoute() {
  const first = Route.useLoaderData()
  const { p, t } = Route.useLoaderDeps()
  const [property, setProperty] = React.useState(first)
  const [ending, setEnding] = React.useState<"done" | "down" | null>(null)
  const [showAsEnded, setShowAsEnded] = React.useState(false)
  const [withdrawing, setWithdrawing] = React.useState(false)
  /** The title of the property just withdrawn. It is gone, and its page says so in place of "no longer works". */
  const [withdrawn, setWithdrawn] = React.useState<string | null>(null)
  /** What is running, so only the clicked button spins. */
  const [doing, setDoing] = React.useState<ManageAction | null>(null)
  const [run, busy] = useAsyncAction(manageErrorMessage)
  const spinner = (action: ManageAction) =>
    busy && doing === action ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null

  const act = (action: ManageAction) => {
    setDoing(action)
    void run(async () => {
      if (!p || !t) return
      const answer = await manageMyProperty({ p, t, action, showAsEnded: action === "done" && showAsEnded })
      if (answer.payUrl) {
        // Stripe's own page. The property goes up when the payment arrives.
        window.location.assign(answer.payUrl)
        return
      }
      setEnding(null)
      setWithdrawing(false)
      if (answer.withdrawn) setWithdrawn(property?.title ?? "Your property")
      setProperty(answer.property)
      if (answer.problem) showErrorToast(answer.problem)
    })
  }

  if (withdrawn !== null) {
    return (
      <DirectoryFrame>
        <Card className="w-full max-w-lg">
          <CardHeader>
            <CardTitle as="h1" className="wrap-anywhere">
              {withdrawn} is withdrawn
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm">
            <p role="status">
              It is deleted with its photos, and it has left the admin's queue. To post it later, send the form again.
            </p>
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
  if (!property) {
    return (
      <DirectoryFrame>
        <Card className="w-full max-w-lg">
          <CardHeader>
            <CardTitle as="h1">This link no longer works</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm">
            <p role="status">
              It may have been replaced by a newer one. Use the link in the latest email about your property, or ask the
              site for a new one.
            </p>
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

  const done = property.deal === "rent" ? "rented" : "sold"
  const Done = property.deal === "rent" ? "Rented" : "Sold"
  return (
    <DirectoryFrame>
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle as="h1">{property.title}</CardTitle>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Badge variant={property.status === "active" ? "secondary" : "outline"}>
              {posterStatusWords(property.status)}
            </Badge>
            <span>{[DEAL_LABELS[property.deal], property.price].filter(Boolean).join(" · ")}</span>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm">
          <div className="grid gap-2" role="status">
            {property.words.map((line) => (
              <p key={line} className="whitespace-pre-wrap">
                {line}
              </p>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {property.status === "unpaid" ? (
              <Button type="button" disabled={busy} onClick={() => act("pay")}>
                {spinner("pay")}
                Pay {property.toPay}
              </Button>
            ) : null}
            {property.status === "waiting" ? (
              <Button type="button" variant="outline" disabled={busy} onClick={() => setWithdrawing(true)}>
                Withdraw
              </Button>
            ) : null}
            {property.status === "draft" ? (
              <Button type="button" disabled={busy} onClick={() => act("resend")}>
                {spinner("resend")}
                Send it again
              </Button>
            ) : null}
            {property.status === "active" ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setShowAsEnded(false)
                    setEnding("done")
                  }}
                >
                  Mark as {done}
                </Button>
                <Button type="button" variant="outline" disabled={busy} onClick={() => setEnding("down")}>
                  Take it down
                </Button>
              </>
            ) : null}
            {property.shownAsEnded ? (
              <Button type="button" variant="outline" disabled={busy} onClick={() => act("hide")}>
                {spinner("hide")}
                Stop showing it as {done}
              </Button>
            ) : null}
          </div>
          {property.pageUrl ? (
            <a href={property.pageUrl} className={`w-fit rounded-sm underline-offset-4 hover:underline ${focusRing}`}>
              See its page
            </a>
          ) : null}
          <p className="text-xs text-muted-foreground">
            Anybody with this page's link can do the same, so keep it to yourself.
          </p>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={ending === "down"}
        onOpenChange={(open) => !open && setEnding(null)}
        title={<WrappedTitle>Take {property.title} down?</WrappedTitle>}
        description={'It leaves the Real estate page at once. Its page then says "No longer available" and drops its photos, floor plans, video and street number.'}
        confirmLabel="Take it down"
        loading={busy}
        onConfirm={() => act("down")}
      />
      <ConfirmDialog
        open={withdrawing}
        onOpenChange={setWithdrawing}
        title={<WrappedTitle>Withdraw {property.title}?</WrappedTitle>}
        description="It is deleted with its photos and leaves the admin's queue. To post it later, you send the form again."
        confirmLabel="Withdraw"
        loading={busy}
        onConfirm={() => act("withdraw")}
      />
      <Dialog open={ending === "done"} onOpenChange={(open) => !busy && !open && setEnding(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Mark {property.title} as {done}?
            </DialogTitle>
            <DialogDescription>It leaves the Real estate page at once.</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-2">
            <div className="flex items-center gap-2">
              <Checkbox
                id="manage-show-as-ended"
                checked={showAsEnded}
                disabled={busy}
                onCheckedChange={(next) => setShowAsEnded(next === true)}
              />
              <Label htmlFor="manage-show-as-ended" className="font-normal">
                Show it as {Done} on the site.
              </Label>
            </div>
            <p className="text-sm text-muted-foreground">
              {showAsEnded
                ? `Its page stays up saying ${Done} and keeps its photos. No price shows there.`
                : 'Unticked, its page says "No longer available" and drops its photos, floor plans, video and street number.'}
            </p>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setEnding(null)}>
              Cancel
            </Button>
            <Button type="button" disabled={busy} onClick={() => act("done")}>
              {spinner("done")}
              Mark as {done}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DirectoryFrame>
  )
}
