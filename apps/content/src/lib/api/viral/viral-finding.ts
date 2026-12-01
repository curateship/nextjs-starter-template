import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { CREATOR_PLATFORMS } from "@/lib/viral/creators"
import { adminGet, adminPost } from "@/server/guards"
import { loadVideoComments, queueVideoComments, type ViralComments } from "@/server/viral/comments"
import { requireOwnedViralProject } from "@/server/viral/projects"
import { findSameIdea, loadSameIdea, type SameIdeaView } from "@/server/viral/same-idea"
import { markVideoSeen } from "@/server/viral/seen"

/**
 * Finding winners: the New mark, Top comments and "same idea, other creators"
 * (`workspace/docs/ig-research.md`).
 * Admin only, like every Viral door. The owner comes from the session, never
 * from the request, and every project id is checked to be theirs.
 */

export type { SameIdeaView, ViralComments }

const id = z.string().min(1).max(36)
const videoRef = z.object({
  platform: z.enum(CREATOR_PLATFORMS),
  platformVideoId: z.string().min(1).max(100),
})

const seenFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(videoRef)
  .handler(async ({ data, context }) => {
    await markVideoSeen(context.user.id, data)
  })

/** The video was opened on the right panel: its New mark clears for this person. */
export function markViralVideoSeenFn(video: z.infer<typeof videoRef>) {
  return seenFn({ data: video })
}

const commentsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(videoRef.extend({ projectId: id }))
  .handler(async ({ data, context }): Promise<ViralComments> => {
    const project = await requireOwnedViralProject(context.user.id, data.projectId)
    return loadVideoComments(context.user.id, { ...data, sample: project.isSample })
  })

/** What the Top comments card shows now: the kept comments, or Read comments. Never reads Instagram. */
export function loadVideoCommentsFn(input: z.infer<typeof videoRef> & { projectId: string }) {
  return commentsFn({ data: input })
}

const readCommentsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(videoRef.extend({ projectId: id }))
  .handler(async ({ data, context }): Promise<ViralComments> => {
    const project = await requireOwnedViralProject(context.user.id, data.projectId)
    return queueVideoComments(context.user.id, data.projectId, { ...data, sample: project.isSample })
  })

/** Read comments, pressed (Tyler, 30 Nov 2026: "On a press"): one read on a reading account. */
export function readVideoCommentsFn(input: z.infer<typeof videoRef> & { projectId: string }) {
  return readCommentsFn({ data: input })
}

const keptSameIdeaFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(videoRef.extend({ projectId: id }))
  .handler(async ({ data, context }): Promise<SameIdeaView | null> =>
    loadSameIdea(context.user.id, data.projectId, data)
  )

/** The last "same idea" search for this video in this project, or null. Spends nothing. */
export function loadSameIdeaFn(input: z.infer<typeof videoRef> & { projectId: string }) {
  return keptSameIdeaFn({ data: input })
}

const sameIdeaFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(videoRef.extend({ projectId: id }))
  .handler(async ({ data, context }): Promise<SameIdeaView> => findSameIdea(context.user.id, data.projectId, data))

/** Asks the AI for one search line, about 1 cent, and queues it as a read on a reading account. */
export function findSameIdeaFn(input: z.infer<typeof videoRef> & { projectId: string }) {
  return sameIdeaFn({ data: input })
}
