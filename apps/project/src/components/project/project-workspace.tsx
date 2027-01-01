import * as React from "react"
import { createPortal } from "react-dom"
import { useNavigate, useRouter } from "@tanstack/react-router"

import { ProjectDetailsPanel } from "@/components/project/project-details-panel"
import { PersonPages } from "@/components/project/person-pages"
import { ProjectMilestonesSection } from "@/components/project/project-milestones"
import { ProjectNotesSection } from "@/components/project/project-notes-panel"
import { ProjectTasksPanel } from "@/components/project/project-tasks-panel"
import { TaskSidePanel } from "@/components/project/task-side-panel"
import { ThreePanels } from "@/components/project/three-panels"
import type { ProjectPage } from "@/lib/api/project/projects"
import { useTaskAddress } from "@/lib/hooks/use-task-address"
import { projectOpenTaskKey, taskFiltersKey } from "@/lib/project/panel-keys"
import { LIST_KEYS, projectSectionKey, type ProjectSection, type SectionFrame, type SectionSearch } from "@/lib/project/project-sections"
import { useKeptFilters } from "@/lib/project/use-kept-filters"
import { useProjectNotes } from "@/lib/project/use-project-notes"
import type { TaskFilters } from "@/lib/project/task-filters"
import { useProjectLive } from "@/lib/project/use-project-live"
import { useRememberedTask } from "@/lib/project/use-remembered-task"
import { RightCoverProvider } from "@/components/shared/notes/page-cover"

const PROJECT_ROUTE_ID = "/_authenticated/projects/$projectId"

/** The middle and right panels' names on a narrow screen's tabs, per dashboard. */
const SECTION_LIST: Record<ProjectSection, string> = { tasks: "Tasks", notes: "Notes", milestones: "Milestones" }
const SECTION_ROW: Record<ProjectSection, string> = { tasks: "Task", notes: "Note", milestones: "Milestone" }

/**
 * The project page: details on the left, tasks in the middle,
 * the open task on the right. Tyler asked for the four-panel dashboard
 * without its bottom panel; the layout is the CRM screen's
 * (`crm-workspace.tsx`), which already has three resizable panels and
 * nothing along the bottom. The task moved from the middle panel to the
 * right on 13 Oct 2026, from Tyler's drawing, so the Board stays in view
 * beside it.
 *
 * The open task lives in the address (`?task=<id>`), so a bell notice or a
 * pasted link opens it. So do the search and filters, including whose tasks
 * show, picked in the tasks panel's header.
 *
 * The page is a dashboard of sections (Tyler, 16 Nov 2026: "remove the notes
 * and milestone block and instead create a dashboards for it"): the fixed
 * Dashboards block on the left page picks Tasks, Notes or Milestones, and the
 * middle and right panels change while the left page stays as it is. The
 * address says which (`readSectionSearch`), and this browser remembers the last
 * one per project, with the row each had open. A "Just me" list has no page, so it is always on Tasks.
 */
