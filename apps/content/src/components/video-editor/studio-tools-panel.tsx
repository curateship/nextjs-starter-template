import * as React from "react"
import {
  CaptionsIcon,
  FileTextIcon,
  FilmIcon,
  LanguagesIcon,
  MegaphoneIcon,
  MonitorPlayIcon,
  ScanSearchIcon,
  ScissorsIcon,
  SubtitlesIcon,
  TypeIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react"

import { ScrollArea } from "@/components/ui/scroll-area"
import { CaptionsTool } from "@/components/video-editor/captions-tool"
import { ClipPreviewTool } from "@/components/video-editor/clip-preview-tool"
import { EditorPanelHeader } from "@/components/video-editor/editor-panel-header"
import { EndScreenTool } from "@/components/video-editor/end-screen-tool"
import { useEditorRuntime, useEditorSelector } from "@/components/video-editor/editor-store"
import { useProjectGuest } from "@/components/video-editor/project-guest"
import { ReviewTool } from "@/components/video-editor/review-tool"
import { SectionLabel } from "@/components/video-editor/section-label"
import { AdsPanel } from "@/components/video-editor/studio-ads-panel"
import { SubtitlesPanel } from "@/components/video-editor/studio-subtitles-panel"
import { TranscriptTool } from "@/components/video-editor/studio-transcript-panel"
import { readDescriptionAhead, readTemplatesAhead, SubtitlesDescription } from "@/components/video-editor/subtitles-description"
import { TightenTool } from "@/components/video-editor/tighten-tool"
import { ToolTile } from "@/components/video-editor/tool-tile"
import { TranslateTool } from "@/components/video-editor/translate-dialog"
import { useReviewRows } from "@/components/video-editor/use-review-rows"
import { useRunningFor } from "@/components/video-assets/use-time-so-far"
import { useSubtitleProblems } from "@/components/video-editor/use-subtitle-check"
import { loadAiToolsAvailability, type AiToolsAvailability } from "@/lib/api/video/ai-tools"
import { plural } from "@/lib/format/plural"
import { cn } from "@/lib/utils"
import { adsOf } from "@/lib/video/ads"
import { previewOf } from "@/lib/video/clip-preview"
import { rowsToCheck, toCheckWords } from "@/lib/video/review-list"
import { formatClock } from "@/lib/video/timeline-utils"

/** Every tool in the Tools panel. */
export type ToolId =
  | "subtitles"
  | "captions"
  | "transcript"
  | "translate"
  | "tighten"
  | "review"
  | "clip-preview"
  | "description"
  | "ads"
  | "end-screen"

/** What the Tools panel shows: its list, or one tool opened from it. */
export type ToolsView = "list" | ToolId

/**
 * The Tools panel (`workspace/docs/tools-panel.md`). Tyler, 6 Dec 2026:
 * "Change the rail panel "Ai tools" to just "Tools". Move the discription
 * feature from subtitles rail panel to it. Also move transcript rail panel
 * features to it", then of the tabs they first came as: "Why is the 2 new
 * thing has to be in a dropdown and not part of the tools". Tyler, 8 Dec
 * 2026: "Move ads and subtitles into tools. Categorize tools into sections.
 * Captions, tightens and another language opens in the panel instead of
 * modal."
 *
 * One list of tools in three sections, and every tool opens in the panel
 * itself with an arrow back to the list. The editor holds which one is open,
 * so it is kept while another panel is open, and the editor keeps this panel
 * drawn once it has been opened (studio-panels.tsx), so a run carries on
 * whatever is shown.
 *
 * What stays drawn while something else shows:
 * - the list, so its scroll place and the tiles' running times are kept;
 * - Transcript and Description, so words a clip already showed, or a run
 *   picked for a cut, are still there on coming back;
 * - Captions, Tighten and Another language, from their first opening until
 *   they are done or cancelled, so the arrow back keeps what was picked and
 *   a paid run carries on and lands.
 * Clip preview, Trim clips, Subtitles, Ads and End screen are drawn only while they show.
 *
 * A guest sent from Project has no AI and no ads, so a guest's Tools is
 * Subtitles and Description.
 */
export function ToolsPanel({
  view,
  onViewChange,
  shown = true,
}: {
  view: ToolsView
  onViewChange: (view: ToolsView) => void
  /** Whether the Tools panel is the one on screen; counts are read only then. */
  shown?: boolean
}) {
  const { videoId, projectId } = useEditorRuntime()
  const guest = useProjectGuest() !== null
  // The description and the templates are read as the panel opens, so the
  // Description shows at once.
  React.useEffect(() => {
    readDescriptionAhead(videoId).catch(() => undefined)
    if (!guest) readTemplatesAhead(projectId)
  }, [guest, projectId, videoId])

  const tools = guest ? GUEST_TOOLS : OWNER_TOOLS
  // A guest never lands on a tool a guest has no tile for.
  const showing: ToolsView = view !== "list" && !tools.has(view) ? "list" : view
  // Each place is a `tool` box, so what is in it can fit itself to the panel's width.
  const shows = (one: ToolsView) => cn("@container/tool h-full min-h-0 flex-col", showing === one ? "flex" : "hidden")

  // Captions, Tighten and Another language are drawn from their first opening
  // until they are done or cancelled.
  const [kept, setKept] = React.useState<ReadonlySet<ToolId>>(() => new Set())
  if (KEPT_TOOLS.has(showing as ToolId) && !kept.has(showing as ToolId)) {
    setKept(new Set(kept).add(showing as ToolId))
  }
  // What each running tool's tile says, such as "Listening…".
  const [running, setRunning] = React.useState<Partial<Record<ToolId, string>>>({})
  const reportRunning = React.useMemo(() => {
    const one = (id: ToolId) => (word: string | null) =>
      setRunning((was) => {
        if ((was[id] ?? null) === word) return was
        const next = { ...was }
        if (word) next[id] = word
        else delete next[id]
        return next
      })
    return { captions: one("captions"), tighten: one("tighten"), translate: one("translate") }
  }, [])

  // The list's scroll place and the tile last opened, for the arrow back (Polish/11 Part 10).
  const listRef = React.useRef<HTMLDivElement>(null)
  const listPlace = React.useRef<{ top: number; tool: ToolId } | null>(null)
  const wasShowing = React.useRef(showing)
  React.useLayoutEffect(() => {
    const before = wasShowing.current
    wasShowing.current = showing
    if (showing !== "list" || before === "list") return
    const place = listPlace.current
    const viewport = listRef.current?.querySelector<HTMLElement>("[data-slot=scroll-area-viewport]")
    if (!place || !viewport) return
    viewport.scrollTop = place.top
    viewport.querySelector<HTMLElement>(`[data-tool="${place.tool}"]`)?.focus({ preventScroll: true })
  }, [showing])

  const available = useAiToolsAvailability(guest)
  const back = { label: "Back to Tools", onClick: () => onViewChange("list") }
  const done = (id: ToolId) => () => {
    setKept((was) => {
      const next = new Set(was)
      next.delete(id)
      return next
    })
    onViewChange("list")
  }

  function open(id: ToolId) {
    const viewport = listRef.current?.querySelector<HTMLElement>("[data-slot=scroll-area-viewport]")
    listPlace.current = { top: viewport?.scrollTop ?? 0, tool: id }
    onViewChange(id)
  }

  return (
    <>
      <div ref={listRef} className={shows("list")}>
        <ToolsList
          tools={tools}
          running={running}
          counting={shown && showing === "list"}
          onOpen={open}
        />
      </div>
      {showing === "subtitles" ? (
        <div className={shows("subtitles")}>
          <SubtitlesPanel back={back} />
        </div>
      ) : null}
      <div className={shows("description")}>
        <SubtitlesDescription back={back} />
      </div>
      {guest ? null : (
        <>
          <div className={shows("transcript")}>
            <TranscriptTool available={available} back={back} />
          </div>
          {kept.has("captions") ? (
            <div className={shows("captions")}>
              <CaptionsTool
                back={back}
                shown={shown && showing === "captions"}
                onDone={done("captions")}
                onRunning={reportRunning.captions}
                available={available}
              />
            </div>
          ) : null}
          {kept.has("tighten") ? (
            <div className={shows("tighten")}>
              <TightenTool
                back={back}
                shown={shown && showing === "tighten"}
                onDone={done("tighten")}
                onRunning={reportRunning.tighten}
                canUseWords={available?.words || available?.openai || false}
                available={available}
              />
            </div>
          ) : null}
          {kept.has("translate") ? (
            <div className={shows("translate")}>
              <TranslateTool back={back} shown={shown && showing === "translate"} onDone={done("translate")} onRunning={reportRunning.translate} available={available} />
            </div>
          ) : null}
          {showing === "clip-preview" ? (
            <div className={shows("clip-preview")}>
              <ClipPreviewTool back={back} />
            </div>
          ) : null}
          {showing === "review" ? (
            <div className={shows("review")}>
              <ReviewTool back={back} />
            </div>
          ) : null}
          {showing === "ads" ? (
            <div className={shows("ads")}>
              <AdsPanel back={back} />
            </div>
          ) : null}
          {showing === "end-screen" ? (
            <div className={shows("end-screen")}>
              <EndScreenTool back={back} />
            </div>
          ) : null}
        </>
      )}
    </>
  )
}

/** Which writers, voices and keys the AI tools can use, read once for the panel. A guest uses no AI. */
function useAiToolsAvailability(guest: boolean) {
  const [available, setAvailable] = React.useState<AiToolsAvailability | null>(null)
  React.useEffect(() => {
    if (guest) return
    let active = true
    loadAiToolsAvailability()
      .then((loaded) => {
        if (active) setAvailable(loaded)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [guest])
  return available
}

/**
 * The sections, in Tyler's words (8 Dec 2026, "By what it works on"), each
 * tool once. A guest sees only the sections their tools are in.
 */
const SECTIONS: { title: string; tools: ToolId[] }[] = [
  { title: "Subtitles and words", tools: ["subtitles", "captions", "transcript", "translate"] },
  { title: "Cut and trim", tools: ["tighten", "review"] },
  // Tyler, 8 Dec 2026: "The clip preview belongs to youtube section".
  { title: "For YouTube", tools: ["clip-preview", "description", "ads", "end-screen"] },
]

const OWNER_TOOLS: ReadonlySet<ToolId> = new Set(SECTIONS.flatMap((section) => section.tools))
const GUEST_TOOLS: ReadonlySet<ToolId> = new Set<ToolId>(["subtitles", "description"])

/** The tools that change the timeline from a run, so a locked editor refuses them before they open. */
const LOCKED_OUT: ReadonlySet<ToolId> = new Set<ToolId>(["captions", "tighten", "translate"])
/** The tools drawn from their first opening until done or cancelled. */
const KEPT_TOOLS: ReadonlySet<ToolId> = LOCKED_OUT

/**
 * One press each. Every line fits in two lines in the narrowest panel at
 * 1280, where the longer ones ran to five (Polish/08 Part 9); there the
 * lines are left out and the tiles are one row (Polish/11 Part 11).
 */
const TOOLS: Record<ToolId, { label: string; description: string; Icon: LucideIcon }> = {
  subtitles: { label: "Subtitles", description: "Lines for YouTube's CC button.", Icon: SubtitlesIcon },
  captions: { label: "Captions", description: "Write the talking over the picture.", Icon: CaptionsIcon },
  transcript: { label: "Transcript", description: "Cut by crossing out words.", Icon: TypeIcon },
  translate: { label: "Languages", description: "Translate speech and subtitles.", Icon: LanguagesIcon },
  // One clip, not the whole video: the picked clip, or the longest with sound (Polish/08 Part 12).
  tighten: { label: "Tighten", description: "Cut the dead air from one clip.", Icon: ScissorsIcon },
  // The Review list (review-list.md): Tyler, 8 Dec 2026, "A tile in Tools".
  // Named "Trim clips" since 8 Dec 2026 (Tyler: "The review tool should be renbamed to \"Trim clips\""); its id stays `review`.
  review: { label: "Trim clips", description: "Stretches worth cutting.", Icon: ScanSearchIcon },
  "clip-preview": { label: "Clip preview", description: "Your best moments at the start.", Icon: FilmIcon },
  description: { label: "Description", description: "The YouTube description.", Icon: FileTextIcon },
  ads: { label: "Ads", description: "Sponsor clips and text ads.", Icon: MegaphoneIcon },
  "end-screen": { label: "End screen", description: "A backdrop for YouTube's end screen.", Icon: MonitorPlayIcon },
}

function ToolsList({
  tools,
  running,
  counting,
  onOpen,
}: {
  tools: ReadonlySet<ToolId>
  running: Partial<Record<ToolId, string>>
  /** True while the list is on screen: what is waiting is read only then. */
  counting: boolean
  onOpen: (id: ToolId) => void
}) {
  const { store } = useEditorRuntime()

  function press(id: ToolId) {
    // Every one of these ends by changing the timeline, and most cost credits
    // on the way, so a locked editor stops them before they open.
    if (LOCKED_OUT.has(id) && store.refuseIfLocked()) return
    onOpen(id)
  }

  return (
    <>
      <EditorPanelHeader icon={<WrenchIcon className="size-4" />} title="Tools" />
      <ScrollArea className="min-h-0 flex-1">
        {/* One list out to the panel's edges, a line between tiles and no gaps, as the other panels' cards now sit
            (Tyler, 9 Dec 2026: "tehre are still gaps in the tools panel"). */}
        <div className="@container/tools grid grid-cols-[minmax(0,1fr)]">
          {SECTIONS.map((section) => {
            const here = section.tools.filter((id) => tools.has(id))
            if (!here.length) return null
            const headingId = `tools-${section.title.toLowerCase().replaceAll(" ", "-")}`
            return (
              <section key={section.title} className="grid border-b border-border" aria-labelledby={headingId}>
                <SectionLabel id={headingId}>{section.title}</SectionLabel>
                {here.map((id) => {
                  const { label, description, Icon } = TOOLS[id]
                  const word = running[id]
                  return (
                    <ToolTile
                      key={id}
                      id={id}
                      label={label}
                      description={description}
                      Icon={Icon}
                      meta={word ? <RunningFor word={word} /> : counting ? <Waiting id={id} /> : null}
                      onPress={() => press(id)}
                    />
                  )
                })}
              </section>
            )
          })}
        </div>
      </ScrollArea>
    </>
  )
}

/** "Listening… 0:12" on a tile whose run carries on behind the list (Polish/11 Part 6). */
function RunningFor({ word }: { word: string }) {
  const ms = useRunningFor(true)
  return (
    <span role="status">
      {word} {formatClock(ms ?? 0)}
    </span>
  )
}

/**
 * What is waiting in a tool, on its tile, or nothing (Polish/11 Part 5).
 * Each reads what the editor already holds, except Review, which shares the
 * scans its own list reads.
 */
function Waiting({ id }: { id: ToolId }) {
  if (id === "subtitles") return <SubtitlesWaiting />
  if (id === "ads") return <AdsWaiting />
  if (id === "review") return <ReviewWaiting />
  if (id === "clip-preview") return <ClipPreviewWaiting />
  return null
}

function SubtitlesWaiting() {
  const lines = useEditorSelector((state) => state.subtitles)
  const problems = useSubtitleProblems().size
  if (!lines.length) return null
  const count = `${lines.length.toLocaleString()} ${plural(lines.length, "line", "lines")}`
  return <>{problems ? `${count} · ${problems.toLocaleString()} to fix` : count}</>
}

function AdsWaiting() {
  const count = useEditorSelector((state) => adsOf(state.tracks).length)
  return count ? <>{`${count} ${plural(count, "ad", "ads")}`}</> : null
}

function ReviewWaiting() {
  const count = rowsToCheck(useReviewRows().rows).length
  return count ? <>{toCheckWords(count)}</> : null
}

function ClipPreviewWaiting() {
  const count = useEditorSelector((state) => previewOf(state.tracks).pieces.length)
  return count ? <>{`${count} ${plural(count, "clip", "clips")}`}</> : null
}
