import { eq } from "drizzle-orm"

import { now, uuid } from "@/server/auth/security"
import type { CustomShellDb } from "@/server/db"
import { directoryPeopleRoles, directoryPeopleSettings } from "@/server/directory-people/schema"

/**
 * Copies a site's roles and how its people are shown (task people/01, Part 9).
 * **The people never come.** Answers which copied role each old one became, so
 * a field that is for one role stays for that role on the copy.
 */
export async function copyPeopleSetup(from: string, to: string, database: CustomShellDb): Promise<Map<string, string>> {
  const at = now()
  const roles = await database.select().from(directoryPeopleRoles).where(eq(directoryPeopleRoles.workspaceId, from))
  const ids = new Map(roles.map((role) => [role.id, uuid()]))
  if (roles.length) {
    await database
      .insert(directoryPeopleRoles)
      .values(roles.map((role) => ({ ...role, id: ids.get(role.id)!, workspaceId: to, createdAt: at, updatedAt: at })))
  }
  const [settings] = await database.select().from(directoryPeopleSettings).where(eq(directoryPeopleSettings.workspaceId, from))
  if (settings) {
    await database
      .insert(directoryPeopleSettings)
      .values({ ...settings, workspaceId: to, updatedAt: at })
      .onConflictDoNothing()
  }
  return ids
}

/** A section's stored fields with each "For" pointing at the copy's own roles. */
export function fieldsForCopiedRoles(fields: unknown, ids: ReadonlyMap<string, string>): unknown {
  if (!Array.isArray(fields)) return fields
  return fields.map((field: unknown) => {
    if (!field || typeof field !== "object" || !("roles" in field) || !Array.isArray(field.roles)) return field
    return { ...field, roles: field.roles.map((id: string) => ids.get(id) ?? id) }
  })
}
