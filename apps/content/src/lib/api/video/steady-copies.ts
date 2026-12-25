import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { editorPost } from "@/server/video/editor-guards"
import { kickVideoMediaWorker } from "@/server/video/media-workers"
import { actorForMedia } from "@/server/video/project-guests"
import { requestOwnedSteadyCopy, type SteadyCopyState } from "@/server/video/steady-copies"
import { GRAIN_STRENGTHS } from "@/lib/video/grain-clean"
import { STEADY_ONLY, type CopyKind, type SteadySpan } from "@/lib/video/steady-span"

export type { SteadyCopyState }

// Past a day of footage is not a real clip: an integer column holds it with room to spare.
const MAX_SPAN_END_MS = 24 * 60 * 60 * 1000

/**
 * A clip's Steady switch (steady-shaky-footage.md): where the steadied copy
 * of the part of its video it plays stands, asking for it the first time. Clean up grain asks the
 * same for its own copy (clean-up-grain.md). A guest sent from Project is answered for their
 * project's files, as cleaned sound is.
 */
const requestSteadyCopyFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(
    z.object({
      mediaId: z.string().min(1).max(36),
      // The part of the file the clip plays (steady-span.ts); none for the whole file.
      span: z
        .object({ fromMs: z.number().int().min(0).max(MAX_SPAN_END_MS), toMs: z.number().int().min(1).max(MAX_SPAN_END_MS) })
        .refine((span) => span.toMs > span.fromMs)
        .nullable(),
      retry: z.boolean().optional(),
      // What the copy is for. A page left open from before grain sends none, and means a steadied one.
      kind: z
        .object({ steady: z.boolean(), grain: z.enum(GRAIN_STRENGTHS).nullable() })
        .refine((kind) => kind.steady || kind.grain !== null)
        .default(STEADY_ONLY),
    })
  )
  .handler(async ({ data, context }) => {
    const { userId } = await actorForMedia(context.caller, data.mediaId)
    const state = await requestOwnedSteadyCopy(userId, data.mediaId, data.span, { retry: data.retry, kind: data.kind })
    if (state.status === "preparing") kickVideoMediaWorker()
    return state
  })

export function requestSteadyCopy(mediaId: string, span: SteadySpan | null, kind: CopyKind, retry = false) {
  return requestSteadyCopyFn({ data: { mediaId, span, kind, retry } })
}
