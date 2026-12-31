import { eq } from "drizzle-orm"

import { wallClockAt } from "@/lib/events/event-time"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { directorySettingsFor, siteTimeZone } from "@/server/directory/settings"
import { directorySiteUrl } from "@/server/directory/site-url"
import type { SourceContext } from "@/server/newsletters/sources/shared"
import { customShellWorkspaces } from "@/server/schema"

/**
 * Everything a newsletter reads the site with. A draft written in the
 * background has no request to take the site from, so it all starts from the
 * site's own row.
 */
export async function siteContext(workspaceId: string, database: CustomShellDb = db, at: Date = now()): Promise<SourceContext> {
  const [[site], timeZone, { neighbourhoodCategoryId }] = await Promise.all([
    database
      .select({
        id: customShellWorkspaces.id,
        name: customShellWorkspaces.name,
        subdomain: customShellWorkspaces.subdomain,
        customDomain: customShellWorkspaces.customDomain,
      })
      .from(customShellWorkspaces)
      .where(eq(customShellWorkspaces.id, workspaceId))
      .limit(1),
    siteTimeZone(workspaceId, database),
    directorySettingsFor(workspaceId, database),
  ])
  if (!site) throw new Error("WORKSPACE_NOT_FOUND")
  const moment = wallClockAt(timeZone, at)
  return {
    site: { id: site.id, name: site.name, url: directorySiteUrl(site) },
    database,
    at,
    timeZone,
    today: moment.slice(0, 10),
    clock: moment.slice(11, 16),
    neighbourhoodCategoryId,
  }
}
