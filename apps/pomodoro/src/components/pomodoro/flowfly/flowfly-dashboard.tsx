import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { FlowflySettingGroups, FlowflySettings, OpenAskedSettings } from "@/components/pomodoro/flowfly/flowfly-settings"
import { useHeldSetting } from "@/components/pomodoro/flowfly/app-setting-saves"
import { AdminAchievementsDashboard } from "@/components/pomodoro/admin-achievements-dashboard"
import { AdminBlocksDashboard } from "@/components/pomodoro/admin-blocks-dashboard"
import { AdminCatalogDashboard } from "@/components/pomodoro/admin-catalog-dashboard"
import { AdminCheersDashboard, AdminFollowsDashboard } from "@/components/pomodoro/admin-follows-dashboard"
import { AdminGenerationsDashboard } from "@/components/pomodoro/admin-generations-dashboard"
import { AdminGroupsDashboard } from "@/components/pomodoro/admin-groups-dashboard"
import { AdminInvitesDashboard } from "@/components/pomodoro/admin-invites-dashboard"
import { AdminProfilesDashboard } from "@/components/pomodoro/admin-profiles-dashboard"
import { AdminProjectsDashboard } from "@/components/pomodoro/admin-projects-dashboard"
import { AdminReportsDashboard } from "@/components/pomodoro/admin-reports-dashboard"
import { AdminRoomPresetsDashboard } from "@/components/pomodoro/admin-room-presets-dashboard"
import { AdminRoomRepeatsDashboard } from "@/components/pomodoro/admin-room-repeats-dashboard"
import { AdminRoomsDashboard } from "@/components/pomodoro/admin-rooms-dashboard"
import { AdminSafetyDashboard } from "@/components/pomodoro/admin-safety-dashboard"
import { anyPaused, SafetyPauseLine, useSafetyPauses } from "@/components/pomodoro/admin-safety-banner"
import { AdminSessionsDashboard } from "@/components/pomodoro/admin-sessions-dashboard"
import { MadeUpLines, MadeUpMembers, MadeUpSchedule } from "@/components/pomodoro/admin-simulated-dashboard"
import { AdminTagsDashboard } from "@/components/pomodoro/admin-tags-dashboard"
import { AdminTaskRepeatsDashboard } from "@/components/pomodoro/admin-task-repeats-dashboard"
import { AdminTasksDashboard } from "@/components/pomodoro/admin-tasks-dashboard"
import { AdminUploadsDashboard } from "@/components/pomodoro/admin-uploads-dashboard"
import { FlowflyAdd } from "@/components/pomodoro/flowfly/flowfly-add"
import { FlowflyTabProvider } from "@/components/pomodoro/flowfly/flowfly-context"
import { FlowflyNeeds } from "@/components/pomodoro/flowfly/flowfly-needs"
import { FlowflyOverviewGrid } from "@/components/pomodoro/flowfly/flowfly-overview"
import { ThreePanelDashboard, useDashboard, type DashboardApi } from "@/components/shared/three-panel/dashboard"
import { dashboardsBlock } from "@/components/shared/three-panel/dashboards-block"
import {
  getFlowflyErrorMessage,
  loadFlowflyCounts,
  loadFlowflyPage,
  loadFlowflyWidgets,
  lockFlowflyPage,
  saveFlowflyPage,
  saveFlowflyPageSections,
  saveFlowflyWidgetLayout,
  setFlowflyPageCoverPhoto,
  type FlowflyCounts,
} from "@/lib/api/pomodoro/flowfly"
import type { FlowflyLoaded } from "@/lib/pomodoro/flowfly-load"
import {
  FLOWFLY_LAYOUT_KEY,
  FLOWFLY_OVERVIEW_LAYOUT_KEY,
  FLOWFLY_PLACE_KEY,
  FLOWFLY_SECTIONS_NODE,
  FLOWFLY_WIDGET_OFFER,
} from "@/lib/pomodoro/flowfly-page"
import {
  FLOWFLY_FILTERS,
  FLOWFLY_LIST_SECTIONS,
  FLOWFLY_SECTION_LABELS,
  FLOWFLY_TAB_LABELS,
  FLOWFLY_TABS,
  flowflySearchFor,
  flowflySectionOf,
  flowflyTabOf,
  type FlowflyListSection,
  type FlowflySearch,
  type FlowflyTab,
} from "@/lib/pomodoro/flowfly-search"

