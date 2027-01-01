import { createFileRoute, redirect } from "@tanstack/react-router"

import { ProjectRouteError } from "@/components/project/project-route-error"
import { ArrangedProject } from "@/components/project/arranged-project"
import { ProjectWorkspace } from "@/components/project/project-workspace"
import { loadProject } from "@/lib/api/project/projects"
import { readTaskFilters, type TaskFilters } from "@/lib/project/task-filters"
import { pageTitleHead } from "@/lib/project/page-title"
import { projectSectionKey, readProjectSection, readSectionSearch, type ProjectSection, type SectionSearch } from "@/lib/project/project-sections"
import { TeamScope } from "@/lib/project/team-scope"

type ProjectSearch = TaskFilters &
  SectionSearch & {
    /** The task open on Tasks, so a bell notice can open it. */
    task?: string
    /** Opens the Chat tab, for a project chat's bell notice. */
    chat?: 1
  }

function readProjectSearch(search: Record<string, unknown>): ProjectSearch {
  // Every task on a project has the project's one client, so the page has no Client filter.
  const { client: _client, project: _project, ...filters } = readTaskFilters(search)
  const result: ProjectSearch = { ...filters, ...readSectionSearch(search) }
  if (typeof search.task === "string" && search.task.length <= 36) result.task = search.task
  if (search.chat === 1 || search.chat === "1") result.chat = 1
  return result
}

/** One project: details, tasks and members, side by side. */
export const Route = createFileRoute("/_authenticated/projects/$projectId")({
  validateSearch: readProjectSearch,
  // A bare address, as from a project's name in a list, goes back to the dashboard this
  // browser had open on the project, Notes or Milestones, before anything loads. Only on
  // arrival: picking Tasks on the page leaves a bare address that must stay on Tasks.
  beforeLoad: ({ search, params, cause }) => {
    if (typeof window === "undefined" || cause !== "enter") return
    if (search.section || search.task || search.chat) return
    let saved: ProjectSection | undefined
    try {
      saved = readProjectSection(window.localStorage.getItem(projectSectionKey(params.projectId)))
    } catch {
      return
    }
    if (!saved || saved === "tasks") return
    throw redirect({ to: "/projects/$projectId", params, search: { ...search, section: saved }, replace: true })
  },
  // Opening a task must not reload the project under it; the window loads its own.
  loaderDeps: () => ({}),
  loader: ({ params }) => loadProject(params.projectId),
  head: ({ loaderData, matches }) => pageTitleHead(loaderData?.project.name ?? "Project", matches),
  component: ProjectRoute,
  errorComponent: ProjectRouteError,
})

function ProjectRoute() {
  const page = Route.useLoaderData()
  const search = Route.useSearch()
  // The site admin is on no team, so the page names the project's own.
  return (
    <TeamScope teamId={page.project.teamId}>
      <ArrangedProject>
        <ProjectWorkspace
          key={page.project.id}
          page={page}
          openTaskId={search.task}
          filters={readTaskFilters(search)}
          openChat={search.chat === 1}
          search={search}
        />
      </ArrangedProject>
    </TeamScope>
  )
}
