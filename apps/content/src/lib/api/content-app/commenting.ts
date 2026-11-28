import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { readToLookCounts } from "@/server/content-app/commenting-counts"
import { adminGet } from "@/server/guards"
import type { CommentingNetwork } from "@/lib/social/sides"

import { createErrorMessage } from "../error-message"

export const getCommentingErrorMessage = createErrorMessage({}, "The commenting figures could not be read. Please try again.")

const toLookFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ projectId: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<Record<CommentingNetwork, number>> => readToLookCounts(context.user.id, data.projectId))

/** How many of a project's posts wait on each network's To look at, for the Commenting block's rows. */
export function loadToLookCounts(projectId: string) {
  return toLookFn({ data: { projectId } })
}
