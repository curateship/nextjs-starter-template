import { loadIgReading } from "@/lib/api/content-app/ig-research"
import { loadSavedViews, type SavedView } from "@/lib/api/saved-views"
import type { IgReading } from "@/lib/content-app/ig-research"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { loadViralProject } from "@/lib/api/viral/viral-projects"
import { savedViewScreen } from "@/lib/saved-views"
import type { ViralProjectScreen } from "@/lib/viral/viral"
import { VIRAL_SAVED_VIEW_KIND } from "@/lib/viral/viral-saved-views"

/** One research project's screen and its saved views, or why it can't be read (a deleted one, say). */
export type IgResearchLoaded = { screen: ViralProjectScreen; views: SavedView[]; reading: IgReading } | { error: string }

/**
 * Read by the Projects dashboard's loader when IG Research has a research
 * project open (`workspace/docs/ig-research.md`), so the screen's refresh
 * reads it again. A project that is gone says so in place of the screen,
 * never failing the whole dashboard.
 */
export async function loadIgResearchProject(projectId: string): Promise<IgResearchLoaded> {
  try {
    const [screen, views, reading] = await Promise.all([
      loadViralProject(projectId),
      loadSavedViews(savedViewScreen(VIRAL_SAVED_VIEW_KIND, projectId)),
      loadIgReading(),
    ])
    return { screen, views, reading }
  } catch (error) {
    return { error: getViralErrorMessage(error) }
  }
}
