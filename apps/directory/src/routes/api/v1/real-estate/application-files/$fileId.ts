import { createFileRoute } from "@tanstack/react-router"

import { findCurrentUser, requireAdmin } from "@/server/auth/security"
import { openResume } from "@/server/jobs/resumes"
import { ownerRealEstateSite } from "@/server/real-estate/owner-real-estate"
import { rentalFileOf } from "@/server/real-estate/rental-applications"
import { findWorkspaceIdForRequest } from "@/server/workspaces/for-request"

/**
 * One file of a rental application (task real-estate/01, Part 37), for an
 * admin of the site the property is on and for the agent who posted that
 * property while their claim is approved. Anybody else is told there is no
 * such file, so nobody can find out which ids are real.
 *
 * The file lies locked in storage and is opened here, the way a résumé is
 * (`src/routes/api/v1/jobs/resumes/`). It is always a download, typed as
 * bytes, so nothing in it can run in the page, and no cache may keep it.
 */
const notFound = () => Response.json({ detail: "File not found" }, { status: 404 })

async function fileForCaller(fileId: string) {
  const user = await findCurrentUser().catch(() => null)
  if (!user) return null
  const admin = await requireAdmin().catch(() => null)
  // The site the dashboard lists applications from, found the same way.
  const workspaceId = admin ? await findWorkspaceIdForRequest(admin.id) : null
  if (workspaceId) {
    const file = await rentalFileOf({ id: fileId, workspaceId })
    if (file) return file
  }
  const file = await rentalFileOf({ id: fileId })
  return file && (await ownerRealEstateSite(user.id, { propertyId: file.propertyId })) ? file : null
}

export const Route = createFileRoute("/api/v1/real-estate/application-files/$fileId")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        if (!/^[A-Za-z0-9-]{1,36}$/.test(params.fileId)) return notFound()
        const file = await fileForCaller(params.fileId)
        if (!file) return notFound()
        try {
          const bytes = await openResume(file.path)
          const name = file.name.replace(/[^\x20-\x7e]|["\\]/g, "") || "file"
          return new Response(bytes, {
            headers: {
              "Cache-Control": "private, no-store",
              "Content-Type": "application/octet-stream",
              "Content-Length": String(bytes.byteLength),
              "Content-Disposition": `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
              "Content-Security-Policy": "default-src 'none'; sandbox",
              "X-Content-Type-Options": "nosniff",
            },
          })
        } catch (error) {
          console.warn(`[directory real estate] an application's file could not be opened: ${String(error)}`)
          return Response.json({ detail: "The file could not be opened." }, { status: 502 })
        }
      },
    },
  },
})
