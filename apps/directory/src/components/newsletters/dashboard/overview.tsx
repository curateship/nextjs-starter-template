import { useNavigate } from "@tanstack/react-router"

import { NumberCard } from "@/components/shared/three-panel/number-card"
import { DashboardOverview, NeedsYouCard, OverviewNote, OverviewRowButton, OverviewScroll, OverviewSeeAll } from "@/components/shared/three-panel/overview"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { dollars } from "@/components/newsletters/dashboard/draft-record"
import { loadNewsletterOverview } from "@/lib/api/newsletters/dashboard"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import { formatDate } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { NEWSLETTER_WIDGET_OFFER, type NewsletterWidgetId } from "@/lib/newsletters/dashboard-page"
import type { NewsletterSearch } from "@/lib/newsletters/dashboard-search"

type Overview = Awaited<ReturnType<typeof loadNewsletterOverview>>

/** The Newsletters dashboard's Overview (task newsletters/01, Parts 4, 8 and 46), on the shell's shared page. */
export function NewslettersOverview({ layout, onChange }: { layout: WidgetLayout; onChange: (layout: WidgetLayout) => void }) {
  const read = useLoad(loadNewsletterOverview, getNewsletterErrorMessage, { remember: "newsletters-overview" })
  const navigate = useNavigate()
  const go = (search: NewsletterSearch) => void navigate({ to: "/admin/newsletters", search })

  return (
    <DashboardOverview<NewsletterWidgetId, Overview>
      offer={NEWSLETTER_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      read={read}
      draw={{
        waiting: (data) => <NeedsYouCard waiting={data.waiting} oldest={null} onOpen={() => go({ tab: "needs" })} />,
        subscribers: (data) => (
          <NumberCard
            value={data.subscribers}
            line={`${data.joinedThisMonth.toLocaleString()} joined through a sign-up box in the last 30 days`}
            onOpen={() => go({ section: "subscribers" })}
          />
        ),
        "ai-cost": (data) => (
          <NumberCard
            value={dollars(data.spentCents)}
            line={data.cap === null ? "No cap is set for the month" : `Of the $${data.cap.toLocaleString()} the AI may cost in a month`}
            onOpen={() => void navigate({ to: "/admin/newsletters", search: (now) => ({ ...now, setting: "cap" }) })}
          />
        ),
        "last-sent": ({ lastSent: last }) =>
          last ? (
            <>
              <OverviewScroll>
                <OverviewRowButton title={last.subject} line={last.sentAt ? formatDate(last.sentAt) : null} onOpen={() => go({ open: last.id })} />
                <Fact name="Sent" value={last.sent.toLocaleString()} />
                <Fact name="Opened" value={share(last.opened, last.sent)} />
                <Fact name="Clicked" value={share(last.clicked, last.sent)} />
              </OverviewScroll>
              <OverviewSeeAll onOpen={() => go({ view: "sent" })} />
            </>
          ) : (
            <OverviewNote>No newsletter has been sent yet.</OverviewNote>
          ),
        "sign-ups": (data) =>
          data.signUps.length ? (
            <>
              <OverviewScroll>
                <Fact name="" value="30 days" more="All" quiet />
                {data.signUps.map((each) => (
                  <Fact key={each.box} name={each.box || "Not known"} value={each.month.toLocaleString()} more={each.all.toLocaleString()} />
                ))}
              </OverviewScroll>
              <OverviewSeeAll onOpen={() => go({ section: "subscribers" })} />
            </>
          ) : (
            <OverviewNote>Nobody has joined through a sign-up box yet.</OverviewNote>
          ),
      }}
    />
  )
}

/** "12, 48%". */
const share = (part: number, whole: number) => (whole ? `${part.toLocaleString()}, ${Math.round((part / whole) * 100)}%` : part.toLocaleString())

function Fact({ name, value, more, quiet = false }: { name: string; value: string; more?: string; quiet?: boolean }) {
  return (
    <p className={quiet ? "flex min-w-0 gap-2 px-1.5 py-1 text-xs text-muted-foreground" : "flex min-w-0 gap-2 px-1.5 py-1.5 text-sm"}>
      <span className="min-w-0 flex-1 truncate">{name}</span>
      <span className="shrink-0 tabular-nums">{value}</span>
      {more ? <span className="w-12 shrink-0 text-right text-muted-foreground tabular-nums">{more}</span> : null}
    </p>
  )
}
