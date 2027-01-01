import { createFileRoute } from "@tanstack/react-router"

import { ProgramsDashboard } from "@/components/fitness/programs/programs-dashboard"
import { routeErrorComponent } from "@/components/shell/route-error"
import { loadClientName } from "@/lib/api/fitness/coaching"
import { loadExercises } from "@/lib/api/fitness/exercises"
import { loadProgramsPage } from "@/lib/api/fitness/programs"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { pageTitleHead } from "@/lib/fitness/page-title"
import { programsSectionOf, readProgramsSearch } from "@/lib/fitness/programs-search"

/**
 * The Programs dashboard: Overview, Programs, Exercises and, for a coach,
 * Clients. Opening a program goes to its own dashboard at `/programs/<id>`.
 */
export const Route = createFileRoute("/_authenticated/programs")({
  validateSearch: readProgramsSearch,
  loaderDeps: ({ search }) => ({ person: search.person, section: programsSectionOf(search) }),
  loader: async ({ deps: { person, section } }) => {
    const [page, clientName, exercises] = await Promise.all([
      loadProgramsPage(person),
      person ? loadClientName(person) : null,
      section === "exercises" ? loadExercises() : null,
    ])
    return { page, clientName, exercises, section }
  },
  head: ({ matches }) => pageTitleHead("Programs", matches),
  component: ProgramsRoute,
  errorComponent: routeErrorComponent(getFitnessErrorMessage),
})

function ProgramsRoute() {
  const data = Route.useLoaderData()
  return <ProgramsDashboard {...data} search={Route.useSearch()} />
}
