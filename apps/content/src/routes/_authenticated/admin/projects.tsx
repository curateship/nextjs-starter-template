import { createFileRoute } from "@tanstack/react-router"

import { ProjectsDashboard } from "@/components/social/projects-dashboard/projects-dashboard"
import { loadViralSection } from "@/components/viral/dashboard/load-section"
import { routeErrorComponent } from "@/components/shell/route-error"
import { loadArchiveProjects } from "@/lib/api/archive/items"
import { loadMessages } from "@/lib/api/social/phone-apps"
import { getProjectErrorMessage, loadProjectRows } from "@/lib/api/social/projects"
import { loadRedditAccounts } from "@/lib/api/social/reddit-accounts"
import { researchSearchOf } from "@/lib/content-app/research-search"
import { readProjectsSearch } from "@/lib/social/projects-dashboard-search"
import { restoreDashboardPlace, ssrUnlessBare } from "@/lib/layout/dashboard-place"
import { returnToLastProjectsPage } from "@/components/content-app/coming-back"
import { projectsTabTitle } from "@/lib/content-app/tab-title"
import { PROJECTS_PLACE_KEY } from "@/lib/social/panel-keys"
import { loadIgResearchProject } from "@/components/content-app/ig-research/load-research"

/**
 * The Projects dashboard (`workspace/docs/projects-dashboard.md`), where
 * Projects in the left menu leads: Overview, Projects, Accounts and Messages
 * as sections of one three-panel dashboard (Tyler, 12 Nov 2026), and in
 * Content Research's Vault, Hooks and Formats under the Viral row. The section, the project picked, the filters and the open
 * row live in the address (`readProjectsSearch`). A project's own page,
 * where its posting and commenting happen, is `/admin/projects/<id>`.
 *
 * Every section's rows are read here at once, so each row of the Dashboards
 * block has its count from the start and a switch draws at once.
 */
export const Route = createFileRoute("/_authenticated/admin/projects")({
  // A bare address arriving from outside Projects goes back to the page last
  // open in Projects, a project or an editor (`workspace/docs/coming-back.md`);
  // when that was the dashboard, to where the dashboard was
  // (`src/lib/layout/dashboard-place.ts`), as the CRM does. Both happen
  // before anything loads, so the left menu never draws one page and then
  // swaps to another.
  ssr: ssrUnlessBare,
  beforeLoad: async ({ search, location, matches, cause }): Promise<void> => {
    await returnToLastProjectsPage({ search, cause, matches })
    restoreDashboardPlace(PROJECTS_PLACE_KEY, { search, location, matches, cause })
  },
  validateSearch: (search: Record<string, unknown>) => readProjectsSearch(search),
  // Research's sections read their list again when its filters change (`content-app.md`).
  // One IG Research project is read here too, so its screen's refresh (`router.invalidate`) reads it again.
  loaderDeps: ({ search }) => ({
    research: researchSearchOf(search),
    igResearch: search.tool === "ig-research" ? search.research : undefined,
  }),
  loader: async ({ deps }) => {
    const [projects, accounts, messages, archive, research, igResearch] = await Promise.all([
      loadProjectRows(),
      loadRedditAccounts(false),
      loadMessages(),
      loadArchiveProjects(),
      deps.research ? loadViralSection(deps.research) : null,
      deps.igResearch ? loadIgResearchProject(deps.igResearch) : null,
    ])
    return { projects, accounts, messages, archive, research, igResearch }
  },
  // The browser tab names what is open (Polish/22 Part 61).
  head: ({ match, loaderData }) => {
    const research = loaderData?.igResearch
    return { meta: [{ title: projectsTabTitle(match.search, research && "screen" in research ? research.screen.project.name : undefined) }] }
  },
  errorComponent: routeErrorComponent(getProjectErrorMessage),
  component: ProjectsRoute,
})

function ProjectsRoute() {
  return <ProjectsDashboard data={Route.useLoaderData()} search={Route.useSearch()} />
}
