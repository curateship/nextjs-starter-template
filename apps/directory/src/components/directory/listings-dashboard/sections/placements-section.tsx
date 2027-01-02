import { BadgePercentIcon, CalendarDaysIcon, HouseIcon, StoreIcon, UserRoundIcon } from "lucide-react"

import { FeaturedSpots, type SpotWords } from "@/components/directory/featured/featured-spots"
import type { SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { getFeaturedErrorMessage, type loadFeaturedAdmin, revokeFeatured } from "@/lib/api/directory/featured"
import type { FeaturedSpot } from "@/lib/directory/featured-spots"

type Data = Awaited<ReturnType<typeof loadFeaturedAdmin>>
type Placement = Data["entitlements"][number]
type Row = FeaturedSpot & { placement: Placement }

const ENDED_WORDS = { active: "", expired: "Its days ran out", revoked: "An admin ended it" } satisfies Record<Placement["status"], string>

/** What a spot features, and the link that opens it. Anything but a listing or a deal opens on its own dashboard. */
function aboutOf(placement: Placement): SpotWords["about"] {
  switch (placement.kind) {
    case "listing":
      return { icon: StoreIcon, label: "Listing", link: { to: "/admin/listings", search: { open: placement.listingId ?? undefined } } }
    case "deal":
      return {
        icon: BadgePercentIcon,
        label: "Deal",
        link: { to: "/admin/listings", search: { section: "promotions", open: placement.promotionId ?? undefined } },
      }
    case "event":
      return { icon: CalendarDaysIcon, label: "Event", link: { to: "/admin/events", search: { open: placement.eventId ?? undefined } } }
    case "property":
      return { icon: HouseIcon, label: "Property", link: { to: "/admin/real-estate", search: { open: placement.propertyId ?? undefined } } }
    case "person":
      return { icon: UserRoundIcon, label: "Person", link: { to: "/admin/people", search: { open: placement.personId ?? undefined } } }
  }
}

/**
 * Every spot somebody paid for, whatever it features: a listing first of all,
 * and the deals, events, properties and people too, because the money for
 * them is one list. What an admin features for free is on its own dashboard.
 */
export function PlacementsSection({ data, search, frame, onChanged }: SectionProps<Data>) {
  const rows = data.entitlements.map(
    (placement): Row => ({
      id: placement.id,
      kind: "paid",
      title: placement.title,
      plan: placement.planName,
      startsAt: placement.startsAt,
      endsAt: placement.endsAt,
      running: placement.status === "active",
      endedWords: placement.revokeNote || ENDED_WORDS[placement.status],
      endedAt: placement.revokedAt ?? placement.endsAt,
      amount: placement.amountTotal,
      currency: placement.currency,
      buyerEmail: placement.buyerEmail,
      placement,
    })
  )
  return (
    <FeaturedSpots<Row>
      name="featured-listings"
      tab="placements"
      heading="Featured"
      many="featured listings"
      rows={rows}
      page={{ page: data.page, pageSize: data.pageSize, total: data.entitlementsTotal }}
      search={search}
      frame={frame}
      onChanged={onChanged}
      wordsOf={({ placement }) => {
        const about = aboutOf(placement)
        return {
          line: `${about.label} · ${placement.buyerEmail}`,
          about,
          renewal: placement.renewal ? { state: placement.renewal, at: placement.paidThrough ?? placement.endsAt } : undefined,
        }
      }}
      end={({ id }) => revokeFeatured(id)}
      describeError={getFeaturedErrorMessage}
      none="Nothing is featured now. A listing's owner can pay for a spot from their dashboard."
    />
  )
}
