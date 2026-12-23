import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import {
  CalendarClockIcon,
  CalendarPlusIcon,
  CheckIcon,
  ClipboardListIcon,
  CreditCardIcon,
  EyeOffIcon,
  HouseIcon,
  MessageSquareIcon,
  PlusIcon,
  RotateCcwIcon,
  SettingsIcon,
} from "lucide-react"

import { FeaturedPlansPopover } from "@/components/directory/featured-plans-popover"
import type { OwnerPeopleKind } from "@/components/real-estate/owner-people-dialog"
import { OwnerRealEstateDialog } from "@/components/real-estate/owner-real-estate-dialog"
import { RealEstateTimesDialog } from "@/components/real-estate/real-estate-times-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DisabledReason } from "@/components/ui/disabled-reason"
import { Label } from "@/components/ui/label"
import type { OwnedListing } from "@/lib/api/directory/claims"
import { loadPropertyFeaturedPurchase, startPropertyFeaturedCheckout } from "@/lib/api/directory/featured"
import {
  endMyProperty,
  getOwnerRealEstateErrorMessage,
  loadMyPropertyTimes,
  payForMyProperty,
  postMyPropertyAgain,
  saveMyPropertyTimes,
  stopShowingMySoldProperty,
  type OwnerProperties,
  type OwnerProperty,
} from "@/lib/api/real-estate/owner"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { focusRing } from "@/lib/layout/focus-ring"
import {
  bedroomsText,
  DEAL_LABELS,
  posterStatusWords,
  priceText,
  REAL_ESTATE_DAYS,
  unitsFreeText,
  viewsText,
} from "@/lib/real-estate/real-estate-fields"
import { feeText, UNPAID_DAYS } from "@/lib/real-estate/real-estate-settings"

/**
 * "Properties at Harbour Realty" on My listings (task real-estate/01, Parts
 * 10 and 12): the properties an agent has posted at their own listing, each
 * with where it stands, and "Add property", drawn as the jobs above it are.
 *
 * A new property, a change and a property posted again all wait for the
 * site's admin. Marking one as sold or rented, and taking one down, work at
 * once. One that costs is paid for after it is approved.
 *
 * A property that is up says how often its page was opened and opens who
 * asked about it, who booked a viewing and who applied to rent it (Parts 32
 * to 38). Its open houses and viewing times are the agent's to set, with no
 * review.
 */
