import { createFileRoute, redirect } from "@tanstack/react-router"

/**
 * The Exports page is gone: Content has no page of its own for exports, and
 * each video's exports are on its Exports panel in the editor, with Clear out
 * old in that panel's header (polish batch 14). A finished export also goes
 * into its project's Content by itself. An old link lands on the Projects
 * dashboard, as the Carousel exports page's does.
 */
export const Route = createFileRoute("/_authenticated/admin/video-exports")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/projects", replace: true })
  },
})
