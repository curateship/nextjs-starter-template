import { isListViewName, keptListView, LIST_VIEW_KIND } from "@/lib/content-app/list-views"
import type { SavedViewScreen } from "@/server/app-options"

/**
 * Views on Profiles, Proxies, Emails and Accounts. Each is a list of its own
 * person's records, so there is no record to check: the screen names the list,
 * and a view is its owner's alone.
 */
export const listSavedViewScreens: Record<string, SavedViewScreen> = {
  [LIST_VIEW_KIND]: {
    authorize: async ({ recordId }) => {
      if (!isListViewName(recordId)) throw new Error("There is no such list.")
    },
    keep: ({ recordId, filters }) => (isListViewName(recordId) ? keptListView(recordId, filters) : {}),
  },
}
