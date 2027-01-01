import { and, eq } from "drizzle-orm"
import type { AnyPgColumn, PgTable, PgUpdateSetSource } from "drizzle-orm/pg-core"

import { db, type CustomShellDb } from "@/server/db"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"

/** A short list a site puts in its own order: its types, its roles. */
type OrderedTable = PgTable & { id: AnyPgColumn; workspaceId: AnyPgColumn; displayOrder: AnyPgColumn }

/** Saves the order these were dragged into. An id from another site matches nothing, so it is passed over. */
export async function saveSiteOrder<T extends OrderedTable>(
  table: T,
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<void> {
  await database.transaction(async (tx) => {
    for (const [index, id] of [...new Set(ids)].entries()) {
      await tx
        .update(table)
        .set({ displayOrder: index } as PgUpdateSetSource<T>)
        .where(and(eq(table.id, id), eq(table.workspaceId, workspaceId)))
    }
  })
  clearPublicDirectoryCache(workspaceId)
}
