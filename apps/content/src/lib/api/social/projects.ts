import { createServerFn } from "@tanstack/react-start"
import { COMMENTING_NETWORKS, type CommentingNetwork } from "@/lib/social/sides"
import { z } from "zod"

import { adoptLooseParts } from "@/server/content-app/projects"
import { projectDeleteImpact } from "@/server/content-app/project-delete"
import { ensureSampleContentProject } from "@/server/content-app/sample"
import { adminGet, adminPost } from "@/server/guards"
import { editorGet, editorPost } from "@/server/social/editor-guards"
import { actorFor, guestOnlyDescription, guestProjectView } from "@/server/social/project-guests"
import {
  addAccountToProject,
  addProjectNetwork,
  arrangeProjectNetworks,
  createProject,
  setProjectCommenting,
  deleteProject,
  deleteProjects,
  duplicateProject,
  listProjectPictures,
  listProjectRows,
  projectForOldComments,
  readProjectView,
  removeAccountFromProject,
  removeProjectNetwork,
  setProjectDescriptionLocked,
  setProjectPicture,
  setProjectPinned,
  updateProject,
  type ProjectAccount,
  type ProjectRow,
  type ProjectView,
} from "@/server/social/projects"
import { setProjectCommentingPaused, setProjectNetworkPaused, setProjectPaused } from "@/server/social/pause"
import { setProjectAiCap } from "@/server/social/spend-cap"
import { readPostCounts } from "@/server/social/post-counts"
import { readToday } from "@/server/social/today"
import { readMediumCounts } from "@/server/social/medium/module"
import { readLinkedinCounts } from "@/server/social/linkedin/module"
import { readXCounts } from "@/server/social/x/module"
import { PAGE_MAX_LENGTH } from "@/lib/notes/page-body"
import { PROJECT_DESCRIPTION_MOVED } from "@/lib/social/project-description"
import { AI_CAP_MAX_DOLLARS } from "@/lib/social/spend-cap"
import {
  listPromoThreads,
  queuePromoThreadReads,
  type PromoThreadRow,
} from "@/server/social/reddit/promo-threads"
import { NETWORKS, type Network } from "@/lib/social/networks"
import type { ProjectDeleteImpact } from "@/lib/content-app/project-delete-words"
import { pictureCropSchema, recordPictureUrlSchema, type PictureCrop } from "@/lib/content-app/record-picture"
import { passReaderWritten } from "@/lib/social/refusal-words"

import { createErrorMessage } from "../error-message"

export type { ProjectAccount, ProjectRow, ProjectView, PromoThreadRow }

/**
 * The Projects dashboards' endpoints: the table of every project, one
 * project with its accounts, and putting accounts in and taking them out. Keywords and posts
 * are in `reddit/keywords.ts`, and writing and sending in `reddit/drafts.ts`.
 * Admin only, like every Reddit endpoint.
 */

export const getProjectErrorMessage = passReaderWritten(createErrorMessage(
  {
    "needs a name": "Give the project a name first.",
    "not one of your uploaded images": "That image is not one of your uploaded images. Pick or upload it again.",
    "project does not exist": "That project is not there any more. Reload the page.",
    "account is not there any more": "That account is not there any more. Reload the page.",
    "already in another project": "That account is already in another project. An account belongs to one project only.",
    "found no posts yet": "This project has found no posts yet, so there are no subreddits to look in. Run a keyword first.",
    "There is no reader browser": "Pick a reader browser first, in the ⋮ of Projects, under Behaviour. The look runs in it.",
    "can't use that network": "Content can't use that network yet.",
    "description only": "You can change the description only.",
    "description is locked": "The description is locked. Unlock it from the project's ⋮ menu first.",
    "Keep it under": "The description is too long. Keep it under 4,000 letters.",
    "changed somewhere else": PROJECT_DESCRIPTION_MOVED,
  },
  "Something went wrong with the project. Check your connection and try again."
))

/**
 * The refusal to delete a project names the project and how many accounts and
 * keywords it still holds, so it passes through as it is.
 */
export function getDeleteProjectErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : ""
  return message.includes("still holds") ? message : getProjectErrorMessage(error)
}

