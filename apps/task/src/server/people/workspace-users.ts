import { and, asc, eq, isNull, or, type SQL } from "drizzle-orm"

import { db, type CustomShellDb } from "@/server/db"
import { customShellUsers, customShellWorkspaces } from "@/server/schema"

/**
 * Which accounts a site's account audiences hold: the same rule used when
 * accounts become contacts.
 *
 * - **A member belongs to the site its account was made on** (`users.site_id`;
 *   Tyler, 13 Dec 2026: an account belongs to one site). A New York sign-up is
 *   never emailed as a Toronto member.
 * - **An account with no site** is an admin's, or a member's from before the
 *   deployment had a site. It belongs to the site it has open, and to the
 *   oldest site while it has none open, which is what every account did
 *   before accounts had a site.
 */
export async function userBelongsToWorkspaceCondition(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<SQL> {
  const [oldest] = await database
    .select({ id: customShellWorkspaces.id })
    .from(customShellWorkspaces)
    .orderBy(asc(customShellWorkspaces.createdAt))
    .limit(1)

  const looking =
    oldest?.id === workspaceId
      ? or(
          eq(customShellUsers.currentWorkspaceId, workspaceId),
          isNull(customShellUsers.currentWorkspaceId)
        )
      : eq(customShellUsers.currentWorkspaceId, workspaceId)

  return or(
    eq(customShellUsers.siteId, workspaceId),
    and(isNull(customShellUsers.siteId), looking)
  ) as SQL
}
