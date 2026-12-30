import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import { Loader2Icon, PrinterIcon, StoreIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import {
  MenuLinksFields,
  SocialLinksFields,
} from "@/components/directory/contact-links-fields"
import { BrowseDirectoryButton } from "@/components/directory/browse-directory-button"
import { FeaturedPlansPopover } from "@/components/directory/featured-plans-popover"
import { OwnPersonPageCards, PeopleAtMyListings } from "@/components/directory-people/own-person-page"
import { LeaveUnsentQuestion } from "@/components/directory/leave-unsent-question"
import { ListingViewsPanel } from "@/components/directory/listing-views-panel"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import { rankSentence } from "@/lib/directory/listing-rank"
import { hasNoHours, hasNoPhoto } from "@/lib/directory/needs-work"
import { OwnerEventsCard } from "@/components/events/owner-events"
import { OwnerApplicantsDialog } from "@/components/jobs/owner-applicants-dialog"
import { OwnerJobsCard } from "@/components/jobs/owner-jobs"
import { OwnerPeopleDialog } from "@/components/real-estate/owner-people-dialog"
import { OwnerRealEstateCard } from "@/components/real-estate/owner-real-estate"
import { OwnerDealsCard } from "@/components/promotions/owner-deals"
import { CopyCodeButton } from "@/components/promotions/public/copy-code-button"
import { ImageUpload } from "@/components/shared/image-upload"
import { WeekdayHoursFields } from "@/components/shared/weekday-hours-fields"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { CharacterCount } from "@/components/shared/character-count"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  getClaimErrorMessage,
  proposeListingChange,
  withdrawMyListingChange,
  type OwnedListing,
} from "@/lib/api/directory/claims"
import type { MyPersonPages } from "@/lib/api/directory-people/claims"
import type { OwnerEvents } from "@/lib/api/events/submissions"
import type { OwnerJobs } from "@/lib/api/jobs/owner"
import type { OwnerDeals } from "@/lib/api/promotions/owner"
import type { OwnerProperties } from "@/lib/api/real-estate/owner"
import type { ContactLinks } from "@/lib/directory/contact-links"
import { halfFilledDay, LISTING_WEEKDAY_LABELS, type ListingHours, type ListingWeekday } from "@/lib/directory/listing-details"
import {
  buildListingBadgeSnippet,
  listingBadgePath,
  LISTING_BADGE_SIZES,
  type ListingBadgeSize,
  type ListingBadgeTheme,
} from "@/lib/directory/listing-badge"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import {
  cancelFeaturedMonthly,
  confirmFeatured,
  getFeaturedErrorMessage,
  loadFeaturedPurchase,
  type FeaturedOnSale,
  startFeaturedCheckout,
} from "@/lib/api/directory/featured"
import { formatDate } from "@/lib/format/format-time"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * The listings and the people's pages this account looks after, on every site.
 *
 * **Nothing on this screen changes a public page.** Saving files a request that
 * an admin reads, which the words on the button say out loud — an owner who
 * thought they had edited their page and then found it unchanged would have
 * been misled by a button labelled "Save".
 *
 * The site each listing is on is named, because somebody may look after a café
 * on one and a shop on another, and "The Bakery" on its own would not say which.
 */
