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
  Loader2Icon,
  MessageSquareIcon,
  PlusIcon,
  RotateCcwIcon,
  SettingsIcon,
  Trash2Icon,
} from "lucide-react"

import { FeaturedPlansPopover } from "@/components/directory/featured-plans-popover"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import type { OwnerPeopleKind } from "@/components/real-estate/owner-people-dialog"
import { OwnerRealEstateDialog } from "@/components/real-estate/owner-real-estate-dialog"
import { RealEstateTimesDialog } from "@/components/real-estate/real-estate-times-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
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
  withdrawMyProperty,
  type OwnerProperties,
  type OwnerProperty,
} from "@/lib/api/real-estate/owner"
import { viewsText } from "@/lib/directory/listing-sort"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { focusRing } from "@/lib/layout/focus-ring"
import {
  bedroomsText,
  DEAL_LABELS,
  posterStatusWords,
  priceText,
  REAL_ESTATE_DAYS,
  unitsFreeText,
} from "@/lib/real-estate/real-estate-fields"
import { feeText, UNPAID_DAYS } from "@/lib/real-estate/real-estate-settings"

/**
 * "Properties at Harbour Realty" on the business dashboard (task real-estate/01, Parts
 * 10 and 12): the properties an agent has posted at their own listing, each
 * with where it stands, and "Add property", drawn as the jobs above it are.
 *
 * A new property, a change and a property posted again all wait for the
 * site's admin, and whatever waits can be withdrawn. Marking one as sold or
 * rented, and taking one down, work at once. One that costs is paid for after
 * it is approved.
 *
 * A property that is up says how often its page was opened and opens who
 * asked about it, who booked a viewing and who applied to rent it (Parts 32
 * to 38). Its open houses and viewing times are the agent's to set, with no
 * review.
 */
