import { EDITOR_LABELS } from "@/lib/content-app/editors"
import { TOOL_LABELS } from "@/lib/content-app/channel-tracker/tools-search"
import { NETWORK_NAMES } from "@/lib/social/networks"
import { PROJECTS_SECTION_LABELS, type ProjectsSearch } from "@/lib/social/projects-dashboard-search"
import { FLOW_TAB_LABELS, flowTabOf } from "@/lib/video/flow/flow-search"

/** The name of the list open on the Projects dashboard, for the browser tab (Polish/22 Part 61). `research` is the open IG research project's name. */
export function projectsTabTitle(search: ProjectsSearch, research?: string): string {
  if (search.tool) return (search.tool === "ig-research" && search.research && research) || TOOL_LABELS[search.tool]
  if (search.editor) return EDITOR_LABELS[search.editor]
  if (search.commenting) return `${NETWORK_NAMES[search.commenting]} commenting`
  const section = search.section ?? "projects"
  return section === "flow" ? FLOW_TAB_LABELS[flowTabOf(search)] : PROJECTS_SECTION_LABELS[section]
}
