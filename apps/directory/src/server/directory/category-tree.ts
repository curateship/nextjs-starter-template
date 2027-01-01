import { sql } from "drizzle-orm"

/**
 * A category and everything under it, in SQL, for a count or a filter that
 * takes a parent to mean its whole branch. `union` drops a pair met twice, so a
 * loop left by hand-edited data ends.
 */

/** The ids of one category and every one under it, for `in`. */
export const categoryBranch = (workspaceId: string, categoryId: string) => sql`(
  with recursive branch as (
    select top.id from categories top where top.workspace_id = ${workspaceId} and top.id = ${categoryId}
    union
    select child.id from categories child join branch on child.parent_id = branch.id where child.workspace_id = ${workspaceId}
  )
  select id from branch
)`

/** Every category of a site beside each one under it, itself first, as a table to join: `tree.top_id` and `tree.id`. */
export const categoryTree = (workspaceId: string) => sql`(
  with recursive branch as (
    select top.id as top_id, top.id from categories top where top.workspace_id = ${workspaceId}
    union
    select branch.top_id, child.id from categories child join branch on child.parent_id = branch.id where child.workspace_id = ${workspaceId}
  )
  select top_id, id from branch
) tree`
export const TREE_TOP = sql<string>`tree.top_id`
export const TREE_ID = sql<string>`tree.id`
