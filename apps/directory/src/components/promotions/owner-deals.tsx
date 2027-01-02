import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import {
  Loader2Icon,
  MapPinIcon,
  PlusIcon,
  RotateCcwIcon,
  ScanLineIcon,
  SettingsIcon,
  TagIcon,
  Trash2Icon,
} from "lucide-react"

import { FeaturedPlansPopover } from "@/components/directory/featured-plans-popover"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import {
  DealCard,
  DealClaimsCard,
  DealMembersCard,
  DealDaysCard,
  DealHeadlineCard,
  DealTimesCard,
  DealWordsCard,
} from "@/components/promotions/deal-fields"
import { ShareButtons } from "@/components/posts/public/post-share"
import { COUNTER_TIP, CounterForm } from "@/components/promotions/counter-panel"
import { WhoClaimedList } from "@/components/promotions/who-claimed"
import { BoxProblem } from "@/components/shared/box-problem"
import { CharacterCount } from "@/components/shared/character-count"
import { ImageUpload } from "@/components/shared/image-upload"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { focusRing } from "@/lib/layout/focus-ring"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import type { OwnedListing } from "@/lib/api/directory/claims"
import {
  loadDealFeaturedPurchase,
  startDealFeaturedCheckout,
} from "@/lib/api/directory/featured"
import { loadMyDealClaims, type DealClaim } from "@/lib/api/promotions/claims"
import {
  endMyDeal,
  getOwnerDealErrorMessage,
  loadMyListingHours,
  sendChangeToMyDeal,
  sendDealForMyListing,
  sendMyDealAgain,
  withdrawMyDeal,
  type OwnerDeal,
  type OwnerDeals,
} from "@/lib/api/promotions/owner"
import { useLastValue } from "@/lib/hooks/use-last-value"
import {
  blankDealContent,
  dealContentFrom,
  dealContentInput,
  type DealContentFields,
} from "@/lib/promotions/deal-content"
import { codesClaimedText } from "@/lib/promotions/claim-fields"
import { dealCountsText } from "@/lib/promotions/deal-counts"
import { dealAdminDaysText } from "@/lib/promotions/deal-days"
import { shownHeadline } from "@/lib/promotions/deal-headline"
import { dealProblems, firstDealProblem } from "@/lib/promotions/deal-problems"
import { hasDealTimes } from "@/lib/promotions/deal-times"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * An owner's deals at their own listing, on the business dashboard: the ones they have
 * sent, each with where it stands, and "Add deal".
 *
 * Nothing here publishes anything. A new deal and every change go to the
 * site's admin, and approving is what puts them on the Deals page. "End now"
 * is the one thing that works at once, because taking a deal down is never
 * the risky direction. A live deal can also be featured, paid for through
 * Stripe the same way as the listing, while the site has a deal plan on sale.
 * Whatever still waits can be withdrawn,
 * and a deal that was not approved has Fix, as an owner's job does.
 */
