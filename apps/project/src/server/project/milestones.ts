import { and, asc, count, desc, eq, isNotNull, isNull, lt, sql } from "drizzle-orm"

import { PROJECT_ERRORS } from "@/lib/project/errors"
import { LIMITS } from "@/lib/project/rules"
import { now, uuid } from "@/server/auth/security"
import { db } from "@/server/db"
import { requireOpenProject, requireTaskAccess, type ProjectDb } from "@/server/project/access"
import { customShellUsers } from "@/server/schema"
import { requireSharedProject } from "@/server/project/personal"
import { projectMilestones, projectTasks } from "@/server/project/schema"

/**
 * Milestones: when a set of a project's tasks must be finished, such as
 * "Design signed off, Nov 15". A section is where a task sits; a milestone is
 * when it must be done by, so a task has one of each and they never clash.
 * A task counts toward at most one milestone. Anyone who can change the
 * project adds, changes and deletes them. A deleted one waits in the project's
 * Bin, its tasks still pointing at it, so they come back with it; until then
 * they count toward none.
 */

export type Milestone = {
  id: string
  name: string
  /** Null after Copy project, until someone picks one. */
  dueDate: string | null
  done: number
  total: number
}

/** Soonest first, then the ones with no date in the order they were made. */
export async function listMilestones(projectId: string, database: ProjectDb = db): Promise<Milestone[]> {
  const rows = await database
    .select({
      id: projectMilestones.id,
      name: projectMilestones.name,
      dueDate: projectMilestones.dueDate,
      total: sql<number>`count(${projectTasks.id})`.mapWith(Number),
      done: sql<number>`count(${projectTasks.id}) filter (where ${projectTasks.status} = 'done')`.mapWith(Number),
    })
    .from(projectMilestones)
    .leftJoin(
      projectTasks,
      and(eq(projectTasks.milestoneId, projectMilestones.id), isNull(projectTasks.deletedAt))
    )
    .where(and(eq(projectMilestones.projectId, projectId), isNull(projectMilestones.deletedAt)))
    .groupBy(projectMilestones.id)
    .orderBy(sql`${projectMilestones.dueDate} asc nulls last`, asc(projectMilestones.createdAt))
  return rows
}

export async function createMilestone(
  userId: string,
  input: { projectId: string; name: string; dueDate: string | null },
  database = db
): Promise<{ id: string }> {
  return database.transaction(async (tx) => {
    const { project } = await requireOpenProject(userId, input.projectId, tx)
    requireSharedProject(project)
    await requireRoom(project.id, tx)
    const id = uuid()
    await tx.insert(projectMilestones).values({
      id,
      projectId: project.id,
      name: input.name,
      dueDate: input.dueDate,
      createdAt: now(),
    })
    return { id }
  })
}

export async function updateMilestone(
  userId: string,
  input: { milestoneId: string; name: string; dueDate: string | null },
  database = db
) {
  const milestone = await requireMilestone(userId, input.milestoneId, database)
  await database
    .update(projectMilestones)
    .set({ name: input.name, dueDate: input.dueDate })
    .where(eq(projectMilestones.id, milestone.id))
}

async function requireRoom(projectId: string, database: ProjectDb) {
  const [{ total }] = await database
    .select({ total: count() })
    .from(projectMilestones)
    .where(and(eq(projectMilestones.projectId, projectId), isNull(projectMilestones.deletedAt)))
  if (total >= LIMITS.milestonesPerProject) throw new Error(PROJECT_ERRORS.tooManyMilestones)
}

/** To the Bin. Its tasks stay where they are, counting toward no milestone until it comes back. */
export async function deleteMilestone(userId: string, milestoneId: string, database = db) {
  const milestone = await requireMilestone(userId, milestoneId, database)
  await database
    .update(projectMilestones)
    .set({ deletedAt: now(), deletedByUserId: userId })
    .where(eq(projectMilestones.id, milestone.id))
}

