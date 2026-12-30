import * as React from "react"
import { Loader2Icon, PlusIcon } from "lucide-react"

import { CharacterCount } from "@/components/shared/character-count"
import { PickGroup, RowButton } from "@/components/shared/notes/pick-rows"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import type { Category } from "@/lib/api/directory/categories"
import {
  getFeaturedErrorMessage,
  loadFeaturedAdmin,
  removeFeaturedPlan,
  saveFeaturedPlanAction,
  type FeaturedPlan,
  type FeaturedPlanKind,
} from "@/lib/api/directory/featured"
import { loadRealEstateNeighbourhoods } from "@/lib/api/real-estate/real-estate"
import { categoryTreeOrder } from "@/lib/directory/category-tree"
import { formatMoney } from "@/lib/format/money"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import { BoxProblem } from "@/components/shared/box-problem"
import { WrappedTitle } from "@/components/directory/wrapped-title"

/**
 * What the site sells the top of its pages for, in General of the Listings
 * dashboard's left ⋮ (Tyler, 21 Dec 2026: "move feature plans into the 3 dot
 * dropdown", then "the plans should be in general, not a tab"). It was a row
 * of the Dashboards block with a list and a record of its own. Now each plan
 * is a row under Page, as Cover photo is, and opens in a window.
 */

/** The Category value when a plan sells the whole directory. */
const WHOLE_DIRECTORY = "all"

const KIND_LABELS: Record<FeaturedPlanKind, string> = { listing: "Listings", event: "Events", deal: "Deals", property: "Properties", person: "People" }

type PlanDraft = {
  kind: FeaturedPlanKind
  name: string
  description: string
  price: string
  currency: string
  days: string
  categoryId: string
  spots: string
  priority: string
  active: boolean
  monthly: boolean
}

/** Off sale until it is checked. */
const EMPTY_DRAFT: PlanDraft = {
  kind: "listing",
  name: "",
  description: "",
  price: "",
  currency: "usd",
  days: "30",
  categoryId: WHOLE_DIRECTORY,
  spots: "3",
  priority: "0",
  active: false,
  monthly: false,
}

function toDraft(plan: FeaturedPlan): PlanDraft {
  return {
    kind: plan.kind,
    name: plan.name,
    description: plan.description,
    price: String(plan.priceCents / 100),
    currency: plan.currency,
    // A plan switched from every month back to once needs days again.
    days: plan.durationDays ? String(plan.durationDays) : "30",
    categoryId: plan.categoryId ?? WHOLE_DIRECTORY,
    spots: plan.categorySpots ? String(plan.categorySpots) : "3",
    priority: String(plan.priority),
    active: plan.active,
    monthly: plan.renewsMonthly,
  }
}

/** "$49" for a one-off plan, "$49/mo" for one that renews, short so the name has room. */
function priceText(plan: Pick<FeaturedPlan, "priceCents" | "currency" | "renewsMonthly">) {
  const price = formatMoney(plan.priceCents, plan.currency)
  return plan.renewsMonthly ? `${price}/mo` : price
}

/** The window open: a plan and how many of its spots are taken, or a new one. */
export type FeaturedPlanWindow = { plan: FeaturedPlan; taken: number; /** Bought, or being paid for, so it can't be deleted. */ sold: boolean } | { plan: null }

/**
 * Every plan, those on sale first, each opening its window, then New plan. A
 * green dot is on sale, a grey one off. A plan that sells a set number of
 * spots says how many are taken.
 */
