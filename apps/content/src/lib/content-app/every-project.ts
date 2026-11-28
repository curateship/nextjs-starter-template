/**
 * Reading a list for every project at once, for a commenting block on the
 * Projects dashboard (`workspace/docs/commenting.md`). X's, Medium's and
 * LinkedIn's lists are each read per project, with the server checking the
 * project is the person's own; the block reads each project's list and puts
 * them together, each row naming its project. A person has a handful of
 * projects, so this is a handful of reads.
 */

/** A row of a list read for one project, named with it once lists are put together. */
export type ProjectTag = { projectId?: string; projectName?: string }

export type ScopeProject = { id: string; name: string }

/** Each project's rows, read side by side, each named with its project. */
export async function readEveryProject<T extends object>(
  projects: readonly ScopeProject[],
  read: (projectId: string) => Promise<T[]>
): Promise<(T & ProjectTag)[]> {
  const lists = await Promise.all(
    projects.map(async (project) => (await read(project.id)).map((row) => ({ ...row, projectId: project.id, projectName: project.name })))
  )
  return lists.flat()
}
