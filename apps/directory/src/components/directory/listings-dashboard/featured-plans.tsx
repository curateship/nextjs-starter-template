import * as React from "react"
import { BadgeDollarSignIcon, CopyIcon, InfoIcon, PlusIcon, StarIcon, TagIcon, Trash2Icon } from "lucide-react"

import { useSiteSettings } from "@/components/directory/dashboard-settings/site-settings"
import { CharacterCount } from "@/components/shared/character-count"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView, QuestionView } from "@/components/shared/dropdown-view"
import { MenuBand, MenuViewRow } from "@/components/shared/notes/menu-views"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DisabledReason } from "@/components/ui/disabled-reason"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { loadCategories } from "@/lib/api/directory/categories"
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
import { copyName } from "@/lib/directory/copy-name"
import { namedMoney } from "@/lib/directory/named-money"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { rememberedLoad, useLoad } from "@/lib/hooks/use-load"
import { cn } from "@/lib/utils"
import { BoxProblem } from "@/components/shared/box-problem"

/**
 * What the site sells the top of its pages for: the Plans toggle in the Settings
 * tab of a dashboard's left ⋮ (Tyler, 31 Dec 2026: "move plans into settings
 * tab as a parent toggle"). Each plan is a row that opens in the ⋮'s own box, on
 * the dashboard that lists what it sells: property plans in Real estate's,
 * event plans in Events'.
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

/** "$49 USD" for a one-off plan, "$49 USD/mo" for one that renews, short so the name has room. */
function priceText(plan: Pick<FeaturedPlan, "priceCents" | "currency" | "renewsMonthly">) {
  const price = namedMoney(plan.priceCents, plan.currency)
  return plan.renewsMonthly ? `${price}/mo` : price
}

/** What each dashboard sells the top of, in the ⋮ of the dashboard that lists it (Tyler, 31 Dec 2026). */
type PlansFor = readonly FeaturedPlanKind[]

/** The Plans toggle, with New plan as its last row. The plans are read when it is open. */
export function FeaturedPlans({ kinds, onSaved }: { kinds: PlansFor; onSaved: () => void }) {
  const [saves, setSaves] = React.useState(0)
  const saved = () => {
    setSaves((count) => count + 1)
    onSaved()
  }
  return (
    <MenuBand storageId="featured-plans" icon={<BadgeDollarSignIcon />} title="Plans">
      <FeaturedPlanRows kinds={kinds} saves={saves} onSaved={saved} />
      <MenuViewRow
        id="featured-plan new"
        icon={<PlusIcon />}
        label="New plan"
        view={(leave) => <FeaturedPlanView kinds={kinds} plan={null} onLeave={leave} onSaved={saved} />}
      />
    </MenuBand>
  )
}

/**
 * The plans, those on sale first. A green dot is on sale, a grey one off. A
 * plan that sells a set number of spots says how many are taken.
 */
function FeaturedPlanRows({ kinds, saves, onSaved }: { kinds: PlansFor; saves: number; onSaved: () => void }) {
  const read = useLoad(() => loadFeaturedAdmin({ spots: "running", limit: 1 }), getFeaturedErrorMessage, {
    keys: [saves],
    remember: "directory-featured-plans",
  })
  if (!read.data) {
    return read.error ? <ErrorRow message={read.error} onRetry={read.retry} className="p-1.5" /> : <LoadingRow label="Reading the plans…" />
  }
  const { plans: all, spotsTaken, soldPlanIds } = read.data
  const plans = all.filter((plan) => kinds.includes(plan.kind)).sort((a, b) => Number(b.active) - Number(a.active))
  if (!plans.length) return <p className="px-1.5 py-1 text-sm text-muted-foreground">No plans yet.</p>
  return (
    <>
      {plans.map((plan) => {
        const taken = spotsTaken[plan.id] ?? 0
        return (
          <MenuViewRow
            key={plan.id}
            id={`featured-plan ${plan.id}`}
            icon={<span className={cn("size-1.5 rounded-full", plan.active ? "bg-emerald-500" : "bg-muted-foreground/40")} />}
            label={
              <>
                <span className="sr-only">{plan.active ? "On sale" : "Off sale"}</span>
                {/* A long name is cut short, and the price always shows whole. */}
                <span className={cn("truncate", plan.categoryId && plan.categorySpots ? "max-w-28" : "max-w-36")}>{plan.name}</span>
              </>
            }
            value={plan.categoryId && plan.categorySpots ? `${priceText(plan)} · ${taken} of ${plan.categorySpots}` : priceText(plan)}
            view={(leave) => (
              <FeaturedPlanView
                kinds={kinds}
                plan={plan}
                taken={taken}
                sold={soldPlanIds.includes(plan.id)}
                onLeave={leave}
                onSaved={onSaved}
              />
            )}
          />
        )
      })}
    </>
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
          This site has no neighbourhoods yet. Pick the category that holds them under Neighbourhoods, in the left ⋮ of Listings.
        </p>
      ) : null}
    </>
  )
}

