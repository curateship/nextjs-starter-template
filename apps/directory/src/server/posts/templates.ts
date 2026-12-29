import { and, asc, count, eq, max } from "drizzle-orm"

import { cleanPostDocument, type PostDocument } from "@/lib/posts/post-blocks"
import { templateBody, type PostTemplate } from "@/lib/posts/post-templates"
import { MAX_TEMPLATE_NAME, MAX_POST_TEMPLATES } from "@/lib/posts/post-limits"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { POST_IS_GONE } from "@/server/posts/content"
import { findPostContent } from "@/server/posts/posts"
import { postTemplates } from "@/server/posts/schema"

/** A site's starting templates (task posts/01, Part 11). A post copies one when it is made and never changes with it. */

const GONE = "That template no longer exists."
const COPY_SUFFIX = " (copy)"

const thisTemplate = (workspaceId: string, id: string) =>
  and(eq(postTemplates.id, id), eq(postTemplates.workspaceId, workspaceId))

function cleanName(raw: string): string {
  const name = raw.trim().slice(0, MAX_TEMPLATE_NAME).trim()
  if (!name) throw new Error("A template needs a name.")
  return name
}

function toTemplate(row: typeof postTemplates.$inferSelect): PostTemplate {
  return { id: row.id, name: row.name, body: cleanPostDocument(row.body), updatedAt: row.updatedAt }
}

export async function listPostTemplates(workspaceId: string, database: CustomShellDb = db): Promise<PostTemplate[]> {
  const rows = await database
    .select()
    .from(postTemplates)
    .where(eq(postTemplates.workspaceId, workspaceId))
    .orderBy(asc(postTemplates.displayOrder), asc(postTemplates.name), asc(postTemplates.id))
  return rows.map(toTemplate)
}

export async function findPostTemplate(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<PostTemplate | null> {
  const [row] = await database.select().from(postTemplates).where(thisTemplate(workspaceId, id)).limit(1)
  return row ? toTemplate(row) : null
}

export async function createPostTemplate(
  workspaceId: string,
  input: { name: string; body?: unknown },
  database: CustomShellDb = db
): Promise<{ id: string }> {
  const name = cleanName(input.name)
  const [held] = await database
    .select({ templates: count(), last: max(postTemplates.displayOrder) })
    .from(postTemplates)
    .where(eq(postTemplates.workspaceId, workspaceId))
  if ((held?.templates ?? 0) >= MAX_POST_TEMPLATES) throw new Error(`A site holds up to ${MAX_POST_TEMPLATES} templates.`)
  const at = now()
  const id = uuid()
  await database.insert(postTemplates).values({
    id,
    workspaceId,
    name,
    body: templateBody(cleanPostDocument(input.body)),
    displayOrder: (held?.last ?? -1) + 1,
    createdAt: at,
    updatedAt: at,
  })
  return { id }
}

/** "Save as a template" in a post's ⋮: its headings and words as he last typed them. */
export async function savePostAsTemplate(
  workspaceId: string,
  postId: string,
  name: string,
  database: CustomShellDb = db
): Promise<{ id: string }> {
  const post = await findPostContent(workspaceId, postId, database)
  if (!post) throw new Error(POST_IS_GONE)
  return createPostTemplate(workspaceId, { name, body: post.working.body }, database)
}

export async function updatePostTemplate(
  workspaceId: string,
  id: string,
  input: { name?: string; body?: unknown },
  database: CustomShellDb = db
): Promise<void> {
  const values: Partial<typeof postTemplates.$inferInsert> = { updatedAt: now() }
  if (input.name !== undefined) values.name = cleanName(input.name)
  if (input.body !== undefined) values.body = templateBody(cleanPostDocument(input.body)) satisfies PostDocument
  const [row] = await database
    .update(postTemplates)
    .set(values)
    .where(thisTemplate(workspaceId, id))
    .returning({ id: postTemplates.id })
  if (!row) throw new Error(GONE)
}

export async function duplicatePostTemplate(workspaceId: string, id: string, database: CustomShellDb = db) {
  const source = await findPostTemplate(workspaceId, id, database)
  if (!source) throw new Error(GONE)
  const name = `${source.name.slice(0, MAX_TEMPLATE_NAME - COPY_SUFFIX.length)}${COPY_SUFFIX}`
  return createPostTemplate(workspaceId, { name, body: source.body }, database)
}

export async function deletePostTemplate(workspaceId: string, id: string, database: CustomShellDb = db): Promise<void> {
  const [row] = await database.delete(postTemplates).where(thisTemplate(workspaceId, id)).returning({ id: postTemplates.id })
  if (!row) throw new Error(GONE)
}
