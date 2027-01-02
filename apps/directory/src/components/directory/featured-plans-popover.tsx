import * as React from "react"
import { Loader2Icon, SparklesIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DisabledReason } from "@/components/ui/disabled-reason"
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  getFeaturedErrorMessage,
  type FeaturedPlanOffer,
} from "@/lib/api/directory/featured"
import { namedMoney } from "@/lib/directory/named-money"
import { showErrorToast } from "@/lib/toast/error-toast"

type PurchaseState = {
  plans: FeaturedPlanOffer[]
  active: boolean
  /** Why it cannot be featured now, in words for the owner. */
  problem?: string | null
}

/**
 * The owner's Feature button on the business dashboard, for a listing or one of their
 * events, deals or properties, and for somebody's own page. The plans load when it first opens, and a plan's
 * button goes straight to Stripe's checkout.
 */
export function FeaturedPlansPopover({
  featuredNow,
  noun,
  of,
  load,
  start,
  size,
}: {
  /** What the page already knows, until the popover has asked the server. */
  featuredNow: boolean
  /** What it features, for the button and the messages. "page" is somebody's own page. */
  noun: "listing" | "event" | "deal" | "property" | "page"
  /** The record's own name, read aloud after the button's words where a page has several of these. */
  of?: string
  load: () => Promise<PurchaseState>
  start: (planId: string) => Promise<{ url: string }>
  size?: "sm"
}) {
  const [open, setOpen] = React.useState(false)
  const [state, setState] = React.useState<PurchaseState | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [loadError, setLoadError] = React.useState(false)
  const [starting, setStarting] = React.useState<string | null>(null)

  function loadPlans() {
    if (loading) return
    setLoading(true)
    setLoadError(false)
    void load()
      .then(setState)
      .catch((error) => {
        setLoadError(true)
        showErrorToast(getFeaturedErrorMessage(error))
      })
      .finally(() => setLoading(false))
  }

  function changeOpen(next: boolean) {
    setOpen(next)
    if (next && !state && !loading && !loadError) loadPlans()
  }

  const words = (state?.active ?? featuredNow) ? "Featured now" : `Feature this ${noun}`
  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size={size} aria-label={of ? `${words}, ${of}` : undefined}>
          <SparklesIcon /> {words}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start">
        <PopoverHeader>
          <PopoverTitle>Featured placement</PopoverTitle>
        </PopoverHeader>
        {loadError ? (
          <div className="grid min-h-16 content-center justify-items-center gap-2 text-center">
            <p className="text-sm text-muted-foreground">Featured plans could not be loaded.</p>
            <Button type="button" size="sm" variant="outline" onClick={loadPlans}>
              Try again
            </Button>
          </div>
        ) : loading || !state ? (
          <div className="flex min-h-16 items-center justify-center">
            <Loader2Icon className="size-4 animate-spin" aria-label="Loading featured plans" />
          </div>
        ) : state.active ? (
          <p className="text-sm text-muted-foreground">
            {ALREADY_FEATURED[noun]}
          </p>
        ) : state.problem ? (
          <p className="text-sm text-muted-foreground">{state.problem}</p>
        ) : state.plans.length ? (
          // One column no wider than the window, so a long plan name shortens
          // instead of pushing "$49 a month" past the edge.
          <div className="grid grid-cols-1 gap-2">
            {state.plans.map((plan) => {
              const soldOut = plan.spotsLeft === 0
              return (
                <DisabledReason
                  key={plan.id}
                  disabled={soldOut}
                  reason={`Every featured spot on ${plan.categoryName} is taken. One frees up when the spot running there ends.`}
                  className="w-full"
                >
                  <Button
                    type="button"
                    variant="outline"
                    className="h-auto w-full justify-between py-2 text-left"
                    disabled={soldOut || Boolean(starting)}
                    onClick={() => {
                      setStarting(plan.id)
                      void start(plan.id)
                        .then(({ url }) => window.location.assign(url))
                        .catch((error) => {
                          setStarting(null)
                          showErrorToast(getFeaturedErrorMessage(error))
                        })
                    }}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {plan.name}
                      </span>
                      <span className="block text-xs whitespace-normal text-muted-foreground">
                        {planTerms(plan)}
                      </span>
                    </span>
                    <span className="shrink-0">
                      {starting === plan.id ? (
                        <Loader2Icon className="animate-spin" />
                      ) : (
                        `${namedMoney(plan.priceCents, plan.currency)}${plan.renewsMonthly ? " a month" : ""}`
                      )}
                    </span>
                  </Button>
                </DisabledReason>
              )
            })}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {NOTHING_ON_SALE[noun]}
          </p>
        )}
      </PopoverContent>
    </Popover>
  )
}

const ALREADY_FEATURED = {
  listing: "This listing is already featured. Another placement can be bought after it ends.",
  event: "This event is already featured. It stays at the top of the Events page until it ends.",
  deal: "This deal is already featured. It stays at the top of the Deals page until its spot or the deal ends.",
  property: "This property is already featured. It comes first until its spot or the property ends.",
  page: "Your page is already featured. Another spot can be bought after it ends.",
} as const

const NOTHING_ON_SALE = {
  listing: "This site is not offering featured placement yet.",
  event: "This site is not offering featured events yet.",
  deal: "This site is not offering featured deals yet.",
  property: "This site is not offering featured properties yet.",
  page: "This site is not offering featured people yet.",
} as const

/**
 * The line under a plan's name: how long it lasts, where it puts the listing,
 * and whether it can be bought at all.
 *
 * Sold out replaces the length rather than sitting beside it. An owner
 * reading a greyed row wants the reason first, and the length of a spot they
 * cannot buy is not the reason.
 */
export function planTerms(plan: FeaturedPlanOffer) {
  if (plan.spotsLeft === 0) return `Sold out in ${plan.categoryName}`
  const length = plan.renewsMonthly
    ? "Every month, cancel any time"
    : plan.durationDays === null
      ? "Until the event ends"
      : plan.kind === "deal"
        ? // The days start at payment, so a deal starting next week says so
          // before the owner pays for days it is not yet on the page.
          `${plan.durationDays} days from today, or until the deal ends`
        : plan.kind === "property"
          ? `${plan.durationDays} days from today, or until the property ends`
          : plan.kind === "person"
            ? `${plan.durationDays} days from today, first on the People page`
          : `${plan.durationDays} days`
  if (!plan.categoryName) return length
  const left =
    plan.spotsLeft === 1 ? "1 spot left" : `${plan.spotsLeft} spots left`
  // The category's bare name, because an admin naming the plan "Top of Soup"
  // would otherwise read "Top of Soup · Top of Soup" on the same row.
  return `${length} · ${plan.categoryName} · ${left}`
}
