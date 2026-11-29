import { createFileRoute, redirect } from "@tanstack/react-router"

/**
 * Video's old list of projects. A video's projects are Content's projects,
 * and their videos are each project's Content drafts, so the old address lands
 * on the Projects dashboard (polish batch 4, 28 Nov 2026: it still opened
 * Video's own table, with its own pin, cog and bin). A project's editor,
 * `/admin/video-editor/<id>`, is a route of its own and stays.
 */
export const Route = createFileRoute("/_authenticated/admin/video-editor/")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/projects", replace: true })
  },
})