/**
 * Adding a network the project already uses, or taking one off that still
 * holds accounts or keywords, names the project and the network, so those
 * pass through as they are.
 */
export function getNetworkErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : ""
  return message.includes("still holds") || message.includes("already uses") ? message : getProjectErrorMessage(error)
}

const rowsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<ProjectRow[]> => {
    // A new account's first look makes the sample project, once (`workspace/docs/content-app.md`).
    await ensureSampleContentProject(context.user.id)
    // A research or video row made outside a project's page is a project too.
    await adoptLooseParts(context.user.id)
    return listProjectRows(context.user.id)
  })

/** Every project with its counts, for the Projects table dashboard. */
export function loadProjectRows() {
  return rowsFn()
}

const deleteManyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: z.array(z.string().min(1)).min(1).max(200) }))
  .handler(async ({ context, data }) => deleteProjects(context.user.id, data.ids))

/** Deletes the empty ones and answers with why each of the rest was kept. */
export function removeProjects(ids: string[]) {
  return deleteManyFn({ data: { ids } })
}

const viewFn = createServerFn({ method: "GET" })
  .middleware([editorGet])
  .inputValidator(z.object({ projectId: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<ProjectView> => {
    const actor = await actorFor(context.caller, data.projectId)
    const view = await readProjectView(actor.userId, data.projectId)
    // What waits on Commenting's rows: strong posts and replies to answer.
    // Every count is this project's alone, so a guest sees them too.
    const networkCounts: ProjectView["networkCounts"] = {}
    if (view.project.networks.includes("reddit")) {
      const today = await readToday(actor.userId, data.projectId)
      networkCounts.reddit = today.posts.length + today.replies.reduce((sum, reply) => sum + reply.toAnswer, 0)
    }
    if (view.project.networks.includes("medium")) {
      const counts = await readMediumCounts(actor.userId, data.projectId)
      networkCounts.medium = counts.strong + counts.toAnswer
    }
    if (view.project.networks.includes("x")) {
      const counts = await readXCounts(actor.userId, data.projectId)
      networkCounts.x = counts.strong + counts.toAnswer
    }
    if (view.project.networks.includes("linkedin")) {
      const counts = await readLinkedinCounts(actor.userId, data.projectId)
      networkCounts.linkedin = counts.strong + counts.toAnswer + counts.invites
    }
    // What needs you on the project's own rows: failed posts and drafts.
    const postCounts = await readPostCounts(actor.userId, data.projectId, view.project.networks)
    const counted = { ...view, networkCounts, postCounts }
    return actor.guest ? guestProjectView(counted, data.projectId) : counted
  })

/** One project with its accounts, best to comment from first, and what the queue is doing. */
export function loadProject(projectId: string) {
  return viewFn({ data: { projectId } })
}

const createFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      name: z.string().max(120),
      networks: z.array(z.enum(NETWORKS)).max(NETWORKS.length),
      commenting: z.array(z.enum(COMMENTING_NETWORKS)).max(COMMENTING_NETWORKS.length),
    })
  )
  .handler(async ({ context, data }): Promise<{ id: string }> => ({
    id: await createProject(context.user.id, data.name, undefined, data.networks, data.commenting),
  }))

/** Makes a project using the networks ticked in the New project popover, commenting on those ticked under Commenting. */
export function makeProject(name: string, networks: Network[], commenting: CommentingNetwork[]) {
  return createFn({ data: { name, networks, commenting } })
}

const commentingFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ projectId: z.string().min(1), network: z.enum(COMMENTING_NETWORKS), on: z.boolean() }))
  .handler(async ({ context, data }): Promise<CommentingNetwork[]> =>
    setProjectCommenting(context.user.id, data.projectId, data.network, data.on)
  )

/** Switches commenting on one network of a project on or off, from the ⋮'s Networks tab. */
export function switchProjectCommenting(projectId: string, network: CommentingNetwork, on: boolean) {
  return commentingFn({ data: { projectId, network, on } })
}

const duplicateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ projectId: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<{ id: string }> => ({
    id: await duplicateProject(context.user.id, data.projectId),
  }))

/** Duplicate in a project's ⋮: a copy of its page, networks and keywords, never its accounts. */
export function copyProject(projectId: string) {
  return duplicateFn({ data: { projectId } })
}

const networkFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ projectId: z.string().min(1), network: z.enum(NETWORKS), use: z.boolean() }))
  .handler(async ({ context, data }): Promise<void> =>
    data.use
      ? addProjectNetwork(context.user.id, data.projectId, data.network)
      : removeProjectNetwork(context.user.id, data.projectId, data.network)
  )

const arrangeNetworksFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      projectId: z.string().min(1),
      order: z.array(z.enum(NETWORKS)).max(NETWORKS.length),
      hidden: z.array(z.enum(NETWORKS)).max(NETWORKS.length),
    })
  )
  .handler(async ({ context, data: { projectId, ...input } }): Promise<void> =>
    arrangeProjectNetworks(context.user.id, projectId, input)
  )

/** Saves Promote's tab order and the networks it leaves out, from the project's ⋮. */
export function arrangeNetworks(projectId: string, input: { order: Network[]; hidden: Network[] }) {
  return arrangeNetworksFn({ data: { projectId, ...input } })
}

/** Adds a network to a project, or with `use` false takes it off. */
export function setProjectNetwork(projectId: string, network: Network, use: boolean) {
  return networkFn({ data: { projectId, network, use } })
}

const updateFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(
    z.object({
      projectId: z.string().min(1),
      name: z.string().max(120).optional(),
      // The project's description as JSON text: its words and "/" blocks.
      // The server cleans it to what a page
      // may hold whatever the browser sent, and checks its length as it saves.
      page: z.string().max(PAGE_MAX_LENGTH).optional(),
      // The page the editor started from, as the server last gave it, so a
      // stale copy is refused rather than written over what is stored.
      base: z.string().max(PAGE_MAX_LENGTH).optional(),
    })
  )
  .handler(async ({ context, data: { projectId, ...input } }): Promise<{ page: string | null }> => {
    const actor = await actorFor(context.caller, projectId)
    // A guest works the project and may rewrite what it makes, never its name.
    if (actor.guest) guestOnlyDescription(input)
    return updateProject(actor.userId, projectId, input)
  })

/** Saves the name or the project's page as it is typed. */
export function saveProject(data: {
  projectId: string
  name?: string
  page?: string
  base?: string
}) {
  return updateFn({ data })
}

const pinFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ projectId: z.string().min(1), pinned: z.boolean() }))
  .handler(async ({ context, data }): Promise<void> => setProjectPinned(context.user.id, data.projectId, data.pinned))

/** Pins a project, which puts it first in the Projects table, or with `pinned` false unpins it. */
export function pinProject(projectId: string, pinned: boolean) {
  return pinFn({ data: { projectId, pinned } })
}

const pictureFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({ projectId: z.string().min(1), url: recordPictureUrlSchema, crop: pictureCropSchema.nullable() })
  )
  .handler(async ({ context, data }): Promise<void> =>
    setProjectPicture(context.user.id, data.projectId, { url: data.url, crop: data.crop })
  )

/** Sets the project's own picture and the square of it that shows; an empty address takes it off. The owner's alone. */
export function saveProjectPicture(projectId: string, picture: { url: string; crop: PictureCrop | null }) {
  return pictureFn({ data: { projectId, ...picture } })
}

const picturesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => listProjectPictures(context.user.id))

/** Every project's name and picture, for the pickers, the Overview and the tables that name a project. */
export function loadProjectPictures() {
  return picturesFn()
}

const lockFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ projectId: z.string().min(1), locked: z.boolean() }))
  .handler(async ({ context, data }): Promise<void> =>
    setProjectDescriptionLocked(context.user.id, data.projectId, data.locked)
  )

/** Lock description, or with `locked` false Unlock description. The owner's alone. */
export function lockProjectDescription(projectId: string, locked: boolean) {
  return lockFn({ data: { projectId, locked } })
}

const aiCapFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({ projectId: z.string().min(1), capCents: z.number().int().min(0).max(AI_CAP_MAX_DOLLARS * 100).nullable() })
  )
  .handler(async ({ context, data }): Promise<void> => setProjectAiCap(context.user.id, data.projectId, data.capCents))

