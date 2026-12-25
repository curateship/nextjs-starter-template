import * as React from "react"
import type { PanelImperativeHandle } from "react-resizable-panels"
import {
  Check,
  FilmIcon,
  HistoryIcon,
  ClapperboardIcon,
  CloudOffIcon,
  CopyIcon,
  LayoutTemplateIcon,
  ListVideoIcon,
  Loader2Icon,
  LockIcon,
  AudioLines,
  Share2,
  Shapes,
  Upload,
  WrenchIcon,
} from "lucide-react"

import { renameProjectVideo } from "@/lib/api/video/project-videos"
import { EditorBackButton, useEditorBack } from "@/components/content-app/editor-back"
import { IconOnPhone } from "@/components/video-editor/icon-on-phone"
import type { SaveStatus } from "@/components/shell/sticky-header/sticky-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  PanelReopenTab,
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  WorkspacePanel,
} from "@/components/ui/resizable"
import { ScrollArea } from "@/components/ui/scroll-area"
import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { DASHBOARD_CARD_HEADER_HEIGHT_PX } from "@/lib/layout/dashboard-card-header"
import { showErrorToast, useErrorToast } from "@/lib/toast/error-toast"
import { gapsLeftMessage } from "@/lib/video/close-gaps"
import { cn } from "@/lib/utils"
import { railPickedEdge, useRailPickedEdge } from "@/lib/video/rail"
import {
  useBlankSpaceDoubleClick,
  usePanelToggle,
} from "@/lib/layout/panel-collapse"
import { useRememberedPanelLayout } from "@/lib/layout/panel-layout"
import { useWideScreen } from "@/lib/layout/wide-screen"
import {
  timelineDurationMs,
  useEditorLock,
  useEditorVideoName,
  useEditorRuntime,
  useEditorSaveStatus,
  useEditorSelector,
} from "@/components/video-editor/editor-store"
import {
  StudioContextPanel,
  type StudioPanel,
} from "@/components/video-editor/studio-panels"
import type { SoundsTab } from "@/lib/video/sounds-tabs"
import type { ToolsView } from "@/components/video-editor/studio-tools-panel"
import { CaptionSampleContext, useCaptionSampleValue } from "@/components/video-editor/caption-sample"
import { ExportPopover } from "@/components/video-editor/export-popover"
import { ExportChecks } from "@/components/video-editor/export-checks"
import { TURN_ON_CC_START_MS } from "@/lib/video/turn-on-cc"
import { WordsToAvoidUnder } from "@/components/video-editor/words-to-avoid-note"
import { useProjectExports } from "@/components/video-editor/use-project-exports"
import { useMainThumbnailPicture } from "@/components/video-editor/use-main-thumbnail-picture"
import { StudioInspector } from "@/components/video-editor/studio-inspector"
import { AnotherLanguageWindow, EditorDraftDetailsProvider, EditorStanding } from "@/components/content-app/draft-details/editor-draft-cards"
import type { DraftLinkedPanel } from "@/components/content-app/draft-details/draft-place"
import { StudioStage } from "@/components/video-editor/studio-stage"
import { StudioTimeline } from "@/components/video-editor/studio-timeline"
import { useClipClipboard } from "@/components/video-editor/use-clip-clipboard"
import { cmdHeld, keyBelongsElsewhere, playheadKeyTarget } from "@/components/video-editor/editor-keys"
import { useRevealRequest } from "@/components/video-editor/media-reveal"
import { useProjectSettings } from "@/components/video-editor/project-settings-context"
import { OpenElsewhereDialog } from "@/components/video-editor/open-elsewhere-dialog"
import { BriefsProvider } from "@/components/video-editor/brief-to-video"
import { TemplateHeaderMenu } from "@/components/video-templates/template-header-menu"
import { MovingStillsProvider } from "@/components/video-editor/moving-stills"
import { RemakeClipsProvider } from "@/components/video-editor/remake-clips"
import { useProjectGuest } from "@/components/video-editor/project-guest"
import { ClipPreviewKeeper } from "@/components/video-editor/clip-preview-tool"
import { WalkEditKeeper } from "@/components/video-editor/walk-edit-keeper"
import { SubtitlesUiContext, useSubtitlesUiValue } from "@/components/video-editor/subtitles-ui"
import "@/components/video-editor/studio.css"
import "@/components/video-editor/text-fonts.css"
import { Hint } from "@/components/video-assets/hint"
import { useClipFootage } from "@/components/video-editor/use-clip-footage"
import { useOutroLength } from "@/components/video-editor/use-outro-length"
import { END_SCREEN_ASPECT } from "@/lib/video/end-screen"
import { footageFrameRate, videoFrameRate } from "@/lib/video/footage-frame-rate"
import { footageIs4k } from "@/lib/video/footage-4k"

