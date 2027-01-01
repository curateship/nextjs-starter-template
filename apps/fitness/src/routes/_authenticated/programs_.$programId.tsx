import { createFileRoute } from "@tanstack/react-router"

import { ProgramDashboard } from "@/components/fitness/dashboard/program-dashboard"
import { ProgramRouteError } from "@/components/fitness/dashboard/program-route-error"
import { pageTitleHead } from "@/lib/fitness/page-title"
import { loadProgramPage } from "@/lib/fitness/program-page"
import { PROGRAM_VIEW_LABELS, programView, readProgramSearch } from "@/lib/fitness/program-search"

/**
 * One program's three-panel dashboard. Picking a weekday or an item doesn't
 * reload the page under it; another view or a workout being opened does.
 */
export const Route = createFileRoute("/_authenticated/programs_/$programId")({
  validateSearch: readProgramSearch,
  loaderDeps: ({ search }) => ({ view: programView(search), workout: search.workout }),
  loader: ({ params, deps }) => loadProgramPage({ programId: params.programId, ...deps }),
  // "Photos · Summer strength", so two browser tabs on one program read apart.
  head: ({ loaderData, matches }) =>
    pageTitleHead(
      loaderData
        ? `${loaderData.workout ? loaderData.workout.workout.name : PROGRAM_VIEW_LABELS[loaderData.viewData.view]} · ${loaderData.program.name}`
        : "Program",
      matches
    ),
  component: ProgramRoute,
  errorComponent: ProgramRouteError,
})

function ProgramRoute() {
  return <ProgramDashboard page={Route.useLoaderData()} search={Route.useSearch()} />
}
