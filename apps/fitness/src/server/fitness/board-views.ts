import { BOARD_VIEW_KIND } from "@/lib/fitness/program-search"
import { readBoardFilters } from "@/lib/fitness/board"
import type { SavedViewScreen } from "@/server/app-options"
import { programFor } from "@/server/fitness/access"

/** The shell asks here about saved views on a program's Board and List. Whoever can open the program keeps their own. */
export const fitnessSavedViewScreens: Record<string, SavedViewScreen> = {
  [BOARD_VIEW_KIND]: {
    authorize: async ({ userId, recordId, database }) => {
      await programFor(userId, recordId, database)
    },
    keep: ({ filters }) => ({ ...readBoardFilters(filters) }),
  },
}
