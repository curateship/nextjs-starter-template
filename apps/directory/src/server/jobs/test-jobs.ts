import { eq } from "drizzle-orm"

import { emptyJobDetails, type JobDetails } from "@/lib/jobs/job-fields"
import { uuid } from "@/server/auth/security"
import type { sendDirectoryEmail } from "@/server/directory/mail"
import { createListing, updateListing } from "@/server/directory/listings"
import { directoryClaims } from "@/server/directory/schema"
import { createJob, publishJob, updateJob, type JobPatch } from "@/server/jobs/jobs"
import { siteJobs } from "@/server/jobs/schema"
import { createTestDatabase, insertUser, insertWorkspace, type TestDatabase } from "@/server/test-support"

/** Two sites with a listing each, and an owner with an approved claim, for the jobs tests. */

export const AT = new Date("2026-12-21T17:00:00Z")
export const DAY_MS = 24 * 60 * 60 * 1000

export type JobsWorld = Awaited<ReturnType<typeof jobsWorld>>

export async function jobsWorld() {
  const { client, db: database } = await createTestDatabase()
  const a = await insertWorkspace(database, { name: "Alpha" })
  const b = await insertWorkspace(database, { name: "Beta" })
  const admin = await insertUser(database, { email: "admin@alpha.test" })
  const owner = await insertUser(database, { email: "owner@harbour.test" })
  const stranger = await insertUser(database, { email: "stranger@other.test" })
  const site = (workspace: { id: string; name: string }) => ({
    id: workspace.id,
    name: workspace.name,
    url: `https://${workspace.name.toLowerCase()}.test`,
  })
  const listing = async (workspaceId: string, title: string) => {
    const { id } = await createListing(workspaceId, { title }, database)
    const contactLinks = { address: "14 Sample Quay, Toronto, ON M5J 2R8", menuLinks: [], socialLinks: [] }
    return updateListing(workspaceId, id, { status: "published", contactLinks }, database)
  }
  const harbour = await listing(a.id, "Harbour Table")
  const elsewhere = await listing(b.id, "Beta Bakery")
  const claimId = await approvedClaim(database, a.id, harbour.id, owner.id)
  return {
    client,
    database,
    alpha: site(a),
    beta: site(b),
    admin,
    owner,
    stranger,
    harbour,
    elsewhere,
    claimId,
  }
}

export async function approvedClaim(database: TestDatabase, workspaceId: string, listingId: string, userId: string) {
  const id = uuid()
  await database.insert(directoryClaims).values({
    id,
    workspaceId,
    listingId,
    userId,
    contactEmail: "owner@harbour.test",
    claimantName: "Owner",
    status: "approved",
    createdAt: AT,
    updatedAt: AT,
  })
  return id
}

/** What an owner types for a line cook. */
export function lineCook(overrides: Partial<JobDetails> = {}): JobDetails {
  return {
    ...emptyJobDetails(),
    title: "Line cook",
    description: "Hot line, five services a week.",
    payFromCents: 2000,
    payToCents: 2400,
    payTips: true,
    hours: "full",
    applyEmail: "jobs@harbour.test",
    ...overrides,
  }
}

/** An open job posted by an admin. */
export async function openJob(world: JobsWorld, patch: JobPatch = {}, at: Date = AT, siteId = world.alpha.id) {
  const { database, admin } = world
  const { id } = await createJob(
    siteId,
    { title: patch.title ?? "Line cook", listingId: null, placeName: patch.placeName ?? "Corner Cafe" },
    { userId: admin.id, email: "admin@alpha.test" },
    database
  )
  await updateJob(siteId, id, { ...lineCook(), ...patch }, database)
  await publishJob(siteId, id, admin.id, database, at)
  return id
}

export async function jobRow(database: TestDatabase, id: string) {
  const [row] = await database.select().from(siteJobs).where(eq(siteJobs.id, id))
  return row
}

type Email = Parameters<typeof sendDirectoryEmail>[0]

/** Keeps every email instead of sending it. */
export function mailbox() {
  const sent: Email[] = []
  const send = (async (email: Email) => {
    sent.push(email)
    return { delivered: true }
  }) as unknown as typeof sendDirectoryEmail
  return { sent, send }
}
