import * as React from "react"
import {
  CaptionsIcon,
  FileTextIcon,
  FilmIcon,
  LanguagesIcon,
  ScanSearchIcon,
  ScissorsIcon,
  TypeIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react"

import { ScrollArea } from "@/components/ui/scroll-area"
import { CaptionsDialog } from "@/components/video-editor/captions-dialog"
import { ClipPreviewTool } from "@/components/video-editor/clip-preview-tool"
import { ReviewTool } from "@/components/video-editor/review-tool"
import { EditorPanelHeader } from "@/components/video-editor/editor-panel-header"
import { useEditorRuntime } from "@/components/video-editor/editor-store"
import { JumpCutsDialog } from "@/components/video-editor/jump-cuts-dialog"
import { useProjectGuest } from "@/components/video-editor/project-guest"
import { TranscriptTool } from "@/components/video-editor/studio-transcript-panel"
import { readDescriptionAhead, readTemplatesAhead, SubtitlesDescription } from "@/components/video-editor/subtitles-description"
import { ToolTile } from "@/components/video-editor/tool-tile"
import { TranslateDialog } from "@/components/video-editor/translate-dialog"
import { loadAiToolsAvailability, type AiToolsAvailability } from "@/lib/api/video/ai-tools"
import { cn } from "@/lib/utils"

/** What the Tools panel shows: its list of tools, or Clip preview, the Transcript or the Description opened from it. */
export type ToolsView = "list" | "clip-preview" | "review" | "transcript" | "description"

/**
 * The Tools panel (`workspace/docs/tools-panel.md`). Tyler, 6 Dec 2026:
 * "Change the rail panel "Ai tools" to just "Tools". Move the discription
 * feature from subtitles rail panel to it. Also move transcript rail panel
 * features to it", then of the tabs they first came as: "Why is the 2 new
 * thing has to be in a dropdown and not part of the tools".
 *
 * One list of tools: Captions, Tighten and Another language open their
 * windows, and Clip preview, Transcript and Description open in the panel
 * itself, with an arrow back to the list. Clip preview never opens a window,
 * because a window would cover the timeline its playhead is moved on
 * (clip-preview.md). The editor holds which one is open, so it
 * is kept while another panel is open.
 *
 * Transcript and Description stay drawn while the list shows, so the words a
 * clip already showed, or a run picked for a cut, are still there on coming
 * back.
 *
 * A guest sent from Project has no AI, so a guest's Tools is the description
 * alone, as it was inside Subtitles.
 */
export function ToolsPanel({ view, onViewChange }: { view: ToolsView; onViewChange: (view: ToolsView) => void }) {
  const { videoId, projectId } = useEditorRuntime()
  const guest = useProjectGuest() !== null
  // The description and the templates are read as the panel opens, so the
  // Description shows at once.
  React.useEffect(() => {
    readDescriptionAhead(videoId).catch(() => undefined)
    if (!guest) readTemplatesAhead(projectId)
  }, [guest, projectId, videoId])

  if (guest) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <EditorPanelHeader icon={<FileTextIcon className="size-4" />} title="Description" />
        <DescriptionBody />
      </div>
    )
  }
  return <OwnerTools view={view} onViewChange={onViewChange} />
}

function OwnerTools({ view, onViewChange }: { view: ToolsView; onViewChange: (view: ToolsView) => void }) {
  const available = useAiToolsAvailability()
  const shows = (one: ToolsView) => cn("h-full min-h-0 flex-col", view === one ? "flex" : "hidden")
  const back = { label: "Back to Tools", onClick: () => onViewChange("list") }
  return (
    <>
      <div className={shows("list")}>
        <ToolsList available={available} onOpen={onViewChange} />
      </div>
      {view === "clip-preview" ? (
        <div className={shows("clip-preview")}>
          <ClipPreviewTool back={back} />
        </div>
      ) : null}
      {view === "review" ? (
        <div className={shows("review")}>
          <ReviewTool back={back} />
        </div>
      ) : null}
      <div className={shows("transcript")}>
        <TranscriptTool available={available} back={back} />
      </div>
      <div className={shows("description")}>
        <EditorPanelHeader back={back} title="Description" />
        <DescriptionBody />
      </div>
    </>
  )
}

