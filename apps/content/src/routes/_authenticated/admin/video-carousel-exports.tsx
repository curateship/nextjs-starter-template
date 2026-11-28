import { createFileRoute, redirect } from "@tanstack/react-router"

/**
 * The Carousel exports page is gone: a carousel's finished export goes into
 * its project's Content by itself (Tyler, 27 Nov 2026: "Merge Carousels into
 * projects", then "Carousel exports in project"). An old link to it lands on
 * the Projects dashboard.
 */
export const Route = createFileRoute("/_authenticated/admin/video-carousel-exports")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/projects", replace: true })
  },
})