/**
 * The timeline folds down to its own header and its 2px of edge, not to
 * nothing, so its title never disappears. Kept here since the shell's
 * resizable panels stopped exporting it (9 Nov 2026), as Trade does.
 */
const BOTTOM_COLLAPSED_HEIGHT = `${DASHBOARD_CARD_HEADER_HEIGHT_PX + 2}px`

/**
 * The editor: the panel you are working from on the left, the picture in the
 * middle, the inspector on the right and the timeline along the bottom.
 *
 * It is the app's standard resizable workspace — the same panels, handles,
 * gaps and collapse behaviour as the automation editor — so dragging a divider,
 * shutting a panel by double-clicking its empty space, and coming back to the
 * sizes you left all work the way they do everywhere else. Only what is inside
 * each panel is particular to editing video.
 */

/**
 * Where this browser last left the dividers. The shell keeps its own keys in
 * `panelLayoutKey`; that file belongs to the shell, so this app names its own
 * here rather than editing it.
 */
const LAYOUT_KEY = {
  horizontal: "video-editor-horizontal-5",
  vertical: "video-editor-vertical",
}

/**
 * The panels on the rail, in the order they appear on it. Videos is first and
 * is the one a project opens on (Tyler, 1 Nov 2026).
 */
const RAIL: { id: StudioPanel; label: string; Icon: typeof FilmIcon }[] = [
  { id: "videos", label: "Videos", Icon: ListVideoIcon },
  { id: "media", label: "Media", Icon: FilmIcon },
  // Music, Sounds and Voices, as tabs in one panel's header (Tyler, 4 Nov
  // 2026: "Combine music, voices and sound into one Rail tab").
  { id: "sounds", label: "Sounds", Icon: AudioLines },
  // Words, shapes, stickers and the social stickers. Called Text until
  // 4 Nov 2026 (Tyler: "rename text panel to Graphics"), then Elements on
  // 5 Nov 2026 (Tyler: 'Rename grahpics to "Elements"'); its id stays "text"
  // because saved editor views name it.
  { id: "text", label: "Elements", Icon: Shapes },
  // Every tool in one list of three sections, Subtitles and Ads among them.
  // Called AI tools until 6 Dec 2026 (Tyler: 'Change the rail panel "Ai
  // tools" to just "Tools"'), when the Transcript panel and Subtitles'
  // Description tab moved in. Subtitles and Ads were rail panels of their own
  // until 8 Dec 2026 (Tyler: "Move ads and subtitles into tools"). Its id
  // stays "ai" (tools-panel.md).
  { id: "ai", label: "Tools", Icon: WrenchIcon },
  // A video's template and script, and Brief to video, which moved here from
  // AI tools (Tyler, 5 Nov 2026, workspace/docs/templates.md).
  { id: "templates", label: "Templates", Icon: LayoutTemplateIcon },
  { id: "ai-clip", label: "AI clip", Icon: ClapperboardIcon },
]

/**
 * The panels pinned to the foot of the rail: the video this project copies,
 * what has been exported from it (Tyler, 17 Oct 2026), and its earlier
 * versions.
 */
const RAIL_FOOT: typeof RAIL = [
  { id: "copy", label: "Copy", Icon: CopyIcon },
  { id: "exports", label: "Exports", Icon: Upload },
  { id: "history", label: "History", Icon: HistoryIcon },
]

/**
 * The panels a guest sent from Project sees: their project's videos, media
 * and text, Tools with the open video's subtitles and description alone,
 * and its exports and history. The rest use AI, the
 * owner's library or things outside the project
 * (`workspace/docs/video-project-guests.md`). Their thumbnails are made from
 * the player bar's "Make a thumbnail from this frame", as everyone's are.
 */
const GUEST_PANELS = new Set<StudioPanel>(["videos", "media", "text", "ai", "exports", "history"])

/**
 * Links that open Tools on one of its tools rather than a rail panel: a
 * draft's Subtitles and Description cards on Content, and `?panel=subtitles`
 * and `?panel=description` (project-video-search.ts).
 */
export type ToolsLink = "subtitles" | "description"
const isToolsLink = (panel: StudioPanel | ToolsLink): panel is ToolsLink =>
  panel === "subtitles" || panel === "description"

function railFor(guest: boolean) {
  const keep = (item: (typeof RAIL)[number]) => !guest || GUEST_PANELS.has(item.id)
  return { rail: RAIL.filter(keep), foot: RAIL_FOOT.filter(keep) }
}

