import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { PrinterIcon } from "lucide-react"

import { PurchasesCard } from "@/components/my-dashboard/purchases-card"
import { SpotsOnSale } from "@/components/my-dashboard/spots-on-sale"
import { CopyCodeButton } from "@/components/promotions/public/copy-code-button"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import type { OwnedListing } from "@/lib/api/directory/claims"
import { cancelFeaturedMonthly, getFeaturedErrorMessage } from "@/lib/api/directory/featured"
import type { PromoteData } from "@/lib/api/my-dashboard/owner"
import {
  buildListingBadgeSnippet,
  listingBadgePath,
  LISTING_BADGE_SIZES,
  type ListingBadgeSize,
  type ListingBadgeTheme,
} from "@/lib/directory/listing-badge"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import type { BusinessData } from "@/lib/my-dashboard/business"

/** The Promote entry of the business dashboard: the spots on sale, what was bought, its vote links and its badge. */
export function ListingPromote({
  listing,
  data,
  promote,
}: {
  listing: OwnedListing
  data: BusinessData
  promote: PromoteData
}) {
  const { monthly } = listing.featured
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Featured spots</CardTitle>
          <CardDescription>A featured spot puts you first on a page of {listing.siteName}. You pay on Stripe&apos;s page.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {monthly ? <MonthlyRenewal key={`${monthly.id}:${monthly.renewal}`} spot={monthly} /> : null}
          <SpotsOnSale listing={listing} data={data} promote={promote} />
        </CardContent>
      </Card>
      <PurchasesCard purchases={promote.purchases.filter((purchase) => purchase.listingId === listing.listingId)} />
      <OwnerVotes listing={listing} />
      <ListingBadgeBuilder listing={listing} />
    </>
  )
}

/**
 * A readers' choice vote the listing is on the ballot for, while voting is
 * open: its "Vote for us" link to share and a poster with a QR to print. Both
 * open the award's page with this place already picked (Tyler, 13 Dec 2026: "Vote
 * for us link and QR poster").
 */
function OwnerVotes({ listing }: { listing: OwnedListing }) {
  if (listing.awards.open.length === 0) return null
  return (
    <>
      {listing.awards.open.map((vote) => {
        const inputId = `vote-link-${listing.claimId}-${vote.voteUrl}`
        return (
          <Card key={vote.voteUrl}>
            <CardHeader>
              <CardTitle>Vote for us in {vote.awardTitle}</CardTitle>
              <CardDescription>
                {listing.title} is on the ballot for {vote.questions.join(", ")}. Voting closes {vote.closesText} {vote.zone}. Share
                this link: it opens {vote.awardTitle} with your place already picked.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2">
            <FieldLabel htmlFor={inputId} className="sr-only">
              Your vote link for {vote.awardTitle}
            </FieldLabel>
            <Input id={inputId} readOnly value={vote.voteUrl} onFocus={(event) => event.currentTarget.select()} />
            <div className="flex flex-wrap gap-2">
              <CopyCodeButton code={vote.voteUrl} words="Copy link" failed="The link could not be copied." />
              <Button asChild variant="outline">
                <a href={vote.posterUrl} target="_blank" rel="noopener noreferrer">
                  <PrinterIcon /> Print the poster
                </a>
              </Button>
            </div>
            </CardContent>
          </Card>
        )
      })}
    </>
  )
}