const API: DashboardApi<Awaited<ReturnType<typeof loadFlowflyPage>>> = {
  remember: "pomodoro-flowfly-page",
  load: loadFlowflyPage,
  counts: loadFlowflyCounts,
  saveSections: saveFlowflyPageSections,
  page: { save: saveFlowflyPage, lock: lockFlowflyPage, setCover: setFlowflyPageCoverPhoto, message: getFlowflyErrorMessage },
  // Overview's layout is each admin's own, kept with their Flowfly page.
  widgets: { load: loadFlowflyWidgets, save: saveFlowflyWidgetLayout, message: getFlowflyErrorMessage },
}

const BLOCKS = [dashboardsBlock({ key: "flowflySections", node: FLOWFLY_SECTIONS_NODE, kind: "pomodoro-flowfly-sections" })]

/** The tabs that count something: what waits for an admin. */
const tabCounts = (counts: FlowflyCounts | undefined): Partial<Record<FlowflyTab, number>> =>
  counts
    ? {
        reports: counts.safety || undefined,
        needs: counts.safety + counts.shares + counts.held || undefined,
        uploads: counts.shares || undefined,
      }
    : {}

/**
 * The Flowfly admin dashboard (Tyler, 13 Nov 2026: "consolidate and combine
 * all of the app's dashboard into one 3 panel dashboard"), drawn in the
 * shell's frame (`shared/three-panel/dashboard.tsx`).
 *
 * - **Left:** Overview and six sections.
 * - **Middle:** Overview's widgets, or the section's lists as tabs.
 * - **Right:** the open row (`?open=`), or the member whose name was clicked
 *   (`?member=`).
 * - **The left ⋮:** the app's own settings (`?settings=` opens it on one).
 */
export function FlowflyDashboard({ search, loaded }: { search: FlowflySearch; loaded: FlowflyLoaded }) {
  const navigate = useNavigate({ from: "/admin/flowfly" })
  const section = flowflySectionOf(search)
  const tab = flowflyTabOf(search)
  // Each tab is a place of its own: its rows, its filters and its open record.
  const dash = useDashboard(API, {
    section: tab ?? "overview",
    loaded,
    search,
    filters: FLOWFLY_FILTERS,
    filterName: "pomodoro-flowfly-filter",
  })
  const counts = dash.read?.counts
  const waiting = tabCounts(counts)
  const readPauses = useSafetyPauses()
  // One flipped in the left ⋮ counts at once.
  const pauses = useHeldSetting("safety.pause") ?? readPauses
  const [adding, setAdding] = React.useState<FlowflyTab | null>(null)
  const goTo = (next: FlowflySearch) => void navigate({ search: next })
  // The setting a link asked for. The address drops it at once, so a reload doesn't open the ⋮ again.
  const [ask, setAsk] = React.useState<string | null>(null)
  const openAsked = (
    <OpenAskedSettings
      asked={search.settings}
      open={(asked) => {
        setAsk(asked)
        dash.menu.openAt("settings")
        void navigate({ search: (now) => ({ ...now, settings: undefined }), replace: true })
      }}
    />
  )
  // Closed, the ⋮ forgets what it was asked for.
  if (ask && !dash.menu.open) setAsk(null)

  return (
    <ThreePanelDashboard
      dash={dash}
      title="Flowfly"
      placeKey={FLOWFLY_PLACE_KEY}
      layoutKeys={{ lists: FLOWFLY_LAYOUT_KEY, overview: FLOWFLY_OVERVIEW_LAYOUT_KEY }}
      sectionLabel={FLOWFLY_SECTION_LABELS[section]}
      rows={FLOWFLY_LIST_SECTIONS.map((key) => ({ key, label: FLOWFLY_SECTION_LABELS[key], count: counts?.[key] }))}
      current={section}
      onPick={(row) => {
        if (row === "overview") return goTo({ section: "overview" })
        const picked = row as FlowflyListSection
        goTo({ ...flowflySearchFor(picked), ...dash.recall(FLOWFLY_TABS[picked][0]) })
      }}
      add={
        <FlowflyAdd
          onAdd={(list) => {
            setAdding(list)
            if (list !== tab) goTo(flowflySearchFor(list === "presets" ? "rooms" : "library", list))
          }}
        />
      }
      addLabel="New"
      listTabs={
        section === "overview"
          ? undefined
          : {
              name: FLOWFLY_SECTION_LABELS[section],
              shown: FLOWFLY_TABS[section].length,
              tabs: FLOWFLY_TABS[section].map((key) => ({ key, label: FLOWFLY_TAB_LABELS[key], count: waiting[key] })),
              onPick: (key) => goTo(flowflySearchFor(section, key as FlowflyTab)),
            }
      }
      offer={FLOWFLY_WIDGET_OFFER}
      appBlocks={BLOCKS}
      settings={<FlowflySettings ask={ask} />}
      settingsToggles={<FlowflySettingGroups ask={ask} />}
      overview={(layout, onChange) => (
        <>
          {openAsked}
          <FlowflyOverviewGrid layout={layout} onChange={onChange} />
        </>
      )}
      recordLabel="Record"
      notice={pauses && anyPaused(pauses) ? <SafetyPauseLine pauses={pauses} /> : undefined}
    >
      {loaded.tab ? (
        <FlowflyTabProvider
          key={loaded.tab}
          value={{ tab: loaded.tab, search, loaded, frame: dash.frame, onChanged: dash.onChanged, adding, onAdding: setAdding }}
        >
          {openAsked}
          <TabList loaded={loaded} />
        </FlowflyTabProvider>
      ) : null}
    </ThreePanelDashboard>
  )
}

