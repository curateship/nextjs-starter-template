import { readLeadView } from "@/lib/dating/leads"
import type { SavedViewValues } from "@/lib/saved-views"
import type { SavedViewScreen } from "@/server/app-options"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/**
 * Saved views on the Dating dashboard's lead list, `dating:<site id>` in the
 * shell's saved views: the member's own, one set for every app (Tyler, 23 Dec
 * 2026). A view keeps what the address keeps about the list, its app tab too
 * (`readLeadView`). The shell only ever lists a person their own views, so
 * the site they are on is the one thing to check here.
 */
export const datingSavedViewScreen: SavedViewScreen = {
  authorize: async ({ userId, recordId }) => {
    if ((await workspaceIdForRequest(userId)) !== recordId) throw new Error("Those views belong to another site.")
  },
  keep: ({ filters }) => readLeadView(filters) as SavedViewValues,
}
