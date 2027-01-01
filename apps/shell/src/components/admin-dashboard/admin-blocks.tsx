import * as React from "react"
import { PackageIcon, PlusIcon, type LucideIcon } from "lucide-react"

import { AdditionBoundary } from "@/components/shared/widgets/addition-boundary"
import { PlanView } from "@/components/admin/plan-view"
import { MenuViewRow } from "@/components/shared/notes/menu-views"
import { blockView, useBlockMenu } from "@/components/shared/notes/block-card"
import { SideRows } from "@/components/shared/notes/side-rows"
import { blockNode, type AppBlock } from "@/components/shared/notes/note-block-nodes"
import { dashboardsBlock } from "@/components/shared/three-panel/dashboards-block"
import { ErrorRow } from "@/components/ui/error-row"
import { appBlockNodeName, type AdminAdditionProps } from "@/lib/admin-dashboard/admin-additions"
import { ADMIN_SECTIONS_NODE, SHELL_ADMIN_BLOCK_KEYS } from "@/lib/admin-dashboard/admin-page"
import type { AnalyticsRange } from "@/lib/analytics/range"
import type { AdminPlan } from "@/lib/api/billing/admin-plans"
import { appAdminBlocks } from "@/lib/app-options"
import { formatPlanPrice } from "@/lib/format/money"
import { plural } from "@/lib/format/plural"
import { cn } from "@/lib/utils"

/**
 * The Admin dashboard's own "/" blocks, on both its pages. They keep no
 * values of their own: the dashboard hands down what it read through
 * `AdminBlocksProvider`.
 *
 * - **Dashboards**, fixed on the left page (`shared/three-panel/dashboards-block.tsx`).
 * - **Plans**, offered on both (Plans "as well as a block for it").
 * - **The app's own**, from `admin.blocks` in its `src/app/options.ts`.
 */

export type AdminBlocks = {
  /** The range picked on Overview, handed to the app's blocks. */
  days: AnalyticsRange
  /** Null while they are read, or when the read failed. */
  plans: AdminPlan[] | null
  plansError: string | null
  onRetryPlans: () => void
  /** Opens it in a dropdown beside the row clicked. */
  onOpenPlan: (plan: AdminPlan, spot: HTMLElement) => void
  onNewPlan: (spot: HTMLElement) => void
}

const AdminBlocksContext = React.createContext<AdminBlocks | null>(null)

export const AdminBlocksProvider = AdminBlocksContext.Provider

function Unplaced() {
  return <p className="p-3 text-xs text-muted-foreground">This block shows on the Admin dashboard.</p>
}

function Reading() {
  return <p className="p-3 text-xs text-muted-foreground">Reading…</p>
}

/** A plan's dot: blue the default, green on the pricing page, amber hidden, grey archived. */
function planDot(plan: AdminPlan) {
  if (!plan.active) return "bg-muted-foreground/40"
  if (plan.isDefault) return "bg-blue-500"
  return plan.isPublic ? "bg-emerald-500" : "bg-amber-500"
}

/** Active plans first, in their own order, then the archived ones. */
function plansInOrder(plans: AdminPlan[]) {
  return [...plans].sort((a, b) => Number(b.active) - Number(a.active) || a.sortOrder - b.sortOrder)
}

/**
 * The Admin ⋮'s Plans tab: every plan as a flat row that opens in the same
 * box, under a back arrow. Its value is the price and how many accounts are
 * on it.
 */
export function PlanMenuRows({
  plans,
  onSaved,
}: {
  plans: AdminPlan[]
  onSaved: () => void
}) {
  if (plans.length === 0) return <p className="px-4 py-3 text-sm text-muted-foreground">No plans yet.</p>
  return (
    <div className="grid p-1.5">
      {plansInOrder(plans).map((plan) => {
        const price = plan.active
          ? formatPlanPrice(plan.priceMonthlyCents, plan.priceYearlyCents, plan.currency)
          : "Archived"
        const people =
          plan.memberCount === undefined
            ? ""
            : ` · ${plan.memberCount.toLocaleString()} ${plural(plan.memberCount, "person", "people")}`
        return (
          <MenuViewRow
            key={plan.id}
            id={`plan ${plan.id}`}
            icon={<span className={cn("size-1.5 rounded-full", planDot(plan))} />}
            label={<span className="max-w-36 truncate">{plan.name}</span>}
            value={`${price}${people}`}
            view={(leave) => (
              <PlanView
                plan={plan}
                back
                onLeave={leave}
                onSaved={() => {
                  leave()
                  onSaved()
                }}
              />
            )}
          />
        )
      })}
    </div>
  )
}

