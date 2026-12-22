import { eq } from "drizzle-orm"

import { db, type CustomShellDb } from "@/server/db"
import { directorySiteUrl } from "@/server/directory/site-url"
import { customShellWorkspaces } from "@/server/schema"

/**
 * A site's name and its own address, for an email or a link made while
 * nobody is visiting that site: an admin on the dashboard, or an owner on My
 * listings, who may both be on another address.
 */
export async function siteForJobs(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<{ id: string; name: string; url: string }> {
  const [row] = await database
    .select({
      id: customShellWorkspaces.id,
      name: customShellWorkspaces.name,
      subdomain: customShellWorkspaces.subdomain,
      customDomain: customShellWorkspaces.customDomain,
    })
    .from(customShellWorkspaces)
    .where(eq(customShellWorkspaces.id, workspaceId))
    .limit(1)
  if (!row) throw new Error("This site no longer exists.")
  return {
    id: row.id,
    name: row.name,
    url: directorySiteUrl({ subdomain: row.subdomain, customDomain: row.customDomain || null }),
  }
}