/** AI spend cap in the project's ⋮: the most its AI may cost a month, in whole cents, or null for none. */
export function saveProjectAiCap(projectId: string, capCents: number | null) {
  return aiCapFn({ data: { projectId, capCents } })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ projectId: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<void> => deleteProject(context.user.id, data.projectId))

export function removeProject(projectId: string) {
  return deleteFn({ data: { projectId } })
}

const deleteImpactFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ ids: z.array(z.string().min(1)).min(1).max(500) }))
  .handler(async ({ context, data }): Promise<ProjectDeleteImpact> => projectDeleteImpact(context.user.id, data.ids))

/** What goes when these projects are deleted, and which can't be, read before the question is asked. */
export function loadProjectDeleteImpact(ids: string[]) {
  return deleteImpactFn({ data: { ids } })
}

const pauseFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ projectId: z.string().min(1), paused: z.boolean() }))
  .handler(async ({ context, data }): Promise<void> =>
    setProjectPaused(context.user.id, data.projectId, data.paused)
  )

/**
 * Pauses a whole project, or with `paused` false resumes it. None of its
 * accounts posts, warms up or takes a health reading while it is paused.
 */
export function pauseProject(projectId: string, paused: boolean) {
  return pauseFn({ data: { projectId, paused } })
}

const pauseNetworkFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ projectId: z.string().min(1), network: z.enum(NETWORKS), paused: z.boolean() }))
  .handler(async ({ context, data }): Promise<void> => {
    await setProjectNetworkPaused(context.user.id, data.projectId, data.network, data.paused)
  })

/**
 * Pauses one network of a project, or with `paused` false resumes it. Its
 * accounts there stop posting and warming up; the rest of the project runs.
 */
export function pauseProjectNetwork(projectId: string, network: Network, paused: boolean) {
  return pauseNetworkFn({ data: { projectId, network, paused } })
}

const pauseCommentingFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ projectId: z.string().min(1), network: z.enum(NETWORKS), paused: z.boolean() }))
  .handler(async ({ context, data }): Promise<void> => {
    await setProjectCommentingPaused(context.user.id, data.projectId, data.network, data.paused)
  })

/**
 * Pauses commenting on one network of a project, or with `paused` false
 * resumes it, from the ⋮ of one of its keywords. Comments, answers and
 * connection requests wait; the project's own posts keep going out.
 */
export function pauseProjectCommenting(projectId: string, network: Network, paused: boolean) {
  return pauseCommentingFn({ data: { projectId, network, paused } })
}

const threadsFn = createServerFn({ method: "GET" })
  .middleware([editorGet])
  .inputValidator(z.object({ projectId: z.string().min(1) }))
  .handler(async ({ context, data }) =>
    listPromoThreads((await actorFor(context.caller, data.projectId)).userId, data.projectId)
  )

/** The project's subreddits with a self-promotion thread found, and how many looks are on their way. */
export function loadPromoThreads(projectId: string) {
  return threadsFn({ data: { projectId } })
}

const lookFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ projectId: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<{ queued: number }> => ({
    queued: await queuePromoThreadReads((await actorFor(context.caller, data.projectId)).userId, data.projectId),
  }))

/** Looks for the self-promotion thread in each of the project's subreddits, in the reader browser. */
export function lookForPromoThreads(projectId: string) {
  return lookFn({ data: { projectId } })
}

const addAccountFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ projectId: z.string().min(1), accountId: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<void> =>
    addAccountToProject(context.user.id, data.projectId, data.accountId)
  )

export function putAccountInProject(projectId: string, accountId: string) {
  return addAccountFn({ data: { projectId, accountId } })
}

const removeAccountFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ accountId: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<void> =>
    removeAccountFromProject(context.user.id, data.accountId)
  )

export function takeAccountOutOfProject(accountId: string) {
  return removeAccountFn({ data: { accountId } })
}

const oldCommentsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ commentId: z.string().min(1).max(40).nullable() }))
  .handler(async ({ context, data }): Promise<{ projectId: string | null }> => ({
    projectId: await projectForOldComments(context.user.id, data.commentId),
  }))

/**
 * Which project `/admin/comments` opens now, or null for the Projects table.
 * That address only sends on.
 */
export function findProjectForOldComments(commentId: string | null = null) {
  return oldCommentsFn({ data: { commentId } })
}
