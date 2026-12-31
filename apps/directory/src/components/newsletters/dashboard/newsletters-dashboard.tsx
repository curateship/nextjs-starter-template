import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"

import { useCrmFrame } from "@/components/crm/crm-frame"
import { DashboardPagePanel, type DashboardPageApi } from "@/components/directory/listings-dashboard/dashboard-page-panel"
import { NEWSLETTER_APP_BLOCKS, NewsletterBlocksProvider, NewsletterSectionsBlock, type NewsletterBlocks } from "@/components/newsletters/dashboard/dashboard-blocks"
import type { NewsletterLoaded } from "@/components/newsletters/dashboard/load-section"
import { NewslettersOverview } from "@/components/newsletters/dashboard/overview"
import { NeedsSection } from "@/components/newsletters/dashboard/sections/needs-section"
import { NewslettersSection } from "@/components/newsletters/dashboard/sections/newsletters-section"
import { SubscribersSection } from "@/components/newsletters/dashboard/sections/subscribers-section"
import { TemplatesSection } from "@/components/newsletters/dashboard/sections/templates-section"
import { WriteDraftDropdown } from "@/components/newsletters/dashboard/write-draft"
import { RightCoverProvider } from "@/components/shared/notes/page-cover"
import { useTabbedMenuState } from "@/components/shared/notes/tabbed-menu"
import { middleGutterClassName, ThreePanels } from "@/components/shared/three-panels"
import { useWidgetLayout, type WidgetStore } from "@/components/shared/widgets/use-widget-layout"
import { ManageWidgetsProvider, WidgetSettings } from "@/components/shared/widgets/widget-menus"
import { ErrorRow } from "@/components/ui/error-row"
import { widgetsShown } from "@/lib/admin-dashboard/overview-widgets"
import {
  loadNewsletterCounts,
  loadNewsletterDashboardPage,
  loadNewsletterWidgets,
  lockNewsletterDashboardPage,
  saveNewsletterDashboardPage,
  saveNewsletterDashboardSections,
  saveNewsletterWidgetLayout,
  setNewsletterDashboardCover,
  type NewsletterSections,
} from "@/lib/api/newsletters/dashboard"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import type { NewsletterJobRow } from "@/lib/api/newsletters/newsletters"
import { useLoad } from "@/lib/hooks/use-load"
import { NEWSLETTER_LAYOUT_KEY, NEWSLETTER_OVERVIEW_LAYOUT_KEY, NEWSLETTER_PAGE_READ, NEWSLETTER_PLACE_KEY, NEWSLETTER_WIDGET_OFFER } from "@/lib/newsletters/dashboard-page"
import { NEWSLETTER_SECTION_LABELS, newsletterSectionOf, newsletterSectionSearch, type NewsletterSearch, type NewsletterSection } from "@/lib/newsletters/dashboard-search"
import type { StoredPage } from "@/lib/notes/page-body"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const PAGE_API: DashboardPageApi = {
  save: saveNewsletterDashboardPage,
  lock: lockNewsletterDashboardPage,
  setCover: setNewsletterDashboardCover,
  message: getNewsletterErrorMessage,
}

const WIDGETS: WidgetStore = { load: loadNewsletterWidgets, save: saveNewsletterWidgetLayout, message: getNewsletterErrorMessage }

/**
 * Admin → Newsletters as one three-panel dashboard (task newsletters/01, Part 4),
 * laid out piece for piece as the City tracker dashboard is.
 *
 * - **Left:** the site's page of blocks. Its fixed Dashboards block picks the row.
 *   The + writes a draft. The ⋮ holds the cover, Lock the notes and Widgets.
 * - **Middle:** Overview's widgets, or a list. Newsletters has its three tabs in
 *   the header.
 * - **Right:** the record open (`?open=`).
 */
