import * as React from "react"
import {
  Loader2Icon,
  RotateCcw,
  SlidersHorizontal,
  ArrowRightToLineIcon,
  BlendIcon,
  DropletsIcon,
  GaugeIcon,
  LogInIcon,
  MoveHorizontalIcon,
  MoveIcon,
  PaletteIcon,
  ShapesIcon,
  SquareIcon,
  TimerIcon,
  TypeIcon,
  Volume2Icon,
  WholeWordIcon,
} from "lucide-react"
import { toast } from "sonner"

import {
  ColorField,
  FieldLabel,
  InspectorCard,
  SliderField,
  SwitchField,
} from "@/components/broadcasts/inspector-fields"
import { ScrollArea } from "@/components/ui/scroll-area"
import { DashboardCardHeader, DashboardCardTitleHeader } from "@/components/shared/dashboard-card-header"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { VideoMediaTab } from "@/components/video-editor/video-media-tab"
import { FractionSliderField } from "@/components/video-editor/inspector-fraction-field"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import {
  DEFAULT_TIMER_COLOR,
  DEFAULT_TIMER_FONT,
  DEFAULT_TIMER_LINE_WIDTH,
  isTimerClip,
  TIMER_LABEL_MAX,
} from "@/lib/video/timer"
import {
  CLIP_VOLUME_STEP,
  clipVolume,
  DEFAULT_CLIP_VOLUME,
  MAX_CLIP_VOLUME,
  MIN_CLIP_VOLUME,
  storedPlaybackValue,
} from "@/lib/video/clip-playback"
import { usePlatformInset } from "@/components/video-editor/caption-settings-context"
import {
  retryCleanSound,
  useCleanSounds,
} from "@/components/video-editor/sound-tool-store"
import {
  cleanSoundKey,
  DEFAULT_VOICE_CLEAN,
  soundRecipe,
  VOICE_CLEAN_OPTIONS,
  type VoiceCleanStrength,
} from "@/lib/video/voice-clean"
import {
  MAX_PROGRESS_BAR_THICKNESS,
  MIN_PROGRESS_BAR_THICKNESS,
  newProgressBar,
  PROGRESS_BAR_EDGE_OPTIONS,
  type ProgressBar,
  type ProgressBarEdge,
} from "@/lib/video/progress-bar"
import {
  DEFAULT_SHAPE_COLOR,
  MAX_SHAPE_LINE_WIDTH,
  MIN_SHAPE_LINE_WIDTH,
  SHAPE_KINDS,
  SHAPE_LABELS,
  shapeLineWidth,
  type ShapeKind,
} from "@/lib/video/shapes"
import {
  BLUR_SHAPE_LABELS,
  BLUR_SHAPES,
  blurShape,
  blurStrength,
  isBlurClip,
  MAX_BLUR_STRENGTH,
  MIN_BLUR_STRENGTH,
  type BlurShape,
} from "@/lib/video/blur"
import { BlurFollowCard, ItemFollowCard } from "@/components/video-editor/blur-follow-card"
import { SocialStickerCards } from "@/components/video-editor/social-sticker-inspector"
import { AdInspectorCard } from "@/components/video-editor/ad-inspector-card"
import {
  InspectorCollapseAllButton,
  InspectorCollapseAllProvider,
  useInspectorCollapseAll,
} from "@/components/shared/inspector-card"
import { ColourLookField } from "@/components/video-editor/colour-look-field"
import { isSocialClip } from "@/lib/video/social-stickers"
import {
  CLIP_COLOUR_STEP,
  clipColour,
  isColourTouched,
  MAX_CLIP_BRIGHTNESS,
  MAX_CLIP_CONTRAST,
  MAX_CLIP_SATURATION,
  MAX_CLIP_WARMTH,
  MIN_CLIP_BRIGHTNESS,
  MIN_CLIP_CONTRAST,
  MIN_CLIP_SATURATION,
  MIN_CLIP_WARMTH,
  UNTOUCHED_COLOUR,
  type ClipColour,
} from "@/lib/video/clip-colour"
import {
  clipMotion,
  CLIP_MOTION_OPTIONS,
  type ClipMotion,
} from "@/lib/video/clip-motion"
import {
  CAPTION_ANIMATIONS,
  resolveCaptionAnimation,
} from "@/lib/video/caption-animations"
import {
  clampTransitionMs,
  DEFAULT_TRANSITION_MS,
  isTransitionableKind,
  MAX_TRANSITION_MS,
  MIN_TRANSITION_MS,
  precedingClipOnTrack,
  TRANSITION_ADJACENCY_EPS_MS,
  TRANSITION_OPTIONS,
  type TransitionKind,
} from "@/lib/video/clip-transitions"
import {
  FADE_SLIDER_MAX,
  FADE_SLIDER_OFF,
  FADE_SLIDER_STEP,
  fadeSliderValue,
  fitFadePair,
  formatFade,
  pictureFadesOverruled,
  storedFade,
  type FadePair,
} from "@/lib/video/clip-fades"
import {
  captionWordsMatchTimes,
  DEFAULT_CAPTION_WORD_COLOR,
} from "@/lib/video/caption-words"
import {
  requireTextFont,
  TEXT_FONTS,
  type TextFontId,
} from "@/lib/video/text-fonts"
import {
  DEFAULT_TEXT_STROKE_COLOR,
  DEFAULT_TEXT_STROKE_WIDTH,
  TEXT_STROKE_WIDTH_MAX,
} from "@/lib/video/text-lines"
import { cn } from "@/lib/utils"
import { formatClipLength } from "@/lib/video/timeline-utils"
import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { MakeItMoveCard } from "@/components/video-editor/moving-stills"
import { RemakeCard } from "@/components/video-editor/remake-clips"
import { useClipPatch } from "@/components/video-editor/use-edit-run"
import { ZoomInspectorCard } from "@/components/video-editor/zoom-inspector-card"
import { AiBudgetCard } from "@/components/video-editor/ai-budget-indicator"
import { useProjectGuest } from "@/components/video-editor/project-guest"
import { EditorDraftCards, EditorDraftMenu } from "@/components/content-app/draft-details/editor-draft-cards"
import type { DraftLinkedPanel } from "@/components/content-app/draft-details/draft-place"
import { ClipSettingsMenu } from "@/components/video-editor/clip-settings-menu"
import { FrameCards } from "@/components/video-editor/frame-cards"
import { useClipFootage } from "@/components/video-editor/use-clip-footage"
import { WordsToAvoidNote } from "@/components/video-editor/words-to-avoid-note"
import {
  footageFrameRate,
  type FootageFrameRate,
} from "@/lib/video/footage-frame-rate"
import type { RenderFrameRate } from "@/lib/video/render"
import { useVideoPanelTab, VIDEO_PANEL_TABS, type VideoPanelTab } from "@/lib/video/video-panel-tab"
import {
  findClip,
  useEditorRuntime,
  useEditorSelector,
  type EditorClip,
} from "@/components/video-editor/editor-store"
import { Hint } from "@/components/video-assets/hint"