export function StudioEditor({
  timelineError,
  reportSaveStatus,
  initialPanel = "media",
  openTranslate = false,
}: {
  timelineError?: string | null
  /** Where "Saving…" and "Saved" are shown: the app header, or the guest page's own. */
  reportSaveStatus: (status: SaveStatus | null) => void
  /**
   * The rail panel to open on. Make this a template opens on Copy, a video made from a template on Templates.
   * "subtitles" and "description" are Tools open on that tool, which a draft's cards on Content ask for.
   */
  initialPanel?: StudioPanel | ToolsLink
  /**
   * Opens on Another language, which a draft's panel on Content asks for (draft-panel.md): Tools on it, or its
   * window on a screen too narrow for the left panel.
   */
  openTranslate?: boolean
}) {
  const { store, dispatch, clock } = useEditorRuntime()
  const guest = useProjectGuest() !== null
  const saveStatus = useEditorSaveStatus()
  const desktop = useWideScreen()
  // The route picks the tab: Media for the first video a visit opens, Videos
  // for each one switched to after it (use-opening-panel.ts).
  // A guest only opens on a panel a guest has; an address naming another,
  // such as ?panel=templates, opens on Videos.
  const opening: StudioPanel = isToolsLink(initialPanel) ? "ai" : initialPanel
  const [panel, setPanel] = React.useState<StudioPanel>(
    guest && !GUEST_PANELS.has(opening) ? "videos" : opening
  )
  // Which of Voices, Music and Sounds the Sounds panel is on. Held here, so
  // the tab is kept while another panel is open. Voices is first.
  const [soundsTab, setSoundsTab] = React.useState<SoundsTab>("voiceovers")
  // Whether the Tools panel shows its list or a tool opened from it, kept the same way.
  const [toolsView, setToolsView] = React.useState<ToolsView>(isToolsLink(initialPanel) ? initialPanel : "list")
  // Show in Media on a clip opens the Media panel, and opens the left side if it was put away (Polish/14
  // Part 27); the panel itself finds the file.
  const revealAsked = useRevealRequest()
  const [revealOpened, setRevealOpened] = React.useState<typeof revealAsked>(null)
  if (revealAsked && revealAsked !== revealOpened) {
    setRevealOpened(revealAsked)
    setPanel("media")
  }
  // A rail button always opens its panel's main view: Tools opens on its list, even from inside a tool (Tyler,
  // 17 Dec 2026: "clicking on the rail should always open its panel"). A running tool carries on, as with the
  // arrow back.
  const pickPanel = React.useCallback((next: StudioPanel) => {
    setPanel(next)
    if (next === "ai") setToolsView("list")
  }, [])
  const openTool = React.useCallback((tool: ToolsView) => {
    setPanel("ai")
    setToolsView(tool)
  }, [])
  // What a draft's card in the right panel opens: a rail panel, or Tools on Subtitles or Description.
  const openLinkedPanel = React.useCallback(
    (linked: DraftLinkedPanel) => (isToolsLink(linked) ? openTool(linked) : setPanel(linked)),
    [openTool]
  )
  // Another language, asked for on arrival by a draft's panel on Content or from the right panel. A wide screen
  // opens Tools on it; a narrow one, which draws no left panel, its window (tools-panel.md). A guest uses no AI.
  const [translateAsked, setTranslateAsked] = React.useState(openTranslate && !guest)
  if (translateAsked && desktop) {
    setTranslateAsked(false)
    openTool("translate")
  }
  const anotherLanguage = guest
    ? undefined
    : () => {
        // It changes the timeline, so a locked editor refuses it first, as the Tools panel does.
        if (store.refuseIfLocked()) return
        setTranslateAsked(true)
      }

  // A timeline the editor cannot read is said once and left in the shared
  // error toast. A save refused by another window is said by EditorProvider,
  // which is where the copy of this window's work is kept.
  useErrorToast(timelineError)

  const horizontalLayout = useRememberedPanelLayout(LAYOUT_KEY.horizontal)
  const verticalLayout = useRememberedPanelLayout(LAYOUT_KEY.vertical)

  const panelRef = React.useRef<PanelImperativeHandle>(null)
  const inspectorRef = React.useRef<PanelImperativeHandle>(null)
  const timelineRef = React.useRef<PanelImperativeHandle>(null)
  const [panelCollapsed, setPanelCollapsed] = React.useState(false)
  const [inspectorCollapsed, setInspectorCollapsed] = React.useState(false)

  const togglePanel = usePanelToggle(panelRef)
  // A Show in Media asked while the left side is put away opens it again.
  React.useEffect(() => {
    if (revealOpened && panelRef.current?.isCollapsed()) panelRef.current.expand()
  }, [panelRef, revealOpened])
  const toggleInspector = usePanelToggle(inspectorRef)
  const toggleTimeline = usePanelToggle(timelineRef)

  // Double-clicking the empty part of a panel shuts it, and double-clicking
  // what is left of it opens it again.
  const panelDoubleClick = useBlankSpaceDoubleClick(togglePanel)
  const inspectorDoubleClick = useBlankSpaceDoubleClick(toggleInspector)
  const timelineDoubleClick = useBlankSpaceDoubleClick(toggleTimeline)

  // Saving is reported in the sticky app header, alongside every other
  // auto-save in the app. A failure says nothing there — it has already been
  // said in an error toast, and a header that reads "Saved" after a save that
  // did not land would be worse than silence. Clearing it on the way out
  // matters too: otherwise "Saved" is still sitting there on the next page.
  React.useEffect(() => {
    reportSaveStatus(
      saveStatus === "saving" ? "saving" : saveStatus === "saved" ? "saved" : "idle"
    )
  }, [reportSaveStatus, saveStatus])
  React.useEffect(() => () => reportSaveStatus(null), [reportSaveStatus])

  const openSubtitles = React.useCallback(() => openTool("subtitles"), [openTool])
  const subtitlesUi = useSubtitlesUiValue(panel === "ai" && toolsView === "subtitles", openSubtitles)
  // The caption drawn over the picture while Tools → Captions is open (caption-sample.ts).
  const captionSample = useCaptionSampleValue()

  const { copy, paste } = useClipClipboard()

  // Space plays and pauses, Delete removes every selected clip, Escape lets go
  // of them, Cmd+C and Cmd+V copy and paste clips, Cmd+Z and Shift+Cmd+Z undo
  // and redo, Cmd+A picks every clip, and the arrows, Home and End move the
  // playhead (editor-keys.md lists them all). Typing anywhere is left alone, and
  // so is copying words highlighted on the page. So is anything pressed inside
  // an open window, menu or list: the History preview has a player of its own,
  // and a Delete there once removed a clip from the project behind it.
  React.useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (keyBelongsElsewhere(event.target)) return
      const playheadAt = keyBelongsElsewhere(event.target, { arrows: true })
        ? null
        : playheadKeyTarget(event, clock.getTime(), timelineDurationMs(store.getSnapshot().state.tracks))
      if (playheadAt !== null) {
        event.preventDefault()
        clock.seek(playheadAt)
        return
      }
      if (cmdHeld(event) && event.key.toLowerCase() === "z") {
        event.preventDefault()
        dispatch({ type: event.shiftKey ? "REDO" : "UNDO" })
        return
      }
      if (cmdHeld(event) && !event.shiftKey && event.key.toLowerCase() === "a") {
        event.preventDefault()
        dispatch({
          type: "SELECT_CLIPS",
          clipIds: store.getSnapshot().state.tracks.flatMap((track) => track.clips.map((clip) => clip.id)),
        })
        return
      }
      if (event.code === "Space") {
        event.preventDefault()
        // A mark still open ends where the video pauses (review-list.md).
        if (clock.playing && store.getSnapshot().state.markStartMs !== null) {
          dispatch({ type: "MARK_OUT", atMs: clock.getTime() })
        }
        clock.toggle()
      } else if (event.key === "Delete" || event.key === "Backspace") {
        const { selectedClipIds } = store.getSnapshot().state
        if (selectedClipIds.length > 0) {
          event.preventDefault()
          dispatch({ type: "DELETE_CLIPS", clipIds: selectedClipIds })
        }
      } else if (event.key === "Escape") {
        dispatch({ type: "MARK_CANCEL" })
        dispatch({ type: "SELECT_CLIP", clipId: null })
        dispatch({ type: "SET_CUT_MODE", on: false })
      } else if (
        !guest &&
        (event.key === "i" || event.key === "o" || event.key === "I" || event.key === "O") &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.repeat
      ) {
        // Marking a stretch while it plays (Tyler, 8 Dec 2026: "I starts, O ends").
        if (store.refuseIfLocked()) return
        event.preventDefault()
        const atMs = clock.getTime()
        dispatch(event.key.toLowerCase() === "i" ? { type: "MARK_IN", atMs } : { type: "MARK_OUT", atMs })
      } else if (
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey
      ) {
        const key = event.key.toLowerCase()
        if (key === "c" && !window.getSelection()?.toString()) {
          event.preventDefault()
          copy()
        } else if (key === "v") {
          event.preventDefault()
          void paste()
        }
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [clock, copy, dispatch, guest, paste, store])

  const contextPanel = (
    <div data-screen-label="Panel" className="flex h-full min-h-0">
      <ToolRail panel={panel} onSelect={pickPanel} guest={guest} />
      <div className="flex min-w-0 flex-1 flex-col">
        <StudioContextPanel
          panel={panel}
          soundsTab={soundsTab}
          onSoundsTabChange={setSoundsTab}
          toolsView={toolsView}
          onToolsViewChange={setToolsView}
        />
      </div>
    </div>
  )

  const stage = (
    <WorkspacePanel className="flex flex-col">
      <StageHeader onOpenReview={() => openTool("review")} />
      <div
        className={cn(
          "relative flex min-h-0 flex-1 flex-col",
          desktop && !panelCollapsed && "studio-flat-stage-left",
          desktop && !inspectorCollapsed && "studio-flat-stage-right"
        )}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          <StudioStage endScreen />
        </div>
        {panelCollapsed ? (
          <PanelReopenTab
            side="left"
            label="Show the media panel"
            onClick={togglePanel}
          />
        ) : null}
        {inspectorCollapsed ? (
          <PanelReopenTab
            side="right"
            label="Show the inspector"
            onClick={toggleInspector}
          />
        ) : null}
      </div>
    </WorkspacePanel>
  )

  const workspace = desktop ? (
    <ResizablePanelGroup
      groupRef={horizontalLayout.groupRef}
      orientation="horizontal"
      className="min-h-0 flex-1"
      onLayoutChanged={horizontalLayout.onLayoutChanged}
    >
      <ResizablePanel
        id="panel"
        panelRef={panelRef}
        collapsible
        collapsedSize="0%"
        // A width of its own, not a share of the window: 16% left about 110px beside the rail at 1280, so AI
        // tools read "An… Transl…" and Sounds' dropdown "V", and 22% made it 480px on a large screen (Tyler,
        // 1 Dec 2026: "the max width for left rail panels is too wide"; polish batch 15). 15.25rem is what
        // 22% gave at 1280; it can be dragged to 28rem. The key above moved to -4 so saved widths give way.
        defaultSize="15.25rem"
        minSize="15.25rem"
        maxSize="28rem"
        onResize={(size) => setPanelCollapsed(size.asPercentage < 0.5)}
      >
        <WorkspacePanel
          collapsed={panelCollapsed}
          onDoubleClick={panelDoubleClick}
        >
          {contextPanel}
        </WorkspacePanel>
      </ResizablePanel>
      <ResizableHandle gap collapsed={panelCollapsed} />
      <ResizablePanel id="stage" minSize="30%">
        {stage}
      </ResizablePanel>
      <ResizableHandle gap collapsed={inspectorCollapsed} />
      <ResizablePanel
        id="inspector"
        panelRef={inspectorRef}
        collapsible
        collapsedSize="0%"
        // A width of its own, as the left panel has (Tyler, 9 Dec 2026: "right panel default card width is too
        // wide, reduce it by 30%"). 18% was about 430px on his 2560-wide screen; 18.75rem is 30% under that. A
        // share of 12.6% would have left 139px at 1280, too narrow for the Layout tiles. Still its narrowest; the
        // key above moved to -5 so saved widths give way.
        defaultSize="18.75rem"
        minSize="18.75rem"
        maxSize="42%"
        onResize={(size) => setInspectorCollapsed(size.asPercentage < 0.5)}
      >
        <WorkspacePanel
          collapsed={inspectorCollapsed}
          onDoubleClick={inspectorDoubleClick}
        >
          <StudioInspector onOpenPanel={openLinkedPanel} onAnotherLanguage={anotherLanguage} />
        </WorkspacePanel>
      </ResizablePanel>
    </ResizablePanelGroup>
  ) : (
    // Too narrow to sit three abreast: the picture takes the room, and the
    // panel and inspector are reachable through the timeline below it. The
    // grid fills the row, so the picture's width never depends on its header's.
    <div className="grid min-w-0 flex-1">{stage}</div>
  )

  return (
    <CaptionSampleContext.Provider value={captionSample}>
    <SubtitlesUiContext.Provider value={subtitlesUi}>
    <MovingStillsProvider>
      <RemakeClipsProvider>
        <BriefsProvider>
          <EditorDraftDetailsProvider>
          <div
            className="studio-root flex min-h-0 flex-1 flex-col"
            style={{ gap: "var(--shell-gutter, 0.75rem)" }}
          >
            <OpenElsewhereDialog />
            {guest || desktop ? null : (
              <AnotherLanguageWindow open={translateAsked} onOpenChange={setTranslateAsked} />
            )}
            {/* The P key and the description's Timestamps (clip-preview.md). A guest has no Clip preview. */}
            {guest ? null : <ClipPreviewKeeper />}
            {guest ? null : <WalkEditKeeper />}
            <ResizablePanelGroup
              groupRef={verticalLayout.groupRef}
              orientation="vertical"
              className="min-h-0 flex-1"
              onLayoutChanged={verticalLayout.onLayoutChanged}
            >
              <ResizablePanel id="workspace" defaultSize="68%" minSize="35%">
                <div className="flex h-full min-h-0">{workspace}</div>
              </ResizablePanel>
              {/* Keeps its gap even while the panel is shut — the collapsed toolbar
                  row is still on screen, and this handle is what drags it open. */}
              <ResizableHandle gap />
              <ResizablePanel
                id="timeline"
                panelRef={timelineRef}
                defaultSize="32%"
                minSize="15%"
                collapsible
                collapsedSize={BOTTOM_COLLAPSED_HEIGHT}
              >
                <WorkspacePanel onDoubleClick={timelineDoubleClick}>
                  <StudioTimeline />
                </WorkspacePanel>
              </ResizablePanel>
            </ResizablePanelGroup>
          </div>
          </EditorDraftDetailsProvider>
        </BriefsProvider>
      </RemakeClipsProvider>
    </MovingStillsProvider>
    </SubtitlesUiContext.Provider>
    </CaptionSampleContext.Provider>
  )
}

