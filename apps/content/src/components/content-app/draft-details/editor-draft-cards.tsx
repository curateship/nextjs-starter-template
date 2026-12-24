import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { DraftPlaceProvider } from "@/components/content-app/draft-details/draft-card"
import {
  useReadAgainWhile,
  WAITING_RECHECK_MS,
  type DraftLinkedPanel,
  type DraftPlace,
} from "@/components/content-app/draft-details/draft-place"
import { DraftStandingLines, LanguagesList, VideoDraftCards, type LiveVideo } from "@/components/content-app/draft-details/video-draft-cards"
import { useEditorBack } from "@/components/content-app/editor-back"
import { archivedVideoPlace } from "@/lib/content-app/archived-place"
import {
  EditorDraftDetailsContext,
  useEditorDraftDetails,
  useEditorStandingWords,
} from "@/components/content-app/draft-details/editor-draft-details"
import { DraftMenu } from "@/components/content-app/draft-details/draft-menu"
import { RouteTab } from "@/components/content-app/draft-details/route-tab"
import {
  useEditorDurationMs,
  useEditorRuntime,
  useEditorSelector,
  useEditorVideoName,
} from "@/components/video-editor/editor-store"
import { useProjectGuest } from "@/components/video-editor/project-guest"
import { useProjectSettings } from "@/components/video-editor/project-settings-context"
import { TranslateDialog } from "@/components/video-editor/translate-dialog"
import { isExportActive } from "@/components/video-editor/use-project-exports"
import { ErrorRow } from "@/components/ui/error-row"
import { getDraftDetailsErrorMessage, loadVideoDraftDetails } from "@/lib/api/content-app/draft-details"
import { archiveCopyArriving, timelineSounds } from "@/lib/content-app/draft-details"
import { useEditorSaves } from "@/components/video-editor/use-subtitle-export-fit"
import { loadAiToolsAvailability, type AiToolsAvailability } from "@/lib/api/video/ai-tools"
import { useLoad } from "@/lib/hooks/use-load"
import { previewOf } from "@/lib/video/clip-preview"
import { routeStops } from "@/lib/video/route"
import { hasRouteLanes } from "@/lib/video/route-lanes"

/**
 * The open video's details, read once for the whole editor: the right panel's
 * cards draw them, and the header says where the video stands beside its name
 * (draft-panel.md). Read again after each save, and every few seconds while an
 * export is being made, a clip is getting ready or an Archive copy is arriving.
 */
export function EditorDraftDetailsProvider({ children }: { children: React.ReactNode }) {
  const { videoId } = useEditorRuntime()
  // Each finished save reads the details again, so Edited and the rest catch up.
  const saves = useEditorSaves()
  const details = useLoad(() => loadVideoDraftDetails(videoId, false), getDraftDetailsErrorMessage, { keys: [videoId, saves] })
  // The editor's own Export button watches its exports too, but these details hold their own copy.
  const exporting = Boolean(details.data?.exports.newest.some(isExportActive))
  useReadAgainWhile(
    exporting || Boolean(details.data?.preparing) || archiveCopyArriving(details.data?.wentOut ?? []),
    exporting ? WAITING_RECHECK_MS.exporting : WAITING_RECHECK_MS.preparing,
    details.retry,
    details.data
  )
  return <EditorDraftDetailsContext.Provider value={details}>{children}</EditorDraftDetailsContext.Provider>
}

/**
 * Where the open video stands, "Exported Dec 9, 2026, not posted", beside its
 * name in the editor's header (Tyler, 9 Dec 2026: "move this label here beside
 * the title"). Nothing before the first export, and nothing while the details
 * are first read.
 */
export function EditorStanding({ className }: { className?: string }) {
  const said = useEditorStandingWords()
  if (!said) return null
  return <span className={className}>{said}</span>
}