export function NewslettersDashboard({ loaded, search, myAddress }: { loaded: NewsletterLoaded; search: NewsletterSearch; myAddress: string }) {
  const navigate = useNavigate({ from: "/admin/newsletters" })
  const router = useRouter()
  const section = newsletterSectionOf(search)
  const tab = search.tab ?? "newsletters"
  const overview = section === "overview"

  const pageRead = useLoad(loadNewsletterDashboardPage, getNewsletterErrorMessage, { remember: NEWSLETTER_PAGE_READ })
  const leftPage = pageRead.data?.page ?? null
  const setPageRead = pageRead.setData
  const setLeftPage = (page: StoredPage) => setPageRead((current) => (current ? { ...current, page } : current))

  // Every change reads the counts again, so a number on the left never disagrees with the list beside it.
  const countsAsked = React.useRef(0)
  const refreshCounts = React.useCallback(() => {
    const asked = ++countsAsked.current
    loadNewsletterCounts()
      .then((counts) => {
        if (asked === countsAsked.current) setPageRead((current) => (current ? { ...current, counts } : current))
      })
      .catch(() => undefined)
  }, [setPageRead])
  // `sync` waits for the list, so a deleted record can't be opened again as the old list's first row.
  const onChanged = React.useCallback(() => router.invalidate({ sync: true }), [router])
  const firstLoad = React.useRef(loaded)
  React.useEffect(() => {
    if (loaded !== firstLoad.current) refreshCounts()
  }, [loaded, refreshCounts])

  // The first visit to a site makes its starting template, after the list beside it was read (Part 13).
  const started = pageRead.data?.counts.templates
  const listed = loaded.section === "newsletters" && loaded.tab === "templates" ? loaded.templates.length : null
  React.useEffect(() => {
    if (started && listed === 0) void onChanged()
    // Once, when the page has been read. Deleting the last template reads the list by itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(started)])

  const sections: NewsletterSections = pageRead.data?.sections ?? { hidden: [], order: [] }
  const changeSections = (next: NewsletterSections) => {
    const was = sections
    setPageRead((current) => (current ? { ...current, sections: next } : current))
    saveNewsletterDashboardSections(next).catch((error: unknown) => {
      setPageRead((current) => (current ? { ...current, sections: was } : current))
      showErrorToast(getNewsletterErrorMessage(error))
    })
  }

  const widgets = useWidgetLayout(WIDGETS, null)
  const leftMenu = useTabbedMenuState()
  const { openAt: openLeftMenuAt } = leftMenu
  const manageWidgets = React.useCallback(() => openLeftMenuAt("widgets"), [openLeftMenuAt])

  const [startedId, setStartedId] = React.useState<string | null>(null)
  /** Write a draft was clicked, from any of its buttons: the list shows it being written. */
  const onStarted = async (job: NewsletterJobRow) => {
    setStartedId(job.id)
    if (section !== "newsletters" || tab !== "newsletters" || search.view || search.q) await navigate({ search: {} })
    await onChanged()
  }

  const counts = pageRead.data?.counts
  const blocks: NewsletterBlocks = {
    section,
    onPickSection: (next) => void navigate({ search: newsletterSectionSearch(next) }),
    hiddenSections: sections.hidden,
    sectionOrder: sections.order,
    onSectionsChange: changeSections,
    counts: {
      overview: widgets.layout ? widgetsShown(widgets.layout) : null,
      newsletters: counts?.views.all ?? null,
      subscribers: counts?.subscribers ?? null,
    },
  }

  const { place, frame, setRightSpot } = useCrmFrame<NewsletterSection>(section)
  const props = { search, frame, myAddress, onChanged }

  let middle: React.ReactNode
  if (loaded.section !== section || (loaded.section === "newsletters" && loaded.tab !== tab)) {
    // The address moved on and its list is still being read.
    middle = null
  } else if (loaded.section === "subscribers") {
    middle = <SubscribersSection key="subscribers" {...props} data={loaded} />
  } else if (loaded.section === "newsletters") {
    const more = { counts, onStarted }
    middle =
      loaded.tab === "needs" ? (
        <NeedsSection key="needs" {...props} {...more} data={loaded} />
      ) : loaded.tab === "templates" ? (
        <TemplatesSection key="templates" {...props} {...more} data={loaded} />
      ) : (
        <NewslettersSection key="newsletters" {...props} {...more} startedId={startedId} data={loaded} />
      )
  } else {
    middle = widgets.layout ? (
      <NewslettersOverview layout={widgets.layout} onChange={widgets.change} />
    ) : widgets.error ? (
      <ErrorRow message={widgets.error} onRetry={widgets.retry} />
    ) : null
  }

  const recordLabel = place?.rightLabel || "Newsletter"

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <RightCoverProvider value={leftPage?.coverUrl ?? null}>
        <ManageWidgetsProvider value={manageWidgets}>
          <ThreePanels
            layoutKey={overview ? NEWSLETTER_OVERVIEW_LAYOUT_KEY : NEWSLETTER_LAYOUT_KEY}
            place={{ key: NEWSLETTER_PLACE_KEY, search, ids: place?.ids ?? [], ready: overview || place !== null, section }}
            showMiddleFor={`${section}|${tab}|${place?.showMiddleFor ?? ""}`}
            showRightFor={place?.showRightFor}
            reopenInHeader={!overview}
            left={{
              label: "Page",
              showLabel: "Show the page",
              content: (
                <DashboardPagePanel
                  title="Newsletters"
                  page={leftPage}
                  error={pageRead.error}
                  onRetry={pageRead.retry}
                  api={PAGE_API}
                  appBlocks={NEWSLETTER_APP_BLOCKS}
                  blocks={(children) => <NewsletterBlocksProvider value={blocks}>{children}</NewsletterBlocksProvider>}
                  sectionsBlock={<NewsletterSectionsBlock />}
                  menuState={leftMenu}
                  onPageChange={setLeftPage}
                  actions={<WriteDraftDropdown left onStarted={(job) => void onStarted(job)} />}
                  widgets={
                    <WidgetSettings offer={NEWSLETTER_WIDGET_OFFER} layout={widgets.layout} error={widgets.error} onRetry={widgets.retry} onChange={widgets.change} />
                  }
                />
              ),
            }}
            middle={{
              label: NEWSLETTER_SECTION_LABELS[section],
              bare: overview,
              content: (
                <div
                  className={cn(
                    "@container flex h-full min-h-0 flex-col overflow-hidden [&_td[colspan]]:whitespace-normal",
                    !overview && ["bg-card", middleGutterClassName]
                  )}
                >
                  {middle}
                </div>
              ),
            }}
            right={
              overview
                ? undefined
                : {
                    label: recordLabel,
                    showLabel: place?.rightShowLabel || `Show the ${recordLabel.toLowerCase()}`,
                    content: <div ref={setRightSpot} className="flex h-full min-h-0 flex-col" />,
                  }
            }
          />
        </ManageWidgetsProvider>
      </RightCoverProvider>
    </div>
  )
}
