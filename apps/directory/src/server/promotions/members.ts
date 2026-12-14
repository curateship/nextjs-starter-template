import { accountSignsInOn, isAdmin } from "@/server/auth/security"
import {
  findSubscription,
  subscriptionIsActive,
} from "@/server/billing/entitlements"
import { listPurchasablePlans } from "@/server/billing/plans"
import { billingEnabled } from "@/server/billing/stripe"
import { db, type CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"

/**
 * Members-only deals (directory task 50, Part 3): who counts as a member,
 * and whether there is anything to join.
 *
 * - **A member is anyone with a live paid plan on this site.** Any paid plan
 *   counts. The plan belongs to the account, and an account belongs to the
 *   site it was made on (Part 1), so a member of another site is not one
 *   here. A plan that lapsed, ended or is paused stops counting at once,
 *   because the question is asked again on every tap, after the cache.
 * - **An admin counts too**, because an admin sees every code in Admin →
 *   Promotions anyway; the public page shows them what a member sees.
 * - **The tick is hidden while the site sells no paid plan** (Tyler, 14 Dec
 *   2026: "Hide the tick"): payments switched off, or no public plan with a
 *   price.
 */

type Viewer = Pick<CustomShellUser, "id" | "role" | "siteId">

/** Whether this person may see the code of a members-only deal on this site. */
export async function isSiteMember(
  siteId: string,
  user: Viewer | null,
  at: Date = new Date(),
  database: CustomShellDb = db
): Promise<boolean> {
  if (!user) return false
  if (isAdmin(user)) return true
  if (!accountSignsInOn(user, siteId)) return false
  return subscriptionIsActive(await findSubscription(user.id, database), at)
}

/**
 * Whether the site sells a paid plan, so the "Members only" tick and "Join to
 * unlock" have something behind them. Plans are the whole app's, the same on
 * every site.
 */
export async function sellsMemberships(
  database: CustomShellDb = db
): Promise<boolean> {
  if (!billingEnabled()) return false
  const plans = await listPurchasablePlans(database)
  return plans.some(
    (plan) =>
      !plan.isDefault && (plan.priceMonthlyCents > 0 || plan.priceYearlyCents > 0)
  )
}

export const NO_MEMBERSHIPS_TO_JOIN =
  "This site sells no membership yet, so a deal cannot be kept for members."

/**
 * Refuses switching a deal to members-only while the site sells no paid
 * plan: nobody could unlock its code. A deal that is already members-only
 * keeps saving, so payments going off never locks its other boxes.
 */
export async function requireMembershipsToJoin(
  membersOnly: boolean,
  wasMembersOnly: boolean,
  database: CustomShellDb = db
): Promise<void> {
  if (!membersOnly || wasMembersOnly) return
  if (!(await sellsMemberships(database))) {
    throw new Error(NO_MEMBERSHIPS_TO_JOIN)
  }
}