/**
 * The Plans block's rows, a row each that opens in a dropdown beside it. New
 * plan is the Admin ⋮'s Plans tab footer, and in the block's own ⋮.
 */
function PlanRows({
  plans,
  onOpen,
}: {
  plans: AdminPlan[]
  onOpen: (plan: AdminPlan, spot: HTMLElement) => void
}) {
  return (
    <SideRows
      empty="No plans yet."
      // The price after the dot, where the dot's words were, and how many
      // accounts are on the plan in the pill, where the price was (Tyler,
      // 9 Nov 2026: "replace all these text label with the priceing instead
      // and where the pricing was put the amount of users in that plan").
      // The dot keeps its colour: blue default, green on the pricing page,
      // amber hidden, grey archived.
      rows={plansInOrder(plans).map((plan) => ({
        key: plan.id,
        name: plan.name,
        dot: planDot(plan),
        line: formatPlanPrice(plan.priceMonthlyCents, plan.priceYearlyCents, plan.currency),
        value: plan.memberCount === undefined ? undefined : plan.memberCount.toLocaleString(),
        onPress: (row) => onOpen(plan, row),
      }))}
    />
  )
}

function PlansBlock() {
  const blocks = React.useContext(AdminBlocksContext)
  const insideRef = React.useRef<HTMLDivElement>(null)
  // It hangs from the block's heading, which is still there once its menu shuts.
  const newPlan = () => {
    const card = insideRef.current?.closest("[data-block-card]")
    const heading = card?.querySelector<HTMLElement>("[data-fold-heading]") ?? insideRef.current
    if (heading) blocks?.onNewPlan(heading)
  }
  // New plan is in the block's ⋮, above Delete block (Tyler, 8 Nov 2026:
  // "Move this into the dropdown").
  useBlockMenu(
    blocks ? [{ label: "New plan", icon: <PlusIcon className="size-4" />, onSelect: newPlan }] : undefined
  )
  if (!blocks) return <Unplaced />
  return (
    <div ref={insideRef}>
      {/* Active plans only (Tyler, 9 Nov 2026: "only show active plans. dont show
          archived plans in the block"). The Admin ⋮'s Plans tab still lists the
          archived ones, where one is opened to bring it back. */}
      {blocks.plans ? (
        <PlanRows plans={blocks.plans.filter((plan) => plan.active)} onOpen={blocks.onOpenPlan} />
      ) : blocks.plansError ? (
        <ErrorRow message={blocks.plansError} onRetry={blocks.onRetryPlans} className="py-4" />
      ) : (
        <Reading />
      )}
    </div>
  )
}

/**
 * An app's block: its component, loaded the first time a page shows it,
 * handed the range picked. One that throws says so inside its own card.
 */
function appBlockDraw(load: () => Promise<{ default: React.ComponentType<AdminAdditionProps> }>) {
  const Lazy = React.lazy(load)
  return function AppBlockDraw() {
    const blocks = React.useContext(AdminBlocksContext)
    if (!blocks) return <Unplaced />
    return (
      <AdditionBoundary kind="block">
        <React.Suspense fallback={<Reading />}>
          <Lazy days={blocks.days} />
        </React.Suspense>
      </AdditionBoundary>
    )
  }
}

function pageBlock(
  key: string,
  node: string,
  label: string,
  Icon: LucideIcon,
  Draw: () => React.ReactNode
): AppBlock {
  return {
    key,
    label,
    icon: Icon,
    node,
    extension: blockNode(node, {}, blockView({ kind: `admin-${key}`, title: label, icon: <Icon />, Draw })),
  }
}

let made: readonly AppBlock[] | null = null

/**
 * Every block the Admin pages know, made once: Dashboards (fixed, never in
 * the "/" list), Plans, then the app's own. Their node names are
 * `adminPageBlockTypes()`, which the server cleans a saved page with.
 */
export function adminBlocks(): readonly AppBlock[] {
  made ??= [
    dashboardsBlock({ key: "sections", node: ADMIN_SECTIONS_NODE, kind: "admin-sections" }),
    pageBlock("plans", "noteAdminPlans", "Plans", PackageIcon, PlansBlock),
    ...appAdminBlocks(SHELL_ADMIN_BLOCK_KEYS).map((block) =>
      pageBlock(block.key, appBlockNodeName(block.key), block.label, block.icon, appBlockDraw(block.load))
    ),
  ]
  return made
}
