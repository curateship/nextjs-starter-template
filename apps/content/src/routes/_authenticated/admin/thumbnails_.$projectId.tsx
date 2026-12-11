import * as React from "react"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { leaveIfReturnFailed } from "@/components/content-app/coming-back"

import { routeErrorComponent } from "@/components/shell/route-error"
import { useShellRuntime } from "@/components/shell/shell-layout"
import { ThumbnailStudio } from "@/components/video-thumbnails/thumbnail-studio"
import { loadEditorProject } from "@/lib/api/content-app/projects"
import { getThumbnailErrorMessage } from "@/lib/api/video/thumbnails"
import { readThumbnailSearch } from "@/lib/video/thumbnail-search"

/**
 * One project's thumbnails in the Thumbnail editor (`workspace/docs/thumbnails.md`),
 * or the No project's (`editors-block.md`). `?thumbnail=` names the one open,
 * `?video=` the video it was opened for from the video editor, and
 * `?frame=&shape=` the moment its player bar sent to make a thumbnail from.
 */
export const Route = createFileRoute("/_authenticated/admin/thumbnails_/$projectId")({
  validateSearch: readThumbnailSearch,
  // The project's name and where the back arrow goes; the thumbnails themselves are read by the editor.
  loader: async ({ params, location }) => ({
    backTo: await loadEditorProject(params.projectId).catch((error: unknown) => leaveIfReturnFailed(error, location.href)),
  }),
  head: ({ loaderData }) => ({ meta: [{ title: loaderData?.backTo ? `${loaderData.backTo.name} thumbnails` : "Thumbnails" }] }),
  component: ThumbnailsRoute,
  errorComponent: routeErrorComponent(getThumbnailErrorMessage),
})

function ThumbnailsRoute() {
  const { backTo } = Route.useLoaderData()
  const { projectId } = Route.useParams()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: "/admin/thumbnails/$projectId" })
  const { reportSaveStatus } = useShellRuntime()
  // The open thumbnail is kept in the address, so a reload and a pasted link open it again.
  const keepOpen = React.useCallback(
    (id: string | null) => {
      void navigate({ search: (previous) => ({ ...previous, thumbnail: id ?? undefined }), replace: true })
    },
    [navigate]
  )
  const startFrame = React.useMemo(
    () => (search.frame !== undefined && search.shape ? { ms: search.frame, shape: search.shape } : undefined),
    [search.frame, search.shape]
  )
  const dropFrame = React.useCallback(() => {
    void navigate({ search: (previous) => ({ ...previous, frame: undefined, shape: undefined }), replace: true })
  }, [navigate])
  return (
    <ThumbnailStudio
      // A new project starts afresh: its list, open thumbnail and board are another project's otherwise.
      key={projectId}
      projectId={projectId}
      projectName={backTo?.name ?? "Thumbnails"}
      startId={search.thumbnail}
      startVideoId={search.video}
      startFrame={startFrame}
      onStartFrameUsed={dropFrame}
      backTo={backTo}
      onOpenChange={keepOpen}
      reportSaveStatus={reportSaveStatus}
    />
  )
}
