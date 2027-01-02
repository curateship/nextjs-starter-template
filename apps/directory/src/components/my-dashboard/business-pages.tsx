import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { LeaveUnsentQuestion } from "@/components/directory/leave-unsent-question"
import { ListingViewsPanel } from "@/components/directory/listing-views-panel"
import { OwnPersonPageCards, PeopleAtMyListings } from "@/components/directory-people/own-person-page"
import { OwnerEventsCard } from "@/components/events/owner-events"
import { OwnerApplicantsDialog } from "@/components/jobs/owner-applicants-dialog"
import { OwnerJobsCard } from "@/components/jobs/owner-jobs"
import { useBusiness } from "@/components/my-dashboard/business-layout"
import { AskTheAdmin, PastChanges, SayClosed } from "@/components/my-dashboard/listing-extras"
import { AnyCodeCard } from "@/components/my-dashboard/any-code-card"
import { ComingUpCard } from "@/components/my-dashboard/coming-up-card"
import { WrittenHelp } from "@/components/my-dashboard/written-help"
import { ListingPromote } from "@/components/my-dashboard/listing-promote"
import { OwnedListingCard } from "@/components/my-dashboard/owned-listing"
import { OwnerInbox } from "@/components/my-dashboard/owner-inbox"
import { OwnerNeedsYou } from "@/components/my-dashboard/owner-needs-card"
import { OwnerNumbers } from "@/components/my-dashboard/owner-numbers"
import { PurchasesCard } from "@/components/my-dashboard/purchases-card"
import { OwnerDealsCard } from "@/components/promotions/owner-deals"
import { OwnerPeopleDialog, type OwnerPeopleKind } from "@/components/real-estate/owner-people-dialog"
import { OwnerRealEstateCard } from "@/components/real-estate/owner-real-estate"
import { Card, CardContent } from "@/components/ui/card"
import { rankSentence } from "@/lib/directory/listing-rank"
import type { BusinessSearch } from "@/lib/my-dashboard/entries"
import { NO_NUMBERS } from "@/lib/my-dashboard/desk"
import { newApplicants, wholeInbox } from "@/lib/my-dashboard/inbox"
import type { BusinessData } from "@/lib/my-dashboard/business"
import { ownerNeeds, type OwnerNeed } from "@/lib/my-dashboard/owner-needs"
import type { HelpPage } from "@/lib/api/my-dashboard/my-dashboard"
import { ownerComingUp, type ComingUp } from "@/lib/my-dashboard/coming-up"
import type { PromoteData, Purchase } from "@/lib/api/my-dashboard/owner"

/** The pages of the business dashboard, one for each entry of its left list (task directory/52, Ask B). */

export function BusinessOverview() {
  const { data, listing } = useBusiness()
  // Read once as the page opens: a refusal turning 30 days old can wait for the next visit.
  const [now] = React.useState(() => Date.now())
  const needs = ownerNeeds(data, now)
  if (!listing) return <AllListings needs={needs} comingUp={ownerComingUp(data, null, now)} />
  const deals = data.deals.deals[listing.listingId] ?? []
  const events = data.events.events[listing.listingId] ?? []
  return (
    <>
      <OwnerNeedsYou needs={needs.filter((need) => need.listingId === null || need.listingId === listing.listingId)} />
      <ComingUpCard rows={ownerComingUp(data, listing.listingId, now)} />
      {takesCodes(data) ? <AnyCodeCard /> : null}
      {listing.rank ? (
        <Card size="sm">
          <CardContent>
            <p className="text-sm font-medium">{rankSentence(listing.rank)}</p>
          </CardContent>
        </Card>
      ) : null}
      <OwnerNumbers
        numbers={data.desk.numbers[listing.listingId] ?? NO_NUMBERS}
        deals={deals.some((deal) => deal.live?.content.takesClaims)}
        events={events.some((event) => event.signUps)}
      />
      <ListingViewsPanel key={listing.listingId} listingId={listing.listingId} listingTitle={listing.title} />
    </>
  )
}

/** A deal of theirs gives out codes, so there is something to check. */
const takesCodes = (data: BusinessData) => Object.values(data.deals.deals).some((deals) => deals.some((deal) => deal.live?.content.takesClaims))

/** Every listing at once (Part 42): what waits on any of them, each row with the listing's name. */
function AllListings({ needs, comingUp }: { needs: OwnerNeed[]; comingUp: ComingUp[] }) {
  const { data } = useBusiness()
  const nameOf = (id: string) => data.listings.find((listing) => listing.listingId === id)?.title
  return (
    <>
      {needs.length ? (
        <OwnerNeedsYou needs={needs} nameOf={nameOf} />
      ) : (
        <Card size="sm">
          <CardContent>
            <p className="text-sm text-muted-foreground">Nothing needs you at any of your listings.</p>
          </CardContent>
        </Card>
      )}
      <ComingUpCard rows={comingUp} nameOf={nameOf} />
      {takesCodes(data) ? <AnyCodeCard /> : null}
    </>
  )
}