export function MyListings({
  listings,
  ownerEvents,
  ownerDeals,
  ownerJobs,
  ownerProperties,
  people,
  onSale,
  directoryOn,
  checkout,
}: {
  listings: OwnedListing[]
  /** The events this account sent for its listings, and each site's rules. */
  ownerEvents: OwnerEvents
  /** The deals this account sent for its listings, and each site's switch. */
  ownerDeals: OwnerDeals
  /** The jobs this account posted at its listings, and each site's switch. */
  ownerJobs: OwnerJobs
  /** The properties this account posted at its listings, and which listings may post. */
  ownerProperties: OwnerProperties
  /** The people whose pages this account looks after, and who at its listings it can say "This is me" about. */
  people: MyPersonPages
  /** Where a featured spot is on sale. A Feature button shows nowhere else. */
  onSale: FeaturedOnSale
  /** This address has a directory to look in, so the empty page can link to it. */
  directoryOn: boolean
  checkout?: {
    featured_session?: string
    featured_checkout?: "cancelled"
    applicants?: string
    /** One of a property's three lists of people, by the property's id. */
    enquiries?: string
    viewings?: string
    applications?: string
  }
}) {
  const navigate = useNavigate()
  const router = useRouter()
  const handled = React.useRef<string | null>(null)
  /** The listings and pages with changes typed into their card and not sent, by claim. */
  const [unsent, setUnsent] = React.useState<ReadonlySet<string>>(new Set())
  const markUnsent = React.useCallback(
    (claimId: string, is: boolean) =>
      setUnsent((was) => {
        if (was.has(claimId) === is) return was
        const next = new Set(was)
        if (is) next.add(claimId)
        else next.delete(claimId)
        return next
      }),
    []
  )

  React.useEffect(() => {
    const sessionId = checkout?.featured_session
    if (!sessionId || handled.current === sessionId) return
    handled.current = sessionId
    void confirmFeatured(sessionId)
      .then(async () => {
        await router.invalidate()
        void navigate({ to: ".", search: {} as never, replace: true })
      })
      .catch((error) => {
        handled.current = null
        showErrorToast(getFeaturedErrorMessage(error))
      })
  }, [checkout?.featured_session, navigate, router])

  React.useEffect(() => {
    if (checkout?.featured_checkout !== "cancelled") return
    toast.info("Checkout was cancelled. Nothing was charged.")
    void navigate({ to: ".", search: {} as never, replace: true })
  }, [checkout?.featured_checkout, navigate])

  if (listings.length + people.pages.length + people.claimable.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>You do not look after any listings yet</CardTitle>
          <CardDescription>
            Find your business in the directory and click &quot;Is this your
            business?&quot; on its page. Once that is approved, it appears here.
          </CardDescription>
        </CardHeader>
        {directoryOn ? <BrowseDirectoryButton /> : null}
      </Card>
    )
  }

  return (
    <div className="grid gap-2 md:gap-3">
      <LeaveUnsentQuestion
        titles={[
          ...people.pages.filter((page) => unsent.has(page.claimId)).map((page) => `${page.name}'s page`),
          ...listings.filter((listing) => unsent.has(listing.claimId)).map((listing) => listing.title),
        ]}
      />
      {people.pages.map((page) => (
        <OwnPersonPageCards
          key={page.claimId}
          page={page}
          featuredOnSale={onSale.personIds.includes(page.personId)}
          onUnsent={markUnsent}
        />
      ))}
      <PeopleAtMyListings people={people.claimable} />
      {listings.map((listing) => (
        <section
          key={listing.claimId}
          aria-label={listing.title}
          className="grid gap-2 md:gap-3"
        >
          {/* With more than one listing the cards of each ran into the
              next listing's with nothing between them. One listing on
              its own needs no heading: its card already opens with the name. */}
          {listings.length > 1 || people.pages.length ? (
            <h2 className="pt-2 text-lg font-semibold first:pt-0">
              {listing.title}
            </h2>
          ) : null}
          <OwnedListingCard
            listing={listing}
            featuredOnSale={onSale.listingIds.includes(listing.listingId)}
            onUnsent={markUnsent}
          />
          <OwnerEventsCard
            listing={listing}
            owner={ownerEvents}
            featuredOnSale={onSale.eventSiteIds.includes(listing.siteId)}
          />
          <OwnerDealsCard
            listing={listing}
            owner={ownerDeals}
            featuredOnSale={onSale.dealSiteIds.includes(listing.siteId)}
          />
          <OwnerJobsCard
            listing={listing}
            owner={ownerJobs}
            onApplicants={(applicants) => void navigate({ to: "/my-listings", search: { applicants } })}
          />
          {/* Only for a listing whose Type the admin ticked, or one that still has properties. */}
          {ownerProperties.mayPost.includes(listing.listingId) || ownerProperties.properties[listing.listingId]?.length ? (
            <OwnerRealEstateCard
              listing={listing}
              owner={ownerProperties}
              featuredOnSale={onSale.propertyIds}
              onPeople={(kind, propertyId) => void navigate({ to: "/my-listings", search: { [kind]: propertyId } })}
            />
          ) : null}
          <ListingViewsPanel
            listingId={listing.listingId}
            listingTitle={listing.title}
          />
        </section>
      ))}
      <OwnerApplicantsDialog
        jobId={checkout?.applicants}
        onClose={() => void navigate({ to: "/my-listings", search: {}, replace: true })}
      />
      <OwnerPeopleDialog
        open={
          checkout?.enquiries
            ? { kind: "enquiries", propertyId: checkout.enquiries }
            : checkout?.viewings
              ? { kind: "viewings", propertyId: checkout.viewings }
              : checkout?.applications
                ? { kind: "applications", propertyId: checkout.applications }
                : null
        }
        onClose={() => void navigate({ to: "/my-listings", search: {}, replace: true })}
      />
    </div>
  )
}