/**
 * The editor's right panel with no clip picked (`workspace/docs/draft-panel.md`):
 * the same cards, in the same order, as the video's panel on its project's
 * Content tab. The numbers the open editor knows ahead of the next save, such
 * as the length, come from the editor; the rest is read again each time a save
 * lands. Blank until the first read arrives, as every editor side panel is.
 */
export function EditorDraftCards({
  onOpenPanel,
  onAnotherLanguage,
  children,
}: {
  onOpenPanel: (panel: DraftLinkedPanel) => void
  /** Opens the editor's Another language window. Absent for a guest, who uses no AI. */
  onAnotherLanguage?: () => void
  /** The cards only the editor has, which change the open video: drawn after the shared ones. */
  children?: React.ReactNode
}) {
  const { videoId, projectId, dispatch, saveNow } = useEditorRuntime()
  const guest = useProjectGuest() !== null
  const navigate = useNavigate()
  const { spend } = useProjectSettings()
  const details = useEditorDraftDetails()

  const live = useLiveVideo()
  const place: DraftPlace = {
    where: "editor",
    guest,
    openPanel: onOpenPanel,
    showVideo: (id) =>
      void saveNow().then(() =>
        navigate({
          to: guest ? "/guest/video-editor/$projectId" : "/admin/video-editor/$projectId",
          params: { projectId },
          search: { video: id },
        })
      ),
    anotherLanguage: onAnotherLanguage,
  }

  const shown = details.data && details.data.id === videoId ? details.data : null
  return (
    <DraftPlaceProvider value={place}>
      {details.error ? <ErrorRow message={details.error} onRetry={details.retry} /> : null}
      {shown ? (
        <>
          {/* Where it stands is in the header, beside the video's name. The clips still getting ready get the room
              a project's Content panel gives them, 15px under the tabs and 12px over the first card, and none when
              there are none (Tyler, 20 Dec 2026: "fix the ui here", of a line touching the tabs). */}
          <div className="pt-3.75 pb-3 empty:hidden">
            <DraftStandingLines
              exports={shown.exports}
              wentOut={shown.wentOut}
              preparing={shown.preparing}
              standing={false}
            />
          </div>
          <VideoDraftCards
            details={shown}
            live={{
              ...live,
              pickSound: (clipId) => dispatch({ type: "SELECT_CLIP", clipId }),
              saveFirst: saveNow,
            }}
            spend={spend}
            onChanged={details.retry}
          />
          {children}
        </>
      ) : null}
    </DraftPlaceProvider>
  )
}

/** What the open editor knows of the video as it changes. */
function useLiveVideo(): Omit<LiveVideo, "pickSound" | "saveFirst"> {
  const durationMs = useEditorDurationMs()
  const aspect = useEditorSelector((state) => state.aspect)
  const tracks = useEditorSelector((state) => state.tracks)
  const subtitles = useEditorSelector((state) => state.subtitles)
  const sounds = React.useMemo(() => timelineSounds(tracks), [tracks])
  return {
    aspect,
    durationMs,
    clips: tracks.reduce((sum, track) => sum + track.clips.length, 0),
    lanes: tracks.length,
    sounds,
    subtitles,
  }
}

/**
 * The ⋮ in the editor's header with no clip picked (Part 22): the same menu
 * as the video's panel on Content, less Open in the editor and Export, which
 * the editor has of its own. A new name shows in the header at once; a
 * copy opens in the editor; a deleted video goes back to its project's
 * Content, or to the editor's own next video for one with no project.
 */
