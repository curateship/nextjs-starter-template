import { and, asc, eq } from "drizzle-orm"

import { NOT_WAITABLE } from "@/lib/my-dashboard/sentences"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { listFeaturedPlans, spotsLeftOnPlans } from "@/server/directory/featured"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { directoryClaims, directoryListings } from "@/server/directory/schema"
import { siteForJobs } from "@/server/jobs/site"
import { ringBell } from "@/server/my-dashboard/notices"
import { directorySpotWaits } from "@/server/my-dashboard/schema"
import { customShellUsers } from "@/server/schema"

/**
 * "Tell me when one is free" on a sold out featured spot (task directory/52,
 * Part 39): one email, and then the wait is over. Everybody waiting on a plan
 * is told at once, and the first to pay gets it. The checkout holds the last
 * spot for one buyer, so nobody is charged for a spot that is gone.
 */

/** The plans this account waits on, by id. */
export async function spotWaitsOf(userId: string, database: CustomShellDb = db): Promise<string[]> {
  const rows = await database.select({ planId: directorySpotWaits.planId }).from(directorySpotWaits).where(eq(directorySpotWaits.userId, userId))
  return rows.map((row) => row.planId)
}

export async function waitForSpot(
  userId: string,
  input: { listingId: string; planId: string },
  database: CustomShellDb = db,
  at: Date = now()
): Promise<void> {
  const [owned] = await database
    .select({ workspaceId: directoryClaims.workspaceId })
    .from(directoryClaims)
    .where(and(eq(directoryClaims.userId, userId), eq(directoryClaims.listingId, input.listingId), eq(directoryClaims.status, "approved")))
    .limit(1)
  if (!owned) throw new Error("You do not look after that listing.")
  const plan = (await listFeaturedPlans(owned.workspaceId, { activeOnly: true }, database)).find((each) => each.id === input.planId)
  if (!plan || (await spotsLeftOnPlans(owned.workspaceId, [plan], database)).get(plan.id) !== 0) throw new Error(NOT_WAITABLE)
  await database
    .insert(directorySpotWaits)
    .values({ id: uuid(), workspaceId: owned.workspaceId, userId, planId: plan.id, listingId: input.listingId, createdAt: at })
    .onConflictDoNothing()
}

export async function stopWaitingForSpot(userId: string, planId: string, database: CustomShellDb = db): Promise<void> {
  await database.delete(directorySpotWaits).where(and(eq(directorySpotWaits.userId, userId), eq(directorySpotWaits.planId, planId)))
}

/**
 * One pass over everybody waiting. The row is deleted before its email goes,
 * so two servers never send it twice, and it is put back when the email fails.
 * Somebody who no longer looks after the listing is dropped and never told.
 */
export async function runSpotWaitPass(
  database: CustomShellDb = db,
  send: typeof sendDirectoryEmail = sendDirectoryEmail
): Promise<{ told: number }> {
  const waits = await database
    .select({
      wait: directorySpotWaits,
      email: customShellUsers.email,
      listingTitle: directoryListings.title,
      claimId: directoryClaims.id,
    })
    .from(directorySpotWaits)
    .innerJoin(customShellUsers, eq(customShellUsers.id, directorySpotWaits.userId))
    .innerJoin(directoryListings, eq(directoryListings.id, directorySpotWaits.listingId))
    .leftJoin(
      directoryClaims,
      and(
        eq(directoryClaims.listingId, directorySpotWaits.listingId),
        eq(directoryClaims.userId, directorySpotWaits.userId),
        eq(directoryClaims.status, "approved")
      )
    )
    .orderBy(asc(directorySpotWaits.createdAt))
  let told = 0
  for (const siteId of new Set(waits.map((row) => row.wait.workspaceId))) {
    const [site, plans] = await Promise.all([siteForJobs(siteId, database), listFeaturedPlans(siteId, { activeOnly: true }, database)])
    const left = await spotsLeftOnPlans(siteId, plans, database)
    for (const { wait, email, listingTitle, claimId } of waits.filter((row) => row.wait.workspaceId === siteId)) {
      const plan = plans.find((each) => each.id === wait.planId)
      // A plan taken off sale keeps its waits: it may come back.
      if (claimId && (!plan || (left.get(plan.id) ?? 1) === 0)) continue
      const [gone] = await database.delete(directorySpotWaits).where(eq(directorySpotWaits.id, wait.id)).returning({ id: directorySpotWaits.id })
      if (!gone || !claimId || !plan) continue
      const where = plan.categoryName ?? plan.name
      const href = `/my/business/promote?listing=${wait.listingId}` as const
      try {
        await send(
          {
            workspaceId: siteId,
            to: email,
            subject: `A featured spot in ${where} is free`,
            lines: [
              `A featured spot in ${where} came free, and ${listingTitle} can have it.`,
              "Everybody who asked is told at the same time, and the first to pay gets it.",
              "This is the only email about it.",
            ],
            action: { label: "See the spot", url: `${site.url}${href}` },
          },
          database
        )
      } catch {
        await database.insert(directorySpotWaits).values(wait).onConflictDoNothing()
        continue
      }
      told += 1
      await ringBell({ siteId, to: { userId: wait.userId }, text: `A featured spot in ${where} is free`, href }, database)
    }
  }
  return { told }
}

let lastPassAt = 0

/** The background ticker's turn, at most once every five minutes on this server. */
export async function spotWaitTick() {
  const at = Date.now()
  if (at - lastPassAt < 5 * 60 * 1000) return
  lastPassAt = at
  await runSpotWaitPass()
}
