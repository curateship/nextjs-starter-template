/**
 * Where the Projects dashboard remembers things in this browser. Kept here
 * rather than in the shell's `panelLayoutKey` list, because that list is a
 * shell file and an app never edits one. The number on a layout key is
 * bumped whenever the default widths move.
 */

/** The widths the dashboard had of its own, before every dashboard shared one pair (`carry-panel-widths.ts`). */
export const PROJECTS_DASHBOARD_LAYOUT_KEY = "promo-projects-dashboard-horizontal-1"

/** The same for Overview's two panels. */
export const PROJECTS_OVERVIEW_LAYOUT_KEY = "promo-projects-overview-horizontal-1"

/** Where the dashboard was: its section, project, filters and open row. */
export const PROJECTS_PLACE_KEY = "promo-projects-place"

/** The project last picked on the Projects table, or last opened, per person: `last-picked-project.ts`. */
export const PROJECTS_LAST_PICKED_KEY = "content-projects-last-picked"
