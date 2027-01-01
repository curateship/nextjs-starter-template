import * as React from "react"
import { SettingsOpener, type SettingAsk } from "@/components/content-app/app-settings/open-setting"
import { EditorsSettings, ProjectsSettings } from "@/components/content-app/app-settings/projects-settings"
import { useForgetProjectPage, useRowPlace } from "@/components/content-app/row-places"
import { useNavigate } from "@tanstack/react-router"

import { useTabbedMenuState } from "@/components/shared/notes/tabbed-menu"
import { useWidgetLayout, type WidgetStore } from "@/components/shared/widgets/use-widget-layout"
import { WidgetSettings } from "@/components/shared/widgets/widget-menus"
import { NewOnProjectsMenu } from "@/components/content-app/new-on-projects"
import { projectsRows } from "@/components/social/projects-dashboard/projects-blocks"
import { ProjectsPagePanel } from "@/components/social/projects-dashboard/projects-page-panel"
import { widgetsShown } from "@/lib/admin-dashboard/overview-widgets"
import type { CommentingBlocksValue } from "@/components/content-app/commenting-blocks"
import { COMMENTING_NETWORKS, type CommentingNetwork } from "@/lib/social/sides"
import type { ToolKey } from "@/lib/content-app/channel-tracker/tools-search"
import type { EditorKey } from "@/lib/content-app/editors"
import {
  getProjectsDashboardErrorMessage,
  loadProjectsPage,
  pauseCommentingEverywhere,
  loadProjectsWidgets,
  saveProjectsPageSections,
  saveProjectsWidgetLayout,
  type ProjectsSections,
} from "@/lib/api/social/projects-dashboard"
import { loadMessages } from "@/lib/api/social/phone-apps"
import { getCommentingErrorMessage, loadToLookCounts } from "@/lib/api/content-app/commenting"
import { loadProjectRows } from "@/lib/api/social/projects"
import { loadRedditAccounts } from "@/lib/api/social/reddit-accounts"
import { settingPlace, type AppSetting, type YoutubeFailure } from "@/lib/content-app/app-settings"
import { useLoad } from "@/lib/hooks/use-load"
import type { StoredPage } from "@/lib/notes/page-body"
import { PROJECTS_WIDGET_OFFER } from "@/lib/social/projects-dashboard-page"
import { carryPanelWidths } from "@/lib/content-app/carry-panel-widths"
import { isStringList, keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { PROJECTS_DASHBOARD_LAYOUT_KEY, PROJECTS_OVERVIEW_LAYOUT_KEY } from "@/lib/social/panel-keys"
import { startNew } from "@/lib/content-app/start-new"
import { sectionSearch, type ProjectsSection } from "@/lib/social/projects-dashboard-search"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Overview's layout is each person's own, kept with their Projects page. */
export const PROJECTS_WIDGET_STORE: WidgetStore = {
  load: loadProjectsWidgets,
  save: saveProjectsWidgetLayout,
  message: getProjectsDashboardErrorMessage,
}

/** The name the left page's read is kept under between visits, so coming back draws it at once. */
const PAGE_READ = "promo-projects-page"

/**
 * Overview's widget count as last read, so the Dashboards block draws it at
 * once when the left panel is drawn again (moving between a project's tabs),
 * rather than "Overview" with no number until the layout is read (Tyler,
 * 27 Nov 2026: "the overview amount kept flashing").
 */
let lastOverviewCount: number | null = null

/** The name the Dashboards block's counts are kept under, so a project's page draws them at once. */
const COUNTS_READ = "content-projects-left-counts"

const NO_SECTIONS: ProjectsSections = { hidden: [], order: [] }
const isSections = (value: unknown): value is ProjectsSections =>
  typeof value === "object" && value !== null && "hidden" in value && "order" in value && isStringList(value.hidden) && isStringList(value.order)

/** The Dashboards block's counts that come from the dashboard's lists. */
export type ProjectsLeftCounts = { projects: number; accounts: number; messages: number }

/** The counts read from the server, for a project's page, which reads no lists of its own. */
async function readCounts(): Promise<ProjectsLeftCounts> {
  const [projects, accounts, messages] = await Promise.all([loadProjectRows(), loadRedditAccounts(false), loadMessages()])
  return {
    projects: projects.length,
    accounts: accounts.accounts.filter((account) => !account.retiredAt).length,
    messages: messages.length,
  }
}

/**
 * The Projects dashboard's left panel, the same on the dashboard, on a
 * project's page and on its Research (`workspace/docs/content-app.md`, "A
 * project's own page"; Tyler, 27 Nov 2026: "When clicking on a project. I
 * dont want the left panel to change").
 *
 * It holds the person's left page with its Dashboards block, the
 * ⋮ with Settings and Widgets, the + that makes something new, and Overview's widget layout, which the ⋮'s
 * Widgets tab sets. `section` is the Dashboards row picked: a project's page
 * passes Projects, since the project was opened from that list.
 *
 * `onPickSection` is the dashboard's own move between sections. Without it,
 * as on a project's page, a row goes to that section of `/admin/projects`.
 *
 * `counts` are the dashboard's, from the lists its route read. A project's
 * page has none, so the counts are read here, starting from the dashboard's
 * last ones so the rows never flash empty.
 */
export function useProjectsLeft({
  section,
  counts,
  onPickSection,
  commenting = null,
  tool = null,
  editor = null,
  project = null,
  settingAsked,
  youtubeFailure,
}: {
  section: ProjectsSection
  counts?: ProjectsLeftCounts
  onPickSection?: (section: ProjectsSection) => void
  /** A commenting block's list showing in the middle, whose row is picked in place of a Dashboards row. */
  commenting?: { network: CommentingNetwork; list: string } | null
  /** A tool of the Research block showing in the middle, whose row is picked in place of a Dashboards row. */
  tool?: ToolKey | null
  /** An editor of the Editors block showing in the middle, whose row is picked in place of a Dashboards row. */
  editor?: EditorKey | null
  /**
   * The project the page is inside, with the networks it comments on: its own
   * page, its Research, or the Commenting lists with it in Filter. The
   * Commenting block shows only here, and only while it comments on a network
   * (Tyler, 28 Nov 2026: "it should only appear when inside a project that has
   * commetning enablked"); a row opens on it (Part 25).
   */
  project?: { id: string; commenting: readonly CommentingNetwork[] } | null
  /** The setting the address asks the ⋮ to open on, and why Google's sign-in failed when it came back there. */
  settingAsked?: AppSetting
  youtubeFailure?: YoutubeFailure
}) {
  const navigate = useNavigate()
  React.useState(() => carryPanelWidths({ three: PROJECTS_DASHBOARD_LAYOUT_KEY, overview: PROJECTS_OVERVIEW_LAYOUT_KEY }))
  const pageRead = useLoad(loadProjectsPage, getProjectsDashboardErrorMessage, { remember: PAGE_READ })
  const page = pageRead.data?.page ?? null
  const setPage = (change: Partial<StoredPage>) => pageRead.setData((current) => (current ? { ...current, page: { ...current.page, ...change } } : current))

  // Hidden and dragged sections show at once and save behind; a refused save puts them back.
  // Until they are read, the rows stand as this browser last saw them, so none of them moves as the page opens.
  const [lastSections, keepSections] = useKept<ProjectsSections>(keptKey("projects-left-rows", useKeptOwner()), NO_SECTIONS, isSections)
  const readSections = pageRead.data?.sections
  React.useEffect(() => {
    if (readSections) keepSections(readSections)
  }, [readSections, keepSections])
  const sections: ProjectsSections = readSections ?? lastSections
  const changeSections = (next: ProjectsSections) => {
    const was = sections
    pageRead.setData((current) => (current ? { ...current, sections: next } : current))
    saveProjectsPageSections(next).catch((error: unknown) => {
      pageRead.setData((current) => (current ? { ...current, sections: was } : current))
      showErrorToast(getProjectsDashboardErrorMessage(error))
    })
  }

  const given = counts ? `${counts.projects}:${counts.accounts}:${counts.messages}` : ""
  const countsRead = useLoad<ProjectsLeftCounts>(
    () => (counts ? Promise.resolve(counts) : readCounts()),
    getProjectsDashboardErrorMessage,
    { keys: [given], remember: COUNTS_READ }
  )
  const shown = countsRead.data

  const widgets = useWidgetLayout(PROJECTS_WIDGET_STORE, null)
  const menu = useTabbedMenuState()
  const { openAt } = menu
  const manageWidgets = React.useCallback(() => openAt("widgets"), [openAt])
  const [ask, setAsk] = React.useState<SettingAsk | null>(null)
  const onAsked = React.useCallback(() => setAsk(null), [])

  const overviewCount = widgets.layout ? widgetsShown(widgets.layout) : lastOverviewCount
  React.useEffect(() => {
    if (widgets.layout) lastOverviewCount = widgetsShown(widgets.layout)
  }, [widgets.layout])

  // The networks paused on every project; a pause shows at once and saves behind.
  const commentingState = pageRead.data?.commenting ?? { inUse: [], pausedEverywhere: [] }
  // Each network row's To look at figure, the project's own, read again as the list showing changes,
  // so a skip or a reply shows.
  const projectId = project?.id ?? null
  const toLookRead = useLoad(() => (projectId ? loadToLookCounts(projectId) : Promise.resolve(null)), getCommentingErrorMessage, {
    keys: [projectId ?? "", commenting?.network ?? "", commenting?.list ?? ""],
  })
  const commentingBlocks: CommentingBlocksValue = {
    // The project's own commenting networks: none outside a project, which leaves the block out.
    inUse: project ? COMMENTING_NETWORKS.filter((network) => project.commenting.includes(network)) : [],
    toLook: toLookRead.data,
    pausedEverywhere: commentingState.pausedEverywhere,
    showing: commenting,
    projectId,
    onPauseEverywhere: (network, paused) => {
      const was = commentingState.pausedEverywhere
      const set = (pausedEverywhere: CommentingNetwork[]) =>
        pageRead.setData((current) => (current ? { ...current, commenting: { ...current.commenting, pausedEverywhere } } : current))
      set(paused ? [...was.filter((each) => each !== network), network] : was.filter((each) => each !== network))
      pauseCommentingEverywhere(network, paused).then(set, (error: unknown) => {
        set([...was])
        showErrorToast(getProjectsDashboardErrorMessage(error))
      })
    },
  }

  const rowPlace = useRowPlace()
  const forgetProjectPage = useForgetProjectPage()
  const openSection = (next: ProjectsSection) => {
    if (onPickSection) onPickSection(next)
    // From a project's page, the row reopens where it was left (coming-back.md).
    else void navigate({ to: "/admin/projects", search: rowPlace(sectionSearch(next)) })
  }
  const nowhere = commenting !== null || tool !== null || editor !== null
  const dashboards = projectsRows({
    section,
    noSection: nowhere,
    onPick: openSection,
    // Inside a project its picked row is Projects, and pressing it goes back to the list of projects (Tyler,
    // 28 Nov 2026: "clicking on project should link back to projects page"). On the dashboard it does nothing.
    onRepick: onPickSection
      ? undefined
      : (next) => {
          // Leaving through the list: the Projects row opens the list next, not this project again. The list
          // opens with this project picked, since a bare address would put back the dashboard's last section.
          forgetProjectPage()
          void navigate({ to: "/admin/projects", search: next === "projects" && projectId ? { open: projectId } : sectionSearch(next) })
        },
    sections,
    onSections: pageRead.data ? changeSections : undefined,
    // Assets, Flow and Viral's lists are read when they show, so their rows carry no count.
    counts: {
      overview: overviewCount,
      projects: shown?.projects ?? null,
      accounts: shown?.accounts ?? null,
      messages: shown?.messages ?? null,
    },
  })

  const left = (
    <ProjectsPagePanel
      page={page}
      error={pageRead.error}
      onRetry={pageRead.retry}
      dashboards={dashboards}
      commenting={commentingBlocks}
      tool={tool}
      editor={editor}
      menuState={menu}
      settingsToggles={<ProjectsSettings ask={ask} onAsked={onAsked} />}
      opener={
        <SettingsOpener
          dashboard="projects"
          asked={settingAsked}
          failure={youtubeFailure}
          onAsk={(next) => {
            setAsk(next)
            openAt(settingPlace(next.setting).tab ?? "settings")
          }}
        />
      }
      onPageChange={setPage}
      addLabel="New"
      add={
        <NewOnProjectsMenu
          onPick={(list) => {
            startNew(list)
            if (!onPickSection || nowhere || section !== list) void navigate({ to: "/admin/projects", search: sectionSearch(list) })
          }}
        />
      }
      tabs={[
        { value: "editors", label: "Editors", content: <EditorsSettings ask={ask} onAsked={onAsked} /> },
        {
          value: "widgets",
          label: "Widgets",
          content: (
            <WidgetSettings
              flat
              offer={PROJECTS_WIDGET_OFFER}
              layout={widgets.layout}
              error={widgets.error}
              onRetry={widgets.retry}
              onChange={widgets.change}
            />
          ),
        },
      ]}
    />
  )

  return {
    left,
    /** The left page's cover, which the right panel carries on behind its record. */
    coverUrl: page?.coverUrl ?? null,
    /** Overview's one layout, which the ⋮'s Widgets tab sets. */
    widgets,
    /** Opens the ⋮ at Widgets, for a widget's own Manage widgets. */
    manageWidgets,
  }
}
