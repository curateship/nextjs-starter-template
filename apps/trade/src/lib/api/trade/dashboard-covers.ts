import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { coverImagesSchema, coverSchema } from "@/lib/notes/page-cover"
import { adminPost } from "@/server/guards"
import { setCoverEverywhere } from "@/server/trade/dashboard-covers"

const saveCoverEverywhereFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ coverUrl: coverSchema, coverImages: coverImagesSchema }))
  .handler(({ context, data }) =>
    setCoverEverywhere(context.user.id, { coverUrl: data.coverUrl || null, coverImages: data.coverImages })
  )

/** "Use on every dashboard", under the pictures of Cover photo in the left ⋮. Bots and Copy trade are admins only, and so is this. */
export const COVER_EVERYWHERE = {
  description: "Trade, Bots and Copy trade all get this cover, in place of the one each has now.",
  work: (cover: { coverUrl: string | null; coverImages: string[] }) => saveCoverEverywhereFn({ data: cover }),
}
