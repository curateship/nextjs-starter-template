import { createFileRoute, redirect } from "@tanstack/react-router"

import { readFlowSearch } from "@/lib/video/flow/flow-search"

/**
 * The Flow dashboard's old address. Flow is the Flow row of the Projects
 * dashboard now, with Flows and Runs as its tabs, and a tab of every project
 * (`workspace/docs/flow.md`; Tyler, 28 Nov 2026: "I want to merge flow to
 * projects"), so a bookmark lands there on the same flow, run and step.
 */
export const Route = createFileRoute("/_authenticated/admin/video-flow")({
  validateSearch: readFlowSearch,
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/admin/projects", search: { section: "flow", ...search }, replace: true })
  },
})
