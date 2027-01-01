import type * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { COVER_EVERYWHERE, usePageOffNotice } from "@/components/directory/dashboard-extras"
import { PostsSettings, PostsToggles } from "@/components/directory/dashboard-settings/posts-settings"
import { allTab } from "@/components/directory/filled-filter"
import { FieldsSection } from "@/components/directory/listings-dashboard/sections/fields-section"
import type { PostsLoaded } from "@/components/posts/posts-dashboard/load-section"
import { NewPostDropdown } from "@/components/posts/posts-dashboard/new-post-dropdown"
import { PostsOverview } from "@/components/posts/posts-dashboard/posts-overview"
import { KindsSection } from "@/components/posts/posts-dashboard/sections/kinds-section"
import { PostsSection as PostsRow } from "@/components/posts/posts-dashboard/sections/posts-section"
import { SeriesSection } from "@/components/posts/posts-dashboard/sections/series-section"
import { TemplatesSection } from "@/components/posts/posts-dashboard/sections/templates-section"
import { ThreePanelDashboard, useDashboard, type DashboardApi } from "@/components/shared/three-panel/dashboard"
import { dashboardsBlock } from "@/components/shared/three-panel/dashboards-block"
import { dashboardDoors } from "@/lib/api/directory/dashboard-pages"
import { loadPostsDashboardPage, loadPostsCounts } from "@/lib/api/posts/posts-dashboard"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { POST_TAB_LABELS, POST_TABS } from "@/lib/posts/post-stages"
import { POSTS_SECTIONS_NODE, POSTS_WIDGET_OFFER } from "@/lib/posts/posts-dashboard-page"
import {
  POSTS_FILTERS,
  POSTS_PLACE_KEY,
  POSTS_SECTION_LABELS,
  postsSectionOf,
  postsSectionSearch,
  type PostsSearch,
  type PostsSection,
} from "@/lib/posts/posts-dashboard-search"

const API: DashboardApi<Awaited<ReturnType<typeof loadPostsDashboardPage>>> = {
  remember: "directory-posts-page",
  load: loadPostsDashboardPage,
  counts: loadPostsCounts,
  ...dashboardDoors("posts"),
}

const BLOCKS = [dashboardsBlock({ key: "postsSections", node: POSTS_SECTIONS_NODE, kind: "directory-posts-sections" })]

/**
 * Admin → Posts, drawn in the shell's dashboard frame
 * (`shared/three-panel/dashboard.tsx`). The + adds a post.
 */
export function PostsDashboard({ loaded, search }: { loaded: PostsLoaded; search: PostsSearch }) {
  const navigate = useNavigate({ from: "/admin/posts" })
  const section = postsSectionOf(search)
  const dash = useDashboard(API, { section, loaded, search, filters: POSTS_FILTERS, filterName: "directory-posts-filter" })
  const { read } = dash
  const goTo = (next: PostsSearch) => void navigate({ search: next })
  const setListSearch = useListSearchNavigate()
  const props = { search, frame: dash.frame, onChanged: dash.onChanged }

  let middle: React.ReactNode = null
  if (loaded.section === "posts") {
    middle = <PostsRow key="posts" {...props} data={loaded} />
  } else if (loaded.section === "series") {
    middle = <SeriesSection key="series" {...props} data={loaded} />
  } else if (loaded.section === "kinds") {
    middle = <KindsSection key="kinds" {...props} data={loaded.kinds} />
  } else if (loaded.section === "templates") {
    middle = <TemplatesSection key="templates" {...props} data={loaded} />
  } else if (loaded.section === "fields") {
    middle = <FieldsSection key="fields" kind="post" {...props} data={loaded.sections} />
  }

  return (
    <ThreePanelDashboard
      dash={dash}
      title="Posts"
      placeKey={POSTS_PLACE_KEY}
      // The one section whose list and record share a word, side by side as a phone's tabs.
      sectionLabel={section === "series" ? "All series" : POSTS_SECTION_LABELS[section]}
      rows={[
        { key: "posts", label: "Posts", count: read?.counts.posts },
        { key: "series", label: "Series", count: read?.counts.series },
        { key: "templates", label: "Templates", count: read?.counts.templates },
        { key: "kinds", label: POSTS_SECTION_LABELS.kinds, count: read?.counts.kinds },
        { key: "fields", label: "Fields", count: read?.counts.fields },
      ]}
      onPick={(row, filters) => goTo({ ...postsSectionSearch(row as PostsSection), ...filters })}
      add={<NewPostDropdown left />}
      addLabel="New post"
      settings={<PostsSettings />}
      settingsToggles={<PostsToggles />}
      listTabs={{
        name: "Posts",
        shown: POST_TABS.length,
        tabs: [...POST_TABS.map((tab) => ({ key: tab, label: POST_TAB_LABELS[tab] })), ...allTab(search.tab)],
        onPick: (tab) => setListSearch({ tab: tab === "published" ? undefined : tab, page: undefined }),
      }}
      offer={POSTS_WIDGET_OFFER}
      coverEverywhere={COVER_EVERYWHERE}
      appBlocks={BLOCKS}
      overview={(layout, onChange) => <PostsOverview layout={layout} onChange={onChange} />}
      recordLabel="Post"
      notice={usePageOffNotice("/posts", "Posts")}
    >
      {middle}
    </ThreePanelDashboard>
  )
}
