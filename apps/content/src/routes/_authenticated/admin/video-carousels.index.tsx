import { createFileRoute, redirect } from "@tanstack/react-router"

/**
 * The Carousels list is gone: a project's carousels are in its Content
 * (Tyler, 27 Nov 2026: "Merge Carousels into projects"). An old link to it
 * lands on the Projects dashboard.
 */
export const Route = createFileRoute("/_authenticated/admin/video-carousels/")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/projects", replace: true })
  },
})
