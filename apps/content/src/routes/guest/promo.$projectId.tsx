import { createFileRoute } from "@tanstack/react-router"

import { ProjectsWorkspace } from "@/components/social/projects/workspace"
import { GuestFrame, GuestProjectError } from "@/components/social/guest/guest-frame"
import { loadGuestSession } from "@/lib/api/social/project-guests"
import { loadProject } from "@/lib/api/social/projects"
import { readProjectSearch, type ProjectRouteSearch } from "@/lib/social/project-address"

/**
 * One Promo project's dashboard for a guest sent from Project
 * (`workspace/docs/project-guests.md`). It is the admin page's dashboard,
 * `/admin/projects/<id>`, in a frame of its own: no left menu and no way to
 * any other project, with every control a guest may not use hidden through
 * `GuestContext`. The server refuses those calls anyway.
 *
 * The address keeps the same keys as the admin page. A guest has no
 * commenting (Tyler, 27 Nov 2026: "No commenting"): commenting is the
 * owner's, in the commenting blocks on the Projects dashboard, so each
 * network shows its Posts.
 */
export const Route = createFileRoute("/guest/promo/$projectId")({
  validateSearch: (search: Record<string, unknown>): ProjectRouteSearch => ({ ...readProjectSearch(search), window: undefined }),
  loader: async ({ params }) => {
    const [guest, view] = await Promise.all([loadGuestSession(params.projectId), loadProject(params.projectId)])
    return { guest, view }
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `${loaderData.view.project.name} · Content` : "Content" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: GuestProjectRoute,
  errorComponent: GuestProjectError,
})

function GuestProjectRoute() {
  const { guest, view } = Route.useLoaderData()
  const { newPost, ...search } = Route.useSearch()
  return (
    <GuestFrame projectId={view.project.id} projectName={view.project.name} guestName={guest.name ?? ""}>
      <ProjectsWorkspace key={`${view.project.id}:${newPost ?? ""}`} initialView={view} search={search} newPostRetryId={newPost ?? null} />
    </GuestFrame>
  )
}