/**
 * The right-hand panel: what the selected clip is, and every setting on it.
 * With nothing selected it is the video's own, in two tabs: Media, its files,
 * and Summary, its cards.
 *
 * It is built from the app's own options-panel parts — the same cards, sliders,
 * colour rows and switches the newsletter editor uses — so a setting here looks
 * and behaves like a setting anywhere else in the app.
 */

const CLIP_KIND_LABEL: Record<EditorClip["kind"], string> = {
  video: "Video",
  audio: "Audio",
  image: "Picture",
  text: "Text",
  shape: "Shape",
}

export function StudioInspector({
  onOpenPanel,
  onAnotherLanguage,
}: {
  /** Opens one of the rail's panels, for the draft cards' All exports and Template. */
  onOpenPanel: (panel: DraftLinkedPanel) => void
  /** Opens the Another language window, which the editor holds. Absent for a guest. */
  onAnotherLanguage?: () => void
}) {
  const guest = useProjectGuest() !== null
  const clip = useEditorSelector((state) =>
    state.selectedClipId
      ? (findClip(state.tracks, state.selectedClipId)?.clip ?? null)
      : null
  )
  const pickedCount = useEditorSelector((state) => state.selectedClipIds.length)
  // Shuts or opens every card at once (Tyler, 4 Nov 2026: "add an icon in the
  // inspector panel to collapse and uncollapse all the cards at once"). The
  // shell's own button, as the page editor's panel uses it.
  const collapseAll = useInspectorCollapseAll()
  const foldAll = (
    <InspectorCollapseAllButton nextOpen={collapseAll.nextOpen} onPress={() => collapseAll.setAll(collapseAll.nextOpen)} />
  )
  // The tabs with no clip picked (Tyler, 20 Dec 2026: "remove the title and add 2 tabs here").
  const [tab, setTab] = useVideoPanelTab()

  return (
    <div data-screen-label="Inspector" className="flex h-full min-h-0 flex-col">
      {clip ? (
        <DashboardCardTitleHeader
          // The kind of clip always reads in full: a long file name beside it is cut first.
          className="[&>h2]:shrink-0"
          icon={<SlidersHorizontal className="size-4" />}
          title={
            isBlurClip(clip)
              ? "Blur"
              : isSocialClip(clip)
                ? "Sticker"
                : isTimerClip(clip)
                  ? "Timer"
                  : CLIP_KIND_LABEL[clip.kind]
          }
          meta={clipWords(clip)}
          action={
            <div className="flex items-center gap-1">
              {foldAll}
              {/* A video, picture or sound clip's ⋮, last: its footage, Speed, Loop and Steady (clip-settings-menu.md). */}
              {!isBlurClip(clip) && !isSocialClip(clip) && !isTimerClip(clip) ? <ClipSettingsMenu clip={clip} /> : null}
            </div>
          }
        />
      ) : (
        // With nothing picked the panel is the video's own, in two tabs where its name was: the name is already in
        // the editor's header (draft-panel.md).
        <DashboardCardHeader>
          {/* Underlined, as the editor's other tab rows are (sounds-tabs.tsx). */}
          <DashboardTabs style="underline" value={tab} onValueChange={(next) => setTab(next as VideoPanelTab)} tabs={VIDEO_PANEL_TABS} />
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {tab === "summary" ? foldAll : null}
            {/* The video's ⋮, last, as on Content. A guest renames and deletes nothing. */}
            {guest ? null : <EditorDraftMenu onAnotherLanguage={onAnotherLanguage} />}
          </div>
        </DashboardCardHeader>
      )}

      {!clip && tab === "media" ? (
        <VideoMediaTab />
      ) : (
      <InspectorCollapseAllProvider signal={collapseAll.signal}>
      <ScrollArea className="min-h-0 flex-1">
        {/* The cards sit as a project's Content panel draws them: right under the header, one on the next, and out
            to the panel's edges when Styling's Panel cards are edge to edge (Tyler, 9 Dec 2026: "remove the gaps
            here in video editor right panel", then "left panels too"). With nothing picked, one column no card can
            widen, so the video's cards never run past the edge of the screen (draft-panel.md). */}
        <div
          data-side-panel-body=""
          className={cn("grid auto-rows-min", PANEL_GUTTER, !clip && "grid-cols-[minmax(0,1fr)]")}
        >
          {/* With a group picked, the cards still change one clip, the last picked, so the panel says which
              (Polish/14 Part 35). Moving, copying and deleting still take the whole group. */}
          {clip && pickedCount > 1 ? (
            <p role="status" className="px-3 py-2 text-sm text-muted-foreground">
              Changes go to <span className="font-medium text-foreground">{clipWords(clip)}</span> only. {pickedCount} clips
              picked.
            </p>
          ) : null}
          {clip?.ad ? <AdInspectorCard clip={clip} /> : null}
          {!clip ? (
            <ProjectProps onOpenPanel={onOpenPanel} onAnotherLanguage={onAnotherLanguage} />
          ) : clip.kind === "text" ? (
            <TextInspector clip={clip} />
          ) : isBlurClip(clip) ? (
            <BlurInspector clip={clip} />
          ) : isSocialClip(clip) ? (
            <>
              <SocialStickerCards clip={clip} />
              <FadesSection clip={clip} />
            </>
          ) : isTimerClip(clip) ? (
            <TimerInspector clip={clip} />
          ) : clip.kind === "shape" ? (
            <ShapeInspector clip={clip} />
          ) : (
            <MediaInspector clip={clip} />
          )}
          {clip && !clip.ad && !isBlurClip(clip) ? <ItemFollowCard clip={clip} /> : null}
        </div>
      </ScrollArea>
      </InspectorCollapseAllProvider>
      )}
    </div>
  )
}