function ListingBadgeBuilder({ listing }: { listing: OwnedListing }) {
  const [size, setSize] = React.useState<ListingBadgeSize>("badge")
  const [theme, setTheme] = React.useState<ListingBadgeTheme>("light")
  // "" is the plain badge; otherwise a Winner or Finalist badge it won.
  const [awardId, setAwardId] = React.useState("")
  const won = listing.awards.badges

  if (!listing.badgesEnabled || listing.status !== "published") {
    return (
      <Card>
        <CardHeader>
        <CardTitle>Website badge</CardTitle>
        <CardDescription>
          {listing.status === "closed"
            ? "This listing is marked closed for good, so it has no badge."
            : listing.status !== "published"
              ? "This badge becomes available when the listing is published."
              : `Badges are turned off on ${listing.siteName}.`}
        </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  const dimensions = LISTING_BADGE_SIZES[size]
  const src = `${listing.siteUrl}${listingBadgePath(listing.listingId, size, theme, awardId || undefined)}`
  const snippet = buildListingBadgeSnippet({
    origin: listing.siteUrl,
    listingId: listing.listingId,
    listingTitle: listing.title,
    siteName: listing.siteName,
    size,
    theme,
    awardId: awardId || undefined,
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>Website badge</CardTitle>
        <CardDescription>Choose a look, then paste the code into your website.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <FieldLabel htmlFor={`badge-size-${listing.claimId}`}>Size</FieldLabel>
          <Select
            value={size}
            onValueChange={(value) => setSize(value as ListingBadgeSize)}
          >
            <SelectTrigger id={`badge-size-${listing.claimId}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="badge">Badge, 260 × 64</SelectItem>
              <SelectItem value="card">Card, 320 × 160</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-2">
          <FieldLabel htmlFor={`badge-theme-${listing.claimId}`}>Theme</FieldLabel>
          <Select
            value={theme}
            onValueChange={(value) => setTheme(value as ListingBadgeTheme)}
          >
            <SelectTrigger id={`badge-theme-${listing.claimId}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="light">Light</SelectItem>
              <SelectItem value="dark">Dark</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {won.length ? (
          <div className="grid gap-2 sm:col-span-2">
            <FieldLabel htmlFor={`badge-award-${listing.claimId}`} hint="A readers' choice award this place won, under its name.">
              Award
            </FieldLabel>
            <Select value={awardId || "none"} onValueChange={(value) => setAwardId(value === "none" ? "" : value)}>
              <SelectTrigger id={`badge-award-${listing.claimId}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No award</SelectItem>
                {won.map((badge) => (
                  <SelectItem key={badge.id} value={badge.id}>
                    {badge.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
      </div>

      <div className="rounded-lg bg-muted/40 p-3">
        <iframe
          src={src}
          width={dimensions.width}
          height={dimensions.height}
          className="block max-w-full border-0"
          title={`${listing.title} badge preview`}
        />
      </div>

      <div className="grid gap-2">
        <FieldLabel htmlFor={`badge-code-${listing.claimId}`}>
          Code to paste
        </FieldLabel>
        <Textarea
          id={`badge-code-${listing.claimId}`}
          rows={3}
          readOnly
          value={snippet}
          onFocus={(event) => event.currentTarget.select()}
        />
        <div>
          <CopyCodeButton code={snippet} words="Copy code" failed="The badge code could not be copied." />
        </div>
      </div>
      </CardContent>
    </Card>
  )
}

/**
 * The monthly spot over the plans: when it renews, and the Cancel
 * renewal button (Tyler's pick, 4 Dec 2026: here, not on Stripe's page). Cancelled, it says when it stops instead.
 */
function MonthlyRenewal({
  spot,
}: {
  spot: NonNullable<OwnedListing["featured"]["monthly"]>
}) {
  const router = useRouter()
  const [asking, setAsking] = React.useState(false)
  const [run, busy] = useAsyncAction(getFeaturedErrorMessage)
  const [openedAt] = React.useState(() => Date.now())
  // The paid month has run out and Stripe has not been paid for the next:
  // it is about to charge, or the card was declined and is being retried.
  const unpaid = spot.renewal === "on" && new Date(spot.paidThrough).getTime() <= openedAt
  const line =
    spot.renewal === "cancelled"
      ? `Featured until ${formatDate(spot.paidThrough)}. It won't renew.`
      : unpaid
        ? `This month's payment hasn't come through yet. Featured until ${formatDate(spot.endsAt)} while Stripe collects it.`
        : `Renews every month. Next payment ${formatDate(spot.paidThrough)}.`
  return (
    <div className="grid gap-2 pt-1">
      <p className="text-sm text-muted-foreground">{line}</p>
      {spot.renewal === "on" ? (
        <div>
          <Button type="button" variant="outline" size="sm" onClick={() => setAsking(true)}>
            Cancel renewal
          </Button>
        </div>
      ) : null}
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Cancel the monthly featured placement?"
        description={
          unpaid
            ? "The placement ends now, and this month's payment won't be taken."
            : `It stays featured until ${formatDate(spot.paidThrough)}, which is already paid for, and you won't be charged again.`
        }
        confirmLabel="Cancel renewal"
        cancelLabel="Keep it"
        destructive
        loading={busy}
        onConfirm={() =>
          void run(async () => {
            await cancelFeaturedMonthly(spot.id)
            // Reloaded before the window shuts, so the card under it already
            // says "It won't renew" when it comes back into view.
            await router.invalidate()
            setAsking(false)
          })
        }
      />
    </div>
  )
}