export function OwnedListingCard({
  listing,
  featuredOnSale,
  onUnsent,
}: {
  listing: OwnedListing
  /** A featured plan this listing can buy is on sale. */
  featuredOnSale: boolean
  /** Hears whether the card holds changes that are not sent, so the page can ask before they are lost. */
  onUnsent?: (claimId: string, unsent: boolean) => void
}) {
  const router = useRouter()
  // The change already waiting, laid over the published values, so sending
  // again carries both. The server keeps one change at a time and drops the
  // one before it.
  const start = { ...listing, ...listing.pendingChanges }
  const [title, setTitle] = React.useState(start.title)
  const [metaDescription, setMetaDescription] = React.useState(
    start.metaDescription
  )
  const [featuredImage, setFeaturedImage] = React.useState(start.featuredImage)
  const [contactLinks, setContactLinks] = React.useState<ContactLinks>(
    start.contactLinks
  )
  const [hours, setHours] = React.useState<ListingHours>(start.hours)
  // The day a send was refused for, marked until its missing time is filled in.
  const [refusedDay, setRefusedDay] = React.useState<ListingWeekday>()
  const [send, sending] = useAsyncAction(getClaimErrorMessage)
  const [asking, setAsking] = React.useState(false)
  const [withdraw, withdrawing] = useAsyncAction(getClaimErrorMessage)

  // Back to what the listing actually says whenever the record underneath
  // changes — an admin editing the page while the owner has this open would
  // otherwise leave them typing over values that no longer exist, and
  // `whatChanged()` comparing against the new ones would report differences
  // they never made. Same reset the edit windows elsewhere in this app use.
  // The change that waits counts too: once it is answered or withdrawn, the
  // boxes stop showing it.
  const boxes = JSON.stringify([start.title, start.metaDescription, start.featuredImage, start.contactLinks, start.hours])
  const stamp = `${listing.listingId}:${listing.pendingRequestId}:${boxes}`
  const [loadedFrom, setLoadedFrom] = React.useState(stamp)
  if (loadedFrom !== stamp) {
    setLoadedFrom(stamp)
    setTitle(start.title)
    setMetaDescription(start.metaDescription)
    setFeaturedImage(start.featuredImage)
    setContactLinks(start.contactLinks)
    setHours(start.hours)
    setRefusedDay(undefined)
  }

  const waiting = Boolean(listing.pendingRequestId)
  // Against what the boxes opened with, so a change already waiting counts as sent.
  const notSent = JSON.stringify([title, metaDescription, featuredImage, contactLinks, hours]) !== boxes
  React.useEffect(() => {
    onUnsent?.(listing.claimId, notSent)
    return () => onUnsent?.(listing.claimId, false)
  }, [onUnsent, listing.claimId, notSent])

  /**
   * Only what they actually changed, against the published listing and never
   * against a change still waiting: this replaces that one, so it has to say
   * everything that differs from the page.
   *
   * Sending every field each time would be simpler here and wrong on the
   * admin's screen: a request that lists every field makes them hunt for
   * the one that moved, and a photo that was always empty would be reported as
   * "removed". Comparing the links as text is enough — they are small, already
   * cleaned, and the alternative is a deep-compare that says the same thing.
   * The week is compared the same way, and sent whole: one changed day still
   * sends seven, because a day left out of a week is a closed day.
   */
  function whatChanged() {
    const changes: {
      title?: string
      metaDescription?: string
      featuredImage?: string
      contactLinks?: ContactLinks
      hours?: ListingHours
    } = {}
    if (title !== listing.title) changes.title = title
    if (metaDescription !== listing.metaDescription) {
      changes.metaDescription = metaDescription
    }
    if (featuredImage !== listing.featuredImage) {
      changes.featuredImage = featuredImage
    }
    if (
      JSON.stringify(contactLinks) !== JSON.stringify(listing.contactLinks)
    ) {
      changes.contactLinks = contactLinks
    }
    if (JSON.stringify(hours) !== JSON.stringify(listing.hours)) {
      changes.hours = hours
    }
    return changes
  }

  // A day switched on with one of its times rubbed out. The server keeps only
  // a complete pair, so sending it would ask the admin to close that day.
  const halfDay = halfFilledDay(hours)

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <StoreIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          <CardTitle>{listing.title}</CardTitle>
          <Badge variant="outline">{listing.siteName}</Badge>
          {waiting ? <Badge>A change is waiting to be read</Badge> : null}
        </div>
        <CardDescription>
          {waiting
            ? "The boxes show the change you sent. Send again, and the new one replaces it."
            : "Changes here go to the site's admin before they appear on the page."}
        </CardDescription>
        {/* The words an owner's deal and job use for the same thing. */}
        {listing.changeRefused !== null ? (
          <p className="text-sm whitespace-pre-wrap text-muted-foreground">
            Your last change was not made.
            {listing.changeRefused ? ` The admin said: ${listing.changeRefused}` : ""}
          </p>
        ) : null}
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor={`owner-title-${listing.claimId}`}>
              Name
            </FieldLabel>
            <CharacterCount value={title} max={200} />
          </div>
          <Input
            id={`owner-title-${listing.claimId}`}
            maxLength={200}
            value={title}
            disabled={sending}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>

        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel
              htmlFor={`owner-summary-${listing.claimId}`}
              hint="The line under your name in search results and on listing cards."
            >
              Short description
            </FieldLabel>
            <CharacterCount value={metaDescription} max={300} />
          </div>
          <Textarea
            id={`owner-summary-${listing.claimId}`}
            rows={1}
            maxLength={300}
            value={metaDescription}
            disabled={sending}
            onChange={(event) => setMetaDescription(event.target.value)}
          />
        </div>

        {/* The same small square the admin's own form uses, and the shared
            uploader rather than a second one — the label sits outside the cap
            or it wraps. */}
        <div className="grid gap-2">
          {/* One of the two gaps an owner can fill from here (Tyler, 24 Nov 2026: "Only gaps they can fix"). */}
          {hasNoPhoto(start) ? (
            <p className="text-sm text-muted-foreground">
              Your listing has no photo yet. Add one here, then send the change for approval.
            </p>
          ) : null}
          <div className="max-w-24">
            <ImageUpload
              label="Photo"
              value={featuredImage}
              aspect="square"
              disabled={sending}
              onChange={(url) => setFeaturedImage(url)}
            />
          </div>
        </div>

        <div className="grid gap-2" role="group" aria-labelledby={`owner-hours-${listing.claimId}-label`}>
          {/* The shared label's look on a name for the whole week: no one box is "the" hours field. */}
          <Label asChild>
            <span id={`owner-hours-${listing.claimId}-label`}>Opening hours</span>
          </Label>
          {/* The other gap an owner can fill from here, in the photo line's words. */}
          {hasNoHours(start) ? (
            <p className="text-sm text-muted-foreground">
              Your listing has no opening hours yet. Add them here, then send the change for approval.
            </p>
          ) : null}
          <WeekdayHoursFields
            idPrefix={`owner-hours-${listing.claimId}`}
            words={{ start: "Opens", end: "Closes" }}
            newDay={{ open: "09:00", close: "17:00" }}
            hours={hours}
            problem={
              refusedDay && refusedDay === halfDay
                ? { day: refusedDay, words: `${LISTING_WEEKDAY_LABELS[refusedDay]} needs both an opening and a closing time.` }
                : undefined
            }
            disabled={sending}
            onChange={setHours}
          />
        </div>

        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor={`owner-address-${listing.claimId}`}>
              Address
            </FieldLabel>
            <CharacterCount value={contactLinks.address} max={300} />
          </div>
          <Input
            id={`owner-address-${listing.claimId}`}
            maxLength={300}
            value={contactLinks.address}
            disabled={sending}
            onChange={(event) =>
              setContactLinks((was) => ({ ...was, address: event.target.value }))
            }
          />
        </div>

        <LinkRows id={`owner-contact-links-${listing.claimId}`} label="Contact links">
          <MenuLinksFields
            links={contactLinks.menuLinks}
            disabled={sending}
            onChange={(menuLinks) =>
              setContactLinks((was) => ({ ...was, menuLinks }))
            }
          />
        </LinkRows>

        <LinkRows id={`owner-social-links-${listing.claimId}`} label="Social profiles">
          <SocialLinksFields
            links={contactLinks.socialLinks}
            disabled={sending}
            onChange={(socialLinks) =>
              setContactLinks((was) => ({ ...was, socialLinks }))
            }
          />
        </LinkRows>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            disabled={sending}
            onClick={() => {
              setRefusedDay(halfDay)
              // The reason is under the day, so the cursor goes to its empty time rather than a toast.
              if (halfDay) {
                document.getElementById(`owner-hours-${listing.claimId}-${halfDay}-${hours[halfDay]?.open ? "close" : "open"}`)?.focus()
                return
              }
              void send(async () => {
                const changes = whatChanged()
                if (waiting && Object.keys(changes).length === 0) {
                  throw new Error("Everything is back to what is on your page. To take your change back, click Withdraw change.")
                }
                if (waiting && !notSent) {
                  throw new Error("Nothing has changed since you sent it.")
                }
                // The server refuses an empty one with a sentence, which is
                // the right answer for "you pressed send without changing
                // anything" — better than a button that greys itself out and
                // never says why.
                await proposeListingChange({
                  claimId: listing.claimId,
                  ...changes,
                })
                await router.invalidate()
              })
            }}
          >
            {sending ? <Loader2Icon className="animate-spin" /> : null}
            Send these changes for approval
          </Button>
          {waiting ? (
            <Button
              type="button"
              variant="ghost"
              disabled={sending}
              aria-label={`Withdraw your change to ${listing.title}`}
              onClick={() => setAsking(true)}
            >
              <Trash2Icon />
              Withdraw change
            </Button>
          ) : null}
          <p role="status" className="text-sm text-muted-foreground">
            {notSent ? "Not sent yet" : null}
          </p>
        </div>
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title={<WrappedTitle>Withdraw your change to {listing.title}?</WrappedTitle>}
          description="The change is dropped, and your page stays exactly as it is. The boxes go back to what is on it."
          confirmLabel="Withdraw"
          loading={withdrawing}
          onConfirm={() =>
            void withdraw(async () => {
              const result = await withdrawMyListingChange(listing.pendingRequestId ?? "")
              // Already answered by the admin: the card is read again so it shows how.
              await router.invalidate()
              setAsking(false)
              if (!result.withdrawn) throw new Error(result.problem)
            })
          }
        />

        <OwnerVotes listing={listing} />
        <FeaturedPurchase
          key={`${listing.featured.active}:${listing.featured.endsAt}:${listing.featured.monthly?.renewal}`}
          listingId={listing.listingId}
          featured={listing.featured}
          onSale={featuredOnSale}
          // Where it stands in its category, beside the button that sells the top spot (Tyler's pick, 24 Nov 2026).
          note={listing.rank ? rankSentence(listing.rank) : null}
        />
        <ListingBadgeBuilder listing={listing} />
      </CardContent>
    </Card>
  )
}