export function ProjectWorkspace({
  page,
  openTaskId,
  filters,
  openChat = false,
  search = {},
}: {
  page: ProjectPage
  openTaskId: string | undefined
  filters: TaskFilters
  /** A chat notice's link: open the Chat tab. */
  openChat?: boolean
  /** Which dashboard, and on Notes or Milestones its open row, search and filters. */
  search?: SectionSearch
}) {
  const taskAddress = useTaskAddress()
  const navigate = useNavigate()
  const router = useRouter()
  // The right panel always holds a task: the one last open on this project in
  // this browser, or the list's first row on a first visit or once that task is
  // gone (Tyler, 6 Nov 2026: "it should always land on the first task on the
  // list"), the same rule as My dashboard.
  const [rows, setRows] = React.useState<string[] | null>(null)
  const shared = !page.project.personal
  // A "Just me" list has no page and no Dashboards block, so it stays on Tasks; only a
  // # link to one of its notes opens its Notes.
  const section: ProjectSection = (shared || search.section === "notes" ? search.section : undefined) ?? "tasks"
  // Only on Tasks: Notes and Milestones keep the open task in the address untouched, so
  // going back to Tasks shows it again.
  const quietTask = useRememberedTask({
    storageKey: projectOpenTaskKey(page.project.id),
    taskId: openTaskId,
    ids: section === "tasks" ? rows : null,
  })

  // A task changed by someone else moves on the Board and List as it happens.
  // Only this page's own data reloads.
  const reloadBoard = React.useCallback(
    () => void router.invalidate({ filter: (match) => match.routeId === PROJECT_ROUTE_ID }),
    [router]
  )
  useProjectLive(page.project.id, (change) => change !== "chat", reloadBoard)

  // Opening a task reads its chat, so its card's "3 new" goes once it has loaded.
  const tasksRef = React.useRef(page.tasks)
  React.useEffect(() => {
    tasksRef.current = page.tasks
  }, [page.tasks])
  const taskLoaded = React.useCallback(
    (taskId: string) => {
      if (tasksRef.current.some((task) => task.id === taskId && task.unread > 0)) reloadBoard()
    },
    [reloadBoard]
  )

  const chatOpened = React.useCallback(
    () =>
      void navigate({
        to: ".",
        replace: true,
        search: (previous: Record<string, unknown>) => ({ ...previous, chat: undefined }),
      }),
    [navigate]
  )
  const setFilters = useKeptFilters({
    storageKey: taskFiltersKey(page.project.id),
    filters,
    onFilters: (patch) =>
      void navigate({
        to: ".",
        replace: true,
        search: (previous: Record<string, unknown>) => {
          const next: Record<string, unknown> = { ...previous, ...patch }
          for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key]
          return next
        },
      }),
  })

  const notes = useProjectNotes(page.project.id, shared || section === "notes")

  // The dashboard comes back when the project is opened again from a bare address.
  React.useEffect(() => {
    if (!shared) return
    try {
      window.localStorage.setItem(projectSectionKey(page.project.id), section)
    } catch {
      // A browser that keeps nothing opens on Tasks.
    }
  }, [shared, page.project.id, section])

  /** Moves to another dashboard. Each list's own search, filters and open row stay with it. */
  const go = React.useCallback(
    (next: ProjectSection) =>
      void navigate({
        to: ".",
        replace: true,
        search: (previous: Record<string, unknown>) => {
          // The open task stays, for the way back to Tasks; Notes and Milestones ignore it.
          const { chat: _chat, section: _section, ...rest } = previous
          for (const key of LIST_KEYS) delete rest[key]
          return { ...rest, ...(next === "tasks" ? {} : { section: next }) }
        },
      }),
    [navigate]
  )
  /** Opens a row on its own dashboard, from wherever on the page it was made or named. */
  const openOn = (next: ProjectSection, id: string) => {
    if (next === section && next === "tasks") return taskAddress.open(id)
    void navigate({
      to: ".",
      search: (previous: Record<string, unknown>) => {
        const { chat: _chat, section: _section, ...rest } = previous
        for (const key of LIST_KEYS) delete rest[key]
        return { ...rest, ...(next === "tasks" ? { task: id } : { section: next, open: id }) }
      },
    })
  }
  const blocks = React.useMemo(
    () => ({
      section,
      onPick: go,
      counts: {
        tasks: page.tasks.length,
        notes: notes.loaded.state === "ready" ? notes.loaded.list.notes.length : undefined,
        milestones: page.milestones.length,
      },
    }),
    [section, go, page.tasks.length, notes.loaded, page.milestones.length]
  )

  // The frame and the left page stay put while the dashboard changes. Notes and Milestones are
  // drawn in the middle, and put their open row in the right panel's spot from there.
  const [rightSpot, setRightSpot] = React.useState<HTMLDivElement | null>(null)
  const [rowClicked, setRowClicked] = React.useState<string>()
  const cover = page.project.personal ? null : page.project.bannerUrl
  const frame: SectionFrame = ({ middle, right, showRightFor }) => (
    <>
      {middle}
      {/* The project's cover carried on behind the right panel's header. */}
      {rightSpot ? createPortal(<RightCoverProvider value={cover}>{right}</RightCoverProvider>, rightSpot) : null}
      <RowClicked id={showRightFor} tell={setRowClicked} />
    </>
  )

  return (
    <PersonPages>
      <ThreePanels
        reopenInHeader
        // A list picked in the left panel shows at once on a narrow screen.
        showMiddleFor={section}
        // A task opened on arrival leaves a narrow screen on the list.
        showRightFor={section !== "tasks" ? rowClicked : openTaskId === quietTask ? undefined : openTaskId}
        keptRight={openTaskId}
        left={{
          label: "Details",
          showLabel: "Show the project details",
          content: <ProjectDetailsPanel page={page} blocks={blocks} notes={notes} onOpen={openOn} />,
        }}
        middle={{
          label: SECTION_LIST[section],
          content:
            section === "notes" ? (
              <ProjectNotesSection projectId={page.project.id} state={notes} search={search} frame={frame} />
            ) : section === "milestones" ? (
              <ProjectMilestonesSection
                projectId={page.project.id}
                milestones={page.milestones}
                tasks={page.tasks}
                readOnly={page.project.archived}
                // As New task does: me when I'm on the project, or the site admin viewing it.
                newTaskAssignee={page.members.some((member) => member.userId === page.myUserId) || page.siteAdminMe ? page.myUserId : null}
                search={search}
                frame={frame}
              />
            ) : (
              <ProjectTasksPanel
                page={page}
                filters={filters}
                onFilters={setFilters}
                onOpenTask={taskAddress.open}
                openTaskId={openTaskId}
                openChat={openChat}
                onChatOpened={chatOpened}
                onRows={setRows}
              />
            ),
        }}
        right={{
          label: SECTION_ROW[section],
          showLabel: `Show the ${SECTION_ROW[section].toLowerCase()}`,
          content:
            section === "tasks" ? (
              <RightCoverProvider value={cover}>
                <TaskSidePanel taskId={openTaskId} onLoaded={taskLoaded} />
              </RightCoverProvider>
            ) : (
              <div ref={setRightSpot} className="flex min-h-0 flex-1 flex-col" />
            ),
        }}
      />
    </PersonPages>
  )
}

/** Tells the frame which row of a dashboard was clicked, for as long as that dashboard shows. */
function RowClicked({ id, tell }: { id: string | undefined; tell: (id: string | undefined) => void }) {
  React.useEffect(() => {
    tell(id)
    return () => tell(undefined)
  }, [id, tell])
  return null
}