export function OwnerRealEstateCard({
  listing,
  owner,
  fix,
  featuredOnSale,
  onPeople,
}: {
  listing: OwnedListing
  owner: OwnerProperties
  /** The property whose window opens with the page, from Needs you. */
  fix?: string
  /** The properties with a featured plan they can buy, by id. */
  featuredOnSale: string[]
  /** Opens one of a property's three lists of people. The page's address holds which. */
  onPeople: (kind: OwnerPeopleKind, propertyId: string) => void
}) {
  const router = useRouter()
  /** The property being changed or fixed, "new" for a new one, or null while closed. */
  const [editing, setEditing] = React.useState<OwnerProperty | "new" | null>(
    () => owner.properties[listing.listingId]?.find((property) => property.id === fix) ?? null
  )
  /** The property whose open houses and viewing times are open. */
  const [timing, setTiming] = React.useState<OwnerProperty | null>(null)
  const [ending, setEnding] = React.useState<{ property: OwnerProperty; how: "done" | "down" } | null>(null)
  const [showAsEnded, setShowAsEnded] = React.useState(false)
  const [withdrawing, setWithdrawing] = React.useState<OwnerProperty | null>(null)
  // Kept while each window fades out, so its words never lose the property first.
  const lastEnding = useLastValue(ending)
  const lastWithdrawing = useLastValue(withdrawing)
  /** The one button that was clicked, so it alone spins and the rest only wait. */
  const [clicked, setClicked] = React.useState<{ propertyId: string; button: RowButton } | null>(null)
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
  const withdraw = () =>
    void run(async () => {
      if (!withdrawing) return
      const result = await withdrawMyProperty(withdrawing.id)
      // Already answered by the admin: the card is read again so it shows how.
      await router.invalidate()
      setWithdrawing(null)
      if (!result.withdrawn) throw new Error(result.problem)
    })
  /** Runs one of a row's own buttons, which spins until it is done. */
  const runButton = (property: OwnerProperty, button: RowButton, work: () => Promise<unknown>) => {
    setClicked({ propertyId: property.id, button })
    void run(work).finally(() => setClicked(null))
  }
  const postAgain = (property: OwnerProperty) =>
    runButton(property, "again", async () => {
      const result = await postMyPropertyAgain(property.id)
      if (!result.sent) throw new Error(result.problem)
      await router.invalidate()
    })
  const stopShowing = (property: OwnerProperty) =>
    runButton(property, "hide", async () => {
      await stopShowingMySoldProperty(property.id)
      await router.invalidate()
    })
  const pay = (property: OwnerProperty) =>
    runButton(property, "pay", async () => {
      const result = await payForMyProperty(property.id)
      if ("problem" in result) throw new Error(result.problem)
      // Stripe's own page, or the property's when it turned out to be paid already.
      window.location.assign(result.url)
    })

  const doneWord = lastEnding?.property.details.deal === "rent" ? "rented" : "sold"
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
                featuredOnSale={featuredOnSale.includes(property.id)}
                busy={busy}
                spinning={clicked?.propertyId === property.id ? clicked.button : null}
                onChange={() => setEditing(property)}
                onPeople={(kind) => onPeople(kind, property.id)}
                onTimes={() => setTiming(property)}
                onEnd={(how) => {
                  setShowAsEnded(false)
                  setEnding({ property, how })
                }}
                onWithdraw={() => setWithdrawing(property)}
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
        title={<WrappedTitle>Take {lastEnding?.property.details.title ?? "this property"} down?</WrappedTitle>}
        description={`It leaves the Real estate page at once. Its page then says "No longer available" and drops its photos, floor plans, video and street number.${lastEnding?.property.change?.status === "waiting" ? " The change you sent is dropped." : ""}`}
        confirmLabel="Take it down"
        loading={busy}
        onConfirm={end}
      />
      <ConfirmDialog
        open={withdrawing !== null}
        onOpenChange={(open) => {
          if (!open) setWithdrawing(null)
        }}
        title={
          <WrappedTitle>
            {lastWithdrawing?.status === "active"
              ? `Withdraw your change to ${lastWithdrawing.details.title}?`
              : `Withdraw ${lastWithdrawing?.details.title ?? "this property"}?`}
          </WrappedTitle>
        }
        description={
          lastWithdrawing?.status === "active"
            ? "The change is dropped, and the property on the site stays exactly as it is."
            : "It is deleted and leaves the admin's queue. Your pictures stay in your own uploads."
        }
        confirmLabel="Withdraw"
        loading={busy}
        onConfirm={withdraw}
      />
      <Dialog open={ending?.how === "done"} onOpenChange={(open) => !busy && !open && setEnding(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Mark {lastEnding?.property.details.title ?? "this property"} as {doneWord}?
            </DialogTitle>
            <DialogDescription>
              It leaves the Real estate page at once.
              {lastEnding?.property.change?.status === "waiting" ? " The change you sent is dropped." : ""}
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
              {busy ? <Loader2Icon className="animate-spin" /> : null}
              Mark as {doneWord}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

/** A row's buttons that work as soon as they are clicked, with no window first. */
type RowButton = "pay" | "again" | "hide"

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
  featuredOnSale,
  busy,
  spinning,
  onChange,
  onPeople,
  onTimes,
  onEnd,
  onWithdraw,
  onAgain,
  onStopShowing,
  onPay,
}: {
  property: OwnerProperty
  siteUrl: string
  /** The site's Real estate page is on, so there is somewhere for a property to go. */
  canAct: boolean
  /** A plan it can buy is on sale. Without one, only a property already featured has the button. */
  featuredOnSale: boolean
  /** Anything on the card is running, so a second click waits. */
  busy: boolean
  /** The button of this row that is running. */
  spinning: RowButton | null
  onChange: () => void
  onPeople: (kind: OwnerPeopleKind) => void
  onTimes: () => void
  onEnd: (how: "done" | "down") => void
  onWithdraw: () => void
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
  // While a change waits, Change is left off: the badge already says why.
  const changeWords = fixable
    ? property.status === "refused"
      ? "Fix"
      : "Send it again"
    : active && !changeWaiting
      ? "Change"
      : null
  const canWithdraw = property.status === "waiting" || (active && changeWaiting)
  const doneWord = details.deal === "rent" ? "rented" : "sold"
  /** A button's own words with its property's name after them, because every row has the same buttons. */
  const named = (words: string) => `${words}, ${details.title}`
  /** Each list that ever had somebody on it. A number that outlived its people still opens the list, which says so. */
  const people = (
    [
      { kind: "enquiries", count: counts?.enquiries ?? 0, one: "enquiry", icon: MessageSquareIcon },
      { kind: "viewings", count: counts?.viewings ?? 0, one: "viewing", icon: CalendarClockIcon },
      { kind: "applications", count: counts?.applications ?? 0, one: "application", icon: ClipboardListIcon },
    ] as const
  ).filter((each) => each.count > 0)
  return (
    <li className="grid grid-cols-1 gap-1 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 truncate text-sm font-medium">{details.title}</span>
        <Badge variant={badge.variant}>{badge.words}</Badge>
        {active && changeWaiting ? <Badge variant="outline">Change waiting for approval</Badge> : null}
        {active || shownAsEnded ? (
          <a
            href={`${siteUrl}/real-estate/${property.slug}`}
            target="_blank"
            rel="noreferrer"
            aria-label={named("See its page")}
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
      canWithdraw ||
      people.length ||
      property.status === "unpaid" ||
      shownAsEnded ||
      (canAct && (fixable || property.status === "ended")) ? (
        <div className="flex flex-wrap gap-2 pt-1">
          {people.map(({ kind, count, one, icon: Icon }) => {
            const words = `${count.toLocaleString()} ${plural(count, one, kind)}`
            return (
              <Button
                key={kind}
                type="button"
                variant="outline"
                size="sm"
                aria-label={named(words)}
                onClick={() => onPeople(kind)}
              >
                <Icon />
                {words}
              </Button>
            )
          })}
          {property.status === "unpaid" ? (
            <Button type="button" size="sm" disabled={busy} aria-label={named(`Pay ${fee}`)} onClick={onPay}>
              {spinning === "pay" ? <Loader2Icon className="animate-spin" /> : <CreditCardIcon />}
              Pay {fee}
            </Button>
          ) : null}
          {canAct && changeWords ? (
            <Button type="button" variant="outline" size="sm" aria-label={named(changeWords)} onClick={onChange}>
              <SettingsIcon />
              {changeWords}
            </Button>
          ) : null}
          {canWithdraw ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={named(active ? "Withdraw change" : "Withdraw")}
              onClick={onWithdraw}
            >
              <Trash2Icon />
              {active ? "Withdraw change" : "Withdraw"}
            </Button>
          ) : null}
          {active && canAct && (property.featured || featuredOnSale) ? (
            <FeaturedPlansPopover
              featuredNow={property.featured}
              noun="property"
              of={details.title}
              size="sm"
              load={() => loadPropertyFeaturedPurchase(property.id)}
              start={(planId) => startPropertyFeaturedCheckout(property.id, planId)}
            />
          ) : null}
          {active ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={named("Open houses and viewing times")}
              onClick={onTimes}
            >
              <CalendarPlusIcon />
              Open houses and viewing times
            </Button>
          ) : null}
          {active ? (
            <>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={named(`Mark as ${doneWord}`)}
                onClick={() => onEnd("done")}
              >
                <CheckIcon />
                Mark as {doneWord}
              </Button>
              <Button type="button" variant="ghost" size="sm" aria-label={named("Take it down")} onClick={() => onEnd("down")}>
                <Trash2Icon />
                Take it down
              </Button>
            </>
          ) : null}
          {property.status === "ended" && canAct ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              aria-label={named("Post again")}
              onClick={onAgain}
            >
              {spinning === "again" ? <Loader2Icon className="animate-spin" /> : <RotateCcwIcon />}
              Post again
            </Button>
          ) : null}
          {/* The owner's consent to advertise a sale can end, so this works whatever the site's switch says. */}
          {shownAsEnded ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              aria-label={named(`Stop showing it as ${doneWord}`)}
              onClick={onStopShowing}
            >
              {spinning === "hide" ? <Loader2Icon className="animate-spin" /> : <EyeOffIcon />}
              Stop showing it as {doneWord}
            </Button>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}
