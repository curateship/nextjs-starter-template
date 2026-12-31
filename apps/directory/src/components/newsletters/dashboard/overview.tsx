import type * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { OverviewFigure } from "@/components/directory/overview-figure"
import { dollars } from "@/components/newsletters/dashboard/draft-record"
import { WidgetCard } from "@/components/shared/widgets/widget-card"
import { WidgetGrid } from "@/components/shared/widgets/widget-grid"
import { WidgetMenu } from "@/components/shared/widgets/widget-menus"
import { ErrorRow } from "@/components/ui/error-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { loadNewsletterOverview } from "@/lib/api/newsletters/dashboard"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import { formatDate } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { findNewsletterWidget, NEWSLETTER_WIDGET_OFFER, type NewsletterWidgetId } from "@/lib/newsletters/dashboard-page"
import type { NewsletterSearch } from "@/lib/newsletters/dashboard-search"

/**
 * The Newsletters dashboard's Overview (task newsletters/01, Parts 4, 8 and 46):
 * three figures and two lists in the shell's grid. A figure opens the list it
 * counts, and the last newsletter opens itself.
 */
export function NewslettersOverview({ layout, onChange }: { layout: WidgetLayout; onChange: (layout: WidgetLayout) => void }) {
  const read = useLoad(loadNewsletterOverview, getNewsletterErrorMessage, { remember: "newsletters-overview" })
  const navigate = useNavigate()
  const go = (search: NewsletterSearch) => void navigate({ to: "/admin/newsletters", search })

  const draw = (id: NewsletterWidgetId) => {
    if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} className="p-3" />
    if (!read.data) return <Quiet>Reading…</Quiet>
    const data = read.data
    switch (id) {
      case "waiting":
        return (
          <OverviewFigure
            value={data.waiting}
            line={data.newestDraft ? `The newest: ${data.newestDraft.subject || "no subject yet"}` : "No draft is waiting for you"}
            onPress={() => go({ view: "drafts", ...(data.newestDraft && { open: data.newestDraft.id }) })}
          />
        )
      case "subscribers":
        return (
          <OverviewFigure
            value={data.subscribers}
            line={`${data.joinedThisMonth.toLocaleString()} joined through a sign-up box in the last 30 days`}
            onPress={() => go({ section: "subscribers" })}
          />
        )
      case "ai-cost":
        return (
          <OverviewFigure
            value={dollars(data.spentCents)}
            line={data.cap === null ? "No cap is set for the month" : `Of the $${data.cap.toLocaleString()} the AI may cost in a month`}
            onPress={() => void navigate({ to: "/admin/settings/$tab", params: { tab: "newsletters" } })}
          />
        )
      case "last-sent": {
        const last = data.lastSent
        if (!last) return <Quiet>No newsletter has been sent yet.</Quiet>
        return (
          <Rows>
            <Row name={last.subject} line={last.sentAt ? formatDate(last.sentAt) : undefined} onPress={() => go({ open: last.id })} />
            <Fact name="Sent" value={last.sent.toLocaleString()} />
            <Fact name="Opened" value={share(last.opened, last.sent)} />
            <Fact name="Clicked" value={share(last.clicked, last.sent)} />
          </Rows>
        )
      }
      case "sign-ups":
        return data.signUps.length ? (
          <Rows>
            <Fact name="" value="30 days" more="All" quiet />
            {data.signUps.map((each) => (
              <Fact key={each.box} name={each.box || "Not known"} value={each.month.toLocaleString()} more={each.all.toLocaleString()} />
            ))}
          </Rows>
        ) : (
          <Quiet>Nobody has joined through a sign-up box yet.</Quiet>
        )
    }
  }

  return (
    <WidgetGrid
      offer={NEWSLETTER_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      drawWidget={(id) => {
        const widget = findNewsletterWidget(id)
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

/** "12, 48%". */
const share = (part: number, whole: number) => (whole ? `${part.toLocaleString()}, ${Math.round((part / whole) * 100)}%` : part.toLocaleString())

function Rows({ children }: { children: React.ReactNode }) {
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid p-1.5">{children}</div>
    </ScrollArea>
  )
}

function Quiet({ children }: { children: React.ReactNode }) {
  return <p className="p-3 text-sm text-muted-foreground">{children}</p>
}

function Fact({ name, value, more, quiet = false }: { name: string; value: string; more?: string; quiet?: boolean }) {
  return (
    <p className={quiet ? "flex min-w-0 gap-2 px-1.5 py-1 text-xs text-muted-foreground" : "flex min-w-0 gap-2 px-1.5 py-1.5 text-sm"}>
      <span className="min-w-0 flex-1 truncate">{name}</span>
      <span className="shrink-0 tabular-nums">{value}</span>
      {more ? <span className="w-12 shrink-0 text-right text-muted-foreground tabular-nums">{more}</span> : null}
    </p>
  )
}

function Row({ name, line, onPress }: { name: string; line?: string; onPress: () => void }) {
  return (
    <button
      type="button"
      className="grid w-full min-w-0 cursor-pointer rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      onClick={onPress}
    >
      <span className="truncate">{name}</span>
      {line ? <span className="truncate text-xs text-muted-foreground">{line}</span> : null}
    </button>
  )
}
