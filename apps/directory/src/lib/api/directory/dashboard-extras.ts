import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { coverImagesSchema, coverSchema } from "@/lib/notes/page-cover"
import { setCoverEverywhere } from "@/server/directory/dashboard-pages"
import { adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/** What the eight content dashboards share: one cover for all of them. */

const coverFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ coverUrl: coverSchema, coverImages: coverImagesSchema }))
  .handler(async ({ data, context }) =>
    setCoverEverywhere(await workspaceIdForRequest(context.user.id), {
      coverUrl: data.coverUrl || null,
      coverImages: data.coverImages,
    })
  )

export function saveCoverEverywhere(cover: { coverUrl: string | null; coverImages: string[] }) {
  return coverFn({ data: cover })
}
