import * as React from "react"
import { createFileRoute, useNavigate } from "@tanstack/react-router"

import type { SaveStatus } from "@/components/shell/sticky-header/sticky-header"
import { ProjectGuestProvider } from "@/components/video-editor/project-guest"
import { ProjectGuestNotice } from "@/components/video-editor/project-guest-notice"
import { ThumbnailStudio } from "@/components/video-thumbnails/thumbnail-studio"
import { getProjectGuestErrorMessage, loadProjectGuest } from "@/lib/api/video/project-guests"
import { readThumbnailSearch } from "@/lib/video/thumbnail-search"

/**
 * The Thumbnail editor for a guest sent from Project
 * (`workspace/docs/video-project-guests.md`; Tyler, 3 Dec 2026: "Keep it for
 * guests"), reached from "Make a thumbnail from this frame" on their video
 * editor's player bar. It sits
 * outside `/admin` as their video editor does, and every server call checks
 * the guest's project again.
 */
export const Route = createFileRoute("/guest/thumbnails/$projectId")({
  validateSearch: readThumbnailSearch,
  loader: async ({ params }) => ({ guest: await loadProjectGuest(params.projectId) }),
  head: () => ({ meta: [{ title: "Thumbnails" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: GuestThumbnailsRoute,
  errorComponent: ({ error }) => (
    <ProjectGuestNotice title="These thumbnails can't be opened" text={getProjectGuestErrorMessage(error)} />
  ),
})

const SAVE_WORDS: Record<string, string> = { saving: "Saving…", saved: "Saved" }

function GuestThumbnailsRoute() {
  const { guest } = Route.useLoaderData()
  const { projectId } = Route.useParams()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: "/guest/thumbnails/$projectId" })
  const [saveStatus, setSaveStatus] = React.useState<SaveStatus | null>(null)
  const saveWords = typeof saveStatus === "string" ? SAVE_WORDS[saveStatus] : undefined
  // The moment the player bar sent: made into a thumbnail once, then dropped from the address.
  const startFrame = React.useMemo(
    () => (search.frame !== undefined && search.shape ? { ms: search.frame, shape: search.shape } : undefined),
    [search.frame, search.shape]
  )
  const dropFrame = React.useCallback(() => {
    void navigate({ search: (previous) => ({ ...previous, frame: undefined, shape: undefined }), replace: true })
  }, [navigate])
  return (
    <ProjectGuestProvider value={{ name: guest.name, projectId }}>
      <div className="flex h-svh min-h-0 flex-col gap-2 bg-muted/60 p-2 md:gap-3 md:p-3">
        <header className="flex items-center justify-between gap-3 px-1 text-sm">
          <p className="min-w-0 truncate text-muted-foreground">
            Editing as <span className="font-medium text-foreground">{guest.name}</span> via Project
          </p>
          <p aria-live="polite" className="shrink-0 text-muted-foreground">
            {saveWords ?? ""}
          </p>
        </header>
        <ThumbnailStudio
          // A new project starts afresh: its list, open thumbnail and board are another project's otherwise.
          key={projectId}
          projectId={projectId}
          projectName="Thumbnails"
          startId={search.thumbnail}
          startVideoId={search.video}
          startFrame={startFrame}
          onStartFrameUsed={dropFrame}
          backTo={null}
          guestBack={{ projectId, videoId: search.video }}
          reportSaveStatus={setSaveStatus}
        />
      </div>
    </ProjectGuestProvider>
  )
}