function RailButton({
  id,
  label,
  Icon,
  on,
  onSelect,
}: (typeof RAIL)[number] & {
  on: boolean
  onSelect: (panel: StudioPanel) => void
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onSelect(id)}
      className={cn(
        "relative flex w-full flex-col items-center gap-1 py-1.5 transition-colors",
        on ? cn("text-foreground", railPickedEdge) : "text-muted-foreground hover:text-foreground"
      )}
    >
      <Icon className="size-5" />
      {/* 10px on purpose: the rail is 64px wide and "Templates" and "Elements" need it. */}
      <span className="text-[0.625rem] font-medium">{label}</span>
    </button>
  )
}

/** The strip of panel buttons down the left edge of the first panel. */
function ToolRail({
  panel,
  onSelect,
  guest,
}: {
  panel: StudioPanel
  onSelect: (panel: StudioPanel) => void
  guest: boolean
}) {
  const { rail, foot } = railFor(guest)
  const { trackRef, trackProps, pillProps } = useRailPickedEdge()
  const { railRef, more } = useMoreBelow()
  return (
    <nav
      ref={railRef}
      data-screen-label="Tool rail"
      aria-label="Editor panels"
      className="relative w-16 shrink-0 border-r"
    >
      {/* Scrolls when the window is too short for every button, and keeps
          Copy and Exports at the foot when it is not. */}
      <ScrollArea
        className="h-full"
        viewportClassName="[&>div]:flex! [&>div]:min-h-full [&>div]:flex-col [&>div]:py-2"
      >
        <div
          ref={trackRef}
          {...trackProps}
          className="relative flex w-full flex-1 flex-col items-center gap-1"
        >
          <span {...pillProps} />
          {rail.map((item) => (
            <RailButton
              key={item.id}
              {...item}
              on={panel === item.id}
              onSelect={onSelect}
            />
          ))}
          <div className="mt-auto flex w-full flex-col items-center gap-1 border-t pt-2">
            {foot.map((item) => (
              <RailButton
                key={item.id}
                {...item}
                on={panel === item.id}
                onSelect={onSelect}
              />
            ))}
          </div>
        </div>
      </ScrollArea>
      {/* A fade at the foot while buttons are hidden below: at 1280x800 AI clip was cut in half and
          Thumbnail, Copy, Exports and History were out of sight with no scrollbar showing (polish batch 15). */}
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-linear-to-t from-card to-transparent transition-opacity duration-200",
          more ? "opacity-100" : "opacity-0"
        )}
      />
    </nav>
  )
}

