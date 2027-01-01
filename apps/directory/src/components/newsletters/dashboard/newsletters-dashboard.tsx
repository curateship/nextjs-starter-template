import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { COVER_EVERYWHERE } from "@/components/directory/dashboard-extras"
import { NewslettersSettings, NewslettersToggles } from "@/components/directory/dashboard-settings/newsletters-settings"
import type { NewsletterLoaded } from "@/components/newsletters/dashboard/load-section"
import { NewslettersOverview } from "@/components/newsletters/dashboard/overview"
import { NeedsSection } from "@/components/newsletters/dashboard/sections/needs-section"
import { NewslettersSection } from "@/components/newsletters/dashboard/sections/newsletters-section"
import { SubscribersSection } from "@/components/newsletters/dashboard/sections/subscribers-section"
import { TemplatesSection } from "@/components/newsletters/dashboard/sections/templates-section"
import { WriteDraftDropdown } from "@/components/newsletters/dashboard/write-draft"
import { ThreePanelDashboard, useDashboard, type DashboardApi } from "@/components/shared/three-panel/dashboard"
import { dashboardsBlock } from "@/components/shared/three-panel/dashboards-block"
import { dashboardDoors } from "@/lib/api/directory/dashboard-pages"
import { loadNewsletterCounts, loadNewsletterDashboardPage } from "@/lib/api/newsletters/dashboard"
import type { NewsletterJobRow } from "@/lib/api/newsletters/newsletters"
import { NEWSLETTER_PLACE_KEY, NEWSLETTER_SECTIONS_NODE, NEWSLETTER_WIDGET_OFFER } from "@/lib/newsletters/dashboard-page"
import {
  NEWSLETTER_FILTERS,
  NEWSLETTER_SECTION_LABELS,
  NEWSLETTER_TAB_LABELS,
  NEWSLETTER_TABS,
  newsletterSectionOf,
  newsletterSectionSearch,
  newsletterTabSearch,
  type NewsletterSearch,
  type NewsletterSection,
  type NewsletterTab,
} from "@/lib/newsletters/dashboard-search"

const API: DashboardApi<Awaited<ReturnType<typeof loadNewsletterDashboardPage>>> = {
  remember: "newsletters-page",
  load: loadNewsletterDashboardPage,
  counts: async () => ({ counts: await loadNewsletterCounts() }),
  ...dashboardDoors("newsletters"),
}

const BLOCKS = [dashboardsBlock({ key: "newsletterSections", node: NEWSLETTER_SECTIONS_NODE, kind: "newsletter-sections" })]

/**
 * Admin → Newsletters, drawn in the shell's dashboard frame
 * (`shared/three-panel/dashboard.tsx`). The + writes a draft, and Newsletters
 * has its three tabs in the header.
 */
export function NewslettersDashboard({ loaded, search, myAddress }: { loaded: NewsletterLoaded; search: NewsletterSearch; myAddress: string }) {
  const navigate = useNavigate({ from: "/admin/newsletters" })
  const section = newsletterSectionOf(search)
  const tab = search.tab ?? "newsletters"
  const dash = useDashboard(API, { section, loaded, search, filters: NEWSLETTER_FILTERS, filterName: "newsletters-filter" })
  const { read, onChanged } = dash
  const counts = read?.counts

  // The first visit to a site makes its starting template, after the list beside it was read (Part 13).
  const started = counts?.templates
  const listed = loaded.section === "newsletters" && loaded.tab === "templates" ? loaded.templates.length : null
  React.useEffect(() => {
    if (started && listed === 0) void onChanged()
    // Once, when the page has been read. Deleting the last template reads the list by itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(started)])

  const [startedId, setStartedId] = React.useState<string | null>(null)
  /** Write a draft was clicked, from any of its buttons: the list shows it being written. */
  const onStarted = async (job: NewsletterJobRow) => {
    setStartedId(job.id)
    if (section !== "newsletters" || tab !== "newsletters" || search.view || search.q) await navigate({ search: {} })
    await onChanged()
  }

  const props = { search, frame: dash.frame, myAddress, onChanged }
  let middle: React.ReactNode = null
  if (loaded.section === "subscribers") {
    middle = <SubscribersSection key="subscribers" {...props} data={loaded} />
  } else if (loaded.section === "newsletters" && loaded.tab === tab) {
    // Nothing while the address has moved to a tab whose list is still being read.
    middle =
      loaded.tab === "needs" ? (
        <NeedsSection key="needs" {...props} onStarted={onStarted} data={loaded} />
      ) : loaded.tab === "templates" ? (
        <TemplatesSection key="templates" {...props} onStarted={onStarted} data={loaded} />
      ) : (
        <NewslettersSection key="newsletters" {...props} onStarted={onStarted} startedId={startedId} data={loaded} />
      )
  }

  return (
    <ThreePanelDashboard
      dash={dash}
      title="Newsletters"
      placeKey={NEWSLETTER_PLACE_KEY}
      sectionLabel={NEWSLETTER_SECTION_LABELS[section]}
      rows={[
        { key: "newsletters", label: "Newsletters", count: counts?.newsletters },
        { key: "subscribers", label: "Subscribers", count: counts?.subscribers },
      ]}
      onPick={(row, filters) => void navigate({ search: { ...newsletterSectionSearch(row as NewsletterSection), ...filters } })}
      add={<WriteDraftDropdown left onStarted={(job) => void onStarted(job)} />}
      addLabel="Write a draft"
      listTabs={{
        name: "Newsletters",
        shown: NEWSLETTER_TABS.length,
        // Nought shows no count (Part 9 of task newsletters/01).
        tabs: NEWSLETTER_TABS.map((key) => ({ key, label: NEWSLETTER_TAB_LABELS[key], count: counts?.[key] || undefined })),
        onPick: (key) => void navigate({ search: newsletterTabSearch(key as NewsletterTab) }),
      }}
      settings={<NewslettersSettings />}
      settingsToggles={<NewslettersToggles />}
      offer={NEWSLETTER_WIDGET_OFFER}
      coverEverywhere={COVER_EVERYWHERE}
      appBlocks={BLOCKS}
      overview={(layout, onChange) => <NewslettersOverview layout={layout} onChange={onChange} />}
      listKey={tab}
      recordLabel="Newsletter"
    >
      {middle}
    </ThreePanelDashboard>
  )
}
