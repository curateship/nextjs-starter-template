import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { FREE_UP_REFUSALS, type VideoFreeUpPlan } from "@/lib/video/free-up-space"
import { adminGet, adminPost } from "@/server/guards"
import { freeUpPlans, freeUpSizes, startFreeUp, undoFreeUp } from "@/server/video/free-up-space"

export type { VideoFreeUpPlan }

/**
 * Free up space (`workspace/docs/free-up-space.md`): a video's ⋮, a project's
 * ⋮, ticked videos on a project's Content and Settings → Storage. The owner's
 * alone, as Trim to what's used is: it deletes files for good, so a guest
 * sent from Project never sees it, and every read is of the asker's own
 * videos.
 */
const id = z.string().min(1).max(36)
const scope = z.union([
  z.object({ videoIds: z.array(id).min(1).max(200) }),
  z.object({ projectId: id }),
  z.object({ posted: z.literal(true) }),
])
export type FreeUpScopeInput = z.infer<typeof scope>

const planFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ scope }))
  .handler(async ({ data, context }) => freeUpPlans(context.user.id, data.scope))

const startFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ scope, includeShared: z.boolean(), timeZone: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => startFreeUp(context.user.id, data.scope, { includeShared: data.includeShared, timeZone: data.timeZone }))

const undoFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ videoId: id }))
  .handler(async ({ data, context }) => {
    await undoFreeUp(context.user.id, data.videoId)
    return { ok: true as const }
  })

const sizesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ videoIds: z.array(id).max(200) }))
  .handler(async ({ data, context }) => freeUpSizes(context.user.id, data.videoIds))

/** What a press would delete and free, video by video. */
export function loadFreeUpPlans(input: FreeUpScopeInput) {
  return planFn({ data: { scope: input } })
}

/** The press in the window. The worker makes the 720p copies, then waits a day before it deletes. */
export function startFreeingUpSpace(input: FreeUpScopeInput, includeShared: boolean) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
  return startFn({ data: { scope: input, includeShared, timeZone } })
}

/** Undo, while the press prepares or waits its day. */
export function undoFreeingUpSpace(videoId: string) {
  return undoFn({ data: { videoId } })
}

/** About how much each video would free, for Biggest first. */
export function loadFreeUpSizes(videoIds: string[]) {
  return sizesFn({ data: { videoIds } })
}

export function getFreeUpErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  return FREE_UP_REFUSALS.includes(message) ? message : "Free up space could not start. Try again."
}
