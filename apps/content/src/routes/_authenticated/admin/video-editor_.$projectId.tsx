import * as React from "react"
import { createFileRoute, redirect } from "@tanstack/react-router"
import { leaveIfReturnFailed } from "@/components/content-app/coming-back"
import { editorViewStorageKey, noteServerView } from "@/lib/video/editor-view-memory"
import { useEditorPersonKey } from "@/components/video-editor/project-guest"

import { EditorBackProvider } from "@/components/content-app/editor-back"
import { CaptionSettingsProvider } from "@/components/video-editor/caption-settings-context"
import { EditorProvider } from "@/components/video-editor/editor-provider"
import { EmptyProject } from "@/components/video-editor/empty-project"
import { ProjectSettingsProvider } from "@/components/video-editor/project-settings"
import { StudioEditor } from "@/components/video-editor/studio-editor"
import { useOpeningPanel } from "@/components/video-editor/use-opening-panel"
import { routeErrorComponent } from "@/components/shell/route-error"
import { useShellRuntime } from "@/components/shell/shell-layout"
import { archivedVideoPlace } from "@/lib/content-app/archived-place"
import { loadEditorProject } from "@/lib/api/content-app/projects"
import { loadEditorView, openVideo, rememberVideo } from "@/lib/api/video/project-videos"
import { getProjectErrorMessage } from "@/lib/api/video/projects"
import { loadCaptionSettings } from "@/lib/api/video/settings"
import { readVideoSearch } from "@/lib/video/project-video-search"

/**
 * One project in the editor, open on one of its videos
 * (`workspace/docs/project-videos.md`). `?video=` names the video; without
 * it the project opens on the video this person last had open, or its first.
 */
export const Route = createFileRoute(
  "/_authenticated/admin/video-editor_/$projectId"
)({
  validateSearch: readVideoSearch,
  // The Thumbnail section is the Thumbnail editor now (thumbnails.md), so an old link to it goes there.
  beforeLoad: ({ params, search }) => {
    if (search.thumbnails) {
      throw redirect({
        to: "/admin/thumbnails/$projectId",
        params: { projectId: params.projectId },
        search: search.video ? { video: search.video } : {},
        replace: true,
      })
    }
  },
  // Never open a video from a copy kept from an earlier visit. That copy
  // carries the version the video had then, so coming back to a video edited
  // since (switch to another video and back, or to Thumbnails and back) made
  // its first save look like another window's and locked the editor.
  gcTime: 0,
  loaderDeps: ({ search }) => ({ video: search.video }),
  // The caption look comes with the video, so every caption window opens on
  // the saved look rather than switching to it a moment later.
  loader: async ({ params, deps, location }) => {
    const [opened, captionSettings, backTo] = await Promise.all([
      openVideo(params.projectId, deps.video),
      loadCaptionSettings(),
      // The project this video project is, for the header's back button (`workspace/docs/content-app.md`).
      loadEditorProject(params.projectId),
    ]).catch((error: unknown) => leaveIfReturnFailed(error, location.href))
    // An Archived video has no files left to edit, so an old link to it lands on its panel (archived-videos.md).
    if (opened.video?.status === "archived") {
      throw redirect({ ...archivedVideoPlace(params.projectId, backTo, opened.video.id), replace: true })
    }
    // Where this person left the video's timeline on any computer (remembered-view.md); none if it cannot be read.
    const serverView = opened.video ? await loadEditorView(opened.video.id).catch(() => null) : null
    return { ...opened, captionSettings, backTo, serverView }
  },
  // The tab reads the open video's name, so two editor tabs tell themselves apart (Polish/14 Part 33);
  // a rename in the header follows it (studio-editor.tsx).
  head: ({ loaderData }) => ({ meta: [{ title: loaderData?.video?.name ?? loaderData?.project.name ?? "Video" }] }),
  component: AdminVideoEditorRoute,
  errorComponent: routeErrorComponent(getProjectErrorMessage),
})

function AdminVideoEditorRoute() {
  const { project, video, captionSettings, backTo, serverView } = Route.useLoaderData()
  // Handed to the timeline's memory before it reads, which is before its first paint (remembered-view.md).
  const person = useEditorPersonKey()
  if (video && serverView && typeof window !== "undefined") noteServerView(editorViewStorageKey(person, video.id), serverView)
  const { panel } = Route.useSearch()
  // Saving is reported in the sticky app header, beside every other auto-save.
  const { reportSaveStatus } = useShellRuntime()

  // The project opens on this video next time.
  const videoId = video?.id
  const openingPanel = useOpeningPanel(videoId)
  React.useEffect(() => {
    if (!videoId) return
    rememberVideo(videoId).catch((error) => console.error("Remembering the open video failed", error))
  }, [videoId])

  if (!video) {
    return (
      <EditorBackProvider value={backTo}>
        <EmptyProject project={project} guest={false} />
      </EditorBackProvider>
    )
  }

  return (
    <EditorBackProvider value={backTo}>
    <EditorProvider
      // Start again from scratch when switching videos, so no editor state
      // can leak from one into the next.
      key={video.id}
      document={{
        id: video.id,
        projectId: project.id,
        name: video.name,
        version: video.version,
        timeline: video.timeline,
      }}
    >
      <ProjectSettingsProvider project={project} video={video}>
        <CaptionSettingsProvider value={captionSettings}>
          <StudioEditor
            timelineError={video.timeline_error}
            reportSaveStatus={reportSaveStatus}
            initialPanel={panel && panel !== "translate" ? panel : openingPanel}
            openTranslate={panel === "translate"}
          />
        </CaptionSettingsProvider>
      </ProjectSettingsProvider>
    </EditorProvider>
    </EditorBackProvider>
  )
}
