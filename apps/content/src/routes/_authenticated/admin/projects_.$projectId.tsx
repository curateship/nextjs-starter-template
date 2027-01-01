import { createFileRoute, redirect } from "@tanstack/react-router"
import { leaveIfReturnFailed } from "@/components/content-app/coming-back"

import { ProjectsWorkspace } from "@/components/social/projects/workspace"
import { routeErrorComponent } from "@/components/shell/route-error"
import { getProjectErrorMessage, loadProject } from "@/lib/api/social/projects"
import { commentingBlockSearch, readProjectSearch, type ProjectRouteSearch } from "@/lib/social/project-address"

/**
 * One project's dashboard: its description and its networks, each a card
 * with two rows, Posts and Commenting, and the picked row's panels beside
 * them (`workspace/tasks/Projects/commenting-dashboard.md`).
 *
 * The loader reads what the dashboard cannot draw without: the project with
 * its accounts and the queue, and its Reddit keywords. The posts are fetched
 * by the middle column, because a search takes tens of seconds and a loader
 * that waited for one would leave the page blank.
 *
 * The address is read by `readProjectSearch`. One that opens a network's
 * Commenting (`?side=commenting`, Reddit's `?post=` and `?retry=` and the
 * rest) goes to that network's lists from the Commenting block on the Projects dashboard before the
 * page loads (`commentingBlockSearch`). `?newPost=<job id>` opens New post
 * with a failed post's words. Nothing is sent until Post is pressed.
 */
export const Route = createFileRoute("/_authenticated/admin/projects_/$projectId")({
  validateSearch: (search: Record<string, unknown>): ProjectRouteSearch => readProjectSearch(search),
  // A network's Commenting is its block's list on the Projects dashboard now, with this project in Filter
  // (`workspace/docs/commenting.md`), so every old link and notice lands there.
  beforeLoad: ({ params, search }) => {
    const moved = commentingBlockSearch(params.projectId, search)
    if (moved) throw redirect({ to: "/admin/projects", search: moved, replace: true })
  },
  // Gone since Projects in the left menu came back to it: the dashboard opens instead (coming-back.md).
  loader: async ({ params, location }) => ({
    view: await loadProject(params.projectId).catch((error: unknown) => leaveIfReturnFailed(error, location.href)),
  }),
  // The browser tab names what is open (Polish/22 Part 61).
  head: ({ loaderData }) => ({ meta: [{ title: loaderData?.view.project.name ?? "Project" }] }),
  errorComponent: routeErrorComponent(getProjectErrorMessage),
  component: ProjectRoute,
})

function ProjectRoute() {
  const { view } = Route.useLoaderData()
  const { newPost, ...address } = Route.useSearch()
  // A project's own id is never one of its records: an address that says `?open=<this project>`
  // (left by the Projects list before 1 Dec 2026) opens the project's first record instead.
  const search = address.open === view.project.id ? { ...address, open: undefined } : address
  // Keyed by the project, so moving to another one starts every column
  // afresh rather than showing the last project's posts and picked account.
  // Try again on a failed post lands with words to put back, so it is keyed by that too.
  return <ProjectsWorkspace key={`${view.project.id}:${newPost ?? ""}`} initialView={view} search={search} newPostRetryId={newPost ?? null} />
}
