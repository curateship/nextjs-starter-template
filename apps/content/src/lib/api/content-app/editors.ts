import { createServerFn } from "@tanstack/react-start"
import { and, eq } from "drizzle-orm"
import { z } from "zod"

import { createErrorMessage } from "@/lib/api/error-message"
import { EDITORS, NO_PROJECT, type EditorList, type EditorProjectRow } from "@/lib/content-app/editors"
import { THUMBNAIL_SHAPES } from "@/lib/video/thumbnails"
import { noProjectId } from "@/server/content-app/editors/no-project"
import { readEditorList, readEditorProjects } from "@/server/content-app/editors/lists"
import { ensureProjectParts, readProjectDrafts, type ProjectParts } from "@/server/content-app/projects"
import { db } from "@/server/db"
import { adminGet, adminPost } from "@/server/guards"
import { promoProjects } from "@/server/social/schema"
import { videoProjects } from "@/server/video/schema"
import { createThumbnail } from "@/server/video/thumbnails"

/**
 * The Editors block's lists (`workspace/docs/editors-block.md`): each
 * editor's Projects table, one project's videos, carousels or thumbnails, and
 * the No project that what is made with no project goes into. The signed-in
 * admin's own only.
 */

const editor = z.enum(EDITORS)
/** A project's id, or `none` for the No project. */
const project = z.union([z.literal(NO_PROJECT), z.string().regex(/^[A-Za-z0-9-]{1,36}$/)])

const projectsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ editor }))
  .handler(async ({ data, context }): Promise<EditorProjectRow[]> => readEditorProjects(context.user.id, data.editor))

const itemsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ editor, project }))
  .handler(async ({ data, context }): Promise<EditorList> => readEditorList(context.user.id, data.editor, data.project))

/**
 * One project's drafts as Content's right panel draws them, for the Editors
 * block's right panel (`workspace/docs/draft-panel.md`). By the real id its
 * editors open under, the No project's included; the person's own only.
 */
const draftsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ projectId: z.string().regex(/^[A-Za-z0-9-]{1,36}$/) }))
  .handler(async ({ data, context }): Promise<ProjectParts> => {
    const [own] = await db
      .select({ id: videoProjects.id })
      .from(videoProjects)
      .where(and(eq(videoProjects.id, data.projectId), eq(videoProjects.userId, context.user.id)))
      .limit(1)
    if (!own) throw new Error("That project isn't there any more.")
    return readProjectDrafts(context.user.id, own.id)
  })

/**
 * The id something made in a project goes into: the No project's, made the
 * first time, or the project's own, with its video and carousel halves made
 * if one never was.
 */
async function projectToMakeIn(userId: string, project: string) {
  if (project === NO_PROJECT) return noProjectId(userId)
  const [promo] = await db
    .select({ id: promoProjects.id })
    .from(promoProjects)
    .where(and(eq(promoProjects.id, project), eq(promoProjects.userId, userId)))
    .limit(1)
  if (!promo || !(await ensureProjectParts(promo.id))) throw new Error("That project isn't there any more.")
  return promo.id
}

const projectIdFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ project }))
  .handler(async ({ data, context }): Promise<string> => projectToMakeIn(context.user.id, data.project))

/** New thumbnail from the Editors block or a project's Add: a blank one, for no video. */
const newThumbnailFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ project, shape: z.enum(THUMBNAIL_SHAPES) }))
  .handler(async ({ data, context }): Promise<{ projectId: string; thumbnailId: string }> => {
    const projectId = await projectToMakeIn(context.user.id, data.project)
    const made = await createThumbnail({ owner: context.user.id, projectId, shape: data.shape })
    return { projectId, thumbnailId: made.id }
  })

export function loadEditorProjects(kind: (typeof EDITORS)[number]) {
  return projectsFn({ data: { editor: kind } })
}

export function loadEditorItems(kind: (typeof EDITORS)[number], projectKey: string) {
  return itemsFn({ data: { editor: kind, project: projectKey } })
}

export function loadEditorDrafts(projectId: string) {
  return draftsFn({ data: { projectId } })
}

export function editorProjectIdFor(projectKey: string) {
  return projectIdFn({ data: { project: projectKey } })
}

export function newThumbnailIn(projectKey: string, shape: (typeof THUMBNAIL_SHAPES)[number] = "wide") {
  return newThumbnailFn({ data: { project: projectKey, shape } })
}

export const getEditorsErrorMessage = createErrorMessage(
  {
    "isn't there any more": "That project isn't there any more. Reload the page.",
    "No project could not be made": "No project could not be made. Try again.",
  },
  "This list could not be read. Try again."
)
