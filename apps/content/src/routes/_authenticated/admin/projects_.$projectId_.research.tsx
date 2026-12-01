import { createFileRoute, redirect } from "@tanstack/react-router"

import { findFiledResearch } from "@/lib/api/content-app/ig-research"

/**
 * A project's Research, before it moved to IG Research in the Tools block on
 * 30 Nov 2026 (`workspace/docs/ig-research.md`; Tyler: "I want to take out
 * the research feature from project into a tool"). An old link opens IG
 * Research on the research project filed under that project, or on the list
 * when there is none.
 */
export const Route = createFileRoute("/_authenticated/admin/projects_/$projectId_/research")({
  beforeLoad: async ({ params }) => {
    const research = await findFiledResearch(params.projectId).catch(() => null)
    throw redirect({ to: "/admin/projects", search: research ? { tool: "ig-research", research } : { tool: "ig-research" } })
  },
})
