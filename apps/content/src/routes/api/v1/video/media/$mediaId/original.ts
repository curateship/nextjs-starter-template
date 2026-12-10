import { createFileRoute } from "@tanstack/react-router"

import { findCurrentUser } from "@/server/auth/security"
import { getOwnedMedia } from "@/server/media/library"
import { freedMediaIds } from "@/server/video/freed-originals"
import { streamPrivateR2Object } from "@/server/video/r2-response"

/**
 * One of your own originals as a download with its own name, for Download in
 * the Free up space window, so the raw footage can be kept on a Mac or a
 * drive before it is deleted (free-up-space.md, Part 18). Ranges are passed
 * through, so a broken download of a 20GB file can pick up again. An original
 * already deleted answers 404.
 */
export const Route = createFileRoute("/api/v1/video/media/$mediaId/original")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const user = await findCurrentUser()
        if (!user) return Response.json({ detail: "Missing Custom Shell session" }, { status: 401 })
        let media
        try {
          media = await getOwnedMedia(user.id, params.mediaId)
        } catch {
          return Response.json({ detail: "Media not found" }, { status: 404 })
        }
        if (media.fileType !== "video" || (await freedMediaIds([media.id])).size) {
          return Response.json({ detail: "The original is not here any more" }, { status: 404 })
        }
        const response = await streamPrivateR2Object({
          storagePath: media.storagePath,
          contentType: media.mimeType || "video/mp4",
          range: request.headers.get("Range"),
          cacheControl: "private, no-store",
        })
        if (response.ok || response.status === 206) {
          response.headers.set("Content-Disposition", `attachment; filename="${downloadName(media.originalName)}"`)
        }
        return response
      },
    },
  },
})

/** The file's own name, with anything a header or a file system would argue about replaced. */
function downloadName(name: string) {
  return name.replace(/[^\w \-.]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "original.mp4"
}
