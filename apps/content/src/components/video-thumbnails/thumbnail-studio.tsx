import { Link } from "@tanstack/react-router"
import { ArrowLeftIcon } from "lucide-react"
import * as React from "react"
import type { ReactNode } from "react"

import { EditorBackButton } from "@/components/content-app/editor-back"
import type { SaveStatus } from "@/components/shell/sticky-header/sticky-header"
import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { Button } from "@/components/ui/button"
import { ResizableHandle, ResizablePanel, ResizablePanelGroup, WorkspacePanel } from "@/components/ui/resizable"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Hint } from "@/components/video-assets/hint"
import { NotSavedButton } from "@/components/content-app/not-saved-button"
import { ThumbnailBoard } from "@/components/video-thumbnails/thumbnail-board"
import { AddLayerMenu } from "@/components/video-thumbnails/thumbnail-add-layers"
import { ThumbnailDownloadButton } from "@/components/video-thumbnails/thumbnail-download-button"
import { ThumbnailInspector } from "@/components/video-thumbnails/thumbnail-inspector"
import { ThumbnailPanel } from "@/components/video-thumbnails/thumbnail-panel"
import { ThumbnailPreviewButton } from "@/components/video-thumbnails/thumbnail-preview-button"
import { ThumbnailsProvider } from "@/components/video-thumbnails/thumbnail-provider"
import { useThumbnails } from "@/components/video-thumbnails/thumbnail-store"
import { useThumbnailNames } from "@/components/video-thumbnails/use-thumbnail-names"
import type { EditorBackTarget } from "@/lib/content-app/editors"
import { useRememberedPanelLayout } from "@/lib/layout/panel-layout"
import { useWideScreen } from "@/lib/layout/wide-screen"
import { cn } from "@/lib/utils"

/**
 * Where this browser last left the left and right panels' dividers. The
 * shell keeps its own keys in `panelLayoutKey`; that file belongs to the
 * shell, so this app names its own here, as the video editor does.
 */
const LAYOUT_KEY = "thumbnail-editor-horizontal"

/**
 * The Thumbnail editor (`workspace/docs/thumbnails.md`; Tyler, 3 Dec 2026:
 * "a thumbnail is not a video so an image editor deosnt belong in something
 * called video editor"): one project's thumbnails, or the No project's, in a
 * page of their own. The panel on the left lists them and holds the AI, the
 * board is in the middle with the play bar under it while the open thumbnail
 * is for a video, and the picked layer's settings are on the right.
 *
 * `backTo` is where the header's arrow goes: the project's Content, the
 * Editors block's No project list, or for a guest back to the video they were
 * editing (`guestBack`).
 */