type PlanField = "name" | "price" | "currency" | "days" | "priority" | "spots"

/** The values as numbers, and why each wrong box stops a save. */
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
  // In the form's own order, so the cursor goes to the first wrong one.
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
 * Where a plan is made and changed, in the ⋮'s own box under a back arrow.
 * What a plan is for is fixed once it is made, so an earlier buyer's purchase
 * never changes. Its parts are toggles like the ⋮'s own, and Duplicate and
 * Delete are in the footer (Tyler, 31 Dec 2026).
 */
export function FeaturedPlanView({
  kinds,
  plan: opened,
  taken = 0,
  sold = false,
  onLeave,
  onSaved,
}: {
  /** What a new plan can be for: what this dashboard lists. */
  kinds: PlansFor
  /** Null makes a new one. */
  plan: FeaturedPlan | null
  /** How many of its spots are running. */
  taken?: number
  /** Bought, or being paid for, so it can't be deleted. */
  sold?: boolean
  onLeave: () => void
  /** After a save or a delete. */
  onSaved: () => void
}) {
  // The last plan's, or the one properties are charged in. The rows beside New plan have read it already.
  const propertyCurrency = useSiteSettings().data?.realEstate.currency
  const startingCurrency =
    rememberedLoad<Awaited<ReturnType<typeof loadFeaturedAdmin>>>("directory-featured-plans")?.lastCurrency ?? propertyCurrency ?? EMPTY_DRAFT.currency
  // Duplicate turns this same view into a new plan, filled in.
  const [copying, setCopying] = React.useState(false)
  const plan = copying ? null : opened
  const [openedWith] = React.useState<PlanDraft>(() => (plan ? toDraft(plan) : { ...EMPTY_DRAFT, kind: kinds[0], currency: startingCurrency }))
  const [draft, setDraft] = React.useState(openedWith)
  const [attempted, setAttempted] = React.useState(false)
  const [deleting, setDeleting] = React.useState(false)
  const [run, busy] = useAsyncAction(getFeaturedErrorMessage)
  /** The box the keyboard is on its way to. Its toggle opens first, since a folded one draws no boxes. */
  const [goingTo, setGoingTo] = React.useState<PlanField | null>(null)
  React.useEffect(() => {
    if (!goingTo) return
    // The toggle was told to open before this ran, so its boxes are drawn by the next frame.
    const frame = requestAnimationFrame(() => {
      document.getElementById(`featured-plan-${goingTo}`)?.focus()
      setGoingTo(null)
    })
    return () => cancelAnimationFrame(frame)
  }, [goingTo])
  const categories = useLoad(loadCategories, getFeaturedErrorMessage, { remember: "directory-listings-categories" })
  const treeRows = React.useMemo(() => categoryTreeOrder(categories.data ?? []), [categories.data])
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
  const done = () => {
    onLeave()
    onSaved()
  }

  const save = () => {
    setAttempted(true)
    // The reason is under the box, so the cursor goes there rather than a toast.
    const [first] = Object.keys(read.wrong) as PlanField[]
    if (first) {
      setGoingTo(first)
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
      done()
    })
  }

  if (plan && deleting) {
    return (
      <QuestionView
        title={`Delete ${plan.name}?`}
        description="Nobody has bought it. It goes for good."
        confirmLabel="Delete plan"
        busy={busy}
        holdOpen={dirty}
        onLeave={() => setDeleting(false)}
        onConfirm={() =>
          void run(async () => {
            try {
              await removeFeaturedPlan(plan.id)
            } catch (failure) {
              setDeleting(false)
              throw failure
            }
            done()
          })
        }
      />
    )
  }

  const running = plan
    ? plan.categoryId && plan.categorySpots
      ? `${taken} of ${plan.categorySpots} spots taken. `
      : `${taken} running. `
    : ""
  return (
    <DropdownView
      title={plan ? plan.name : "New plan"}
      tip={`${running}The saved price is the only price sent to Stripe.`}
      dirty={dirty}
      busy={busy}
      flush
      onLeave={onLeave}
      onSubmit={save}
      footer={
        <>
          {plan ? (
            <div className="mr-auto flex gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Duplicate"
                    disabled={busy}
                    onClick={() => {
                      update({ name: copyName(draft.name, 120), active: false })
                      setAttempted(false)
                      setCopying(true)
                      setGoingTo("name")
                    }}
                  >
                    <CopyIcon />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Duplicate</TooltipContent>
              </Tooltip>
              <DisabledReason
                disabled={sold}
                reason="Somebody has bought it or started to, so take it off sale instead of deleting it."
              >
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Delete"
                      className="text-destructive hover:text-destructive"
                      disabled={busy || sold}
                      onClick={() => setDeleting(true)}
                    >
                      <Trash2Icon />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Delete</TooltipContent>
                </Tooltip>
              </DisabledReason>
            </div>
          ) : null}
          <FormButtons submitLabel={plan ? "Save changes" : "Create plan"} busy={busy} onCancel={onLeave} />
        </>
      }
    >
      <MenuBand form storageId="featured-plan-basics" icon={<InfoIcon />} title="Basics" openWhen={goingTo === "name"}>
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor="featured-plan-name">Name</FieldLabel>
            <CharacterCount value={draft.name} max={120} />
          </div>
          <Input
            id="featured-plan-name"
            autoFocus={!plan}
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
          <Checkbox id="featured-plan-active" checked={draft.active} onCheckedChange={(value) => update({ active: value === true })} />
          <Label htmlFor="featured-plan-active" className="font-normal">
            On sale
          </Label>
        </div>
      </MenuBand>

      <MenuBand
        form
        storageId="featured-plan-sells"
        icon={<StarIcon />}
        title="What it sells"
        openWhen={goingTo === "spots" || goingTo === "priority"}
        tip={
          <div className="grid gap-2">
            <p>What it is for is set when the plan is made, so a plan never changes what an earlier buyer paid for.</p>
            {SPOT_RULES[draft.kind] ? <p>{SPOT_RULES[draft.kind]}</p> : null}
          </div>
        }
      >
        <div className="grid gap-2">
          <FieldLabel htmlFor="featured-plan-kind">For</FieldLabel>
          {plan || kinds.length === 1 ? (
            // One thing it can be for: a fact, not a control.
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
                {kinds.map((kind) => (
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
      </MenuBand>

      <MenuBand
        form
        storageId="featured-plan-price"
        icon={<TagIcon />}
        title="Price"
        openWhen={goingTo === "price" || goingTo === "currency" || goingTo === "days"}
        tip={
          read.charged
            ? "Charges the price every month until the owner cancels. A declined card keeps the spot for 3 more days, then it ends and the owner gets an email."
            : undefined
        }
      >
        {read.forListings ? (
          <div className="grid gap-2">
            <FieldLabel htmlFor="featured-plan-charges">Charges</FieldLabel>
            <Select value={draft.monthly ? "monthly" : "once"} onValueChange={(value) => update({ monthly: value === "monthly" })}>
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
        <div className="grid grid-cols-2 gap-2">
          <div className="grid content-start gap-2">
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
          <div className="grid content-start gap-2">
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
      </MenuBand>
    </DropdownView>
  )
}

/** When a spot of each kind starts and ends, behind the "i" of What it sells. */
const SPOT_RULES: Partial<Record<FeaturedPlanKind, string>> = {
  event:
    "An event's spot starts when the owner pays and ends when the event ends. Featured events sit soonest first among themselves.",
  deal: "A deal's spot starts when the owner pays and runs for these days, or until the deal ends if that comes first. End now ends it too, with no refund.",
  property:
    "A property's spot starts when its agent pays and runs for these days, or until the property ends if that comes first. Only a listing's owner can buy one, for a property they posted from their dashboard.",
  person:
    "A person's spot starts when they pay and runs for these days. It ends sooner, with no refund, if they come off the lists. Only somebody with a claimed page can buy one, from their dashboard.",
}