export function EditorDraftMenu({ onAnotherLanguage }: { onAnotherLanguage?: () => void }) {
  const { videoId, projectId, setVideoName, saveNow } = useEditorRuntime()
  const name = useEditorVideoName()
  const back = useEditorBack()
  const navigate = useNavigate()
  // Words only once it is Exported or Posted; a Draft can't be archived.
  const finished = useEditorStandingWords() !== null
  const details = useEditorDraftDetails()
  // The lines as they are in the editor, ahead of the next save.
  const subtitles = useEditorSelector((state) => state.subtitles)
  const isWalk = React.useMemo(() => routeStops(subtitles).length > 0, [subtitles])
  return (
    <DraftMenu
      kind="video"
      id={videoId}
      name={name}
      onRenamed={setVideoName}
      saveFirst={saveNow}
      onDuplicated={(copyId) => void navigate({ to: "/admin/video-editor/$projectId", params: { projectId }, search: { video: copyId } })}
      onDeleted={() => {
        if (back && !back.noProject) void navigate({ to: "/admin/projects/$projectId", params: { projectId: back.id } })
        else void navigate({ to: "/admin/video-editor/$projectId", params: { projectId }, search: { video: undefined } })
      }}
      toBin={finished && back !== null && !back.noProject}
      onMakeThumbnail={() =>
        void saveNow().then(() => navigate({ to: "/admin/thumbnails/$projectId", params: { projectId }, search: { video: videoId } }))
      }
      onAnotherLanguage={onAnotherLanguage}
      // It has no files left to edit, so the editor gives way to its panel on Content (archived-videos.md).
      onArchived={finished ? () => void navigate({ ...archivedVideoPlace(projectId, back, videoId), replace: true }) : undefined}
      languages={<EditorLanguages />}
      route={isWalk ? <EditorRoute /> : undefined}
      share={details.data?.id === videoId ? { exports: details.data.exports, onChanged: details.retry } : undefined}
    />
  )
}

/**
 * The ⋮'s Languages tab in the editor, read when the tab is opened. A copy's
 * name opens it, after the last edit is saved.
 */
function EditorLanguages() {
  const { videoId, projectId, saveNow } = useEditorRuntime()
  const navigate = useNavigate()
  const read = useLoad(() => loadVideoDraftDetails(videoId, false), getDraftDetailsErrorMessage, { keys: [videoId] })
  if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} className="p-3" />
  // Blank until the read arrives, as the editor's side panels are.
  if (!read.data) return null
  return (
    <LanguagesList
      details={read.data}
      showVideo={(id) => void saveNow().then(() => navigate({ to: "/admin/video-editor/$projectId", params: { projectId }, search: { video: id } }))}
    />
  )
}

/** The ⋮'s Route tab in the editor, which can lay the route on the timeline and take it off (route-map.md). */
function EditorRoute() {
  const { videoId, dispatch, saveNow } = useEditorRuntime()
  const durationMs = useEditorDurationMs()
  const aspect = useEditorSelector((state) => state.aspect)
  const tracks = useEditorSelector((state) => state.tracks)
  const subtitles = useEditorSelector((state) => state.subtitles)
  return (
    <RouteTab
      videoId={videoId}
      subtitles={subtitles}
      onVideo={{
        onVideo: hasRouteLanes(tracks),
        saveFirst: saveNow,
        // The route's opening starts where the Clip preview ends (route-map.md).
        lay: (laid) => dispatch({ type: "ROUTE_LAY", laying: { ...laid, aspect, startMs: previewOf(tracks).endMs, endMs: durationMs } }),
        remove: () => dispatch({ type: "ROUTE_REMOVE" }),
      }}
    />
  )
}

/**
 * The Another language window, held by the editor itself rather than its
 * right panel, so `?panel=translate` opens it on a phone too, where the right
 * panel is not drawn. The draft cards' Another language opens the same one.
 */
export function AnotherLanguageWindow({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [available, setAvailable] = React.useState<AiToolsAvailability | null>(null)
  React.useEffect(() => {
    if (!open || available) return
    let active = true
    loadAiToolsAvailability().then(
      (loaded) => {
        if (active) setAvailable(loaded)
      },
      () => undefined
    )
    return () => {
      active = false
    }
  }, [open, available])
  return <TranslateDialog open={open} onOpenChange={onOpenChange} available={available} />
}
