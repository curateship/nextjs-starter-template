import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { adminGet, adminPost } from "@/server/guards"
import { TRIM_REFUSALS } from "@/lib/video/trim-to-used"
import { startTrim, trimPlan, type TrimPlan } from "@/server/video/trim-to-used"

export type { TrimPlan }

/**
 * Trim to what's used, in a video's ⋮ (`workspace/docs/trim-to-used.md`).
 * The owner's alone: it deletes footage for good, so a guest sent from
 * Project never sees it.
 */
const input = z.object({ videoId: z.string().min(1).max(36) })

const planFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(input)
  .handler(async ({ data, context }) => {
    return trimPlan(context.user.id, data.videoId)
  })

const startFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(input)
  .handler(async ({ data, context }) => {
    await startTrim(context.user.id, data.videoId)
    return { ok: true as const }
  })

/** What a trim would cut and free, file by file. */
export function loadTrimPlan(videoId: string) {
  return planFn({ data: { videoId } })
}

/** The press in the window: the worker cuts, and the bell says when it is done. */
export function startTrimToUsed(videoId: string) {
  return startFn({ data: { videoId } })
}

export function getTrimErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  return TRIM_REFUSALS.includes(message) ? message : "The trim could not start. Try again."
}