function DescriptionBody() {
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="p-3">
        <SubtitlesDescription />
      </div>
    </ScrollArea>
  )
}

/** Which writers, voices and keys the AI tools can use, read once for the panel. */
function useAiToolsAvailability() {
  const [available, setAvailable] = React.useState<AiToolsAvailability | null>(null)
  React.useEffect(() => {
    let active = true
    loadAiToolsAvailability()
      .then((loaded) => {
        if (active) setAvailable(loaded)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])
  return available
}

type ToolId = "captions" | "tighten" | "translate" | "clip-preview" | "review" | "transcript" | "description"
type WindowId = Exclude<ToolId, "clip-preview" | "review" | "transcript" | "description">
/** The tools that open inside the panel rather than in a window. */
function opensInPanel(id: ToolId): id is Exclude<ToolId, WindowId> {
  return id === "clip-preview" || id === "review" || id === "transcript" || id === "description"
}

/**
 * One press each. Every line fits in two lines in the narrowest panel at
 * 1280, where the longer ones ran to five (Polish/08 Part 9).
 */
const TOOLS: { id: ToolId; label: string; description: string; Icon: LucideIcon }[] = [
  { id: "captions", label: "Captions", description: "Write the talking over the picture.", Icon: CaptionsIcon },
  // One clip, not the whole video: the picked clip, or the longest with sound (Part 12).
  { id: "tighten", label: "Tighten", description: "Cut the dead air from one clip.", Icon: ScissorsIcon },
  { id: "translate", label: "Another language", description: "Translate speech and subtitles.", Icon: LanguagesIcon },
  { id: "clip-preview", label: "Clip preview", description: "Moments you pick, first.", Icon: FilmIcon },
  // The Review list (review-list.md): Tyler, 8 Dec 2026, "A tile in Tools".
  { id: "review", label: "Review", description: "Stretches worth cutting.", Icon: ScanSearchIcon },
  { id: "transcript", label: "Transcript", description: "Cut by crossing out words.", Icon: TypeIcon },
  { id: "description", label: "Description", description: "The YouTube description.", Icon: FileTextIcon },
]

function ToolsList({ available, onOpen }: { available: AiToolsAvailability | null; onOpen: (view: ToolsView) => void }) {
  const { store } = useEditorRuntime()
  const [open, setOpen] = React.useState<WindowId | null>(null)
  const openChange = (id: WindowId) => (next: boolean) => setOpen(next ? id : null)

  function press(id: ToolId) {
    if (opensInPanel(id)) return onOpen(id)
    // Every window here ends by changing the timeline, and most cost credits
    // on the way, so a locked window stops them before they start.
    if (store.refuseIfLocked()) return
    setOpen(id)
  }

  return (
    <>
      <EditorPanelHeader icon={<WrenchIcon className="size-4" />} title="Tools" />
      <ScrollArea className="min-h-0 flex-1">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 p-3">
          {TOOLS.map(({ id, label, description, Icon }) => (
            <ToolTile key={id} label={label} description={description} Icon={Icon} onPress={() => press(id)} />
          ))}
        </div>
      </ScrollArea>
      <CaptionsDialog open={open === "captions"} onOpenChange={openChange("captions")} available={available} />
      <JumpCutsDialog
        open={open === "tighten"}
        onOpenChange={openChange("tighten")}
        canUseWords={available?.words || available?.openai || false}
        available={available}
      />
      <TranslateDialog open={open === "translate"} onOpenChange={openChange("translate")} available={available} />
    </>
  )
}
