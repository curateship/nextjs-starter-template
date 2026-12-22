import { createFileRoute } from "@tanstack/react-router"

import { findCurrentUser, requireAdmin } from "@/server/auth/security"
import { resumeOf } from "@/server/jobs/applications"
import { ownerMayOpenJob } from "@/server/jobs/owner-jobs"
import { openResume } from "@/server/jobs/resumes"
import { findWorkspaceIdForRequest } from "@/server/workspaces/for-request"

/**
 * One applicant's résumé (task jobs/01, Part 10), for an admin of the site the
 * job is on and for the owner who posted that job. Anybody else is told there
 * is no such file, so nobody can find out which ids are real.
 *
 * The file lies locked in storage and is opened here. It is always a
 * download, typed as bytes, so nothing in it can run in the page, and no
 * cache may keep it.
 */
const notFound = () => Response.json({ detail: "File not found" }, { status: 404 })

async function resumeForCaller(applicationId: string) {
  const user = await findCurrentUser().catch(() => null)
  if (!user) return null
  const admin = await requireAdmin().catch(() => null)
  // The site the dashboard lists applications from, found the same way.
  const workspaceId = admin ? await findWorkspaceIdForRequest(admin.id) : null
  if (workspaceId) {
    const file = await resumeOf({ id: applicationId, workspaceId })
    if (file) return file
  }
  const file = await resumeOf({ id: applicationId })
  return file && (await ownerMayOpenJob(user.id, file.jobId)) ? file : null
}

export const Route = createFileRoute("/api/v1/jobs/resumes/$applicationId")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        if (!/^[A-Za-z0-9-]{1,36}$/.test(params.applicationId)) return notFound()
        const file = await resumeForCaller(params.applicationId)
        if (!file) return notFound()
        try {
          const bytes = await openResume(file.path)
          const name = file.name.replace(/[^\x20-\x7e]|["\\]/g, "") || "resume"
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
          console.warn(`[directory jobs] a résumé could not be opened: ${String(error)}`)
          return Response.json({ detail: "The file could not be opened." }, { status: 502 })
        }
      },
    },
  },
})