/** One of the card's two groups of links, under its name. No one box is "the" links field, as with the hours. */
function LinkRows({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2" role="group" aria-labelledby={id}>
      <Label asChild>
        <span id={id}>{label}</span>
      </Label>
      {children}
    </div>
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
    <div className="grid gap-4 border-t pt-4">
      {listing.awards.open.map((vote) => {
        const inputId = `vote-link-${listing.claimId}-${vote.voteUrl}`
        return (
          <div key={vote.voteUrl} className="grid gap-2">
            <div>
              <p className="text-sm font-medium">Vote for us in {vote.awardTitle}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {listing.title} is on the ballot for {vote.questions.join(", ")}. Voting closes {vote.closesText} {vote.zone}. Share
                this link: it opens {vote.awardTitle} with your place already picked.
              </p>
            </div>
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
          </div>
        )
      })}
    </div>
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
      <div className="border-t pt-4">
        <p className="text-sm font-medium">Website badge</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {listing.status === "closed"
            ? "This listing is marked closed for good, so it has no badge."
            : listing.status !== "published"
              ? "This badge becomes available when the listing is published."
              : `Badges are turned off on ${listing.siteName}.`}
        </p>
      </div>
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
    <div className="grid gap-4 border-t pt-4">
      <div>
        <p className="text-sm font-medium">Website badge</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose a look, then paste the code into your website.
        </p>
      </div>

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
    </div>
  )
}

