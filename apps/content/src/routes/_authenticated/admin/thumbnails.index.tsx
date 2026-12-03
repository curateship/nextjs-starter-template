import { createFileRoute, redirect } from "@tanstack/react-router"

/** The Thumbnail editor with no project named lands on its row of the Editors block (`editors-block.md`). */
export const Route = createFileRoute("/_authenticated/admin/thumbnails/")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/projects", search: { editor: "thumbnail" }, replace: true })
  },
})
