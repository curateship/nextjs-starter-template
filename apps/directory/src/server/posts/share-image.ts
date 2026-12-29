import { listingShareImageVersion, renderListingShareImage } from "@/lib/directory/listing-share-image"
import { postShareImagePath } from "@/lib/posts/post-paths"
import type { enforceRateLimit } from "@/server/auth/rate-limit"
import type { CustomShellDb } from "@/server/db"
import type { VisitorSite } from "@/server/directory/public"
import { publicShareImageResponse, type DrawShareImage } from "@/server/directory/share-image"
import { postShareInputFor } from "@/server/posts/public"

/**
 * The drawn picture for sharing a post with no cover, at
 * /posts/share-image/<address> (task posts/01, Part 24): a listing's card, with
 * the post's title. Drawn only while the Posts page is open to everyone.
 */
export function postShareImageResponse(input: {
  request: Request
  site: VisitorSite | null
  slug: string
  requestAddress: string
  database?: CustomShellDb
  limit?: typeof enforceRateLimit
  draw?: DrawShareImage
}): Promise<Response> {
  const draw = input.draw ?? renderListingShareImage
  return publicShareImageResponse({
    ...input,
    kind: "post",
    path: postShareImagePath,
    read: async (site, slug, database) => {
      const card = await postShareInputFor(site, slug, database)
      return card ? { svg: draw(card), version: listingShareImageVersion(card) } : null
    },
  })
}
