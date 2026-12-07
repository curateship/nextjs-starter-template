import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"

import { KeptScroll } from "@/components/content-app/kept-scroll"
import { projectIdOfPage, projectPageOf, useKeepRowPlace, useRowPlace } from "@/components/content-app/row-places"
import type { ViralLoaded } from "@/components/viral/dashboard/load-section"
import { FormatsSection } from "@/components/viral/dashboard/sections/formats-section"
import { HooksSection } from "@/components/viral/dashboard/sections/hooks-section"
import { VaultSection } from "@/components/viral/dashboard/sections/vault-section"
import { researchSearchOf, withOpen } from "@/lib/content-app/research-search"
import { useCrmFrame } from "@/components/crm/crm-frame"
import { RightCoverProvider } from "@/components/shared/notes/page-cover"
import { middleGutterClassName, ThreePanels } from "@/components/shared/three-panels"
import { ManageWidgetsProvider } from "@/components/shared/widgets/widget-menus"
import { SectionTabs } from "@/components/content-app/project-tabs"
import { CommentingPage } from "@/components/content-app/commenting-page"
import { ToolsPage } from "@/components/content-app/channel-tracker/tools-page"
import { EditorsPage } from "@/components/content-app/editors-page"
import type { IgResearchLoaded } from "@/components/content-app/ig-research/load-research"
import { ResearchScreen } from "@/components/content-app/ig-research/research-screen"
import { commentingShowing } from "@/lib/content-app/commenting-search"
import { useProjectsLeft } from "@/components/content-app/projects-left"
import { AccountsSection } from "@/components/social/projects-dashboard/accounts-section"
import { MessagesSection } from "@/components/social/projects-dashboard/messages-section"
import { ProjectsOverview } from "@/components/social/projects-dashboard/projects-overview"
import { ProjectsSectionList } from "@/components/social/projects-dashboard/projects-section"
import { AssetsSection } from "@/components/video-assets/assets-section"
import { FlowSection } from "@/components/video-flow/flow-section"
import { ErrorRow } from "@/components/ui/error-row"
import type { ArchiveProjectRow } from "@/lib/api/archive/items"
import type { InboxRow } from "@/lib/api/social/phone-apps"
import type { ProjectRow } from "@/lib/api/social/projects"
import type { RedditAccountsPage } from "@/lib/api/social/reddit-accounts"
import {
  PROJECTS_SECTION_LABELS,
  RESEARCH_SECTIONS,
  sectionOf,
  isResearchSection,
  sectionSearch,
  type ProjectsSearch,
  type ProjectsSection,
} from "@/lib/social/projects-dashboard-search"
import {
  PROJECTS_DASHBOARD_LAYOUT_KEY,
  PROJECTS_OVERVIEW_LAYOUT_KEY,
  PROJECTS_PLACE_KEY,
} from "@/lib/social/panel-keys"
import { cn } from "@/lib/utils"
import { ASSET_KINDS, assetKindLabel, type AssetKind } from "@/lib/video/assets"
import { FLOW_TAB_LABELS, FLOW_TABS, flowTabOf } from "@/lib/video/flow/flow-search"

/** What the route reads for every section at once, so each Dashboards row has its count from the start. */
export type ProjectsDashboardData = {
  projects: ProjectRow[]
  accounts: RedditAccountsPage
  messages: InboxRow[]
  archive: ArchiveProjectRow[]
  /** Research's Vault, Hooks or Formats, read when one of them shows; null otherwise (`content-app.md`). */
  research: ViralLoaded | null
  /** IG Research's open research project, read when one is open; null otherwise (`ig-research.md`). */
  igResearch: IgResearchLoaded | null
}

/**
 * The Projects dashboard (Tyler, 12 Nov 2026: "We need to consolidate
 * projects, voices, accounts, archive and messages into one cohesive 3 panel
 * design"). Laid out as the Admin dashboard, the CRM and Travel's Trips
 * dashboard are.
 *
 * - **Left:** the person's page of blocks (`useProjectsLeft`). Its fixed
 *   Dashboards block picks the section; its Viral row opens Vault, Hooks and
 *   Formats, tabs in the middle, and its Assets row the actors and their
 *   extras, five kinds as tabs, and its Flow row the flows and their runs,
 *   two tabs (`flow-section.tsx`). Its ⋮ holds General (cover,
 *   Lock blocks) and Widgets. A project's page draws the same left panel.
 * - **Middle:** Overview's widgets straight on the dashboard, taking the
 *   right panel's room too; or a section's list, each in one header and
 *   table shape.
 * - **Right:** the row picked (`?open=`). The first row opens on arrival,
 *   and the dashboard goes back to where it was.
 *
 * The frame stays while the section changes (`useCrmFrame`), so the left
 * page, its ⋮ and anything typed there carry on across a switch. A project
 * opens from its row on the Projects list at `/admin/projects/<id>`, which
 * keeps this left panel and fills the middle and right (Tyler, 27 Nov 2026:
 * "click project > middle and right panel change").
 */
