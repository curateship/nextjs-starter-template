import { createFileRoute } from "@tanstack/react-router"

import { ArrangedProject } from "@/components/project/arranged-project"
import { ProjectsDashboard } from "@/components/project/projects-dashboard"
import { routeErrorComponent } from "@/components/shell/route-error"
import { ssrUnlessBare } from "@/lib/layout/dashboard-place"
import { loadProject, loadProjectsDashboard } from "@/lib/api/project/projects"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { pageTitleHead } from "@/lib/project/page-title"
import { readProjectsFilter, readProjectsList, restoreProjectsFilter, type ProjectsFilter, type ProjectsList } from "@/lib/project/projects-filter"
import { readId } from "@/lib/project/read-id"

type ProjectsSearch = ProjectsFilter & ProjectsList & {
  /** The project whose settings are open, from its row. */
  settings?: string
}

function readSearch(search: Record<string, unknown>): ProjectsSearch {
  const settings = readId(search.settings)
  const read = { ...readProjectsFilter(search), ...readProjectsList(search), settings }
  return Object.fromEntries(Object.entries(read).filter(([, value]) => value !== undefined))
}

/** The Projects dashboard: the projects I can see. */
export const Route = createFileRoute("/_authenticated/projects/")({
  validateSearch: readSearch,
  // A bare address is drawn in the browser, which knows the remembered filter.
  ssr: ssrUnlessBare,
  beforeLoad: ({ search, location, matches, cause }): void =>
    restoreProjectsFilter({ search, location, matches, cause }),
  // Only the team is filtered on the server; client, category and group sort
  // the rows already loaded, so changing them never reloads the page.
  loaderDeps: ({ search }) => ({ team: search.team, settings: search.settings }),
  loader: async ({ deps }) => {
    const [page, settings] = await Promise.all([
      loadProjectsDashboard(deps.team),
      deps.settings ? loadProject(deps.settings) : null,
    ])
    return { page, settings }
  },
  head: ({ matches }) => pageTitleHead("Projects", matches),
  component: ProjectsRoute,
  errorComponent: routeErrorComponent(getProjectErrorMessage),
})

function ProjectsRoute() {
  const navigate = Route.useNavigate()
  const { page, settings } = Route.useLoaderData()
  const search = Route.useSearch()
  return (
    <ArrangedProject>
      <ProjectsDashboard
        page={page}
        settings={settings}
        filter={readProjectsFilter(search)}
        list={readProjectsList(search)}
        onFilter={(patch) =>
          void navigate({ search: (previous) => readSearch({ ...previous, ...patch, page: undefined }), replace: true })
        }
        onSettings={(projectId) =>
          navigate({ search: (previous) => ({ ...previous, settings: projectId ?? undefined }), replace: true })
        }
      />
    </ArrangedProject>
  )
}
