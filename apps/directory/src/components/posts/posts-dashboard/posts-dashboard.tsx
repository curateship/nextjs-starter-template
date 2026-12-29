import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"

import { useCrmFrame } from "@/components/crm/crm-frame"
import { DashboardPagePanel, type DashboardPageApi } from "@/components/directory/listings-dashboard/dashboard-page-panel"
import { POSTS_APP_BLOCKS, PostsBlocksProvider, PostsSectionsBlock, type PostsBlocks } from "@/components/posts/posts-dashboard/posts-blocks"
import { PostsOverview } from "@/components/posts/posts-dashboard/posts-overview"
import type { PostsLoaded } from "@/components/posts/posts-dashboard/load-section"
import { NewPostDropdown } from "@/components/posts/posts-dashboard/new-post-dropdown"
import { FieldsSection } from "@/components/directory/listings-dashboard/sections/fields-section"
import { KindsSection } from "@/components/posts/posts-dashboard/sections/kinds-section"
import { TemplatesSection } from "@/components/posts/posts-dashboard/sections/templates-section"
import { PostsSection as PostsRow } from "@/components/posts/posts-dashboard/sections/posts-section"
import { SeriesSection } from "@/components/posts/posts-dashboard/sections/series-section"
import { RightCoverProvider } from "@/components/shared/notes/page-cover"
import { useTabbedMenuState } from "@/components/shared/notes/tabbed-menu"
import { middleGutterClassName, ThreePanels } from "@/components/shared/three-panels"
import { useWidgetLayout, type WidgetStore } from "@/components/shared/widgets/use-widget-layout"
import { ManageWidgetsProvider, WidgetSettings } from "@/components/shared/widgets/widget-menus"
import { ErrorRow } from "@/components/ui/error-row"
import { widgetsShown } from "@/lib/admin-dashboard/overview-widgets"
import {
  getPostsDashboardErrorMessage,
  loadPostsPageBlocks,
  loadPostsDashboardPage,
  loadPostsWidgets,
  lockPostsDashboardPage,
  savePostsDashboardPage,
  savePostsDashboardSections,
  savePostsWidgetLayout,
  setPostsDashboardCover,
  type PostsSections,
} from "@/lib/api/posts/posts-dashboard"
import { POSTS_WIDGET_OFFER } from "@/lib/posts/posts-dashboard-page"
import {
  POSTS_SECTION_LABELS,
  postsSectionOf,
  postsSectionSearch,
  type PostsSearch,
  type PostsSection,
} from "@/lib/posts/posts-dashboard-search"
import {
  POSTS_DASHBOARD_LAYOUT_KEY,
  POSTS_OVERVIEW_LAYOUT_KEY,
  POSTS_PAGE_READ,
  POSTS_PLACE_KEY,
} from "@/lib/posts/posts-panel-keys"
import { useLoad } from "@/lib/hooks/use-load"
import type { StoredPage } from "@/lib/notes/page-body"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const PAGE_API: DashboardPageApi = {
  save: savePostsDashboardPage,
  lock: lockPostsDashboardPage,
  setCover: setPostsDashboardCover,
  message: getPostsDashboardErrorMessage,
}

const WIDGETS: WidgetStore = {
  load: loadPostsWidgets,
  save: savePostsWidgetLayout,
  message: getPostsDashboardErrorMessage,
}

/**
 * Admin → Posts as one three-panel dashboard (task posts/01, Part 1), laid out
 * piece for piece as the Events dashboard is.
 *
 * - **Left:** the site's page of blocks. Its fixed Dashboards block picks the
 *   row (Overview, Posts, Series, Kinds, Post templates, Custom fields) and counts
 *   each one. Categories stands under it. Its
 *   ⋮ holds General (cover, Lock the notes) and Widgets. The + adds a post.
 * - **Middle:** Overview's widgets straight on the dashboard, taking the right
 *   panel's room too; or a row's one header and its table.
 * - **Right:** the post open (`?open=`), which saves itself. The first row
 *   opens on arrival, and the dashboard goes back to where it was.
 */