export function OwnerRealEstateCard({
  listing,
  owner,
  onPeople,
}: {
  listing: OwnedListing
  owner: OwnerProperties
  /** Opens one of a property's three lists of people. The page's address holds which. */
  onPeople: (kind: OwnerPeopleKind, propertyId: string) => void
}) {
  const router = useRouter()
  /** The property being changed or fixed, "new" for a new one, or null while closed. */
  const [editing, setEditing] = React.useState<OwnerProperty | "new" | null>(null)
  /** The property whose open houses and viewing times are open. */
  const [timing, setTiming] = React.useState<OwnerProperty | null>(null)
  const [ending, setEnding] = React.useState<{ property: OwnerProperty; how: "done" | "down" } | null>(null)
  const [showAsEnded, setShowAsEnded] = React.useState(false)
  const [run, busy] = useAsyncAction(getOwnerRealEstateErrorMessage)
  const properties = owner.properties[listing.listingId] ?? []
  const pageOn = owner.sites[listing.siteId]?.on ?? false
  const mayAdd = pageOn && owner.mayPost.includes(listing.listingId)

  const end = () =>
    void run(async () => {
      if (!ending) return
      const result = await endMyProperty(ending.property.id, ending.how, ending.how === "done" && showAsEnded)
      if (!result.ended) throw new Error(result.problem)
      await router.invalidate()
      setEnding(null)
    })
  const postAgain = (property: OwnerProperty) =>
    void run(async () => {
      const result = await postMyPropertyAgain(property.id)
      if (!result.sent) throw new Error(result.problem)
      await router.invalidate()
    })
  const stopShowing = (property: OwnerProperty) =>
    void run(async () => {
      await stopShowingMySoldProperty(property.id)
      await router.invalidate()
    })
  const pay = (property: OwnerProperty) =>
    void run(async () => {
      const result = await payForMyProperty(property.id)
      if ("problem" in result) throw new Error(result.problem)
      // Stripe's own page, or the property's when it turned out to be paid already.
      window.location.assign(result.url)
    })

  const doneWord = ending?.property.details.deal === "rent" ? "rented" : "sold"
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HouseIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            <CardTitle>Properties at {listing.title}</CardTitle>
          </div>
          {mayAdd ? (
            <Button type="button" variant="outline" onClick={() => setEditing("new")}>
              <PlusIcon />
              Add property
            </Button>
          ) : null}
        </div>
        <CardDescription>
          {mayAdd
            ? `Each property and each change goes to ${listing.siteName}'s admin. Once it is approved, a property for sale is up for ${REAL_ESTATE_DAYS.sale} days and a rental for ${REAL_ESTATE_DAYS.rent}.`
            : pageOn
              ? `${listing.siteName} no longer takes new properties from this listing. The ones below stay until they end.`
              : `${listing.siteName} has its Real estate page switched off, so properties cannot be added here.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {properties.length ? (
          <ul className="-mx-4 divide-y border-t">
            {properties.map((property) => (
              <OwnerPropertyRow
                key={property.id}
                property={property}
                siteUrl={listing.siteUrl}
                canAct={pageOn}
                busy={busy}
                onChange={() => setEditing(property)}
                onPeople={(kind) => onPeople(kind, property.id)}
                onTimes={() => setTiming(property)}
                onEnd={(how) => {
                  setShowAsEnded(false)
                  setEnding({ property, how })
                }}
                onAgain={() => postAgain(property)}
                onStopShowing={() => stopShowing(property)}
                onPay={() => pay(property)}
              />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No properties yet. Add one, and it goes to the admin to approve.</p>
        )}
      </CardContent>

      <OwnerRealEstateDialog
        open={editing !== null}
        listing={listing}
        property={editing === "new" ? null : editing}
        onClose={() => setEditing(null)}
      />
      <RealEstateTimesDialog
        propertyId={timing?.id}
        title={timing?.details.title ?? ""}
        load={loadMyPropertyTimes}
        save={saveMyPropertyTimes}
        message={getOwnerRealEstateErrorMessage}
        onClose={() => setTiming(null)}
        onSaved={() => void router.invalidate()}
      />
      <ConfirmDialog
        open={ending?.how === "down"}
        onOpenChange={(open) => {
          if (!open) setEnding(null)
        }}
        title={`Take ${ending?.property.details.title ?? "this property"} down?`}
        description={`It leaves the Real estate page at once. Its page then says "No longer available" and drops its photos, floor plans, video and street number.${ending?.property.change?.status === "waiting" ? " The change you sent is dropped." : ""}`}
        confirmLabel="Take it down"
        loading={busy}
        onConfirm={end}
      />
      <Dialog open={ending?.how === "done"} onOpenChange={(open) => !busy && !open && setEnding(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Mark {ending?.property.details.title ?? "this property"} as {doneWord}?
            </DialogTitle>
            <DialogDescription>
              It leaves the Real estate page at once.
              {ending?.property.change?.status === "waiting" ? " The change you sent is dropped." : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-2">
            <div className="flex items-center gap-2">
              <Checkbox
                id={`owner-property-show-ended-${listing.listingId}`}
                checked={showAsEnded}
                disabled={busy}
                onCheckedChange={(next) => setShowAsEnded(next === true)}
              />
              <Label htmlFor={`owner-property-show-ended-${listing.listingId}`} className="font-normal">
                Show it as {doneWord === "rented" ? "Rented" : "Sold"} on the site.
              </Label>
            </div>
            <p className="text-sm text-muted-foreground">
              {showAsEnded
                ? `Its page stays up saying ${doneWord === "rented" ? "Rented" : "Sold"} and keeps its photos. No price shows there.`
                : 'Unticked, its page says "No longer available" and drops its photos, floor plans, video and street number.'}
            </p>
            {doneWord === "sold" ? (
              <p className="text-sm text-muted-foreground">
                Ontario asks for the buyer's and the seller's written consent before a sale is advertised as sold.
              </p>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setEnding(null)}>
              Cancel
            </Button>
            <Button type="button" disabled={busy} onClick={end}>
              Mark as {doneWord}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

function badgeOf(property: OwnerProperty): { words: string; variant: "default" | "secondary" | "outline" } {
  const words = posterStatusWords(property.status, property.endReason)
  if (property.status === "active") return { words, variant: "secondary" }
  return { words, variant: property.status === "waiting" || property.status === "unpaid" ? "default" : "outline" }
}

function standsOf(property: OwnerProperty, fee: string): string {
  const days = REAL_ESTATE_DAYS[property.details.deal]
  switch (property.status) {
    case "waiting":
      return `Its ${days} days start when the admin approves it.`
    case "unpaid":
      return `It goes up for ${days} days as soon as you pay ${fee}. After ${UNPAID_DAYS} days unpaid it comes off the list and nothing is charged.`
    case "refused":
      return "Fix it and send it again."
    case "draft":
      return `It was approved and then not paid for within ${UNPAID_DAYS} days. Send it again and it will be read again.`
    case "ended":
      return property.endedAt ? `Ended ${formatDate(property.endedAt)}.` : ""
    default:
      return [
        property.listedAt ? `Up since ${formatDate(property.listedAt)}.` : "",
        property.endsAt ? `Ends ${formatDate(property.endsAt)}.` : "",
      ]
        .filter(Boolean)
        .join(" ")
  }
}

function OwnerPropertyRow({
  property,
  siteUrl,
  canAct,
  busy,
  onChange,
  onPeople,
  onTimes,
  onEnd,
  onAgain,
  onStopShowing,
  onPay,
}: {
  property: OwnerProperty
  siteUrl: string
  /** The site's Real estate page is on, so there is somewhere for a property to go. */
  canAct: boolean
  busy: boolean
  onChange: () => void
  onPeople: (kind: OwnerPeopleKind) => void
  onTimes: () => void
  onEnd: (how: "done" | "down") => void
  onAgain: () => void
  onStopShowing: () => void
  onPay: () => void
}) {
  const { details, change, units, counts } = property
  const badge = badgeOf(property)
  const active = property.status === "active"
  const changeWaiting = change?.status === "waiting"
  /** Sold or rented, and still on the site saying so. */
  const shownAsEnded = property.status === "ended" && property.showAsEnded
  const fee = property.feeCents && property.feeCurrency ? feeText(property.feeCents, property.feeCurrency) : ""
  const line = [
    DEAL_LABELS[details.deal],
    priceText(details),
    units.length ? unitsFreeText(units) : bedroomsText(details.beds),
  ]
    .filter(Boolean)
    .join(" · ")
  const fixable = property.status === "refused" || property.status === "draft"
  /** Each list that ever had somebody on it. A number that outlived its people still opens the list, which says so. */
  const people = (
    [
      { kind: "enquiries", count: counts?.enquiries ?? 0, one: "enquiry", icon: MessageSquareIcon },
      { kind: "viewings", count: counts?.viewings ?? 0, one: "viewing", icon: CalendarClockIcon },
      { kind: "applications", count: counts?.applications ?? 0, one: "application", icon: ClipboardListIcon },
    ] as const
  ).filter((each) => each.count > 0)
  return (
    <li className="grid gap-1 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 truncate text-sm font-medium">{details.title}</span>
        <Badge variant={badge.variant}>{badge.words}</Badge>
        {active && changeWaiting ? <Badge variant="outline">Change waiting for approval</Badge> : null}
        {active || shownAsEnded ? (
          <a
            href={`${siteUrl}/real-estate/${property.slug}`}
            target="_blank"
            rel="noreferrer"
            className={`rounded-sm text-sm underline-offset-4 hover:underline ${focusRing}`}
          >
            See its page
          </a>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">{line}</p>
      <p className="text-xs text-muted-foreground">
        {[standsOf(property, fee), counts ? `Its page has had ${viewsText(counts.views)}.` : ""].filter(Boolean).join(" ")}
      </p>
      {property.reviewNote ? (
        <p className="text-xs whitespace-pre-wrap text-muted-foreground">The admin said: {property.reviewNote}</p>
      ) : null}
      {active && change?.status === "refused" ? (
        <p className="text-xs whitespace-pre-wrap text-muted-foreground">
          Your last change was not made.{change.note ? ` The admin said: ${change.note}` : ""}
        </p>
      ) : null}
      {active ||
      people.length ||
      property.status === "unpaid" ||
      shownAsEnded ||
      (canAct && (fixable || property.status === "ended")) ? (
        <div className="flex flex-wrap gap-2 pt-1">
          {people.map(({ kind, count, one, icon: Icon }) => (
            <Button key={kind} type="button" variant="outline" size="sm" onClick={() => onPeople(kind)}>
              <Icon />
              {count.toLocaleString()} {plural(count, one, kind)}
            </Button>
          ))}
          {property.status === "unpaid" ? (
            <Button type="button" size="sm" disabled={busy} onClick={onPay}>
              <CreditCardIcon />
              Pay {fee}
            </Button>
          ) : null}
          {canAct && (active || fixable) ? (
            <DisabledReason
              disabled={changeWaiting}
              reason="Your last change is still waiting for the admin. You can send another once it has been read."
            >
              <Button type="button" variant="outline" size="sm" disabled={changeWaiting} onClick={onChange}>
                <SettingsIcon />
                {property.status === "draft" ? "Send it again" : "Change"}
              </Button>
            </DisabledReason>
          ) : null}
          {active && canAct ? (
            <FeaturedPlansPopover
              featuredNow={property.featured}
              noun="property"
              size="sm"
              load={() => loadPropertyFeaturedPurchase(property.id)}
              start={(planId) => startPropertyFeaturedCheckout(property.id, planId)}
            />
          ) : null}
          {active ? (
            <Button type="button" variant="outline" size="sm" onClick={onTimes}>
              <CalendarPlusIcon />
              Open houses and viewing times
            </Button>
          ) : null}
          {active ? (
            <>
              <Button type="button" variant="ghost" size="sm" onClick={() => onEnd("done")}>
                <CheckIcon />
                Mark as {details.deal === "rent" ? "rented" : "sold"}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => onEnd("down")}>
                Take it down
              </Button>
            </>
          ) : null}
          {property.status === "ended" && canAct ? (
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onAgain}>
              <RotateCcwIcon />
              Post again
            </Button>
          ) : null}
          {/* The owner's consent to advertise a sale can end, so this works whatever the site's switch says. */}
          {shownAsEnded ? (
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onStopShowing}>
              <EyeOffIcon />
              Stop showing it as {details.deal === "rent" ? "rented" : "sold"}
            </Button>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}