/**
 * Whether the rail has buttons hidden below its foot. The scrolling box is
 * Radix's viewport inside `ScrollArea`, which takes no ref, so it is found by
 * its slot, as the automation inspector's fades find theirs.
 */
function useMoreBelow() {
  const railRef = React.useRef<HTMLElement>(null)
  const [more, setMore] = React.useState(false)

  React.useEffect(() => {
    const viewport = railRef.current?.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]')
    if (!viewport) return
    // A rounded-off pixel of overflow is not worth a fade.
    const update = () => setMore(viewport.scrollTop + viewport.clientHeight < viewport.scrollHeight - 1)
    update()
    viewport.addEventListener("scroll", update, { passive: true })
    // The window's height changes what fits without a scroll.
    const resize = new ResizeObserver(update)
    resize.observe(viewport)
    if (viewport.firstElementChild) resize.observe(viewport.firstElementChild)
    return () => {
      viewport.removeEventListener("scroll", update)
      resize.disconnect()
    }
  }, [])

  return { railRef, more }
}

/** "Exported Dec 9, 2026, not posted" beside the name: it gives way to the name, and a phone's header has no room for it. */
const STANDING_CLASS = "hidden min-w-0 shrink truncate text-sm text-muted-foreground @[36rem]/stage:inline"

