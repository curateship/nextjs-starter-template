import { and, eq } from "drizzle-orm"

import { keptTraderFilters } from "@/lib/copy-trade/filters"
import type { SavedViewScreen } from "@/server/app-options"
import { customShellUsers } from "@/server/schema"
import { tradeTraderFolders } from "@/server/trade/schema"

/** Who may save a view of the Traders table, and what one keeps. Admins only, as the dashboard is. */
export const traderViewsScreen: SavedViewScreen = {
  authorize: async ({ userId, database }) => {
    const [person] = await database
      .select({ role: customShellUsers.role })
      .from(customShellUsers)
      .where(eq(customShellUsers.id, userId))
    if (person?.role !== "admin") throw new Error("FORBIDDEN")
  },
  keep: ({ filters }) => keptTraderFilters(filters),
  namesOf: async ({ userId, filters, database }): Promise<Record<string, string>> => {
    if (typeof filters.folder !== "string") return {}
    const [folder] = await database
      .select({ name: tradeTraderFolders.name })
      .from(tradeTraderFolders)
      .where(and(eq(tradeTraderFolders.id, filters.folder), eq(tradeTraderFolders.userId, userId)))
    return folder ? { folder: folder.name } : {}
  },
}
