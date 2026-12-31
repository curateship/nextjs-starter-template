import { useNavigate } from "@tanstack/react-router"

import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { PanelReopenButton } from "@/components/shared/three-panels"
import type { NewsletterCounts } from "@/lib/api/newsletters/dashboard"
import { NEWSLETTER_TAB_LABELS, NEWSLETTER_TABS, newsletterTabSearch, type NewsletterTab } from "@/lib/newsletters/dashboard-search"

/** Newsletters, Needs you and Templates, in the header (Tyler, 30 Dec 2026: "needs you and templates should be tabs here"). */
export function NewslettersTabs({ tab, counts }: { tab: NewsletterTab; counts: NewsletterCounts | undefined }) {
  const navigate = useNavigate()
  // Zero shows no count (Part 9).
  const count: Record<NewsletterTab, number | undefined> = {
    newsletters: counts?.views.all || undefined,
    needs: counts?.needs || undefined,
    templates: counts?.templates || undefined,
  }
  return (
    <>
      <PanelReopenButton side="left" label="Show the page" />
      <DashboardTabs
        value={tab}
        onValueChange={(next) => void navigate({ to: "/admin/newsletters", search: newsletterTabSearch(next as NewsletterTab) })}
        tabs={NEWSLETTER_TABS.map((each) => ({ value: each, label: NEWSLETTER_TAB_LABELS[each], count: count[each] }))}
      />
    </>
  )
}
