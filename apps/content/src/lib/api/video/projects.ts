import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { describeAuthError } from "../error-message"
import {
  PROJECT_NAME_MAX,
  PROJECT_NAME_REQUIRED_MESSAGE,
  PROJECT_NOT_FOUND_MESSAGE,
  INTRO_OUTRO_NOT_A_VIDEO_MESSAGE,
} from "@/lib/video/projects"
import {
  LOOK_PICTURE_NOT_AN_IMAGE_MESSAGE,
  MAX_STYLE_LENGTH,
} from "@/lib/video/visual-style"
import {
  VIDEO_NAME_REQUIRED_MESSAGE,
  VIDEO_NOT_FOUND_MESSAGE,
} from "@/lib/video/project-videos"
import {
  PROJECT_CONFLICT_MESSAGE,
  SAVED_TIMELINE_INVALID_MESSAGE,
} from "@/lib/video/timeline-schema"
import { adoptLooseParts } from "@/server/content-app/projects"
import { adminGet, adminPost } from "@/server/guards"
import {
  createOwnedProject,
  listOwnedProjects,
  saveOwnedProjectSettings,
  type ProjectActor,
  type ProjectItem,
  type ProjectListResponse,
  type ProjectSource,
} from "@/server/video/projects"

/**
 * The studio's project endpoints: the projects table and what a project
 * holds for all its videos. A project's videos are in `project-videos.ts`.
 * Everything is per-person: a project belongs to whoever made it, and every
 * one of these carries the owner's id from the session rather than from the
 * request.
 */

export type {
  ProjectActor,
  ProjectItem,
  ProjectListResponse,
  ProjectSource,
}

const KNOWN_MESSAGES = new Set([
  PROJECT_NOT_FOUND_MESSAGE,
  PROJECT_NAME_REQUIRED_MESSAGE,
  PROJECT_CONFLICT_MESSAGE,
  SAVED_TIMELINE_INVALID_MESSAGE,
  LOOK_PICTURE_NOT_AN_IMAGE_MESSAGE,
  VIDEO_NOT_FOUND_MESSAGE,
  VIDEO_NAME_REQUIRED_MESSAGE,
  INTRO_OUTRO_NOT_A_VIDEO_MESSAGE,
])

export function getProjectErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  if (KNOWN_MESSAGES.has(message)) return message
  return describeAuthError(message) ?? "Something went wrong with the project. Check your connection and try again."
}

const projectIdSchema = z.object({
  projectId: z.string().min(1).max(36),
})

const nameSchema = z.object({
  name: z.string().min(1).max(PROJECT_NAME_MAX),
})

const listSchema = z
  .object({
    page: z.number().int().optional(),
    pageSize: z.number().int().optional(),
    search: z.string().trim().max(120).default(""),
    actorId: z.string().min(1).max(36).optional(),
  })
  .optional()

const listProjectsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(listSchema)
  .handler(async ({ data, context }) => {
    return listOwnedProjects({
      userId: context.user.id,
      page: data?.page ?? 1,
      pageSize: data?.pageSize ?? 24,
      search: data?.search,
      actorId: data?.actorId,
    })
  })

const createProjectFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(nameSchema)
  .handler(async ({ data, context }) => {
    const made = await createOwnedProject(context.user.id, data.name)
    // A project of its own in Content, under the same id (`workspace/docs/content-app.md`).
    await adoptLooseParts(context.user.id)
    return made
  })

const projectSettingsSchema = projectIdSchema.extend({
  name: nameSchema.shape.name,
  style: z.string().max(MAX_STYLE_LENGTH).nullable(),
  lookPictureUrl: z.string().url().max(2048).nullable(),
  introMediaId: z.string().min(1).max(36).nullable().optional(),
  outroMediaId: z.string().min(1).max(36).nullable().optional(),
})

const saveProjectSettingsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(projectSettingsSchema)
  .handler(async ({ data, context }) => {
    return saveOwnedProjectSettings(context.user.id, data.projectId, data)
  })

export function listProjects({
  page = 1,
  pageSize = 24,
  search,
  actorId,
}: {
  page?: number
  pageSize?: number
  search?: string
  actorId?: string
} = {}) {
  return listProjectsFn({
    data: { page, pageSize, search, actorId },
  })
}

/** A new project with its first video. */
export function createProject(name: string) {
  return createProjectFn({ data: { name } })
}

/** The name and the look, from the project's Settings window. */
export function saveProjectSettings(
  settings: z.infer<typeof projectSettingsSchema>
) {
  return saveProjectSettingsFn({ data: settings })
}