export function FeaturedPlansGroup({ version, onOpen }: { version: number; onOpen: (window: FeaturedPlanWindow) => void }) {
  const read = useLoad(() => loadFeaturedAdmin({ limit: 1 }), getFeaturedErrorMessage, {
    // A plan saved or deleted reads the list again.
    keys: [version],
    remember: "directory-featured-plans",
  })
  const plans = [...(read.data?.plans ?? [])].sort((a, b) => Number(b.active) - Number(a.active))
  return (
    <PickGroup title="Featured plans">
      {read.data ? null : read.error ? (
        <ErrorRow message={read.error} onRetry={read.retry} className="p-3" />
      ) : (
        <LoadingRow label="Reading the plans…" />
      )}
      {plans.map((plan) => {
        const taken = read.data?.spotsTaken[plan.id] ?? 0
        return (
          <RowButton
            key={plan.id}
            open={false}
            label={plan.name}
            value={
              <>
                <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", plan.active ? "bg-emerald-500" : "bg-muted-foreground/40")} />
                <span className="sr-only">{plan.active ? "On sale" : "Off sale"}</span>
                {priceText(plan)}
                {plan.categoryId && plan.categorySpots ? (
                  <span className="text-muted-foreground">{`${taken} of ${plan.categorySpots}`}</span>
                ) : null}
              </>
            }
            // A long name is cut short, and the price always shows whole.
            className="[&>span:first-child]:min-w-0 [&>span:first-child]:shrink [&>span:first-child]:truncate [&>span:nth-child(2)]:flex-[1_0_auto]"
            onClick={() => onOpen({ plan, taken, sold: read.data?.soldPlanIds.includes(plan.id) ?? false })}
          />
        )
      })}
      <button
        type="button"
        className={cn("flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left text-[13px] hover:bg-muted", focusRingInset)}
        onClick={() => onOpen({ plan: null })}
      >
        <PlusIcon className="size-4" aria-hidden />
        New plan
      </button>
    </PickGroup>
  )
}

/**
 * What a property plan is the top of: the whole Real estate page, or one of
 * the site's neighbourhoods (task real-estate/01, Part 43). Read only when a
 * property plan is open.
 */
