import { visitorAccountSiteId } from "@/server/workspaces/for-request"
import type { CustomShellUser } from "@/server/schema"

/**
 * Whose records the front dashboards show, answered once for every read
 * (task directory/52).
 *
 * - **The site** is the account's own. An account belongs to the site it was
 *   made on, so an admin viewing as a member from another address still sees
 *   that member's site. An admin's account has none, so it is the site visited.
 * - **The email** matches what was saved by email and not by account, such as
 *   a deal code or an event sign-up. An email nobody confirmed answers null,
 *   and null matches nothing: otherwise signing up with a stranger's address
 *   would show their codes.
 */
export function dashboardSiteId(user: Pick<CustomShellUser, "siteId">): Promise<string | null> {
  return user.siteId ? Promise.resolve(user.siteId) : visitorAccountSiteId()
}

export function confirmedEmail(user: Pick<CustomShellUser, "email" | "emailVerifiedAt">): string | null {
  return user.emailVerifiedAt ? user.email.trim().toLowerCase() : null
}

/** Of records read for a whole account, the ones on the site its dashboard is about. */
export async function onTheirSite<Row extends { siteId: string }>(
  user: Pick<CustomShellUser, "siteId">,
  rows: Row[]
): Promise<Row[]> {
  const siteId = await dashboardSiteId(user)
  return rows.filter((row) => row.siteId === siteId)
}
