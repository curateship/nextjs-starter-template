import { Link } from "@tanstack/react-router"
import { LayoutDashboardIcon, PanelsTopLeftIcon } from "lucide-react"

import { MemberRow, MemberRowLine } from "@/components/my-dashboard/member-card"
import { NumbersCard } from "@/components/my-dashboard/numbers-card"
import { CardTop, FeedCard } from "@/components/shared/feed-card"
import { Button } from "@/components/ui/button"
import type { SiteSummary } from "@/lib/api/my-dashboard/my-dashboard"
import { againstBefore, SITE_DASHBOARD_NAMES, SITE_DASHBOARDS, SITE_NUMBER_LABELS, type SiteNumber } from "@/lib/my-dashboard/site-summary"

/** These two are about every site. The rest show once the site has had one. */
const ALWAYS: SiteNumber[] = ["views", "members"]

/** The admin's one page (task directory/52, Ask C): what waits on each dashboard, the month, and the way into each. */
export function SiteDashboard({ summary }: { summary: SiteSummary }) {
  const waiting = SITE_DASHBOARD_NAMES.reduce((sum, name) => sum + summary.needs[name], 0)
  // The ones with something waiting first, each half in the order of the admin's own left menu.
  const rows = [...SITE_DASHBOARD_NAMES].sort((a, b) => Number(summary.needs[b] > 0) - Number(summary.needs[a] > 0))
  const numbers = (Object.keys(SITE_NUMBER_LABELS) as SiteNumber[]).filter(
    (name) => ALWAYS.includes(name) || summary.numbers[name].now || summary.numbers[name].before
  )
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">Site dashboard</h1>
          <p className="text-sm text-muted-foreground wrap-anywhere">What needs you on {summary.siteName}, and its last 30 days.</p>
        </div>
        <Button asChild variant="outline">
          <Link to="/admin">
            <LayoutDashboardIcon />
            Open admin
          </Link>
        </Button>
      </div>
      <NumbersCard
        numbers={numbers.map((name) => ({
          label: SITE_NUMBER_LABELS[name],
          value: summary.numbers[name].now.toLocaleString(),
          line: againstBefore(summary.numbers[name]),
        }))}
      />
      <FeedCard>
        <CardTop icon={PanelsTopLeftIcon} title="Needs you" meta={waiting ? waiting.toLocaleString() : undefined} />
        <ul className="divide-y">
          {rows.map((name) => {
            const { label, to, needs } = SITE_DASHBOARDS[name]
            const count = summary.needs[name]
            return (
              <MemberRow
                key={name}
                name={label}
                href={null}
                actions={
                  <Button asChild variant="outline">
                    <Link to={to} search={count ? needs : {}}>
                      Open {label}
                    </Link>
                  </Button>
                }
              >
                <MemberRowLine>{count ? `${count.toLocaleString()} ${count === 1 ? "thing waits" : "things wait"} for you.` : "Nothing waits for you."}</MemberRowLine>
              </MemberRow>
            )
          })}
        </ul>
      </FeedCard>
    </>
  )
}