function NeighbourhoodSelect({
  value,
  goneName,
  onChange,
}: {
  value: string
  /** The saved neighbourhood's name, for one the site no longer has and while the list is read. */
  goneName: string
  onChange: (categoryId: string) => void
}) {
  const read = useLoad(loadRealEstateNeighbourhoods, getFeaturedErrorMessage, { remember: "real-estate-neighbourhoods" })
  const rows = read.data ?? []
  return (
    <>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id="featured-plan-top-of" className="h-8 w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={WHOLE_DIRECTORY}>The whole Real estate page</SelectItem>
          {value !== WHOLE_DIRECTORY && !rows.some((each) => each.id === value) ? (
            <SelectItem value={value}>{goneName || "Neighbourhood deleted"}</SelectItem>
          ) : null}
          {rows.map((each) => (
            <SelectItem key={each.id} value={each.id}>
              {each.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {read.error ? <ErrorRow message={read.error} onRetry={read.retry} /> : null}
      {read.data && rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          This site has no neighbourhoods yet. Pick the category that holds them in Settings, Directory.
        </p>
      ) : null}
    </>
  )
}

type PlanField = "name" | "price" | "currency" | "days" | "priority" | "spots"

/** The window's values as numbers, and why each wrong box stops a save. */
function readPlan(draft: PlanDraft) {
  const forListings = draft.kind === "listing"
  const forProperties = draft.kind === "property"
  // Charging monthly and a rank are a listing plan's alone. A property plan can sell the top of one neighbourhood (Part 43).
  const charged = forListings && draft.monthly
  const forOneCategory = (forListings || forProperties) && draft.categoryId !== WHOLE_DIRECTORY
  // An event's spot lasts until the event ends, and a monthly one until it is cancelled.
  const hasDays = draft.kind !== "event" && !charged
  const dollars = Number(draft.price)
  const duration = Number(draft.days)
  const rank = Number(draft.priority)
  const places = Number(draft.spots)
  const whole = (value: number, from: number, to: number) => Number.isInteger(value) && value >= from && value <= to
  const priceReads = /^\d+(?:\.\d{1,2})?$/.test(draft.price.trim()) && dollars > 0 && dollars <= 1_000_000
  // In the window's own order, so the cursor goes to the first wrong one.
  const wrong: Partial<Record<PlanField, string>> = {
    ...(draft.name.trim() ? {} : { name: "Give the plan a name." }),
    ...(forOneCategory && !whole(places, 1, 100) ? { spots: "Type a whole number from 1 to 100." } : {}),
    ...(forListings && !whole(rank, -10_000, 10_000) ? { priority: "Type a whole number from -10,000 to 10,000." } : {}),
    ...(priceReads ? {} : { price: "Type a price above 0, up to 1,000,000, with at most two decimals." }),
    ...(/^[a-zA-Z]{3}$/.test(draft.currency.trim()) ? {} : { currency: "Type three letters, such as CAD." }),
    ...(hasDays && !whole(duration, 1, 3650) ? { days: "Type a whole number from 1 to 3650." } : {}),
  }
  return { wrong, forListings, forProperties, charged, forOneCategory, hasDays, dollars, duration, rank, places }
}

/**
 * The window a plan is made and changed in. What a plan is for is fixed once
 * it is made, so an earlier buyer's purchase never changes. Duplicate and
 * Delete are at its foot. Key it by the plan, so its boxes start fresh.
 */
export function FeaturedPlanDialog({
  shown,
  categories,
  onClose,
  onSaved,
}: {
  shown: FeaturedPlanWindow | null
  categories: Category[]
  onClose: () => void
  /** After a save or a delete. */
  onSaved: () => void
}) {
  // Duplicate turns this same window into a new plan, filled in. A second
  // window in its place lost the ⋮ behind it, which then closed.
  const [copying, setCopying] = React.useState(false)
  const plan = copying ? null : (shown?.plan ?? null)
  const [openedWith] = React.useState<PlanDraft>(() => (plan ? toDraft(plan) : EMPTY_DRAFT))
  const [draft, setDraft] = React.useState(openedWith)
  const [attempted, setAttempted] = React.useState(false)
  const [deleting, setDeleting] = React.useState(false)
  const [run, busy] = useAsyncAction(getFeaturedErrorMessage)
  const nameInput = React.useRef<HTMLInputElement>(null)
  const treeRows = React.useMemo(() => categoryTreeOrder(categories), [categories])
  const update = (patch: Partial<PlanDraft>) => setDraft((current) => ({ ...current, ...patch }))
  const read = readPlan(draft)
  const wrong = attempted ? read.wrong : {}
  /** The props that mark a box and point at the reason under it. */
  const mark = (field: PlanField) => ({
    "aria-invalid": Boolean(wrong[field]),
    "aria-describedby": wrong[field] ? `featured-plan-${field}-problem` : undefined,
  })
  // A copy holds words nobody has saved yet, so closing it asks too.
  const dirty = copying || JSON.stringify(draft) !== JSON.stringify(openedWith)

  const save = () => {
    setAttempted(true)
    // The reason is under the box, so the cursor goes there rather than a toast.
    const first = Object.keys(read.wrong)[0]
    if (first) {
      document.getElementById(`featured-plan-${first}`)?.focus()
      return
    }
    void run(async () => {
      await saveFeaturedPlanAction({
        id: plan?.id,
        kind: draft.kind,
        name: draft.name.trim(),
        description: draft.description,
        priceCents: Math.round(read.dollars * 100),
        currency: draft.currency.trim(),
        durationDays: read.hasDays ? read.duration : null,
        categoryId: read.forOneCategory ? draft.categoryId : null,
        categorySpots: read.forOneCategory ? read.places : null,
        priority: read.forListings ? read.rank : 0,
        active: draft.active,
        renewsMonthly: read.charged,
      })
      onSaved()
    })
  }

  const taken = shown?.plan ? shown.taken : 0
  const sold = Boolean(shown?.plan && shown.sold)

  return (
    <FormDialog open={shown !== null} dirty={dirty} busy={busy} onClose={onClose}>
      {(requestClose) => (
        <DialogContent
          variant="admin"
          onOpenAutoFocus={(event) => {
            if (plan) return
            event.preventDefault()
            nameInput.current?.focus()
          }}
        >
          <DialogHeader>
            <DialogTitle>{plan ? "Edit featured plan" : "New featured plan"}</DialogTitle>
            <DialogDescription>
              {plan
                ? plan.categoryId && plan.categorySpots
                  ? `${taken} of ${plan.categorySpots} spots taken. `
                  : `${taken} running. `
                : ""}
              The saved price is the only price sent to Stripe.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(event) => {
              event.preventDefault()
              save()
            }}
          >
            <DialogBody>
              <Card size="sm">
                <CardHeader>
                  <CardTitle>Basics</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                  <div className="grid gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <FieldLabel htmlFor="featured-plan-name">Name</FieldLabel>
                      <CharacterCount value={draft.name} max={120} />
                    </div>
                    <Input
                      id="featured-plan-name"
                      ref={nameInput}
                      maxLength={120}
                      value={draft.name}
                      {...mark("name")}
                      onChange={(event) => update({ name: event.target.value })}
                    />
                    <BoxProblem id="featured-plan-name" words={wrong.name} />
                  </div>
                  <div className="grid gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <FieldLabel htmlFor="featured-plan-description">Description</FieldLabel>
                      <CharacterCount value={draft.description} max={500} />
                    </div>
                    <Textarea
                      id="featured-plan-description"
                      rows={2}
                      maxLength={500}
                      value={draft.description}
                      onChange={(event) => update({ description: event.target.value })}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="featured-plan-active"
                      checked={draft.active}
                      onCheckedChange={(value) => update({ active: value === true })}
                    />
                    <Label htmlFor="featured-plan-active" className="font-normal">
                      On sale
                    </Label>
                  </div>
                </CardContent>
              </Card>

              <Card size="sm">
                <CardHeader>
                  <CardTitle>What it sells</CardTitle>
                  {draft.kind === "event" ? (
                    <CardDescription>
                      An event's spot starts when the owner pays and ends when the event ends. Featured events sit soonest first among
                      themselves.
                    </CardDescription>
                  ) : draft.kind === "deal" ? (
                    <CardDescription>
                      A deal's spot starts when the owner pays and runs for these days, or until the deal ends if that comes first. End now
                      ends it too, with no refund.
                    </CardDescription>
                  ) : draft.kind === "property" ? (
                    <CardDescription>
                      A property's spot starts when its agent pays and runs for these days, or until the property ends if that comes first.
                      Only a listing's owner can buy one, for a property they posted from My listings.
                    </CardDescription>
                  ) : draft.kind === "person" ? (
                    <CardDescription>
                      A person's spot starts when they pay and runs for these days. It ends sooner, with no refund, if they come off the
                      lists. Only somebody with a claimed page can buy one, from My listings.
                    </CardDescription>
                  ) : null}
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-2">
                    <FieldLabel
                      htmlFor="featured-plan-kind"
                      hint="Set when the plan is made, so a plan never changes what an earlier buyer paid for."
                    >
                      For
                    </FieldLabel>
                    {plan ? (
                      // Fixed once the plan is made: a fact, not a control.
                      <p id="featured-plan-kind" className="flex h-8 items-center text-sm">
                        {KIND_LABELS[draft.kind]}
                      </p>
                    ) : (
                      <Select
                        value={draft.kind}
                        // A category is not a neighbourhood, so what the plan is the top of starts again.
                        onValueChange={(value) => update({ kind: value as FeaturedPlanKind, categoryId: WHOLE_DIRECTORY })}
                      >
                        <SelectTrigger id="featured-plan-kind" className="h-8 w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {(Object.keys(KIND_LABELS) as FeaturedPlanKind[]).map((kind) => (
                            <SelectItem key={kind} value={kind}>
                              {KIND_LABELS[kind]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                  {read.forListings ? (
                    <div className="grid gap-2">
                      <FieldLabel htmlFor="featured-plan-top-of">Top of</FieldLabel>
                      <Select value={draft.categoryId} onValueChange={(categoryId) => update({ categoryId })}>
                        <SelectTrigger id="featured-plan-top-of" className="h-8 w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={WHOLE_DIRECTORY}>The whole directory</SelectItem>
                          {read.forOneCategory && !treeRows.some(({ category }) => category.id === draft.categoryId) ? (
                            <SelectItem value={draft.categoryId}>{plan?.categoryName || "Category deleted"}</SelectItem>
                          ) : null}
                          {treeRows.map(({ category, depth }) => (
                            <SelectItem key={category.id} value={category.id}>
                              {`${"\u00a0".repeat(depth * 2)}${category.name}`}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}
                  {read.forProperties ? (
                    <div className="grid gap-2">
                      <FieldLabel htmlFor="featured-plan-top-of">Top of</FieldLabel>
                      <NeighbourhoodSelect
                        value={draft.categoryId}
                        goneName={plan?.categoryName ?? ""}
                        onChange={(categoryId) => update({ categoryId })}
                      />
                    </div>
                  ) : null}
                  {read.forOneCategory ? (
                    <div className="grid gap-2">
                      <FieldLabel
                        htmlFor="featured-plan-spots"
                        hint={
                          read.forProperties
                            ? "How many properties can hold a paid spot on that neighbourhood's page at once. First come, first served."
                            : "How many listings can hold a paid spot on that category's page at once. First come, first served."
                        }
                      >
                        Spots
                      </FieldLabel>
                      <Input
                        id="featured-plan-spots"
                        inputMode="numeric"
                        value={draft.spots}
                        {...mark("spots")}
                        onChange={(event) => update({ spots: event.target.value })}
                      />
                      <BoxProblem id="featured-plan-spots" words={wrong.spots} />
                    </div>
                  ) : null}
                  {read.forListings ? (
                    <div className="grid gap-2">
                      <FieldLabel htmlFor="featured-plan-priority" hint="The higher number shows first.">
                        Priority
                      </FieldLabel>
                      <Input
                        id="featured-plan-priority"
                        inputMode="numeric"
                        value={draft.priority}
                        {...mark("priority")}
                        onChange={(event) => update({ priority: event.target.value })}
                      />
                      <BoxProblem id="featured-plan-priority" words={wrong.priority} />
                    </div>
                  ) : null}
                </CardContent>
              </Card>

              <Card size="sm">
                <CardHeader>
                  <CardTitle>Price</CardTitle>
                  {read.charged ? (
                    <CardDescription>
                      Charges the price every month until the owner cancels. A declined card keeps the spot for 3 more days, then it ends and
                      the owner gets an email.
                    </CardDescription>
                  ) : null}
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2">
                  {read.forListings ? (
                    <div className="grid gap-2">
                      <FieldLabel htmlFor="featured-plan-charges">Charges</FieldLabel>
                      <Select
                        value={draft.monthly ? "monthly" : "once"}
                        onValueChange={(value) => update({ monthly: value === "monthly" })}
                      >
                        <SelectTrigger id="featured-plan-charges" className="h-8 w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="once">Once</SelectItem>
                          <SelectItem value="monthly">Every month</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}
                  <div className="grid gap-2">
                    <FieldLabel htmlFor="featured-plan-price">{read.charged ? "Price a month" : "Price"}</FieldLabel>
                    <Input
                      id="featured-plan-price"
                      inputMode="decimal"
                      placeholder="49"
                      value={draft.price}
                      {...mark("price")}
                      onChange={(event) => update({ price: event.target.value })}
                    />
                    <BoxProblem id="featured-plan-price" words={wrong.price} />
                  </div>
                  <div className="grid gap-2">
                    <FieldLabel htmlFor="featured-plan-currency">Currency</FieldLabel>
                    <Input
                      id="featured-plan-currency"
                      maxLength={3}
                      value={draft.currency}
                      {...mark("currency")}
                      onChange={(event) => update({ currency: event.target.value })}
                    />
                    <BoxProblem id="featured-plan-currency" words={wrong.currency} />
                  </div>
                  {read.hasDays ? (
                    <div className="grid gap-2">
                      <FieldLabel htmlFor="featured-plan-days">Days</FieldLabel>
                      <Input
                        id="featured-plan-days"
                        inputMode="numeric"
                        value={draft.days}
                        {...mark("days")}
                        onChange={(event) => update({ days: event.target.value })}
                      />
                      <BoxProblem id="featured-plan-days" words={wrong.days} />
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            </DialogBody>
            <DialogFooter>
              {plan ? (
                <div className="mr-auto flex flex-wrap items-center gap-2">
                  {sold ? (
                    <p className="text-sm text-muted-foreground">Somebody has bought it or started to, so take it off sale instead of deleting it.</p>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      disabled={busy}
                      onClick={() => setDeleting(true)}
                    >
                      Delete
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => {
                      update({ name: `${draft.name} copy`.slice(0, 120), active: false })
                      setAttempted(false)
                      setCopying(true)
                      nameInput.current?.focus()
                    }}
                  >
                    Duplicate
                  </Button>
                </div>
              ) : null}
              <Button type="button" variant="outline" disabled={busy} onClick={requestClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
                {plan ? "Save changes" : "Create plan"}
              </Button>
            </DialogFooter>
          </form>
          {plan ? (
            <ConfirmDialog
              open={deleting}
              onOpenChange={setDeleting}
              title={<WrappedTitle>Delete {plan.name}?</WrappedTitle>}
              description="Nobody has bought it. It goes for good."
              confirmLabel="Delete plan"
              destructive
              loading={busy}
              onConfirm={() =>
                void run(async () => {
                  try {
                    await removeFeaturedPlan(plan.id)
                  } finally {
                    setDeleting(false)
                  }
                  onSaved()
                })
              }
            />
          ) : null}
        </DialogContent>
      )}
    </FormDialog>
  )
}