/** The list for the tab whose rows were read. */
function TabList({ loaded }: { loaded: Exclude<FlowflyLoaded, { tab: null }> }) {
  switch (loaded.tab) {
    case "rooms":
      return <AdminRoomsDashboard data={loaded.data} />
    case "weekly":
      return <AdminRoomRepeatsDashboard data={loaded.data} />
    case "invites":
      return <AdminInvitesDashboard data={loaded.data} />
    case "presets":
      return <AdminRoomPresetsDashboard data={loaded.data} />
    case "profiles":
      return <AdminProfilesDashboard data={loaded.data} />
    case "badges":
      return <AdminAchievementsDashboard data={loaded.data} />
    case "madeup":
      return <MadeUpMembers data={loaded.data} />
    case "schedule":
      return <MadeUpSchedule data={loaded.data} />
    case "lines":
      return <MadeUpLines data={loaded.data} />
    case "reports":
      return <AdminReportsDashboard data={loaded.data} />
    case "needs":
      return <FlowflyNeeds data={loaded.data} />
    case "bans":
      return <AdminSafetyDashboard data={loaded.data} />
    case "blocks":
      return <AdminBlocksDashboard data={loaded.data} />
    case "groups":
      return <AdminGroupsDashboard data={loaded.data} />
    case "follows":
      return <AdminFollowsDashboard data={loaded.data} />
    case "cheers":
      return <AdminCheersDashboard data={loaded.data} />
    case "tasks":
      return <AdminTasksDashboard data={loaded.data} />
    case "sessions":
      return <AdminSessionsDashboard data={loaded.data} />
    case "repeats":
      return <AdminTaskRepeatsDashboard data={loaded.data} />
    case "projects":
      return <AdminProjectsDashboard data={loaded.data} />
    case "tags":
      return <AdminTagsDashboard data={loaded.data} />
    case "backgrounds":
      return <AdminCatalogDashboard kind="theme" data={loaded.data} />
    case "sounds":
      return <AdminCatalogDashboard kind="sound" data={loaded.data} />
    case "uploads":
      return <AdminUploadsDashboard data={loaded.data} />
    case "generations":
      return <AdminGenerationsDashboard data={loaded.data} />
  }
}