/** Takes one out of the Bin, with the tasks still pointing at it. */
export async function restoreMilestone(userId: string, milestoneId: string, database = db) {
  await database.transaction(async (tx) => {
    const milestone = await requireMilestone(userId, milestoneId, tx, { allowDeleted: true })
    if (!milestone.deletedAt) return
    await requireRoom(milestone.projectId, tx)
    await tx
      .update(projectMilestones)
      .set({ deletedAt: null, deletedByUserId: null })
      .where(eq(projectMilestones.id, milestone.id))
  })
}

/** The project's binned milestones, for the Bin. The caller has checked the project. */
export async function binnedMilestones(projectId: string, database: ProjectDb) {
  const rows = await database
    .select({
      id: projectMilestones.id,
      title: projectMilestones.name,
      deletedAt: projectMilestones.deletedAt,
      deletedByName: customShellUsers.name,
    })
    .from(projectMilestones)
    .leftJoin(customShellUsers, eq(customShellUsers.id, projectMilestones.deletedByUserId))
    .where(and(eq(projectMilestones.projectId, projectId), isNotNull(projectMilestones.deletedAt)))
    .orderBy(desc(projectMilestones.deletedAt))
  return rows.map((row) => ({ ...row, deletedAt: row.deletedAt!.toISOString() }))
}

/** Deletes one project's binned milestones for good (Empty bin). Their tasks stay, with no milestone. */
export async function purgeBinnedMilestones(projectId: string, database: ProjectDb) {
  await database
    .delete(projectMilestones)
    .where(and(eq(projectMilestones.projectId, projectId), isNotNull(projectMilestones.deletedAt)))
}

/** Deletes for good every milestone that has sat in a bin since before `cutoff`. */
export async function purgeOldBinnedMilestones(cutoff: Date, database: ProjectDb) {
  await database
    .delete(projectMilestones)
    .where(and(isNotNull(projectMilestones.deletedAt), lt(projectMilestones.deletedAt, cutoff)))
}

/** The milestone a task may count toward: one of its own project's, and not in the Bin. */
export async function requireProjectMilestone(projectId: string, milestoneId: string, database: ProjectDb) {
  const [milestone] = await database
    .select({ id: projectMilestones.id })
    .from(projectMilestones)
    .where(
      and(eq(projectMilestones.id, milestoneId), eq(projectMilestones.projectId, projectId), isNull(projectMilestones.deletedAt))
    )
    .limit(1)
  if (!milestone) throw new Error(PROJECT_ERRORS.milestoneNotFound)
}

/** From the task's Plan card. The milestone must be in the task's own project. */
export async function setTaskMilestone(
  userId: string,
  input: { taskId: string; milestoneId: string | null },
  database = db
) {
  const { task } = await requireTaskAccess(userId, input.taskId, database)
  if (input.milestoneId) await requireProjectMilestone(task.projectId, input.milestoneId, database)
  await database
    .update(projectTasks)
    .set({ milestoneId: input.milestoneId, updatedAt: now() })
    .where(eq(projectTasks.id, task.id))
}

/** A milestone someone else can't see answers as gone, and so does one in the Bin unless asked for. */
async function requireMilestone(
  userId: string,
  milestoneId: string,
  database: ProjectDb,
  { allowDeleted = false }: { allowDeleted?: boolean } = {}
) {
  const [milestone] = await database
    .select({ id: projectMilestones.id, projectId: projectMilestones.projectId, deletedAt: projectMilestones.deletedAt })
    .from(projectMilestones)
    .where(eq(projectMilestones.id, milestoneId))
    .limit(1)
  if (!milestone || (milestone.deletedAt && !allowDeleted)) throw new Error(PROJECT_ERRORS.milestoneNotFound)
  try {
    const { project } = await requireOpenProject(userId, milestone.projectId, database)
    requireSharedProject(project)
  } catch (error) {
    if (error instanceof Error && error.message === PROJECT_ERRORS.projectNotFound) {
      throw new Error(PROJECT_ERRORS.milestoneNotFound)
    }
    throw error
  }
  return milestone
}