/**
 * The inspector with no clip picked: the video's own panel, the same cards in
 * the same order as on its project's Content tab (draft-panel.md; Tyler,
 * 3 Dec 2026: "The editor right panel and the project's content right panel
 * should be as one"). After them come the cards only the editor has, since
 * they change the open video: Frame rate, the AI budget and, once the
 * Elements panel has put one on the video, the Progress bar.
 */
function ProjectProps({
  onOpenPanel,
  onAnotherLanguage,
}: {
  onOpenPanel: (panel: DraftLinkedPanel) => void
  onAnotherLanguage?: () => void
}) {
  const guest = useProjectGuest() !== null
  const bar = useEditorSelector((state) => state.progressBar)
  return (
    <EditorDraftCards onOpenPanel={onOpenPanel} onAnotherLanguage={onAnotherLanguage}>
      <FrameRateCard />
      {/* A guest sent from Project uses no AI and sees no spending. */}
      {guest ? null : <AiBudgetCard />}
      {bar ? <ProgressBarCard /> : null}
    </EditorDraftCards>
  )
}

/**
 * How many frames a second the video is exported at (frame-rate.md). It
 * follows the footage unless 30 or 60 is picked here. Tyler, 3 Dec 2026:
 * "Shouldnt this be set within the timeline itself or the format the video
 * is recorded rather than export?"
 */
function FrameRateCard() {
  const { dispatch } = useEditorRuntime()
  const picked = useEditorSelector((state) => state.frameRate)
  const tracks = useEditorSelector((state) => state.tracks)
  const { rates } = useClipFootage()
  const footage = footageFrameRate(tracks, rates)

  return (
    <InspectorCard
      icon={<GaugeIcon />}
      title="Frame rate"
      description="How many pictures a second the export shows."
    >
      {/* A dropdown, not tabs: three tabs could not shrink to the panel at
          its narrowest and pushed it past the edge of the screen. */}
      <Select
        value={picked ? String(picked) : "footage"}
        onValueChange={(next) =>
          dispatch({
            type: "SET_FRAME_RATE",
            frameRate: next === "footage" ? null : (Number(next) as RenderFrameRate),
          })
        }
      >
        <SelectTrigger aria-label="Frame rate" className="w-full min-w-0">
          <SelectValue className="min-w-0 truncate" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="footage">Match the footage</SelectItem>
          <SelectItem value="30">30 frames a second</SelectItem>
          <SelectItem value="60">60 frames a second</SelectItem>
        </SelectContent>
      </Select>
      <FadeNote>{frameRateNote(picked, footage)}</FadeNote>
    </InspectorCard>
  )
}

/** What the pick does with this footage, in one sentence. */
function frameRateNote(
  picked: RenderFrameRate | null,
  footage: FootageFrameRate
) {
  if (picked === null) {
    if (footage.rate === 60) {
      return "60 frames a second, because a clip was filmed at 60."
    }
    return footage.unread
      ? "30 frames a second for now. A clip is still being read."
      : "30 frames a second. No clip was filmed at 60."
  }
  if (picked === 30 && footage.rate === 60) {
    return "A clip filmed at 60 loses every other frame."
  }
  if (picked === 60 && footage.rate === 30 && !footage.unread) {
    return "No clip was filmed at 60, so this looks the same and takes longer to export."
  }
  return footage.unread ? "A clip is still being read." : "The same as the footage."
}

/**
 * The bar along one edge that fills as the video plays. It belongs to the
 * project, so it is set here with no clip picked. The Elements panel's Progress
 * bar button is the other way to switch it on.
 */
