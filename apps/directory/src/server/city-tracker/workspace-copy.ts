import { eq } from "drizzle-orm"

import { now, uuid } from "@/server/auth/security"
import { cityTrackerKinds, cityTrackerSettings } from "@/server/city-tracker/schema"
import type { CustomShellDb } from "@/server/db"

/**
 * Copies a site's kinds of place and how its City tracker is shown (task
 * city-tracker/01, Part 8). **The places never come.** Answers which copied
 * kind each old one became, so a field that is for one kind stays for it.
 */
export async function copyTrackerSetup(from: string, to: string, database: CustomShellDb): Promise<Map<string, string>> {
  const at = now()
  const kinds = await database.select().from(cityTrackerKinds).where(eq(cityTrackerKinds.workspaceId, from))
  const ids = new Map(kinds.map((kind) => [kind.id, uuid()]))
  if (kinds.length) {
    await database
      .insert(cityTrackerKinds)
      .values(kinds.map((kind) => ({ ...kind, id: ids.get(kind.id)!, workspaceId: to, createdAt: at, updatedAt: at })))
  }
  const [settings] = await database.select().from(cityTrackerSettings).where(eq(cityTrackerSettings.workspaceId, from))
  if (settings) {
    await database
      .insert(cityTrackerSettings)
      .values({ ...settings, workspaceId: to, updatedAt: at })
      .onConflictDoNothing()
  }
  return ids
}
