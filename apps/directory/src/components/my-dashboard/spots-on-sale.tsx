import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { BellIcon, ChevronDownIcon, Loader2Icon, SparklesIcon } from "lucide-react"

import { planTerms } from "@/components/directory/featured-plans-popover"
import { MemberRow, MemberRowLine } from "@/components/my-dashboard/member-card"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import type { OwnedListing } from "@/lib/api/directory/claims"
import {
  getFeaturedErrorMessage,
  startDealFeaturedCheckout,
  startEventFeaturedCheckout,
  startFeaturedCheckout,
  startPropertyFeaturedCheckout,
  type FeaturedPlanOffer,
} from "@/lib/api/directory/featured"
import { getOwnerDeskErrorMessage, type PromoteData, setSpotWait } from "@/lib/api/my-dashboard/owner"
import { namedMoney } from "@/lib/directory/named-money"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import type { BusinessData } from "@/lib/my-dashboard/business"

/** One of the owner's records a plan can feature now. */
type Choice = { id: string; title: string }

const NOTHING_TO_FEATURE: Record<"event" | "deal" | "property", string> = {
  event: "You have no event on the site that could be featured. Add one under Events.",
  deal: "You have no deal on the site that could be featured. Add one under Deals.",
  property: "You have no property on the site that could be featured.",
}

/** Every plan on sale for this listing and what is at it, with its price and its button (task directory/52, Parts 14 and 39). */
export function SpotsOnSale({ listing, data, promote }: { listing: OwnedListing; data: BusinessData; promote: PromoteData }) {
  const { listingId } = listing
  const choices: Record<"event" | "deal" | "property", (planId: string) => Choice[]> = {
    event: () =>
      (data.events.events[listingId] ?? []).flatMap((event) =>
        event.eventId && !event.ended && !event.featured ? [{ id: event.eventId, title: event.title }] : []
      ),
    deal: () =>
      (data.deals.deals[listingId] ?? []).flatMap(({ live }) => (live && live.stage !== "ended" && !live.featured ? [{ id: live.id, title: live.content.title }] : [])),
    property: (planId) =>
      (data.properties.properties[listingId] ?? []).flatMap((property) =>
        property.status === "active" && !property.featured && promote.offers.forProperty[property.id]?.includes(planId)
          ? [{ id: property.id, title: property.details.title }]
          : []
      ),
  }
  const shown = promote.offers.plans.filter((plan) => {
    if (plan.kind === "listing") return promote.offers.forListing[listingId]?.includes(plan.id)
    if (plan.kind === "event") return data.events.sites[listing.siteId]?.eventsOn
    if (plan.kind === "deal") return data.deals.sites[listing.siteId]?.dealsOn
    // A property plan only where this listing posts properties in its neighbourhood.
    return plan.kind === "property" && (data.properties.properties[listingId] ?? []).some(({ id }) => promote.offers.forProperty[id]?.includes(plan.id))
  })
  if (!shown.length) return <p className="text-sm text-muted-foreground">No featured spot is on sale for this listing right now.</p>
  return (
    <ul className="-mx-4 divide-y border-t">
      {shown.map((plan) => (
        <MemberRow
          key={plan.id}
          name={plan.name}
          href={null}
          actions={
            plan.spotsLeft === 0 ? (
              <WaitButton listingId={listingId} plan={plan} waiting={promote.waiting.includes(plan.id)} />
            ) : plan.kind === "listing" ? (
              listing.featured.active ? null : <FeatureButton plan={plan} start={() => startFeaturedCheckout(listingId, plan.id)} />
            ) : plan.kind === "person" ? null : (
              <FeatureOne plan={plan} choices={choices[plan.kind](plan.id)} />
            )
          }
        >
          <MemberRowLine>
            {namedMoney(plan.priceCents, plan.currency)}
            {plan.renewsMonthly ? " a month" : ""} · {planTerms(plan)}
          </MemberRowLine>
          {plan.spotsLeft === 0 && promote.waiting.includes(plan.id) ? <MemberRowLine>We will email you once, when a spot is free.</MemberRowLine> : null}
          {plan.spotsLeft !== 0 && plan.kind === "listing" && listing.featured.active ? (
            <MemberRowLine>This listing is already featured. Another spot can be bought after it ends.</MemberRowLine>
          ) : null}
          {plan.spotsLeft !== 0 && plan.kind !== "listing" && plan.kind !== "person" && !choices[plan.kind](plan.id).length ? (
            <MemberRowLine>{NOTHING_TO_FEATURE[plan.kind]}</MemberRowLine>
          ) : null}
        </MemberRow>
      ))}
    </ul>
  )
}

const START = { event: startEventFeaturedCheckout, deal: startDealFeaturedCheckout, property: startPropertyFeaturedCheckout } as const

/** Goes to Stripe's own page, so the button stays busy until the browser leaves. */
function useCheckout() {
  const [leaving, setLeaving] = React.useState(false)
  const [run, busy] = useAsyncAction(getFeaturedErrorMessage)
  const go = (start: () => Promise<{ url: string }>) =>
    void run(async () => {
      const { url } = await start()
      setLeaving(true)
      window.location.assign(url)
    })
  return [go, busy || leaving] as const
}

function FeatureButton({ plan, start }: { plan: FeaturedPlanOffer; start: () => Promise<{ url: string }> }) {
  const [go, busy] = useCheckout()
  return (
    <Button type="button" variant="outline" disabled={busy} aria-label={`Feature with ${plan.name}`} onClick={() => go(start)}>
      {busy ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
      Feature
    </Button>
  )
}

/** An event, deal or property plan: the menu asks which one. */
function FeatureOne({ plan, choices }: { plan: FeaturedPlanOffer; choices: Choice[] }) {
  const [go, busy] = useCheckout()
  if (!choices.length || plan.kind === "listing" || plan.kind === "person") return null
  const start = START[plan.kind]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" disabled={busy} aria-label={`Feature with ${plan.name}`}>
          {busy ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
          Feature
          <ChevronDownIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-w-72">
        {choices.map((choice) => (
          <DropdownMenuItem key={choice.id} onSelect={() => go(() => start(choice.id, plan.id))}>
            <span className="truncate">{choice.title}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function WaitButton({ listingId, plan, waiting }: { listingId: string; plan: FeaturedPlanOffer; waiting: boolean }) {
  const router = useRouter()
  const [run, busy] = useAsyncAction(getOwnerDeskErrorMessage)
  const words = waiting ? "Stop waiting" : "Tell me when one is free"
  return (
    <Button
      type="button"
      variant={waiting ? "ghost" : "outline"}
      disabled={busy}
      aria-label={`${words}: ${plan.name}`}
      onClick={() =>
        void run(async () => {
          // Read again either way: a spot that came free in the meantime has a Feature button now.
          await setSpotWait({ listingId, planId: plan.id, wait: !waiting }).finally(() => router.invalidate())
        })
      }
    >
      {busy ? <Loader2Icon className="animate-spin" /> : waiting ? null : <BellIcon />}
      {words}
    </Button>
  )
}