/** The picture's header: what this video is called, and a way back. */
function StageHeader({ onOpenReview }: { onOpenReview: () => void }) {
  const backTo = useEditorBack()
  const guest = useProjectGuest()
  const videoName = useEditorVideoName()
  const { setVideoName, videoId, dispatch, clock, store, saveNow } = useEditorRuntime()
  const [editing, setEditing] = React.useState(false)
  const [draft, setDraft] = React.useState(videoName)
  // The route's head names the tab on opening; a rename here renames it too (Polish/14 Part 33).
  const openedName = React.useRef(videoName)
  React.useEffect(() => {
    if (videoName !== openedName.current) document.title = videoName
  }, [videoName])
  const [shared, setShared] = React.useState(false)
  const [exportOpen, setExportOpen] = React.useState(false)
  // The Export window offers to leave out the intro and outro only when the
  // project has one (intro-and-outro.md).
  const { project, isShort } = useProjectSettings()
  // A Short made with Make a Short gets none, so the switch is not offered (shorts-from-a-walk.md).
  const hasIntroOutro = !isShort && !!(project.intro_media_id || project.outro_media_id)
  const projectAspect = useEditorSelector((state) => state.aspect)
  // YouTube's end screen counts the outro put on at export (youtube/end-screen.md).
  const outroMs = useOutroLength(videoId, project.outro_media_id, projectAspect === END_SCREEN_ASPECT)
  const projectMs = useEditorSelector((state) =>
    timelineDurationMs(state.tracks)
  )
  // The export is made at the video's frame rate (frame-rate.md), and the
  // window guesses each file's size from the clips (export-size-estimate.md).
  const tracks = useEditorSelector((state) => state.tracks)
  const pickedFrameRate = useEditorSelector((state) => state.frameRate)
  const footage = useClipFootage(exportOpen)
  const frameRate = videoFrameRate(
    pickedFrameRate,
    footageFrameRate(tracks, footage.rates)
  )
  const {
    jobs,
    setJobs,
    running: rendering,
  } = useProjectExports(videoId)
  const picture = useMainThumbnailPicture(rendering)

  async function commitRename() {
    setEditing(false)
    const next = draft.trim()
    if (!next || next === videoName) {
      setDraft(videoName)
      return
    }
    const before = videoName
    setVideoName(next)
    try {
      await renameProjectVideo(videoId, next)
    } catch (error) {
      // The header goes back to the name that is saved, so it never shows one
      // the next visit will not (Polish/14 Part 34).
      setVideoName(before)
      setDraft(before)
      showErrorToast(
        error instanceof Error && error.message
          ? error.message
          : "The new name could not be saved."
      )
    }
  }

  // A copy the browser refuses says so in the error toast; it used to do nothing you could see (Polish/07 Part 25).
  function shareLink() {
    const refused = () => showErrorToast("The link couldn't be copied.")
    if (!navigator.clipboard) return refused()
    void navigator.clipboard.writeText(window.location.href).then(() => {
      setShared(true)
      setTimeout(() => setShared(false), 1600)
    }, refused)
  }

  return (
    // The name, then the buttons. The shape is a dropdown in the bar under the picture (`studio-stage.tsx`). On a
    // phone (a header under 36rem) the buttons are their icons: at 390 the back arrow, 16:9 and the name were
    // drawn over each other and Template ran off the screen (polish batch 15). The name gives way first.
    <DashboardCardHeader className="@container/stage grid grid-cols-[minmax(0,1fr)_auto]">
      {/* A guest sent from Project has no project list to go back to, and
          can't rename the video or share the editor's address. */}
      {guest ? (
        <div className="flex min-w-0 items-center gap-2.5">
          <h1 className="font-heading min-w-0 truncate text-[0.99rem] leading-snug font-medium">
            {videoName}
          </h1>
          <LockedMarker />
          <UnsavedMarker />
          <EditorStanding className={STANDING_CLASS} />
        </div>
      ) : (
      <div className="flex min-w-0 items-center gap-2.5">
        {/* Back to the page the editor was opened from (`editor-back.tsx`). */}
        <EditorBackButton project={backTo} />
        {editing ? (
          <WordsToAvoidUnder text={draft}>
            <Input
              autoFocus
              value={draft}
              aria-label="Video name"
              className="h-8 max-w-72"
              onChange={(event) => setDraft(event.target.value)}
              onBlur={() => void commitRename()}
              onKeyDown={(event) => {
                if (event.key === "Enter") void commitRename()
                if (event.key === "Escape") {
                  setDraft(videoName)
                  setEditing(false)
                }
              }}
            />
          </WordsToAvoidUnder>
        ) : (
          <button
            type="button"
            className="font-heading min-w-16 truncate text-left text-[0.99rem] leading-snug font-medium hover:underline"
            aria-label={`Rename ${videoName}`}
            onClick={() => {
              setDraft(videoName)
              setEditing(true)
            }}
          >
            {videoName}
          </button>
        )}
        <LockedMarker />
        <UnsavedMarker />
        {/* Where the video stands, beside its name (draft-panel.md). */}
        <EditorStanding className={STANDING_CLASS} />
      </div>
      )}

      <div className="flex items-center justify-end gap-2">
        {guest ? null : (
          <>
            <IconOnPhone words={shared ? "Copied" : "Share"}>
              {(words) => (
                <Button type="button" variant="outline" onClick={shareLink}>
                  {shared ? <Check /> : <Share2 />}
                  {words}
                </Button>
              )}
            </IconOnPhone>
            {/* The video's template, between Share and Export (templates.md). */}
            <TemplateHeaderMenu />
          </>
        )}
        <ExportPopover
          open={exportOpen}
          onOpenChange={setExportOpen}
          videoId={videoId}
          videoName={videoName}
          projectAspect={projectAspect}
          projectMs={projectMs}
          frameRate={frameRate}
          tracks={tracks}
          footageSizes={footage.sizes}
          offer4k={footageIs4k(tracks, footage.shortSides)}
          originalsDeleted={tracks.some((track) => track.clips.some((clip) => clip.kind === "video" && clip.mediaId !== undefined && footage.removed.has(clip.mediaId)))}
          jobs={jobs}
          onJobsChange={setJobs}
          hasIntroOutro={hasIntroOutro}
          picture={picture}
          beforeStart={async () => {
            await saveNow()
            return store.getSnapshot().saveStatus === "error"
              ? "Your latest changes are not saved yet, so the export did not start. Try again once they are."
              : null
          }}
          checks={
            guest ? null : (
              <ExportChecks
                videoId={videoId}
                name={videoName}
                tracks={tracks}
                aspect={projectAspect}
                outroMs={outroMs}
                onCloseGaps={() => {
                  if (store.refuseIfLocked()) return
                  dispatch({ type: "CLOSE_GAPS" })
                  const left = gapsLeftMessage(store.getSnapshot().state.tracks)
                  if (left) showErrorToast(left)
                }}
                onSeek={(ms) => clock.seek(ms)}
                onAddTurnOnCc={() => {
                  if (store.refuseIfLocked()) return
                  dispatch({ type: "ADD_TURN_ON_CC", atMs: TURN_ON_CC_START_MS })
                  clock.seek(TURN_ON_CC_START_MS)
                }}
                onMoveSubtitles={(move) => dispatch({ type: "SET_SUBTITLES", subtitles: move.subtitles })}
                onMoveSticker={(clipId, to) => dispatch({ type: "MOVE_CLIP", clipId, toTrackId: to.trackId, startMs: to.toMs })}
                onOpenReview={() => {
                  setExportOpen(false)
                  onOpenReview()
                }}
              />
            )
          }
        >
          <IconOnPhone words={rendering ? "Exporting" : "Export"}>
            {(words) => (
              <Button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={exportOpen}
                onClick={() => setExportOpen((was) => !was)}
              >
                {rendering ? <Loader2Icon className="animate-spin" /> : <Upload />}
                {words}
              </Button>
            )}
          </IconOnPhone>
        </ExportPopover>
      </div>
    </DashboardCardHeader>
  )
}

/**
 * A save that failed and is waiting to try again (editor-keys.md, "A save that
 * fails"). Pressing it tries now. A locked window shows LockedMarker instead.
 */
function UnsavedMarker() {
  const status = useEditorSaveStatus()
  const lock = useEditorLock()
  const { saveNow } = useEditorRuntime()
  if (status !== "error" || lock) return null
  const label = "Not saved. Trying again"
  return (
    <Hint label={label}>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="text-destructive"
        aria-label={`${label}. Click to try now`}
        onClick={() => void saveNow()}
      >
        <CloudOffIcon />
      </Button>
    </Hint>
  )
}

/**
 * Says this window is not saving, and offers the reload that gets it editing
 * again. After a clash the reload brings in the other window's version; the
 * work from this one is already in its kept copy.
 *
 * An icon rather than words because the header's left third is often under
 * 200px wide, and a label there squeezes the project name out of sight.
 */
function LockedMarker() {
  const lock = useEditorLock()
  if (!lock) return null
  const label =
    lock === "read-only"
      ? "Read-only. Reload to edit"
      : "Stopped saving. Reload to edit"
  return (
    <Hint label={label}>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={label}
        onClick={() => window.location.reload()}
      >
        <LockIcon />
      </Button>
    </Hint>
  )
}