export function BusinessListing() {
  const { data, listing } = useBusiness()
  const [unsent, markUnsent] = useUnsent()
  if (!listing) return null
  return (
    <>
      <LeaveUnsentQuestion listingId={listing.listingId} titles={unsent.has(listing.claimId) ? [listing.title] : []} />
      <OwnedListingCard key={listing.claimId} listing={listing} form={data.desk.form} onUnsent={markUnsent} />
      <PastChanges key={`changes-${listing.claimId}`} changes={data.desk.changes.filter((change) => change.listingId === listing.listingId)} />
      <AskTheAdmin
        key={`question-${listing.claimId}`}
        listing={listing}
        questions={data.desk.questions.filter((question) => question.listingId === listing.listingId)}
      />
      <SayClosed key={`closed-${listing.claimId}`} listing={listing} said={data.desk.saidClosed.includes(listing.listingId)} />
    </>
  )
}

export function BusinessDeals() {
  const { data, listing, search } = useBusiness()
  useFixOnce()
  if (!listing) return null
  return (
    <OwnerDealsCard
      key={listing.listingId}
      fix={search.fix}
      listing={listing}
      owner={data.deals}
      featuredOnSale={data.onSale.dealSiteIds.includes(listing.siteId)}
    />
  )
}

export function BusinessEvents() {
  const { data, listing, search } = useBusiness()
  useFixOnce()
  if (!listing) return null
  return (
    <OwnerEventsCard
      key={listing.listingId}
      fix={search.fix}
      listing={listing}
      owner={data.events}
      featuredOnSale={data.onSale.eventSiteIds.includes(listing.siteId)}
    />
  )
}

export function BusinessJobs() {
  const { data, listing, search } = useBusiness()
  useFixOnce()
  const navigate = useNavigate()
  if (!listing) return null
  const here = { listing: listing.listingId }
  return (
    <>
      <OwnerJobsCard
        key={listing.listingId}
        fix={search.fix}
        fresh={newApplicants(data.desk.inbox, listing.listingId)}
        listing={listing}
        owner={data.jobs}
        onApplicants={(applicants) => void navigate({ to: "/my/business/jobs", search: { ...here, applicants } })}
      />
      <OwnerApplicantsDialog
        jobId={search.applicants}
        onClose={() => void navigate({ to: "/my/business/jobs", search: here, replace: true })}
      />
    </>
  )
}

const PEOPLE_KINDS: OwnerPeopleKind[] = ["enquiries", "viewings", "applications"]

export function BusinessProperties() {
  const { data, listing, search } = useBusiness()
  useFixOnce()
  const navigate = useNavigate()
  if (!listing) return null
  const here = { listing: listing.listingId }
  const kind = PEOPLE_KINDS.find((each) => search[each])
  return (
    <>
      <OwnerRealEstateCard
        key={listing.listingId}
        fix={search.fix}
        listing={listing}
        owner={data.properties}
        featuredOnSale={data.onSale.propertyIds}
        onPeople={(which, propertyId) => void navigate({ to: "/my/business/properties", search: { ...here, [which]: propertyId } })}
      />
      <OwnerPeopleDialog
        open={kind ? { kind, propertyId: search[kind]! } : null}
        onClose={() => void navigate({ to: "/my/business/properties", search: here, replace: true })}
      />
    </>
  )
}

export function BusinessPeople({ purchases }: { purchases: Purchase[] }) {
  const { data } = useBusiness()
  const [unsent, markUnsent] = useUnsent()
  return (
    <>
      <LeaveUnsentQuestion titles={data.people.pages.filter((page) => unsent.has(page.claimId)).map((page) => `${page.name}'s page`)} />
      {data.people.pages.map((page) => (
        <OwnPersonPageCards
          key={page.claimId}
          page={page}
          featuredOnSale={data.onSale.personIds.includes(page.personId)}
          onUnsent={markUnsent}
        />
      ))}
      <PurchasesCard purchases={purchases.filter((purchase) => purchase.kind === "person")} />
      <PeopleAtMyListings people={data.people.claimable} />
    </>
  )
}

export function BusinessMessages() {
  const { data, listing } = useBusiness()
  const [now] = React.useState(() => Date.now())
  return <OwnerInbox key={listing?.listingId ?? "all"} items={wholeInbox(data.desk.inbox, data.events, listing?.listingId ?? null, now)} />
}

/** The admin's Help page, with Ask the admin under it for an owner. */
export function BusinessHelp({ help }: { help: HelpPage | null }) {
  const { data, listing } = useBusiness()
  return (
    <>
      <WrittenHelp help={help} />
      {listing ? (
        <AskTheAdmin key={listing.listingId} listing={listing} questions={data.desk.questions.filter((question) => question.listingId === listing.listingId)} />
      ) : null}
    </>
  )
}

export function BusinessPromote({ promote }: { promote: PromoteData }) {
  const { data, listing } = useBusiness()
  if (!listing) return null
  return <ListingPromote key={listing.listingId} listing={listing} data={data} promote={promote} />
}

/** A card opens the record in `fix` as it mounts. The address then drops it, so a reload or Back does not open it again. */
function useFixOnce() {
  const { search } = useBusiness()
  const navigate = useNavigate()
  React.useEffect(() => {
    if (search.fix) void navigate({ to: ".", search: (was: BusinessSearch) => ({ ...was, fix: undefined }), replace: true })
  }, [navigate, search.fix])
}

/** The listings and pages with changes typed into their card and not sent, by claim. */
function useUnsent() {
  const [unsent, setUnsent] = React.useState<ReadonlySet<string>>(new Set())
  const mark = React.useCallback(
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
  return [unsent, mark] as const
}
