import type * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { OverviewFigure } from "@/components/directory/overview-figure"
import { WidgetCard } from "@/components/shared/widgets/widget-card"
import { WidgetGrid } from "@/components/shared/widgets/widget-grid"
import { WidgetMenu } from "@/components/shared/widgets/widget-menus"
import { ErrorRow } from "@/components/ui/error-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import {
  getListingsDashboardErrorMessage,
  loadListingsOverview,
  type ListingsOverview as Overview,
} from "@/lib/api/directory/listings-dashboard"
import { findListingsWidget, LISTINGS_WIDGET_OFFER, type ListingsWidgetId } from "@/lib/directory/listings-dashboard-page"
import type { ListingsSearch } from "@/lib/directory/listings-dashboard-search"
import { formatDate } from "@/lib/format/format-time"
import { formatMoney } from "@/lib/format/money"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"

/**
 * The Listings dashboard's Overview (Tyler, 18 Nov 2026): the site's
 * widgets in the shell's grid, straight on the dashboard beside the left
 * page, each in the shell's widget card with its ⋮. They are what sat above
 * and beside the old pages' tables: Featured's income, its running
 * placements and the plans offered, Most saved listings, and Outreach's
 * Send history. A row opens its record: a saved listing on Listings, a send
 * on Outreach (Tyler's polish pick: "Read-only rows open their listing").
 * A big number opens what it counts (polish/21, Part 17).
 */
export function ListingsOverview({ layout, onChange }: { layout: WidgetLayout; onChange: (layout: WidgetLayout) => void }) {
  const navigate = useNavigate()
  const read = useLoad(loadListingsOverview, getListingsDashboardErrorMessage, { remember: "directory-listings-overview" })
  const open = (search: ListingsSearch) => void navigate({ to: "/admin/listings", search })

  const draw = (id: ListingsWidgetId) => {
    if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} className="p-3" />
    if (!read.data) return <Quiet>Reading…</Quiet>
    switch (id) {
      case "featured-income":
        return <IncomeWidget data={read.data} onPress={() => open({ section: "placements" })} />
      case "featured-running":
        return <OverviewFigure value={read.data.running} line="Featured placements running now" onPress={() => open({ section: "placements" })} />
      case "plans-offered":
        return (
          <OverviewFigure
            value={read.data.plansOffered}
            line={plansLine(read.data.plansOffered, read.data.plans)}
            // The plans are in the left ⋮, so Overview stays behind it.
            onPress={() => open({ section: "overview", menu: "plans" })}
          />
        )
      case "most-saved":
        return <MostSavedWidget data={read.data} />
      case "send-history":
        return <SendsWidget data={read.data} />
    }
  }

  return (
    <WidgetGrid
      offer={LISTINGS_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      drawWidget={(id) => {
        const widget = findListingsWidget(id)
        if (!widget) return null
        const Icon = widget.icon
        return (
          <WidgetCard title={widget.label} icon={<Icon />} menu={<WidgetMenu title={widget.label} />}>
            {draw(widget.id)}
          </WidgetCard>
        )
      }}
    />
  )
}

/** A widget's list that scrolls inside its card. */
function Scroll({ children }: { children: React.ReactNode }) {
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid p-1.5">{children}</div>
    </ScrollArea>
  )
}

/** The widget's one line when there is nothing to show. */
function Quiet({ children }: { children: React.ReactNode }) {
  return <p className="p-3 text-sm text-muted-foreground">{children}</p>
}

/** A row that opens its record, with its figure in a pill. */
function Row({ title, line, value, onPress }: { title: string; line?: string | null; value?: string; onPress: () => void }) {
  return (
    <button
      type="button"
      className="flex w-full min-w-0 items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      onClick={onPress}
    >
      <span className="grid min-w-0 flex-1">
        <span className="truncate">{title}</span>
        {line ? <span className="truncate text-xs text-muted-foreground">{line}</span> : null}
      </span>
      {value ? (
        <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground tabular-nums">{value}</span>
      ) : null}
    </button>
  )
}

/**
 * "$40 CAD". Both dollars can be on this one card, and "CA$40" above "$200"
 * left the second one unnamed, so every figure here says its currency.
 */
function moneyWithCurrency(amount: number, currency: string) {
  const code = currency.toUpperCase()
  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: code, currencyDisplay: "narrowSymbol" })
  const symbol = money.formatToParts(0).find((part) => part.type === "currency")?.value ?? code
  // `formatMoney` still decides the decimals. Only its symbol is swapped for the plain one.
  const plain = formatMoney(amount, currency).replace(/^(-?)[^\d-]+/, `$1${symbol === code ? "" : symbol}`)
  return `${plain} ${code}`
}

/** Every featured sale's money, a figure per currency. */
function IncomeWidget({ data, onPress }: { data: Overview; onPress: () => void }) {
  if (!data.revenue.length) return <Quiet>No featured spot has been bought yet.</Quiet>
  const figures = data.revenue.map((row) => (
    <OverviewFigure
      key={row.currency}
      value={moneyWithCurrency(row.amount, row.currency)}
      line={`From ${row.purchases.toLocaleString()} ${plural(row.purchases, "purchase", "purchases")}`}
      onPress={onPress}
    />
  ))
  // One figure fits the shortest widget and fills it, so all of it is pressed.
  // More than one scrolls, since a widget can be dragged shorter than they are.
  return figures.length === 1 ? figures[0] : <ScrollArea className="min-h-0 flex-1">{figures}</ScrollArea>
}

/** Under the Plans offered figure: how many are on sale out of all of them, in words (polish/16, Part 19). */
function plansLine(onSale: number, all: number): string {
  if (!all) return "No plans made yet."
  if (!onSale) return `None on sale. ${all.toLocaleString()} ${plural(all, "plan is", "plans are")} switched off.`
  return `${onSale.toLocaleString()} of ${all.toLocaleString()} ${plural(all, "plan", "plans")} on sale.`
}

function MostSavedWidget({ data }: { data: Overview }) {
  const navigate = useNavigate()
  if (!data.mostSaved.length) return <Quiet>No listing has been saved on this site yet.</Quiet>
  return (
    <Scroll>
      {data.mostSaved.map((row) => (
        <Row
          key={row.id}
          title={row.title}
          line={`${row.people.toLocaleString()} ${plural(row.people, "person", "people")}`}
          value={`${row.saves.toLocaleString()} ${plural(row.saves, "save", "saves")}`}
          onPress={() => void navigate({ to: "/admin/listings", search: { open: row.id } })}
        />
      ))}
    </Scroll>
  )
}

const SEND_WORDS: Record<Overview["sends"][number]["status"], string> = {
  sending: "Sending",
  sent: "Sent",
  failed: "Failed",
}

function SendsWidget({ data }: { data: Overview }) {
  const navigate = useNavigate()
  if (!data.sends.length) return <Quiet>No invitation has been sent yet.</Quiet>
  return (
    <Scroll>
      {data.sends.map((row) => (
        <Row
          key={row.id}
          title={row.title}
          line={`${SEND_WORDS[row.status]} to ${row.email}${row.kind === "property" ? ", to post properties" : ""}`}
          value={formatDate(row.at)}
          onPress={() => void navigate({ to: "/admin/listings", search: { section: "outreach", open: row.listingId } })}
        />
      ))}
    </Scroll>
  )
}
