import { and, asc, count, eq, isNull, max, ne, sql } from "drizzle-orm"

import { readListingTypeColor, type ListingTypeColor } from "@/lib/directory/listing-types"
import { JOB_KIND_NAME_MAX, type JobKind } from "@/lib/jobs/job-kinds"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { jobKinds, siteJobs } from "@/server/jobs/schema"

/**
 * A site's kinds of job, such as Server or Cook (task jobs/01, Part 1), the
 * same shape as the listing types. Everything is scoped to one site: a kind's
 * id from another site is simply not found. A kind shows on the public Jobs
 * page, so a change to one clears that page.
 */

const KIND_IS_GONE = "That kind no longer exists."

function cleanName(raw: string): string {
  const name = raw.trim().slice(0, JOB_KIND_NAME_MAX).trim()
  if (!name) throw new Error("A kind needs a name.")
  return name
}

function thisKind(workspaceId: string, id: string) {
  return and(eq(jobKinds.id, id), eq(jobKinds.workspaceId, workspaceId))
}

function nameTaken(name: string) {
  return `This site already has a kind called ${name}.`
}

async function nameIsTaken(workspaceId: string, name: string, exceptId: string | null, database: CustomShellDb) {
  const [row] = await database
    .select({ id: jobKinds.id })
    .from(jobKinds)
    .where(
      and(
        eq(jobKinds.workspaceId, workspaceId),
        sql`lower(${jobKinds.name}) = lower(${name})`,
        exceptId ? ne(jobKinds.id, exceptId) : undefined
      )
    )
    .limit(1)
  return Boolean(row)
}

async function requireFreeName(workspaceId: string, name: string, exceptId: string | null, database: CustomShellDb) {
  if (await nameIsTaken(workspaceId, name, exceptId, database)) {
    throw new Error(nameTaken(name))
  }
}

/** Two admins naming a kind alike at once: the unique index refuses the second, in words. */
async function savingName<T>(name: string, save: () => Promise<T>): Promise<T> {
  try {
    return await save()
  } catch (error) {
    // Drizzle wraps the database's own error, which carries the index's name.
    const said = error instanceof Error ? `${error.message} ${error.cause instanceof Error ? error.cause.message : ""}` : ""
    if (said.includes("ux_job_kinds_workspace_name")) throw new Error(nameTaken(name))
    throw error
  }
}

/** The site's kinds in their order, each with how many jobs have it, whatever their status. */
export async function listJobKinds(workspaceId: string, database: CustomShellDb = db): Promise<JobKind[]> {
  const rows = await database
    .select({
      id: jobKinds.id,
      name: jobKinds.name,
      color: jobKinds.color,
      jobCount: count(siteJobs.id),
    })
    .from(jobKinds)
    .leftJoin(siteJobs, and(eq(siteJobs.kindId, jobKinds.id), isNull(siteJobs.changesJobId)))
    .where(eq(jobKinds.workspaceId, workspaceId))
    .groupBy(jobKinds.id)
    // The id breaks ties, so two kinds never swap places between reads.
    .orderBy(asc(jobKinds.displayOrder), asc(jobKinds.name), asc(jobKinds.id))
  return rows.map((row) => ({ ...row, color: readListingTypeColor(row.color) }))
}

export async function createJobKind(
  workspaceId: string,
  input: { name: string; color: ListingTypeColor },
  database: CustomShellDb = db
): Promise<{ id: string }> {
  const name = cleanName(input.name)
  await requireFreeName(workspaceId, name, null, database)
  const [last] = await database
    .select({ order: max(jobKinds.displayOrder) })
    .from(jobKinds)
    .where(eq(jobKinds.workspaceId, workspaceId))
  const at = now()
  const id = uuid()
  await savingName(name, async () => {
    await database.insert(jobKinds).values({
      id,
      workspaceId,
      name,
      color: input.color,
      displayOrder: (last?.order ?? -1) + 1,
      createdAt: at,
      updatedAt: at,
    })
  })
  return { id }
}

export async function updateJobKind(
  workspaceId: string,
  id: string,
  input: { name?: string; color?: ListingTypeColor },
  database: CustomShellDb = db
): Promise<void> {
  const values: Partial<typeof jobKinds.$inferInsert> = { updatedAt: now() }
  if (input.name !== undefined) {
    values.name = cleanName(input.name)
    await requireFreeName(workspaceId, values.name, id, database)
  }
  if (input.color !== undefined) values.color = input.color
  const [row] = await savingName(values.name ?? "", () =>
    database
      .update(jobKinds)
      .set(values)
      .where(thisKind(workspaceId, id))
      .returning({ id: jobKinds.id })
  )
  if (!row) throw new Error(KIND_IS_GONE)
  clearPublicDirectoryCache(workspaceId)
}

/** A copy last in the list: the same colour and the first free "… copy" name. No job has it yet. */
export async function duplicateJobKind(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<{ id: string }> {
  const [source] = await database.select().from(jobKinds).where(thisKind(workspaceId, id)).limit(1)
  if (!source) throw new Error(KIND_IS_GONE)
  for (let number = 1; ; number += 1) {
    const ending = number === 1 ? " copy" : ` copy ${number}`
    const name = `${source.name.slice(0, JOB_KIND_NAME_MAX - ending.length)}${ending}`
    if (await nameIsTaken(workspaceId, name, null, database)) continue
    return createJobKind(workspaceId, { name, color: readListingTypeColor(source.color) }, database)
  }
}

/** Deletes a kind. Its jobs stay and go back to None, which the foreign key does. */
export async function deleteJobKind(workspaceId: string, id: string, database: CustomShellDb = db): Promise<void> {
  const [row] = await database
    .delete(jobKinds)
    .where(thisKind(workspaceId, id))
    .returning({ id: jobKinds.id })
  if (!row) throw new Error(KIND_IS_GONE)
  clearPublicDirectoryCache(workspaceId)
}

/** The kind's id when it is one of this site's, null for none, and a refusal in words for anything else. */
export async function requireJobKind(
  workspaceId: string,
  kindId: string | null,
  database: CustomShellDb = db
): Promise<string | null> {
  if (kindId === null) return null
  const [row] = await database
    .select({ id: jobKinds.id })
    .from(jobKinds)
    .where(thisKind(workspaceId, kindId))
    .limit(1)
  if (!row) throw new Error("That kind no longer exists. Pick another one.")
  return row.id
}
