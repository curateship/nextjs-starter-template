import { createFileRoute, redirect } from "@tanstack/react-router"

import { ArrangedProject } from "@/components/project/arranged-project"
import { TeamStart } from "@/components/project/team-start"
import { TeamsDashboard } from "@/components/project/teams-dashboard"
import { routeErrorComponent } from "@/components/shell/route-error"
import { loadTeamDashboardPage, loadTeams } from "@/lib/api/project/teams"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { pageTitleHead } from "@/lib/project/page-title"
import { readId } from "@/lib/project/read-id"
import { readTeamsList, type TeamsList } from "@/lib/project/teams-list"

type TeamsSearch = TeamsList & { settings?: string }

/**
 * The site admin's Teams dashboard. `?settings=<id>` has that team's settings
 * open, loaded here so a change made in it reloads what it shows. An
 * employee has one team, so they go to it.
 */
export const Route = createFileRoute("/_authenticated/teams/")({
  validateSearch: (search: Record<string, unknown>): TeamsSearch => {
    const read = { ...readTeamsList(search), settings: readId(search.settings) }
    return Object.fromEntries(Object.entries(read).filter(([, value]) => value !== undefined))
  },
  loaderDeps: ({ search }) => ({ settings: readId(search.settings) }),
  loader: async ({ deps, parentMatchPromise }) => {
    const { user } = (await parentMatchPromise).loaderData ?? {}
    if (user?.role !== "admin") throw redirect({ to: "/team", replace: true })
    const [teams, settings] = await Promise.all([
      loadTeams(),
      deps.settings ? loadTeamDashboardPage(deps.settings) : null,
    ])
    return { teams, settings }
  },
  head: ({ matches }) => pageTitleHead("Teams", matches),
  component: TeamsRoute,
  errorComponent: routeErrorComponent(getProjectErrorMessage),
})

function TeamsRoute() {
  const { teams, settings } = Route.useLoaderData()
  const search = Route.useSearch()
  if (!teams.length) return <TeamStart />
  return (
    <ArrangedProject>
      <TeamsDashboard teams={teams} settings={settings} list={readTeamsList(search)} />
    </ArrangedProject>
  )
}
