/**
 * Where the Posts dashboard remembers things in this browser, the same way the
 * Events dashboard's keys do (`events-panel-keys.ts`). The number on a layout
 * key is bumped whenever the default widths move.
 */

export const POSTS_DASHBOARD_LAYOUT_KEY = "directory-posts-dashboard-horizontal-1"
export const POSTS_OVERVIEW_LAYOUT_KEY = "directory-posts-overview-horizontal-1"
/** Where the dashboard was: its row, filters and open record. */
export const POSTS_PLACE_KEY = "directory-posts-place"
/** The left page's read, kept between visits so coming back draws it at once. */
export const POSTS_PAGE_READ = "directory-posts-page"