export function ThumbnailStudio({
  projectId,
  projectName,
  startId,
  startVideoId,
  startFrame,
  onStartFrameUsed,
  backTo,
  guestBack,
  onOpenChange,
  reportSaveStatus,
}: {
  projectId: string
  projectName: string
  startId?: string
  startVideoId?: string
  /** The moment and shape the video editor's player bar sent, to make a new thumbnail from. */
  startFrame?: { ms: number; shape: "wide" | "tall" }
  onStartFrameUsed?: () => void
  backTo: EditorBackTarget | null
  /** A guest's way back to the video editor, in place of a project to go back to. */
  guestBack?: { projectId: string; videoId?: string }
  onOpenChange?: (id: string | null) => void
  /** Where "Saving…" and "Saved" show: the app's top bar, or the guest page's own, as in the video editor. */
  reportSaveStatus: (status: SaveStatus | null) => void
}) {
  const wide = useWideScreen()
  const layout = useRememberedPanelLayout(LAYOUT_KEY)
  const header = (
    <DashboardCardHeader className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2.5">
        {guestBack ? (
          <Hint label="Back to the video">
            <Button asChild variant="ghost" size="icon" className="shrink-0">
              <Link
                to="/guest/video-editor/$projectId"
                params={{ projectId: guestBack.projectId }}
                search={guestBack.videoId ? { video: guestBack.videoId } : {}}
                aria-label="Back to the video"
              >
                <ArrowLeftIcon />
              </Link>
            </Button>
          </Hint>
        ) : (
          <EditorBackButton project={backTo} editor="thumbnail" />
        )}
        <h1 className="font-heading min-w-0 truncate text-[0.99rem] leading-snug font-medium">
          <OpenThumbnailName fallback={projectName} />
        </h1>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <ThumbnailNotSaved />
        <AddLayerMenu />
        <ThumbnailPreviewButton />
        <ThumbnailDownloadButton />
      </div>
    </DashboardCardHeader>
  )
  const stage = (
    <WorkspacePanel className="flex flex-col">
      {header}
      <ThumbnailBoard />
    </WorkspacePanel>
  )
  return (
    <ThumbnailsProvider
      projectId={projectId}
      noProject={backTo?.noProject === true}
      startId={startId}
      startVideoId={startVideoId}
      startFrame={startFrame}
      onStartFrameUsed={onStartFrameUsed}
      onOpenChange={onOpenChange}
    >
      <ReportSave report={reportSaveStatus} />
      <div className="flex min-h-0 flex-1 flex-col">
        {wide ? (
          <ResizablePanelGroup
            groupRef={layout.groupRef}
            orientation="horizontal"
            className="min-h-0 flex-1"
            onLayoutChanged={layout.onLayoutChanged}
          >
            {/* The panels open at their narrowest, as the video editor's do. */}
            <ResizablePanel id="thumbnail-panel" defaultSize="15.25rem" minSize="15.25rem" maxSize="28rem">
              <WorkspacePanel>
                <ThumbnailPanel />
              </WorkspacePanel>
            </ResizablePanel>
            <ResizableHandle gap />
            <ResizablePanel id="thumbnail-stage" minSize="30%">
              {stage}
            </ResizablePanel>
            <ResizableHandle gap />
            <ResizablePanel id="thumbnail-inspector" defaultSize="15.25rem" minSize="15.25rem" maxSize="28rem">
              <WorkspacePanel>
                <ThumbnailInspector />
              </WorkspacePanel>
            </ResizablePanel>
          </ResizablePanelGroup>
        ) : (
          // Too narrow for three abreast: the board first, then the panel and the picked layer's settings under it.
          <ScrollArea className="min-h-0 flex-1">
            {/* One column that can be narrower than what it holds, so the header's title shortens rather than
                pushing Download past the edge of the screen. */}
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
              <NarrowStage>{stage}</NarrowStage>
              <WorkspacePanel className="h-auto">
                <ThumbnailPanel />
              </WorkspacePanel>
              <WorkspacePanel className="h-auto">
                <ThumbnailInspector />
              </WorkspacePanel>
            </div>
          </ScrollArea>
        )}
      </div>
    </ThumbnailsProvider>
  )
}

/**
 * The stage on a narrow screen, as tall as the open board needs at the
 * screen's width plus its header, padding and play bar, so a wide board
 * leaves no empty strip above the play bar and a tall one is not squeezed.
 */
function NarrowStage({ children }: { children: ReactNode }) {
  const { open, video } = useThumbnails()
  const height =
    open?.shape === "tall"
      ? video
        ? "min-h-[min(calc(177.78vw+12rem),46rem)]"
        : "min-h-[min(calc(177.78vw+5.5rem),40rem)]"
      : video
        ? "min-h-[calc(56.25vw+12rem)]"
        : "min-h-[calc(56.25vw+5.5rem)]"
  return <div className={cn("flex flex-col", height)}>{children}</div>
}

/**
 * Saving is told to the top bar, as the video editor does (Polish/13 Part 23). "Saved" waits for a save to have
 * gone out, so opening a thumbnail says nothing. A failed save says nothing there: its reason is in the error
 * toast and "Not saved. Try again" is under the board.
 */
function ReportSave({ report }: { report: (status: SaveStatus | null) => void }) {
  const { open, saving } = useThumbnails()
  const wentOut = React.useRef(false)
  React.useEffect(() => {
    if (saving === "saving") wentOut.current = true
    report(!open ? null : saving === "saving" ? "saving" : saving === "saved" && wentOut.current ? "saved" : "idle")
  }, [open, report, saving])
  React.useEffect(() => () => report(null), [report])
  return null
}

/**
 * The board header's name: the open thumbnail's, as the video and carousel editors name the open item, and the
 * project's while none is open (Polish/15 Part 15).
 */
function OpenThumbnailName({ fallback }: { fallback: string }) {
  const { open } = useThumbnails()
  const names = useThumbnailNames()
  return <>{(open && names.get(open.id)) || fallback}</>
}

/** In the header while a save that failed waits to try again. */
function ThumbnailNotSaved() {
  const { saving, retrySave } = useThumbnails()
  return saving === "error" ? <NotSavedButton onRetry={retrySave} /> : null
}