export function ProjectsDashboard({ data, search }: { data: ProjectsDashboardData; search: ProjectsSearch }) {
  const navigate = useNavigate({ from: "/admin/projects" })
  const router = useRouter()
  const section = sectionOf(search)
  const overview = section === "overview"

  const { left, coverUrl, widgets, manageWidgets } = useProjectsLeft({
    section,
    counts: {
      projects: data.projects.length,
      accounts: data.accounts.accounts.filter((account) => !account.retiredAt).length,
      messages: data.messages.length,
    },
    // Each row reopens where it was left, its open row only while that row still exists (coming-back.md).
    onPickSection: (next: ProjectsSection) => {
      const place = rowPlace(sectionSearch(next), dropGoneOpen)
      const page = projectPageOf(place)
      // The Projects row reopens inside the project last shown, while it still exists.
      if (page && data.projects.some((each) => each.id === projectIdOfPage(page))) void navigate({ href: page })
      else void navigate({ search: (page ? sectionSearch(next) : place) as ProjectsSearch })
    },
    commenting: commentingShowing(search),
    tool: search.tool ?? null,
    editor: search.editor ?? null,
    // Inside a project only on the Commenting lists with it in Filter, where the Commenting block shows.
    project: search.commenting ? (data.projects.find((each) => each.id === search.project) ?? null) : null,
  })

  useKeepRowPlace(search)
  const rowPlace = useRowPlace()
  function dropGoneOpen(place: Record<string, unknown>) {
    const rows =
      place.section === "accounts"
        ? data.accounts.accounts.map((each) => each.id)
        : place.section === "messages"
          ? data.messages.map((each) => each.id)
          : place.section === undefined
            ? data.projects.map((each) => each.id)
            : null
    return rows && typeof place.open === "string" && !rows.includes(place.open) ? { ...place, open: undefined } : place
  }

  const { place, frame, setRightSpot } = useCrmFrame<ProjectsSection>(section)

  // One IG Research project, with its own header, tabs and right panel (`ig-research.md`).
  if (search.tool === "ig-research" && search.research) {
    const loaded = data.igResearch
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {loaded && "screen" in loaded ? (
          <ResearchScreen
            key={loaded.screen.project.id}
            screen={loaded.screen}
            views={loaded.views}
            reading={loaded.reading}
            search={search}
            projects={data.projects}
            left={left}
            rightCover={coverUrl}
          />
        ) : (
          <ToolsPage search={{ ...search, tool: "ig-research", research: undefined }} projects={data.projects} left={left} coverUrl={coverUrl} gone={loaded && "error" in loaded ? loaded.error : null} />
        )}
      </div>
    )
  }

  // A row of the Research block: the tool in the middle and right (`tools.md`).
  if (search.tool) {
    return <ToolsPage search={{ ...search, tool: search.tool }} projects={data.projects} left={left} coverUrl={coverUrl} />
  }

  // A row of the Editors block: that editor's Projects table, or one project's list (`editors-block.md`).
  if (search.editor) {
    return <EditorsPage search={{ ...search, editor: search.editor }} left={left} coverUrl={coverUrl} />
  }

  // A commenting block's row: its network's lists across every project (`commenting.md`).
  if (search.commenting) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <CommentingPage search={{ ...search, commenting: search.commenting }} projects={data.projects} left={left} coverUrl={coverUrl} />
      </div>
    )
  }

  let middle: React.ReactNode
  const research = researchSearchOf(search)
  if (research && isResearchSection(section)) {
    // Research's own section screens, as on its dashboard before Content (`content-app.md`).
    const loaded = data.research
    // Viral's three lists as tabs, first in each one's header (Tyler, 27 Nov 2026: "Clicking on that link will
    // show 3 middle tabs"). Content's own tab row, so the line slides on as the next list draws its header.
    const tabs = (
      <SectionTabs
        label="Which list"
        value={section}
        onValueChange={(next) => void navigate({ search: sectionSearch(next as ProjectsSection) })}
        choices={RESEARCH_SECTIONS.map((each) => ({ value: each, label: PROJECTS_SECTION_LABELS[each] }))}
      />
    )
    const props = { search: withOpen(research, search), frame, onChanged: () => router.invalidate(), tabs }
    middle =
      !loaded || loaded.section !== section ? null : loaded.section === "vault" ? (
        <VaultSection key="vault" {...props} data={loaded} />
      ) : loaded.section === "hooks" ? (
        <HooksSection key="hooks" {...props} data={loaded} />
      ) : loaded.section === "formats" ? (
        <FormatsSection key="formats" {...props} data={loaded} />
      ) : null
  } else if (section === "projects") {
    middle = <ProjectsSectionList key="projects" projects={data.projects} search={search} projectId="" frame={frame} />
  } else if (section === "accounts") {
    middle = <AccountsSection key="accounts" initial={data.accounts} projects={data.projects} search={search} projectId="" frame={frame} />
  } else if (section === "messages") {
    middle = <MessagesSection key="messages" initial={data.messages} search={search} projectId="" frame={frame} />
  } else if (section === "assets") {
    // The actors and their extras, which were the Actors page in the left menu (Tyler, 28 Nov 2026:
    // "Merge actor to project. Change "Actor" to "Assets" and put that link in the project's dashboard").
    // The kinds are tabs first in the header, as Viral's lists are.
    const kind: AssetKind = search.asset ?? "actors"
    const tabs = (
      <SectionTabs
        label="Which assets"
        value={kind}
        onValueChange={(next) => void navigate({ search: { section: "assets", asset: next === "actors" ? undefined : (next as Exclude<AssetKind, "actors">) } })}
        choices={ASSET_KINDS.map((each) => ({ value: each, label: assetKindLabel(each) }))}
      />
    )
    middle = <AssetsSection key="assets" kind={kind} search={search} frame={frame} tabs={tabs} />
  } else if (section === "flow") {
    // The flows and their runs, which were Flow's own dashboard in the left menu (Tyler, 28 Nov 2026:
    // "I want to merge flow to projects", then "One Flow row, two tabs").
    const tabs = (
      <SectionTabs
        label="Flows or runs"
        value={flowTabOf(search)}
        onValueChange={(next) => void navigate({ search: next === "runs" ? { section: "flow", tab: "runs" } : { section: "flow" } })}
        choices={FLOW_TABS.map((each) => ({ value: each, label: FLOW_TAB_LABELS[each] }))}
      />
    )
    middle = <FlowSection key="flow" search={search} frame={frame} tabs={tabs} />
  } else {
    middle = widgets.layout ? (
      <ProjectsOverview data={data} layout={widgets.layout} onChange={widgets.change} />
    ) : widgets.error ? (
      <ErrorRow message={widgets.error} onRetry={widgets.retry} />
    ) : null
  }

  const recordLabel = place?.rightLabel ?? "Record"
  // A section's middle drawn straight on the page, such as Flow's builder with its nodes panel beside the canvas,
  // and a section with no right panel at the moment.
  const bareMiddle = overview || (place?.bare ?? false)
  const hasRight = !overview && (place?.hasRight ?? true)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* The left page's cover carries on behind the record on the right. */}
      <RightCoverProvider value={coverUrl}>
        <ManageWidgetsProvider value={manageWidgets}>
          <ThreePanels
            // Overview is two panels, with a layout of its own.
            layoutKey={hasRight ? PROJECTS_DASHBOARD_LAYOUT_KEY : PROJECTS_OVERVIEW_LAYOUT_KEY}
            place={{
              key: PROJECTS_PLACE_KEY,
              search,
              ids: place?.ids ?? [],
              // Until the section showing has said which rows it shows.
              ready: overview || place !== null,
              section,
            }}
            showMiddleFor={`${section}|${place?.showMiddleFor ?? ""}`}
            showRightFor={place?.showRightFor}
            reopenInHeader={!overview}
            // "Projects", as a project's own tabs call this panel on a phone (polish batch 6, 28 Nov 2026: it was
            // "Page" here and "Projects" one press away).
            left={{
              label: "Projects",
              showLabel: "Show the Projects page",
              content: left,
            }}
            middle={{
              // Flow's list is named for the tab showing, "Flows" or "Runs": as "Flow" it was the same word as
              // the record's tab beside it on a phone (polish batch 8, 30 Nov 2026).
              label: section === "flow" ? FLOW_TAB_LABELS[flowTabOf(search)] : PROJECTS_SECTION_LABELS[section],
              bare: bareMiddle,
              content: (
                // The container its tables measure, so their columns drop out as the middle narrows.
                // A list's empty line wraps, so a phone never scrolls sideways to read it.
                <div
                  className={cn(
                    "@container flex h-full min-h-0 flex-col overflow-hidden [&_td[colspan]]:whitespace-normal",
                    !bareMiddle && "bg-card",
                    !overview && middleGutterClassName
                  )}
                >
                  {/* Each list comes back scrolled where it was left (coming-back.md). */}
                  <KeptScroll>{middle}</KeptScroll>
                </div>
              ),
            }}
            right={
              !hasRight
                ? undefined
                : {
                    label: recordLabel,
                    showLabel: place?.rightShowLabel ?? `Show the ${recordLabel.toLowerCase()}`,
                    content: <div ref={setRightSpot} className="flex h-full min-h-0 flex-col" />,
                  }
            }
          />
        </ManageWidgetsProvider>
      </RightCoverProvider>
    </div>
  )
}