function ProgressBarCard() {
  const { dispatch } = useEditorRuntime()
  const bar = useEditorSelector((state) => state.progressBar)
  const inset = usePlatformInset()

  function set(next: ProgressBar | null) {
    dispatch({ type: "SET_PROGRESS_BAR", progressBar: next })
  }

  return (
    <InspectorCard
      icon={<MoveHorizontalIcon />}
      title="Progress bar"
      description="A thin bar that fills as the video plays."
    >
      <SwitchField
        id="progress-bar-on"
        label="Show a progress bar"
        description="It runs the whole length of the video."
        checked={!!bar}
        onChange={(on) => set(on ? newProgressBar(inset.bottom) : null)}
      />
      {bar ? (
        <>
          <Tabs
            value={bar.edge}
            onValueChange={(edge) =>
              set({
                ...bar,
                edge: edge as ProgressBarEdge,
                // Kept clear of the platform's strip on whichever edge it moves to.
                inset: newProgressBar(edge === "top" ? inset.top : inset.bottom).inset,
              })
            }
          >
            <TabsList aria-label="Which edge the bar runs along">
              {PROGRESS_BAR_EDGE_OPTIONS.map((option) => (
                <TabsTrigger key={option.id} value={option.id}>
                  {option.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <ColorField
            label="Colour"
            value={bar.color}
            onChange={(color) => set({ ...bar, color })}
          />
          <SliderField
            id="progress-bar-thickness"
            label="Thickness"
            value={bar.thickness}
            min={MIN_PROGRESS_BAR_THICKNESS}
            max={MAX_PROGRESS_BAR_THICKNESS}
            onChange={(thickness) => set({ ...bar, thickness })}
          />
        </>
      ) : null}
    </InspectorCard>
  )
}

/**
 * An arrow or a circle drawn over the video. It is moved on the preview: the
 * box round it drags the whole shape, and the two dots drag its ends.
 */
function ShapeInspector({ clip }: { clip: EditorClip }) {
  const { patch, patchDrag } = useClipPatch(clip.id)

  return (
    <>
      <InspectorCard
        icon={<ShapesIcon />}
        title="Shape"
        description="Drag it on the preview, or drag a dot to move one end."
      >
        <Tabs
          value={clip.shape ?? "arrow"}
          onValueChange={(shape) =>
            patch({ shape: shape as ShapeKind, name: SHAPE_LABELS[shape as ShapeKind] })
          }
        >
          <TabsList aria-label="Which shape">
            {SHAPE_KINDS.map((kind) => (
              <TabsTrigger key={kind} value={kind}>
                {SHAPE_LABELS[kind]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <ColorField
          label="Colour"
          value={clip.color ?? DEFAULT_SHAPE_COLOR}
          onChange={(color) => patch({ color }, "color")}
        />
        <FractionSliderField
          id="shape-line-width"
          label="Line thickness"
          value={shapeLineWidth(clip)}
          min={MIN_SHAPE_LINE_WIDTH}
          max={MAX_SHAPE_LINE_WIDTH}
          step={1}
          format={formatPx}
          onChange={(lineWidth, firstOfDrag) => patchDrag({ lineWidth }, firstOfDrag)}
        />
        <SwitchField
          id="shape-draw-on"
          label="Draws itself on"
          description="Over its first half second. Off, it is simply there."
          checked={!!clip.drawOn}
          onChange={(drawOn) => patch({ drawOn: drawOn || undefined })}
        />
      </InspectorCard>

      <FadesSection clip={clip} />

    </>
  )
}

/**
 * A timer (timer.md): it counts down over its own length, so making it
 * longer on the timeline is what sets its time. Dragged and resized on the
 * preview like a circle.
 */
function TimerInspector({ clip }: { clip: EditorClip }) {
  const { patch, patchDrag } = useClipPatch(clip.id)

  return (
    <>
      <InspectorCard
        icon={<TimerIcon />}
        title="Timer"
        description="Counts down over its own length on the timeline. Drag it on the preview, or a dot to resize it."
      >
        <div className="grid gap-2.5">
          <FieldLabel htmlFor="timer-above">Words above the time</FieldLabel>
          <Textarea
            id="timer-above"
            rows={1}
            maxLength={TIMER_LABEL_MAX}
            value={clip.timerAbove ?? ""}
            placeholder="FOCUS"
            onChange={(event) => patch({ timerAbove: event.target.value || undefined }, "above")}
          />
        </div>
        <div className="grid gap-2.5">
          <FieldLabel htmlFor="timer-below">Words below the time</FieldLabel>
          <Textarea
            id="timer-below"
            rows={1}
            maxLength={TIMER_LABEL_MAX}
            value={clip.timerBelow ?? ""}
            placeholder="Round 1/6"
            onChange={(event) => patch({ timerBelow: event.target.value || undefined }, "below")}
          />
        </div>
        <SwitchField
          id="timer-up"
          label="Count up"
          description="From 00:00 instead of down to it."
          checked={!!clip.timerUp}
          onChange={(on) => patch({ timerUp: on || undefined })}
        />
        <SwitchField
          id="timer-ring"
          label="Ring"
          description="A ring round the time that empties as it runs."
          checked={clip.timerRing !== false}
          onChange={(on) => patch({ timerRing: on ? undefined : false })}
        />
        <div className="grid gap-2.5">
          <FieldLabel htmlFor="timer-font">Font</FieldLabel>
          <Select
            value={requireTextFont(clip.fontId ?? DEFAULT_TIMER_FONT).id}
            onValueChange={(fontId) => patch({ fontId: requireTextFont(fontId as TextFontId).id })}
          >
            <SelectTrigger id="timer-font" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TEXT_FONTS.map((font) => (
                <SelectItem key={font.id} value={font.id} style={{ fontFamily: font.family }}>
                  {font.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <ColorField
          label="Colour"
          value={clip.color ?? DEFAULT_TIMER_COLOR}
          onChange={(color) => patch({ color }, "color")}
        />
        {clip.timerRing !== false ? (
          <FractionSliderField
            id="timer-line-width"
            label="Ring thickness"
            value={clip.lineWidth ?? DEFAULT_TIMER_LINE_WIDTH}
            min={MIN_SHAPE_LINE_WIDTH}
            max={MAX_SHAPE_LINE_WIDTH}
            step={1}
            format={formatPx}
            onChange={(lineWidth, firstOfDrag) => patchDrag({ lineWidth }, firstOfDrag)}
          />
        ) : null}
      </InspectorCard>

      <FadesSection clip={clip} />

    </>
  )
}

/**
 * A blur over one spot (blur.md). It is moved on the preview like a circle:
 * the box drags it whole, and the two dots drag its corners.
 */
function BlurInspector({ clip }: { clip: EditorClip }) {
  const { patch, patchDrag } = useClipPatch(clip.id)

  return (
    <>
      <InspectorCard
        icon={<DropletsIcon />}
        title="Blur"
        description="Drag it over what should not show, or drag a dot to resize it."
      >
        <Tabs
          value={blurShape(clip)}
          onValueChange={(shape) => patch({ blurShape: shape as BlurShape })}
        >
          <TabsList aria-label="Blur shape">
            {BLUR_SHAPES.map((shape) => (
              <TabsTrigger key={shape} value={shape}>
                {BLUR_SHAPE_LABELS[shape]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <FractionSliderField
          id="blur-strength"
          label="Strength"
          value={blurStrength(clip)}
          min={MIN_BLUR_STRENGTH}
          max={MAX_BLUR_STRENGTH}
          step={1}
          format={formatPx}
          onChange={(blurStrength, firstOfDrag) => patchDrag({ blurStrength }, firstOfDrag)}
        />
      </InspectorCard>

      <BlurFollowCard clip={clip} />

      <FadesSection clip={clip} />

    </>
  )
}

function TextInspector({ clip }: { clip: EditorClip }) {
  const { patch, patchDrag } = useClipPatch(clip.id)

  const boxed = !!clip.highlightColor
  const outlined = !!clip.strokeColor && !!clip.strokeWidth

  return (
    <>
      <InspectorCard
        icon={<TypeIcon />}
        title="The words"
        description="What this appears as on the picture."
      >
        <div className="grid gap-2.5">
          <FieldLabel htmlFor="clip-text">Words on it</FieldLabel>
          <Textarea
            id="clip-text"
            rows={1}
            value={clip.text ?? ""}
            onChange={(event) => patch({ text: event.target.value }, "text")}
          />
          <WordsToAvoidNote text={clip.text ?? ""} />
        </div>
        <div className="grid gap-2.5">
          <FieldLabel htmlFor="clip-font">Font</FieldLabel>
          <Select
            value={requireTextFont(clip.fontId).id}
            onValueChange={(fontId) =>
              patch({ fontId: requireTextFont(fontId as TextFontId).id })
            }
          >
            <SelectTrigger id="clip-font" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TEXT_FONTS.map((font) => (
                <SelectItem
                  key={font.id}
                  value={font.id}
                  style={{ fontFamily: font.family }}
                >
                  {font.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <FractionSliderField
          id="clip-font-size"
          label="Size"
          value={clip.fontSize ?? 78}
          min={40}
          max={140}
          step={1}
          format={formatPx}
          onChange={(fontSize, firstOfDrag) => patchDrag({ fontSize }, firstOfDrag)}
        />
        <ColorField
          label="Colour"
          value={clip.color ?? "#ffffff"}
          onChange={(color) => patch({ color }, "color")}
        />
        <SwitchField
          id="clip-outline"
          label="Outline"
          description="A line round each letter."
          checked={outlined}
          onChange={(on) =>
            patch(
              on
                ? {
                    strokeColor: DEFAULT_TEXT_STROKE_COLOR,
                    strokeWidth: DEFAULT_TEXT_STROKE_WIDTH,
                  }
                : { strokeColor: undefined, strokeWidth: undefined }
            )
          }
        />
        {outlined ? (
          <>
            <ColorField
              label="Outline colour"
              value={clip.strokeColor ?? DEFAULT_TEXT_STROKE_COLOR}
              onChange={(strokeColor) => patch({ strokeColor }, "strokeColor")}
            />
            <FractionSliderField
              id="clip-outline-width"
              label="Outline thickness"
              value={clip.strokeWidth ?? DEFAULT_TEXT_STROKE_WIDTH}
              min={1}
              max={TEXT_STROKE_WIDTH_MAX}
              step={1}
              format={formatPx}
              onChange={(strokeWidth, firstOfDrag) => patchDrag({ strokeWidth }, firstOfDrag)}
            />
          </>
        ) : null}
      </InspectorCard>

      <InspectorCard
        icon={<LogInIcon />}
        title="How it arrives"
        description="What the words do the moment they appear."
      >
        <div className="grid gap-2.5">
          <FieldLabel htmlFor="clip-animation">Entrance</FieldLabel>
          <Select
            value={resolveCaptionAnimation(clip.animation)}
            onValueChange={(animation) =>
              patch({ animation: resolveCaptionAnimation(animation) })
            }
          >
            <SelectTrigger id="clip-animation" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CAPTION_ANIMATIONS.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  {option.label} - {option.description}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </InspectorCard>

      {clip.wordTimes?.length ? <WordByWord clip={clip} /> : null}

      <FadesSection clip={clip} />

      <InspectorCard icon={<SquareIcon />} title="Behind it">
        <SwitchField
          id="clip-highlight"
          label="Highlight box"
          description="A block of colour behind the words."
          checked={boxed}
          onChange={(on) => patch({ highlightColor: on ? "#111827" : undefined })}
        />
        {boxed ? (
          <ColorField
            label="Box colour"
            value={clip.highlightColor ?? "#111827"}
            onChange={(highlightColor) => patch({ highlightColor }, "highlightColor")}
          />
        ) : null}
      </InspectorCard>

    </>
  )
}

/**
 * Lighting up each word as it is said. Only a caption written from speech
 * knows when its words are said, so only those show this card.
 */
function WordByWord({ clip }: { clip: EditorClip }) {
  const { patch } = useClipPatch(clip.id)
  const lit = !!clip.activeWordColor

  return (
    <InspectorCard
      icon={<WholeWordIcon />}
      title="Word by word"
      description={
        captionWordsMatchTimes(clip)
          ? undefined
          : "The words were edited to a different number than were said, so no word lights up. Put the same number back to bring it back."
      }
    >
      <SwitchField
        id="clip-word-highlight"
        label="Light up each word"
        description="The word being said turns a colour of its own."
        checked={lit}
        onChange={(on) =>
          patch({ activeWordColor: on ? DEFAULT_CAPTION_WORD_COLOR : undefined })
        }
      />
      {lit ? (
        <ColorField
          label="Spoken word colour"
          value={clip.activeWordColor ?? DEFAULT_CAPTION_WORD_COLOR}
          onChange={(activeWordColor) => patch({ activeWordColor }, "word-colour")}
        />
      ) : null}
    </InspectorCard>
  )
}

/** A text clip is called by its words, as on the timeline. */
function clipWords(clip: EditorClip) {
  return clip.kind === "text" ? clip.text || clip.name : clip.name
}

function formatPx(value: number) {
  return `${value} px`
}

function formatVolume(value: number) {
  return `${Math.round(value * 100)}%`
}

/**
 * How loud this clip's own sound plays. Nothing for a picture, which has none.
 *
 * Full is as loud as it goes, because that is as loud as the browser can play
 * a file in the preview, and a slider that promised more would be right only
 * after an export.
 *
 * The slider reports while it is dragged and again when it is let go. The
 * reports during the drag are marked as one continuous edit, so undo steps
 * back over the whole drag rather than over every value it passed through.
 */
function VolumeField({ clip }: { clip: EditorClip }) {
  const { dispatch } = useEditorRuntime()
  if (clip.kind !== "video" && clip.kind !== "audio") return null

  return (
    <FractionSliderField
      id="clip-volume"
      label="Volume"
      value={clipVolume(clip)}
      min={MIN_CLIP_VOLUME}
      max={MAX_CLIP_VOLUME}
      step={CLIP_VOLUME_STEP}
      format={formatVolume}
      onChange={(volume, firstOfDrag) =>
        dispatch({
          type: "UPDATE_CLIP",
          clipId: clip.id,
          patch: { volume: storedPlaybackValue(volume, DEFAULT_CLIP_VOLUME) },
          transient: !firstOfDrag,
        })
      }
    />
  )
}

/**
 * Taking hum, hiss and room noise out of the clip's sound (voice-clean.ts).
 * The export cleans the sound itself; the preview waits for the background
 * worker's cleaned copy and says so on the clip until it arrives.
 */
function VoiceCleanField({ clip }: { clip: EditorClip }) {
  return (
    <SoundCleanField
      clip={clip}
      field="voiceClean"
      id="clip-voice-clean"
      label="Clean up the voice"
      description="Takes out hum, hiss and steady room noise."
      strengthsLabel="How strongly the voice is cleaned"
    />
  )
}

/**
 * Lower wind noise (lower-wind-noise.md): the low rumble of wind taken out of
 * this clip's sound, at Light, Medium or Strong. It shares the cleaned copy
 * with Clean up the voice, so the preview waits for the same one.
 */
function WindField({ clip }: { clip: EditorClip }) {
  return (
    <SoundCleanField
      clip={clip}
      field="wind"
      id="clip-wind"
      label="Lower wind noise"
      description="Takes out the low rumble of wind and leaves the voice."
      strengthsLabel="How strongly the wind is lowered"
    />
  )
}

function SoundCleanField({
  clip,
  field,
  id,
  label,
  description,
  strengthsLabel,
}: {
  clip: EditorClip
  field: "voiceClean" | "wind"
  id: string
  label: string
  description: string
  strengthsLabel: string
}) {
  const { dispatch } = useEditorRuntime()
  const states = useCleanSounds(React.useMemo(() => [clip], [clip]))
  if ((clip.kind !== "video" && clip.kind !== "audio") || !clip.mediaId) {
    return null
  }
  const mediaId = clip.mediaId
  const strength = clip[field]
  const recipe = soundRecipe(clip)
  // Both on share one copy, so its state shows once, under the voice.
  const ownsState = field === "voiceClean" || !clip.voiceClean
  const state = strength && recipe && ownsState ? states.get(cleanSoundKey(mediaId, recipe)) : undefined

  return (
    <>
      <SwitchField
        id={id}
        label={label}
        description={description}
        checked={!!strength}
        onChange={(on) =>
          dispatch({
            type: "UPDATE_CLIP",
            clipId: clip.id,
            patch: { [field]: on ? DEFAULT_VOICE_CLEAN : undefined },
          })
        }
      />
      {strength ? (
        <>
          <Tabs
            value={strength}
            onValueChange={(next) =>
              dispatch({
                type: "UPDATE_CLIP",
                clipId: clip.id,
                patch: { [field]: next as VoiceCleanStrength },
              })
            }
          >
            <TabsList aria-label={strengthsLabel}>
              {VOICE_CLEAN_OPTIONS.map((option) => (
                <TabsTrigger key={option.id} value={option.id}>
                  {option.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          {state?.status === "preparing" ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Loader2Icon className="size-4 motion-safe:animate-spin" aria-hidden />
              Getting the cleaned sound ready to play here. The export cleans it either way.
            </p>
          ) : state?.status === "failed" && recipe ? (
            <div className="grid gap-2" role="status">
              <p className="text-sm text-muted-foreground">
                The cleaned sound could not be made: {state.error}. The preview plays the sound as recorded.
              </p>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => retryCleanSound(mediaId, recipe)}
              >
                <RotateCcw />
                Try again
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
    </>
  )
}

/**
 * How fast this clip plays, and therefore how much of the timeline it takes.
 *
 * The line under the slider is the point: the clip keeps the same stretch of
 * recording and changes how long it takes to play it, so the number people
 * actually want to see is the new length.
 */
/**
 * A slow move across a still picture. Only a picture gets the choice: footage
 * already moves, and sound and text have no picture to move.
 */
function MotionSection({ clip }: { clip: EditorClip }) {
  const { dispatch } = useEditorRuntime()
  if (clip.kind !== "image") return null

  return (
    <InspectorCard
      icon={<MoveIcon />}
      title="Movement"
      description="A slow move across the picture while it is on screen."
    >
      <div className="grid gap-2.5">
        <FieldLabel htmlFor="clip-motion">Move</FieldLabel>
        <Select
          value={clipMotion(clip) ?? "none"}
          onValueChange={(next) =>
            dispatch({
              type: "UPDATE_CLIP",
              clipId: clip.id,
              patch: {
                motion: next === "none" ? undefined : (next as ClipMotion),
              },
            })
          }
        >
          <SelectTrigger id="clip-motion" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CLIP_MOTION_OPTIONS.map((option) => (
              <SelectItem key={option.id} value={option.id}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </InspectorCard>
  )
}

/** -50 to +50 for brightness, -100 to +100 for warmth. */
function formatSigned(value: number) {
  const amount = Math.round(value * 100)
  return amount > 0 ? `+${amount}` : String(amount)
}

function formatPercent(value: number) {
  return `${Math.round(value * 100)}%`
}

/**
 * Brightness, contrast, saturation and warmth on a clip with a picture. The
 * preview and the export use the same four numbers, so what is set here is what the
 * finished film shows.
 *
 * Each slider is one undo step per drag, like volume. The reset clears all
 * four in one step, so one undo brings all four back.
 */
function ColourSection({ clip }: { clip: EditorClip }) {
  const { dispatch } = useEditorRuntime()
  if (clip.kind !== "video" && clip.kind !== "image") return null
  const colour = clipColour(clip)

  function set(key: keyof ClipColour, value: number, firstOfDrag: boolean) {
    dispatch({
      type: "UPDATE_CLIP",
      clipId: clip.id,
      patch: { [key]: storedPlaybackValue(value, UNTOUCHED_COLOUR[key]) },
      transient: !firstOfDrag,
    })
  }

  function reset() {
    if (!isColourTouched(colour) && !clip.look) {
      toast("This clip's colour is already untouched.")
      return
    }
    dispatch({
      type: "UPDATE_CLIP",
      clipId: clip.id,
      patch: {
        look: undefined,
        brightness: undefined,
        contrast: undefined,
        saturation: undefined,
        warmth: undefined,
      },
    })
  }

  return (
    <InspectorCard
      icon={<PaletteIcon />}
      title="Colour"
      description="A film look, then lift a dark shot, make the colours stronger or softer, or warm a blue one."
    >
      <ColourLookField clip={clip} />
      <FractionSliderField
        id="clip-brightness"
        label="Brightness"
        value={colour.brightness}
        min={MIN_CLIP_BRIGHTNESS}
        max={MAX_CLIP_BRIGHTNESS}
        step={CLIP_COLOUR_STEP}
        format={formatSigned}
        onChange={(value, first) => set("brightness", value, first)}
      />
      <FractionSliderField
        id="clip-contrast"
        label="Contrast"
        value={colour.contrast}
        min={MIN_CLIP_CONTRAST}
        max={MAX_CLIP_CONTRAST}
        step={CLIP_COLOUR_STEP}
        format={formatPercent}
        onChange={(value, first) => set("contrast", value, first)}
      />
      <FractionSliderField
        id="clip-saturation"
        label="Saturation"
        value={colour.saturation}
        min={MIN_CLIP_SATURATION}
        max={MAX_CLIP_SATURATION}
        step={CLIP_COLOUR_STEP}
        format={formatPercent}
        onChange={(value, first) => set("saturation", value, first)}
      />
      <FractionSliderField
        id="clip-warmth"
        label="Warmth"
        value={colour.warmth}
        min={MIN_CLIP_WARMTH}
        max={MAX_CLIP_WARMTH}
        step={CLIP_COLOUR_STEP}
        format={formatSigned}
        onChange={(value, first) => set("warmth", value, first)}
      />
      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={reset}
      >
        <RotateCcw />
        Reset colour
      </Button>
    </InspectorCard>
  )
}

function MediaInspector({ clip }: { clip: EditorClip }) {
  const track = useEditorSelector(
    (state) => findClip(state.tracks, clip.id)?.track
  )
  const { dispatch } = useEditorRuntime()

  return (
    <>

      <MakeItMoveCard clip={clip} />

      <RemakeCard clip={clip} />

      <FrameCards clip={clip} />

      <MotionSection clip={clip} />

      <ZoomInspectorCard clip={clip} />

      <ColourSection clip={clip} />

      {/* A picture has no sound of its own, so it has no card for it. */}
      {clip.kind === "image" ? null : (
      <InspectorCard icon={<Volume2Icon />} title="Sound">
        <SwitchField
          id="clip-muted"
          label="Mute this clip"
          description="Its own sound is silenced."
          checked={!!clip.muted}
          onChange={(muted) =>
            dispatch({ type: "UPDATE_CLIP", clipId: clip.id, patch: { muted } })
          }
        />
        <VolumeField clip={clip} />
        <VoiceCleanField clip={clip} />
        <WindField clip={clip} />
        {track ? (
          <SwitchField
            id="track-duck"
            label="Duck under voice"
            description="This whole track drops while another one is playing."
            checked={!!track.duck}
            onChange={() =>
              dispatch({ type: "TOGGLE_TRACK_DUCK", trackId: track.id })
            }
          />
        ) : null}
      </InspectorCard>
      )}

      <FadesSection clip={clip} />

      <TransitionSection clip={clip} />


    </>
  )
}

/**
 * The blend coming into this clip from the one before it. Shown only when the
 * clip is visual and butts directly against another visual clip — the same test
 * the preview applies — so a blend can never be set where none would be drawn.
 */
function TransitionSection({ clip }: { clip: EditorClip }) {
  const { dispatch } = useEditorRuntime()
  const prevClip = useEditorSelector((state) => {
    const found = findClip(state.tracks, clip.id)
    return found ? precedingClipOnTrack(found.track.clips, clip) : null
  })

  const eligible =
    isTransitionableKind(clip.kind) &&
    !!prevClip &&
    isTransitionableKind(prevClip.kind) &&
    Math.abs(clip.startMs - (prevClip.startMs + prevClip.durationMs)) <=
      TRANSITION_ADJACENCY_EPS_MS
  if (!eligible || !prevClip) return null

  const active = clip.transition ?? null
  const currentId: TransitionKind | "none" = active?.kind ?? "none"
  const maxMs = Math.max(
    MIN_TRANSITION_MS,
    Math.min(MAX_TRANSITION_MS, prevClip.durationMs, clip.durationMs)
  )
  const durationMs = clampTransitionMs(
    active?.durationMs ?? DEFAULT_TRANSITION_MS,
    prevClip.durationMs,
    clip.durationMs
  )

  return (
    <InspectorCard
      icon={<ArrowRightToLineIcon />}
      title="Coming in"
      description="How this clip arrives over the one before it."
    >
      <div className="grid gap-2.5">
        <FieldLabel>Blend</FieldLabel>
        <div className="grid grid-cols-2 gap-2">
          {TRANSITION_OPTIONS.map((option) => {
            const on = currentId === option.id
            return (
              <Hint key={option.id} label={option.description}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    dispatch({
                      type: "UPDATE_CLIP",
                      clipId: clip.id,
                      patch: {
                        transition:
                          option.id === "none"
                            ? undefined
                            : { kind: option.id, durationMs },
                      },
                    })
                  }
                  className={cn(
                    "rounded-lg border px-3 py-2 text-sm transition-colors",
                    on
                      ? "border-foreground bg-foreground text-background"
                      : "border-foreground/10 bg-background hover:border-foreground/25"
                  )}
                >
                  {option.label}
                </button>
              </Hint>
            )
          })}
        </div>
      </div>
      {active ? (
        <FractionSliderField
          id="clip-transition-ms"
          label="How long"
          value={durationMs / 1000}
          min={MIN_TRANSITION_MS / 1000}
          max={maxMs / 1000}
          step={0.1}
          format={(seconds) => `${seconds.toFixed(1)}s`}
          onChange={(seconds, firstOfDrag) =>
            dispatch({
              type: "UPDATE_CLIP",
              clipId: clip.id,
              patch: {
                transition: {
                  kind: active.kind,
                  durationMs: clampTransitionMs(
                    Math.round(seconds * 1000),
                    prevClip.durationMs,
                    clip.durationMs
                  ),
                },
              },
              transient: !firstOfDrag,
            })
          }
        />
      ) : null}
    </InspectorCard>
  )
}

type FadeKey = "fadeInMs" | "fadeOutMs" | "pictureFadeInMs" | "pictureFadeOutMs"

const TRANSITION_NAME: Record<TransitionKind, string> = {
  crossfade: "crossfade",
  dip: "dip to black",
  slide: "slide",
}

/**
 * How the clip's sound and picture fade in and out. Sound is on video and
 * sound clips, the picture on video, picture and text clips.
 *
 * Each slider's first stop is off, and the rest run from 0.2 to 5 seconds in
 * tenths. A drag is one undo step, like volume. Two fades longer than the
 * clip between them both play shorter, and the card says by how much, so a
 * fade that plays shorter than its slider says is never a surprise.
 */
function FadesSection({ clip }: { clip: EditorClip }) {
  const { dispatch } = useEditorRuntime()
  // The lane's clips, for the transitions either side. The array itself is
  // what the store holds, so it only changes when the lane does.
  const laneClips = useEditorSelector(
    (state) => findClip(state.tracks, clip.id)?.track.clips
  )
  const sound = clip.kind === "video" || clip.kind === "audio"
  const picture =
    clip.kind === "video" ||
    clip.kind === "image" ||
    clip.kind === "text" ||
    clip.kind === "shape"
  if (!sound && !picture) return null

  const index = laneClips?.findIndex((candidate) => candidate.id === clip.id)
  const previous =
    laneClips && index !== undefined && index > 0 ? laneClips[index - 1] : null
  const next =
    laneClips && index !== undefined && index >= 0
      ? (laneClips[index + 1] ?? null)
      : null
  const overruled = pictureFadesOverruled(clip, previous, next)

  function set(key: FadeKey, sliderValue: number, firstOfDrag: boolean) {
    dispatch({
      type: "UPDATE_CLIP",
      clipId: clip.id,
      patch: { [key]: storedFade(sliderValue) },
      transient: !firstOfDrag,
    })
  }

  function slider(key: FadeKey, label: string) {
    return (
      <FractionSliderField
        id={`clip-${key}`}
        label={label}
        value={fadeSliderValue(clip[key])}
        min={FADE_SLIDER_OFF}
        max={FADE_SLIDER_MAX}
        step={FADE_SLIDER_STEP}
        format={formatFade}
        onChange={(value, first) => set(key, value, first)}
      />
    )
  }

  return (
    <InspectorCard
      icon={<BlendIcon />}
      title="Fades"
      description="Bring it in gently and take it out gently."
    >
      {sound ? (
        <>
          {slider("fadeInMs", "Sound fade in")}
          {slider("fadeOutMs", "Sound fade out")}
          <ShortenedFades
            clip={clip}
            fades={fitFadePair(clip.fadeInMs, clip.fadeOutMs, clip.durationMs)}
            inMs={clip.fadeInMs}
            outMs={clip.fadeOutMs}
            what="sound fades"
          />
        </>
      ) : null}
      {picture ? (
        <>
          {slider("pictureFadeInMs", "Picture fade in")}
          {overruled.in && clip.transition ? (
            <FadeNote>
              The {TRANSITION_NAME[clip.transition.kind]} from the clip before
              is used at the start instead of this fade.
            </FadeNote>
          ) : null}
          {slider("pictureFadeOutMs", "Picture fade out")}
          {overruled.out && next?.transition ? (
            <FadeNote>
              The {TRANSITION_NAME[next.transition.kind]} into the next clip is
              used at the end instead of this fade.
            </FadeNote>
          ) : null}
          <ShortenedFades
            clip={clip}
            fades={fitFadePair(
              overruled.in ? 0 : clip.pictureFadeInMs,
              overruled.out ? 0 : clip.pictureFadeOutMs,
              clip.durationMs
            )}
            inMs={overruled.in ? undefined : clip.pictureFadeInMs}
            outMs={overruled.out ? undefined : clip.pictureFadeOutMs}
            what="picture fades"
          />
        </>
      ) : null}
    </InspectorCard>
  )
}

function FadeNote({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>
}

/** Said only when two fades are too long for the clip between them. */
function ShortenedFades({
  clip,
  fades,
  inMs = 0,
  outMs = 0,
  what,
}: {
  clip: EditorClip
  fades: FadePair
  inMs?: number
  outMs?: number
  what: string
}) {
  if (!(inMs > 0 && outMs > 0) || inMs + outMs <= clip.durationMs) return null
  return (
    <FadeNote>
      This clip runs {formatClipLength(clip.durationMs)}, so the two {what} play as{" "}
      {formatClipLength(fades.inMs)} and {formatClipLength(fades.outMs)}.
    </FadeNote>
  )
}
