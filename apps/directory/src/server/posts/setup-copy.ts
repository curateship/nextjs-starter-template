import { eq } from "drizzle-orm"

import { now, uuid } from "@/server/auth/security"
import type { CustomShellDb } from "@/server/db"
import { postKinds, postTemplates, postSettings } from "@/server/posts/schema"

/** What a copied site starts with of its posts: the kinds, the templates and how they look. No post and no series. */
export async function copyPostSetup(from: string, to: string, database: CustomShellDb): Promise<void> {
  const at = now()
  const [kinds, templates, [settings]] = await Promise.all([
    database.select().from(postKinds).where(eq(postKinds.workspaceId, from)),
    database.select().from(postTemplates).where(eq(postTemplates.workspaceId, from)),
    database.select().from(postSettings).where(eq(postSettings.workspaceId, from)),
  ])
  const own = { workspaceId: to, createdAt: at, updatedAt: at }
  if (kinds.length) await database.insert(postKinds).values(kinds.map((kind) => ({ ...kind, ...own, id: uuid() })))
  if (templates.length) {
    await database.insert(postTemplates).values(templates.map((template) => ({ ...template, ...own, id: uuid() })))
  }
  if (settings) await database.insert(postSettings).values({ ...settings, workspaceId: to, updatedAt: at })
}