export function OwnerDealsCard({
  listing,
  owner,
  fix,
  featuredOnSale,
}: {
  listing: OwnedListing
  owner: OwnerDeals
  /** The deal whose window opens with the page, from Needs you. */
  fix?: string
  /** The site sells featured deals, so there is something behind Feature. */
  featuredOnSale: boolean
}) {
  /** The deal the window is open on and what for, "new" for a new one, or null while closed. */
  const [opened, setOpened] = React.useState<OpenedDeal | "new" | null>(() => {
    const deal = owner.deals[listing.listingId]?.find((each) => each.requestId === fix)
    return deal ? { deal, again: false } : null
  })
  const [ending, setEnding] = React.useState<OwnerDeal | null>(null)
  const [withdrawing, setWithdrawing] = React.useState<OwnerDeal | null>(null)
  // Held through each window's closing fade, so its title never loses the name.
  const lastOpened = useLastValue(opened)
  const lastEnding = useLastValue(ending)
  const lastWithdrawing = useLastValue(withdrawing)
  const [withdrawBusy, setWithdrawBusy] = React.useState(false)
  const [claimsOf, setClaimsOf] = React.useState<OwnerDeal | null>(null)
  const [endBusy, setEndBusy] = React.useState(false)
  const router = useRouter()
  const deals = owner.deals[listing.listingId] ?? []
  const site = owner.sites[listing.siteId]
  const dealsOn = site?.dealsOn ?? false

  async function endNow() {
    const live = ending?.live
    if (!live) return
    dismissErrorToast()
    setEndBusy(true)
    try {
      const result = await endMyDeal(live.id)
      if (!result.ended) {
        showErrorToast(result.problem)
        return
      }
      await router.invalidate()
      setEnding(null)
    } catch (error) {
      showErrorToast(getOwnerDealErrorMessage(error))
    } finally {
      setEndBusy(false)
    }
  }

  async function withdraw(deal: OwnerDeal) {
    dismissErrorToast()
    setWithdrawBusy(true)
    try {
      const result = await withdrawMyDeal(deal.requestId)
      // Already answered by the admin: the card is read again so it shows how.
      await router.invalidate()
      setWithdrawing(null)
      if (!result.withdrawn) showErrorToast(result.problem)
    } catch (error) {
      showErrorToast(getOwnerDealErrorMessage(error))
    } finally {
      setWithdrawBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TagIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            <CardTitle>Deals at {listing.title}</CardTitle>
          </div>
          {dealsOn ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpened("new")}
            >
              <PlusIcon />
              Add deal
            </Button>
          ) : null}
        </div>
        <CardDescription>
          {dealsOn
            ? `Each deal and each change goes to ${listing.siteName}'s admin. Once it is approved, it is on the Deals page.`
            : `${listing.siteName} has its Deals page switched off, so deals cannot be added here.`}
        </CardDescription>
      </CardHeader>
      {deals.length || dealsOn ? (
        <CardContent>
          {deals.length ? (
            <ul className="-mx-4 divide-y border-t">
              {deals.map((deal) => (
                <OwnerDealRow
                  key={deal.requestId}
                  deal={deal}
                  siteUrl={listing.siteUrl}
                  canAct={dealsOn}
                  featuredOnSale={featuredOnSale}
                  onChange={() => setOpened({ deal, again: false })}
                  onAgain={() => setOpened({ deal, again: true })}
                  onEnd={() => setEnding(deal)}
                  onWithdraw={() => setWithdrawing(deal)}
                  onClaims={() => setClaimsOf(deal)}
                />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              No deals yet. Add one, and it goes to the admin to approve.
            </p>
          )}
        </CardContent>
      ) : null}

      <OwnerDealDialog
        open={opened !== null}
        listing={listing}
        from={lastOpened === "new" ? null : lastOpened}
        sellsMemberships={owner.sellsMemberships}
        zone={site?.zone ?? "the site's time zone"}
        onClose={() => setOpened(null)}
      />
      <OwnerClaimsDialog
        deal={claimsOf}
        onClose={() => setClaimsOf(null)}
      />
      <ConfirmDialog
        open={ending !== null}
        onOpenChange={(next) => {
          if (!next) setEnding(null)
        }}
        title={<WrappedTitle>End {lastEnding?.live?.content.title ?? "this deal"} now?</WrappedTitle>}
        description={`It disappears from the Deals page straight away, and its page says it has ended.${lastEnding?.live?.featured ? " It stops being featured too, and a paid featured spot is not refunded." : ""} To bring it back, click Run again and send it with new days.`}
        confirmLabel="End now"
        loading={endBusy}
        onConfirm={() => void endNow()}
      />
      <ConfirmDialog
        open={withdrawing !== null}
        onOpenChange={(next) => {
          if (!next) setWithdrawing(null)
        }}
        title={
          <WrappedTitle>
            {lastWithdrawing?.live
              ? `Withdraw your change to ${lastWithdrawing.title}?`
              : `Withdraw ${lastWithdrawing?.title ?? "this deal"}?`}
          </WrappedTitle>
        }
        description={
          lastWithdrawing?.live
            ? "The change is dropped, and the live deal stays exactly as it is."
            : "It is taken out of the queue, and the admin never sees it."
        }
        confirmLabel="Withdraw"
        loading={withdrawBusy}
        onConfirm={() => {
          if (withdrawing) void withdraw(withdrawing)
        }}
      />
    </Card>
  )
}

const REQUEST_WORDS: Record<OwnerDeal["status"], string> = {
  pending: "Waiting for approval",
  approved: "Approved",
  rejected: "Not approved",
}

function OwnerDealRow({
  deal,
  siteUrl,
  canAct,
  featuredOnSale,
  onChange,
  onAgain,
  onEnd,
  onWithdraw,
  onClaims,
}: {
  deal: OwnerDeal
  siteUrl: string
  /** The site's Deals page is on, so there is somewhere for a deal to go. */
  canAct: boolean
  /** Without one, only a deal already featured has the button. */
  featuredOnSale: boolean
  /** Opens the window: a change to a live deal, or a fix to one that was not approved. */
  onChange: () => void
  /** Opens the window on a new deal that starts from this one. */
  onAgain: () => void
  onEnd: () => void
  onWithdraw: () => void
  onClaims: () => void
}) {
  const live = deal.live
  const ended = live?.stage === "ended"
  const canFix = canAct && deal.sent !== null
  const canWithdraw = deal.status === "pending" || Boolean(live?.changeWaiting)
  return (
    <li className="grid grid-cols-1 gap-1 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 truncate text-sm font-medium">
          {shownHeadline(deal.headline)} · {deal.title}
        </span>
        <Badge
          variant={
            deal.status === "pending"
              ? "default"
              : deal.status === "approved" && !ended
                ? "secondary"
                : "outline"
          }
        >
          {ended ? "Ended" : REQUEST_WORDS[deal.status]}
        </Badge>
        {live?.changeWaiting ? (
          <Badge variant="outline">Change waiting for approval</Badge>
        ) : null}
        {live && !ended ? (
          <a
            href={`${siteUrl}/deals/${live.slug}`}
            target="_blank"
            rel="noreferrer"
            aria-label={`See the page for ${deal.title}`}
            className={`rounded-sm text-sm underline-offset-4 hover:underline ${focusRing}`}
          >
            See its page
          </a>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        {dealAdminDaysText(deal)}
      </p>
      {live ? (
        <p className="text-xs text-muted-foreground">
          {dealCountsText(live)}
        </p>
      ) : null}
      {deal.status === "rejected" && deal.reviewNote ? (
        <p className="text-xs whitespace-pre-wrap text-muted-foreground">
          The admin said: {deal.reviewNote}
        </p>
      ) : null}
      {live && live.changeRefused !== null ? (
        <p className="text-xs whitespace-pre-wrap text-muted-foreground">
          Your last change was not made.
          {live.changeRefused ? ` The admin said: ${live.changeRefused}` : ""}
        </p>
      ) : null}
      {deal.status === "approved" && live === null ? (
        <p className="text-xs text-muted-foreground">
          The admin has removed this deal.
        </p>
      ) : null}
      {(live && canAct) || canFix || canWithdraw ? (
        <div className="flex flex-wrap gap-2 pt-1">
          {live && !ended && canAct ? (
            <>
              {live.featured || featuredOnSale ? (
                <FeaturedPlansPopover
                  featuredNow={live.featured}
                  noun="deal"
                  of={deal.title}
                  size="sm"
                  load={() => loadDealFeaturedPurchase(live.id)}
                  start={(planId) => startDealFeaturedCheckout(live.id, planId)}
                />
              ) : null}
              {/* While a change waits, Change is left off: the badge already says why. */}
              {live.changeWaiting ? null : (
                <Button type="button" variant="outline" size="sm" aria-label={`Change ${deal.title}`} onClick={onChange}>
                  <SettingsIcon />
                  Change
                </Button>
              )}
              {/* Ghost with a bin, the same as an event's Withdraw beside it on
                  this page: both take the thing off the site. */}
              <Button type="button" variant="ghost" size="sm" aria-label={`End ${deal.title} now`} onClick={onEnd}>
                <Trash2Icon />
                End now
              </Button>
              {live.content.takesClaims ? (
                <Button type="button" variant="ghost" size="sm" aria-label={`At the counter for ${deal.title}`} onClick={onClaims}>
                  <ScanLineIcon />
                  At the counter
                </Button>
              ) : null}
            </>
          ) : null}
          {ended && canAct ? (
            <Button type="button" variant="outline" size="sm" aria-label={`Run ${deal.title} again`} onClick={onAgain}>
              <RotateCcwIcon />
              Run again
            </Button>
          ) : null}
          {canFix ? (
            <Button type="button" variant="outline" size="sm" aria-label={`Fix ${deal.title}`} onClick={onChange}>
              <SettingsIcon />
              Fix
            </Button>
          ) : null}
          {canWithdraw ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={live ? `Withdraw your change to ${deal.title}` : `Withdraw ${deal.title}`}
              onClick={onWithdraw}
            >
              <Trash2Icon />
              {live ? "Withdraw change" : "Withdraw"}
            </Button>
          ) : null}
        </div>
      ) : null}
      {live && !ended ? (
        <div className="flex flex-wrap gap-2 pt-1">
          <ShareButtons title={deal.title} url={`${siteUrl}/deals/${live.slug}`} />
        </div>
      ) : null}
    </li>
  )
}

type OpenedDeal = { deal: OwnerDeal; again: boolean }

/**
 * The owner's window for a new deal, a change to a live one, or a deal that
 * was not approved, filled in with what was sent. The same boxes as the
 * admin's window, less the listing, the address and the status: the listing
 * is always theirs, and nothing is published until the admin says so.
 */
function OwnerDealDialog({
  open,
  listing,
  from,
  sellsMemberships,
  zone,
  onClose,
}: {
  open: boolean
  listing: OwnedListing
  /** The deal being changed or fixed, or the one to run again. Null for a new one. */
  from: OpenedDeal | null
  /** The site sells a paid plan, so the "Members only" tick shows. */
  sellsMemberships: boolean
  /** The site's time zone in words, "Eastern Time". */
  zone: string
  onClose: () => void
}) {
  const router = useRouter()
  /** Run again is a new deal that starts from the old one. */
  const again = from?.again ? from.deal : null
  const deal = from && !from.again ? from.deal : null
  const live = deal?.live ?? null
  const sent = from?.deal.live?.content ?? from?.deal.sent ?? null
  const running = again !== null
  const startWith = React.useMemo(() => {
    if (!sent) return blankDealContent()
    const copied = dealContentFrom(sent)
    if (!running) return copied
    // The old days are over, so it starts on the ones a new deal does.
    const { startDate, endDate } = blankDealContent()
    return { ...copied, startDate, endDate }
  }, [sent, running])
  const [fields, setFields] = React.useState<DealContentFields>(startWith)
  const [tried, setTried] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [copying, setCopying] = React.useState(false)

  // Filled afresh each time the window opens, so a second deal starts clean.
  const openKey = open ? (from ? `${from.deal.requestId}:${from.again}` : "new") : null
  const [openedFor, setOpenedFor] = React.useState<string | null>(null)
  if (openedFor !== openKey) {
    setOpenedFor(openKey)
    if (openKey) {
      setFields(startWith)
      setTried(false)
    }
  }
  const dirty = JSON.stringify(fields) !== JSON.stringify(startWith)
  const wrong = dealProblems(fields)
  const problems = tried ? wrong : {}

  const update = <Key extends keyof DealContentFields>(
    key: Key,
    value: DealContentFields[Key]
  ) => setFields((current) => ({ ...current, [key]: value }))

  async function copyHours() {
    dismissErrorToast()
    setCopying(true)
    try {
      const hours = await loadMyListingHours(listing.claimId)
      if (!hours) throw new Error("You do not look after that listing any more.")
      if (!hasDealTimes(hours)) {
        throw new Error(`${listing.title} has no opening hours to copy.`)
      }
      update("times", hours)
    } catch (error) {
      showErrorToast(getOwnerDealErrorMessage(error))
    } finally {
      setCopying(false)
    }
  }

  async function send() {
    dismissErrorToast()
    setTried(true)
    // The reason is under the box, so the cursor goes there rather than a toast.
    const first = firstDealProblem("owner-deal", wrong, fields.times)
    if (first) {
      document.getElementById(first)?.focus()
      return
    }
    setBusy(true)
    try {
      const input = dealContentInput(fields)
      const result = live
        ? await sendChangeToMyDeal({ ...input, promotionId: live.id })
        : deal
          ? await sendMyDealAgain({ ...input, requestId: deal.requestId })
          : await sendDealForMyListing({ ...input, claimId: listing.claimId })
      if (!result.sent) {
        showErrorToast(result.problem)
        return
      }
      // Read again before the window closes, so the row is there when it does.
      await router.invalidate()
      onClose()
    } catch (error) {
      showErrorToast(getOwnerDealErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <FormDialog open={open} dirty={dirty} busy={busy} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin">
          <DialogHeader>
            <DialogTitle>
              {deal ? <WrappedTitle>{`${live ? "Change" : "Fix"} ${deal.title}`}</WrappedTitle> : again ? <WrappedTitle>{`Run ${again.title} again`}</WrappedTitle> : "Add a deal"}
            </DialogTitle>
            <DialogDescription>
              {live
                ? `It goes to ${listing.siteName}'s admin. The deal stays as it is until the change is approved.`
                : `It goes to ${listing.siteName}'s admin, and is on the Deals page once it is approved.`}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Card size="sm">
              <CardHeader>
                <CardTitle>The deal</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                <div className="grid gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor="owner-deal-title">Title</FieldLabel>
                    <CharacterCount value={fields.title} max={200} />
                  </div>
                  <Input
                    id="owner-deal-title"
                    value={fields.title}
                    maxLength={200}
                    placeholder="Free cookie with any coffee"
                    disabled={busy}
                    aria-invalid={Boolean(problems.title)}
                    aria-describedby={problems.title ? "owner-deal-title-problem" : undefined}
                    onChange={(event) => update("title", event.target.value)}
                  />
                  <BoxProblem id="owner-deal-title" words={problems.title} />
                </div>
                <div className="grid gap-1">
                  <span className="text-sm font-medium">Place</span>
                  {/* Wraps rather than truncating: one long line in a grid
                      widens the whole column, and every box beside it. */}
                  <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                    <MapPinIcon
                      className="mt-0.5 size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {listing.title}. Your deals are always at your listing.
                    </span>
                  </p>
                </div>
                <div className="grid gap-2">
                  <FieldLabel hint="Shown on the deal's card and at the top of its page. With none, your listing's own photo is used.">
                    Photo (optional)
                  </FieldLabel>
                  <ImageUpload
                    label="Photo"
                    showLabel={false}
                    value={fields.coverImage}
                    disabled={busy}
                    onChange={(url) => update("coverImage", url)}
                    aspect="square"
                    fit="cover"
                    className="max-w-24"
                  />
                </div>
              </CardContent>
            </Card>
            <DealHeadlineCard
              idPrefix="owner-deal"
              fields={fields}
              update={update}
              disabled={busy}
              problems={problems}
              oldDeal={Boolean(live) && !live?.content.dealType}
            />
            <DealDaysCard
              idPrefix="owner-deal"
              fields={fields}
              update={update}
              disabled={busy}
              problems={problems}
              zone={zone}
            />
            <DealTimesCard
              idPrefix="owner-deal"
              fields={fields}
              update={update}
              disabled={busy}
              problems={problems}
              copying={copying}
              onCopyHours={() => void copyHours()}
            />
            <DealClaimsCard
              idPrefix="owner-deal"
              fields={fields}
              update={update}
              disabled={busy}
              problems={problems}
            />
            {/* Hidden while the site sells no paid plan, unless the deal is
                already kept for members, so the tick can come off. */}
            {sellsMemberships || sent?.membersOnly ? (
              <DealMembersCard
                idPrefix="owner-deal"
                fields={fields}
                update={update}
                disabled={busy}
              />
            ) : null}
            <DealWordsCard
              idPrefix="owner-deal"
              fields={fields}
              update={update}
              disabled={busy}
            />
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={requestClose}
            >
              Cancel
            </Button>
            <Button type="button" disabled={busy} onClick={() => void send()}>
              {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
              Send for approval
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </FormDialog>
  )
}

/**
 * The counter for one of the owner's deals: a code box that marks a code
 * used, how many codes have been used, and who claimed. Only an admin can
 * take a claim away. The list is read when the window opens, so it is never
 * stale.
 */
function OwnerClaimsDialog({
  deal,
  onClose,
}: {
  deal: OwnerDeal | null
  onClose: () => void
}) {
  const liveId = deal?.live?.id ?? null
  const [loaded, setLoaded] = React.useState<{
    forId: string
    claims: DealClaim[]
  } | null>(null)

  React.useEffect(() => {
    if (!liveId) return
    let cancelled = false
    loadMyDealClaims(liveId).then(
      (claims) => {
        if (!cancelled) setLoaded({ forId: liveId, claims })
      },
      (error: unknown) => {
        if (cancelled) return
        showErrorToast(getOwnerDealErrorMessage(error))
        onClose()
      }
    )
    return () => {
      cancelled = true
    }
    // The fetch runs once per opened deal; the callback is the parent's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveId])

  const claims = loaded && loaded.forId === liveId ? loaded.claims : null
  const limit = deal?.live?.content.claimLimit ?? null
  const title = deal?.live?.content.title ?? "this deal"
  return (
    <Dialog
      open={liveId !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent variant="admin" className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>At the counter</DialogTitle>
          <DialogDescription>
            {claims
              ? `${title}. ${codesClaimedText(claims, limit)}.`
              : `${title}.`}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {liveId ? (
            <DealCard title="Check a code" description={COUNTER_TIP} className="grid gap-4">
              <CounterForm
                promotionId={liveId}
                dealTitle={title}
                onClaims={(next) => setLoaded({ forId: liveId, claims: next })}
              />
            </DealCard>
          ) : null}
          <Card size="sm">
            <CardHeader>
              <CardTitle>Who claimed</CardTitle>
            </CardHeader>
            <CardContent>
              {claims ? (
                <WhoClaimedList claims={claims} />
              ) : (
                <div className="flex h-24 items-center justify-center">
                  <Loader2Icon className="size-5 animate-spin text-muted-foreground" />
                </div>
              )}
            </CardContent>
          </Card>
        </DialogBody>
        <DialogFooter>
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
