

/**
 * The Viral dashboard's left page, one per person, and its Overview widgets
 * (task features/03), the same shape as Directory's Events dashboard
 * (`events-dashboard-page.ts`). The page's own "/" blocks keep no values:
 * each draws what the dashboard already knows. The editor and the server
 * both clean a page with this list, so a block missing here is dropped.
 */

export const VIRAL_PAGE_ERRORS = {
  tooLong: "The page is too long to save. Take some of it out and try again.",
  locked: "The page is locked. Unlock the notes in its ⋮ first.",
} as const