export function PostsDashboard({ loaded, search }: { loaded: PostsLoaded; search: PostsSearch }) {
  const navigate = useNavigate({ from: "/admin/posts" })
  const router = useRouter()
  const section = postsSectionOf(search)
  const overview = section === "overview"

  const pageRead = useLoad(loadPostsDashboardPage, getPostsDashboardErrorMessage, { remember: POSTS_PAGE_READ })
  const leftPage = pageRead.data?.page ?? null
  const setLeftPage = (next: StoredPage) => pageRead.setData((current) => (current ? { ...current, page: next } : current))

  // Every change reads the counts and the left page's blocks again, so a
  // pill on the left never disagrees with the list beside it.
  const setPageRead = pageRead.setData
  const countsAsked = React.useRef(0)
  const refreshCounts = React.useCallback(() => {
    const asked = ++countsAsked.current
    loadPostsPageBlocks()
      .then((next) => {
        if (asked !== countsAsked.current) return
        setPageRead((current) => (current ? { ...current, ...next } : current))
      })
      .catch(() => undefined)
  }, [setPageRead])
  const onChanged = React.useCallback(async () => {
    // `sync` waits for the list. Without it the router reads the list behind the
    // scenes and answers at once, so a deleted record could be opened again as
    // the old list's first row. Real estate's dashboard does the same.
    await router.invalidate({ sync: true })
  }, [router])
  const firstLoad = React.useRef(loaded)
  React.useEffect(() => {
    if (loaded === firstLoad.current) return
    refreshCounts()
  }, [loaded, refreshCounts])

  const sections: PostsSections = pageRead.data?.sections ?? { hidden: [], order: [] }
  const changeSections = (next: PostsSections) => {
    const was = sections
    pageRead.setData((current) => (current ? { ...current, sections: next } : current))
    savePostsDashboardSections(next).catch((error: unknown) => {
      pageRead.setData((current) => (current ? { ...current, sections: was } : current))
      showErrorToast(getPostsDashboardErrorMessage(error))
    })
  }

  const widgets = useWidgetLayout(WIDGETS, null)
  const leftMenu = useTabbedMenuState()
  const { openAt: openLeftMenuAt } = leftMenu
  const manageWidgets = React.useCallback(() => openLeftMenuAt("widgets"), [openLeftMenuAt])

  const goTo = (next: PostsSearch) => void navigate({ search: next })
  const counts = pageRead.data?.counts

  const blocks: PostsBlocks = {
    section,
    onPickSection: (next: PostsSection) => goTo(postsSectionSearch(next)),
    hiddenSections: sections.hidden,
    sectionOrder: sections.order,
    onSectionsChange: changeSections,
    counts: {
      overview: widgets.layout ? widgetsShown(widgets.layout) : null,
      posts: counts?.posts ?? null,
      series: counts?.series ?? null,
      kinds: counts?.kinds ?? null,
      templates: counts?.templates ?? null,
      fields: counts?.fields ?? null,
    },
    categories: pageRead.data?.categories ?? [],
    activeCategory: section === "posts" ? (search.category ?? "") : "",
    onCategory: (categoryId: string) =>
      goTo(
        section === "posts"
          ? { ...search, category: categoryId || undefined, open: undefined, page: undefined }
          : { category: categoryId || undefined }
      ),
  }

  const { place, frame, setRightSpot } = useCrmFrame<PostsSection>(section)
  const props = { search, frame, onChanged }

  let middle: React.ReactNode
  if (loaded.section !== section) {
    // The address moved on and its row is still being read.
    middle = null
  } else if (loaded.section === "posts") {
    middle = <PostsRow key="posts" {...props} data={loaded} />
  } else if (loaded.section === "series") {
    middle = <SeriesSection key="series" {...props} data={loaded} />
  } else if (loaded.section === "kinds") {
    middle = <KindsSection key="kinds" {...props} data={loaded.kinds} />
  } else if (loaded.section === "templates") {
    middle = <TemplatesSection key="templates" {...props} data={loaded} />
  } else if (loaded.section === "fields") {
    middle = <FieldsSection key="fields" kind="post" {...props} data={loaded.sections} />
  } else {
    middle = widgets.layout ? (
      <PostsOverview layout={widgets.layout} onChange={widgets.change} />
    ) : widgets.error ? (
      <ErrorRow message={widgets.error} onRetry={widgets.retry} />
    ) : null
  }

  const recordLabel = place?.rightLabel || "Post"

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <RightCoverProvider value={leftPage?.coverUrl ?? null}>
        <ManageWidgetsProvider value={manageWidgets}>
          <ThreePanels
            layoutKey={overview ? POSTS_OVERVIEW_LAYOUT_KEY : POSTS_DASHBOARD_LAYOUT_KEY}
            place={{
              key: POSTS_PLACE_KEY,
              search,
              ids: place?.ids ?? [],
              ready: overview || place !== null,
              section,
            }}
            showMiddleFor={`${section}|${place?.showMiddleFor ?? ""}`}
            showRightFor={place?.showRightFor}
            reopenInHeader={!overview}
            left={{
              label: "Page",
              showLabel: "Show the page",
              content: (
                <DashboardPagePanel
                  title="Posts"
                  page={leftPage}
                  error={pageRead.error}
                  onRetry={pageRead.retry}
                  api={PAGE_API}
                  appBlocks={POSTS_APP_BLOCKS}
                  blocks={(children) => <PostsBlocksProvider value={blocks}>{children}</PostsBlocksProvider>}
                  sectionsBlock={<PostsSectionsBlock />}
                  menuState={leftMenu}
                  onPageChange={setLeftPage}
                  actions={<NewPostDropdown left />}
                  widgets={
                    <WidgetSettings
                      offer={POSTS_WIDGET_OFFER}
                      layout={widgets.layout}
                      error={widgets.error}
                      onRetry={widgets.retry}
                      onChange={widgets.change}
                    />
                  }
                />
              ),
            }}
            middle={{
              // The one section whose list and record share a word, side by side as a phone's tabs.
              label: section === "series" ? "All series" : POSTS_SECTION_LABELS[section],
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