export function FeaturedPurchase({
  listingId,
  featured,
  onSale,
  note = null,
}: {
  listingId: string
  featured: OwnedListing["featured"]
  /** A plan it can buy is on sale. Without one, only a listing already featured has the button. */
  onSale: boolean
  /** One line above the button, such as where the listing ranks. */
  note?: string | null
}) {
  const button = featured.active || onSale
  if (!note && !button && !featured.monthly) return null
  return (
    <div className="grid gap-2 border-t pt-4">
      {note ? <p className="text-sm font-medium">{note}</p> : null}
      {button ? (
        <div>
          <FeaturedPlansPopover
            featuredNow={featured.active}
            noun="listing"
            load={() => loadFeaturedPurchase(listingId)}
            start={(planId) => startFeaturedCheckout(listingId, planId)}
          />
        </div>
      ) : null}
      {featured.monthly ? <MonthlyRenewal spot={featured.monthly} /> : null}
    </div>
  )
}

/**
 * The monthly spot under the Feature button: when it renews, and the Cancel
 * renewal button (Tyler's pick, 4 Dec 2026: on My listings, not Stripe's
 * page). Cancelled, it says when it stops instead.
 */
function MonthlyRenewal({
  spot,
}: {
  spot: NonNullable<OwnedListing["featured"]["monthly"]>
}) {
  const router = useRouter()
  const [asking, setAsking] = React.useState(false)
  const [run, busy] = useAsyncAction(getFeaturedErrorMessage)
  // The paid month has run out and Stripe has not been paid for the next:
  // it is about to charge, or the card was declined and is being retried.
  const unpaid = spot.renewal === "on" && new Date(spot.paidThrough).getTime() <= Date.now()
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
