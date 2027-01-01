import type { AppBlock } from "@/components/shared/notes/note-block-nodes"
import { dashboardsBlock } from "@/components/shared/three-panel/dashboards-block"
import { PROGRAMS_SECTIONS_NODE } from "@/lib/fitness/program-pages"

/**
 * The blocks the Programs dashboard's left page knows: Dashboards alone, fixed
 * and never in the "/" list. Its name is in `PROGRAMS_PAGE_BLOCK_TYPES`, which
 * the server cleans a saved page with.
 */
export const PROGRAMS_BLOCKS: readonly AppBlock[] = [
  dashboardsBlock({ key: "programsSections", node: PROGRAMS_SECTIONS_NODE, kind: "programs-sections" }),
]
