import * as React from "react"
import { isString, keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { EditorPanelHeader } from "@/components/video-editor/editor-panel-header"
import {
  ArrowUpRightIcon,
  BellIcon,
  CaptionsIcon,
  CheckCheckIcon,
  CircleIcon,
  FilmIcon,
  FolderPlusIcon,
  GripIcon,
  LinkIcon,
  ListChecksIcon,
  ListXIcon,
  Loader2,
  Plus,
  MessageCircleIcon,
  Shapes,
  SmartphoneIcon,
  TimerIcon,
  Upload,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"

import { isUploadCancelled } from "@/lib/media/upload-in-parts"
import { queueUpload } from "@/lib/media/upload-queue"
import {
  dropEditorUpload,
  editorUploadLanded,
  editorUploadTag,
  lineUpEditorUploads,
  startEditorUpload,
  useEditorUploads,
  useEditorUploadsLanded,
  useEditorUploadsWaiting,
} from "@/lib/video/editor-uploads"
import { uploadProjectMedia } from "@/lib/api/video/project-guests"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { EditorMediaContextMenu } from "@/components/shared/editor-media-context-menu"
import { MusicPanel } from "@/components/video-editor/studio-music-panel"
import { SoundsPanel } from "@/components/video-editor/studio-sounds-panel"
import { VoiceoversPanel } from "@/components/video-editor/studio-voiceovers-panel"
import { GREY_TILE_BUTTON } from "@/components/video-editor/grey-tile"
import { PanelGroup } from "@/components/video-editor/panel-group"
import { SoundsTabsHeader } from "@/components/video-editor/sounds-tabs"
import {
  SoundsActionsSlotContext,
  isSoundsTab,
  type SoundsTab,
} from "@/lib/video/sounds-tabs"
import { UploadingRow, WaitingUploadRow } from "@/components/video-editor/studio-upload-row"
import { Tabs } from "@/components/ui/tabs"
import { ToolsPanel, type ToolsView } from "@/components/video-editor/studio-tools-panel"
import { AiClipPanel } from "@/components/video-editor/studio-ai-clip-panel"
import { CopyPanel } from "@/components/video-editor/studio-copy-panel"
import { VideosPanel } from "@/components/video-editor/studio-videos-panel"
import { ExportsPanel } from "@/components/video-editor/studio-exports-panel"
import { HistoryPanel } from "@/components/video-editor/studio-history-panel"
import {
  attachEditorMedia,
  findRepeatUploads,
  getVideoMediaErrorMessage,
  listVideoMedia,
  retryMediaPreparation,
  type MediaCollectionCounts,
  type MediaOrder,
  type VideoMediaItem,
} from "@/lib/api/video/media"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { finishReveal, useRevealRequest, type RevealRequest } from "@/components/video-editor/media-reveal"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { focusRing } from "@/lib/layout/focus-ring"
import { announceFilmstripRequeued } from "@/lib/video/filmstrips"
import { mediaPreparation } from "@/lib/video/media-preparation"
import { useSelection } from "@/lib/hooks/use-selection"
import { type TextFontId } from "@/lib/video/text-fonts"
import {
  DEFAULT_TEXT_DURATION_MS,
  editorId,
  MediaDurationError,
} from "@/lib/video/timeline-utils"
import { buildMediaClip } from "@/components/video-editor/media-clip"
import {
  StickerAddMenu,
  StickerShelf,
  type StickerAdding,
} from "@/components/video-editor/studio-stickers"
import {
  CollectionNameDialog,
  MediaSelectionBar,
  SelectTileOverlay,
} from "@/components/video-editor/studio-media-collections"
import { useMediaCollections } from "@/components/video-editor/use-media-collections"
import {
  LinkImportDialog,
  LinkImportTile,
} from "@/components/video-editor/studio-link-import"
import { useLinkImports } from "@/components/video-editor/use-link-imports"
import { MediaPicker } from "@/components/video-editor/studio-media-picker"
import { mediaTypesStorageKey, readMediaTypesChoice, THIS_VIDEO, writeMediaTypesChoice } from "@/lib/video/media-pick"
import { useEditorViewKey } from "@/components/video-editor/use-remembered-view"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { keepEditorView } from "@/components/video-editor/editor-view-sync"
import { readEditorView } from "@/lib/video/editor-view-memory"
import { useCollectionActions } from "@/components/video-editor/use-collection-actions"
import { readMediaTypes, type MediaFilterValue } from "@/lib/video/media-saved-views"
import { useEditorPersonKey, useProjectGuest } from "@/components/video-editor/project-guest"
import { useDragToTimeline } from "@/components/video-editor/use-drag-to-timeline"
import {
  useEditorPreviewMedia,
  useEditorRuntime,
  useEditorSelector,
  useEditorStoreSelector,
  type EditorClip,
} from "@/components/video-editor/editor-store"
import { MediaFileTile } from "@/components/video-editor/media-file-tile"
import { MediaLayoutButton } from "@/components/video-editor/studio-media-list"
import { layFiles } from "@/lib/video/lay-files"
import { inFilmedOrder, MEDIA_LAYOUT_KEY, MEDIA_LAYOUTS, MEDIA_ORDER_KEY, MEDIA_ORDERS, type MediaLayout } from "@/lib/video/media-layout"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { Hint } from "@/components/video-assets/hint"
import { usePlatformInset } from "@/components/video-editor/caption-settings-context"
import { newProgressBar } from "@/lib/video/progress-bar"
import {
  DEFAULT_TIMER_COLOR,
  DEFAULT_TIMER_FONT,
  DEFAULT_TIMER_LINE_WIDTH,
  newTimerPlacement,
} from "@/lib/video/timer"
import { useVideoPanelTab } from "@/lib/video/video-panel-tab"
import {
  DEFAULT_SHAPE_COLOR,
  DEFAULT_SHAPE_DURATION_MS,
  DEFAULT_SHAPE_LINE_WIDTH,
  newShapePlacement,
  shapeDesignFrame,
  SHAPE_KINDS,
  SHAPE_LABELS,
  type ShapeKind,
} from "@/lib/video/shapes"
import { newBlurClip } from "@/components/video-editor/blur-clip"
import { useStickerProfile } from "@/components/video-editor/use-sticker-profile"
import { TURN_ON_CC_NAME } from "@/lib/video/turn-on-cc"
import { PhoneUploadDialog } from "@/components/video-editor/phone-upload-dialog"
import {
  BELL_PRESS_MS,
  DEFAULT_SOCIAL_DURATION_MS,
  newBellSoundClip,
  newSocialSticker,
  SOCIAL_KINDS,
  SOCIAL_LABELS,
  SUBSCRIBE_PRESS_MS,
  type SocialKind,
} from "@/lib/video/social-stickers"
import { findStockSound, stockSoundUrl } from "@/lib/video/stock-sounds"
import { TemplatesPanel } from "@/components/video-templates/templates-panel"

/**
 * The panel beside the tool rail. Which one is showing is the rail's business;
 * everything each of them needs is loaded here.
 */

export type StudioPanel =
  | "videos"
  | "media"
  | "sounds"
  | "text"
  | "ai"
  | "templates"
  | "ai-clip"
  | "copy"
  | "exports"
  | "history"

// How long the Media panel waits before asking again while a video is still
// being got ready. The worker runs every fifteen seconds, so this catches a
// finished file within one run, and it is slower than the two seconds the
// filmstrip route asks for.
const PREPARATION_RECHECK_MS = 5000

const PANEL_TITLE: Record<StudioPanel, string> = {
  videos: "Videos",
  media: "Media",
  sounds: "Sounds",
  text: "Elements",
  ai: "Tools",
  templates: "Templates",
  "ai-clip": "AI clip",
  copy: "Copy",
  exports: "Exports",
  history: "History",
}

export function StudioContextPanel({
  panel,
  soundsTab,
  onSoundsTabChange,
  toolsView,
  onToolsViewChange,
}: {
  panel: StudioPanel
  /** Which of Music, Sounds and Voices the Sounds panel shows. */
  soundsTab: SoundsTab
  onSoundsTabChange: (tab: SoundsTab) => void
  /** Whether the Tools panel shows its list, or one tool opened from it. */
  toolsView: ToolsView
  onToolsViewChange: (view: ToolsView) => void
}) {
  // Tools stays drawn once opened, hidden while another panel shows, so a
  // Captions, Tighten or Another language run carries on and lands, and the
  // list keeps its place (tools-panel.md).
  const [toolsDrawn, setToolsDrawn] = React.useState(panel === "ai")
  if (panel === "ai" && !toolsDrawn) setToolsDrawn(true)
  return (
    <>
      {toolsDrawn ? (
        <div className={cn("h-full min-h-0 flex-col", panel === "ai" ? "flex" : "hidden")}>
          <ToolsPanel view={toolsView} onViewChange={onToolsViewChange} shown={panel === "ai"} />
        </div>
      ) : null}
      {panel === "ai" ? null : (
        <OtherPanel panel={panel} soundsTab={soundsTab} onSoundsTabChange={onSoundsTabChange} />
      )}
    </>
  )
}

/** Every panel but Tools, one at a time. */
function OtherPanel({
  panel,
  soundsTab,
  onSoundsTabChange,
}: {
  panel: Exclude<StudioPanel, "ai">
  soundsTab: SoundsTab
  onSoundsTabChange: (tab: SoundsTab) => void
}) {
  // Media has search and upload buttons to put in its header, so it draws its
  // own; Text has the sticker +.
  if (panel === "videos") return <VideosPanel />
  if (panel === "media") return <MediaPanel />
  if (panel === "sounds") {
    return <SoundsRailPanel tab={soundsTab} onTabChange={onSoundsTabChange} />
  }
  if (panel === "templates") return <TemplatesPanel />
  if (panel === "ai-clip") return <AiClipPanel />
  if (panel === "copy") return <CopyPanel />
  if (panel === "exports") return <ExportsPanel />
  if (panel === "history") return <HistoryPanel />

  return <TextPanelFrame title={PANEL_TITLE[panel]} />
}

/**
 * Music, Sounds and Voices, one at a time, under the tabs in their header
 * (`sounds-tabs.tsx`). The editor holds the tab, so it is kept while the
 * editor is open.
 */
function SoundsRailPanel({
  tab,
  onTabChange,
}: {
  tab: SoundsTab
  onTabChange: (tab: SoundsTab) => void
}) {
  const [slot, setSlot] = React.useState<HTMLDivElement | null>(null)
  return (
    <Tabs
      value={tab}
      onValueChange={(next) => {
        if (isSoundsTab(next)) onTabChange(next)
      }}
      className="h-full min-h-0 gap-0"
    >
      <SoundsTabsHeader tab={tab} onTabChange={onTabChange} slotRef={setSlot} />
      <SoundsActionsSlotContext.Provider value={slot}>
        <div className="min-h-0 flex-1">
          {tab === "music" ? <MusicPanel /> : tab === "sounds" ? <SoundsPanel /> : <VoiceoversPanel />}
        </div>
      </SoundsActionsSlotContext.Provider>
    </Tabs>
  )
}

function TextPanelFrame({ title }: { title: string }) {
  // Stickers are the owner's own shelf, so a guest sent from Project has none.
  const guest = useProjectGuest() !== null
  const [adding, setAdding] = React.useState<StickerAdding>(null)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <EditorPanelHeader
        icon={<Shapes className="size-4" />}
        title={title}
        action={guest ? undefined : <StickerAddMenu onPick={setAdding} />}
      />
      <ScrollArea className="min-h-0 flex-1">
        <TextPanel guest={guest} adding={adding} onAddingChange={setAdding} />
      </ScrollArea>
    </div>
  )
}

// --------------------------------------------------------------- Media ------

/**
 * What the Media panel last showed, per video. The panel is drawn afresh each
 * time its rail icon is pressed, and with nothing to start from it drew the
 * empty "Drop or import media" box until the files came back, then swapped in
 * the grid (Tyler, 17 Dec 2026: "there is a flicker in the media panel when i
 * click on the rail"). It now starts from these and reads the files again
 * quietly, as the Videos tab does. Filled only in the browser.
 */
const lastMediaShown = new Map<string, { items: VideoMediaItem[]; total: number; counts?: MediaCollectionCounts }>()

function MediaPanel() {
  const { dispatch, store, projectId, videoId } = useEditorRuntime()
  // A guest sent from Project uploads straight into this project and has no
  // collections, library or delete (`workspace/docs/video-project-guests.md`).
  const guest = useProjectGuest() !== null
  // A video opens on its own files the first time (Tyler, 5 Dec 2026, picking
  // "This video"), then on the Show row picked last in it; the ticked
  // types are the person's in every video ("type does not get remembered").
  const [mediaFilter, setMediaFilter] = React.useState<MediaFilterValue>({ types: [], collection: THIS_VIDEO })
  const viewKey = useEditorViewKey()
  const typesKeyStored = mediaTypesStorageKey(useEditorPersonKey())
  // Read once the page is in the browser, before it is drawn, so the server's
  // page and the browser's first draw agree.
  useEffectBeforePaint(() => {
    // A video never opened before starts on its own files, even when the
    // panel stays on screen while the editor moves to another video.
    setMediaFilter({
      types: readMediaTypesChoice(typesKeyStored),
      collection: readEditorView(viewKey).media?.collection ?? THIS_VIDEO,
    })
  }, [typesKeyStored, viewKey])
  // Kept on each change, never before the read above has run.
  const restored = React.useRef(false)
  React.useEffect(() => {
    if (!restored.current) {
      restored.current = true
      return
    }
    writeMediaTypesChoice(typesKeyStored, mediaFilter.types)
    keepEditorView(viewKey, { media: { collection: mediaFilter.collection } })
  }, [mediaFilter, typesKeyStored, viewKey])
  const { types, collection: collectionFilter } = mediaFilter
  const typesKey = types.join(",")
  const soundOnly = typesKey === "audio"
  const { collections, loaded: collectionsLoaded, reload: reloadCollections } = useMediaCollections({ enabled: !guest })
  const activeCollection =
    collections.find((collection) => collection.id === collectionFilter) ??
    null
  const collectionActions = useCollectionActions({
    onChanged: reloadCollections,
    onDeleted: (id) => {
      if (collectionFilter === id) setMediaFilter((current) => ({ ...current, collection: THIS_VIDEO }))
    },
  })
  // The collection being shown was deleted, here or in another tab; a guest
  // has none, so any collection is gone for them.
  if (
    collectionFilter !== THIS_VIDEO &&
    collectionFilter !== "all" &&
    collectionFilter !== "uncollected" &&
    !activeCollection &&
    (guest || collectionsLoaded)
  ) {
    setMediaFilter((current) => ({ ...current, collection: THIS_VIDEO }))
  }
  const [selecting, setSelecting] = React.useState(false)
  const selection = useSelection()
  const { setSelected } = selection
  // The word searched for stays, per project, after a reload (coming-back.md).
  const keptOwner = useKeptOwner()
  const [search, setSearch] = useKept(keptKey("media-search", keptOwner, projectId), "", isString)
  const [debounced, setDebounced] = React.useState("")
  const shownKey = `${projectId}|${videoId}`
  const [kept] = React.useState(() => lastMediaShown.get(shownKey))
  const [items, setItems] = React.useState<VideoMediaItem[]>(kept?.items ?? [])
  const [counts, setCounts] = React.useState<MediaCollectionCounts | undefined>(kept?.counts)
  // The sound playing in its card or row; one at a time across the panel.
  const [previewingId, setPreviewingId] = React.useState<string | null>(
    null
  )
  // The file showing in the player, the timeline's picture hidden under it (media-preview.md).
  const preview = useEditorPreviewMedia()
  const [layout, setLayout] = useRememberedChoice<MediaLayout>(MEDIA_LAYOUT_KEY, "grid", MEDIA_LAYOUTS)
  // Newest upload first, or the order they were filmed in, remembered as the look is (Polish/14 Part 28).
  const [order, setOrder] = useRememberedChoice<MediaOrder>(MEDIA_ORDER_KEY, "newest", MEDIA_ORDERS)
  const [refresh, setRefresh] = React.useState(0)
  // How many pages of 30 are on screen, and how many files the pick holds in all (Polish/14 Part 23). A new
  // pick, search or order starts again at the first page; a refresh reads every page already shown, so
  // the list never shrinks back under the person scrolling it.
  const [pages, setPages] = React.useState(1)
  const [total, setTotal] = React.useState(kept?.total ?? 0)
  const listKey = [collectionFilter, typesKey, debounced, order, videoId].join("|")
  const [shownListKey, setShownListKey] = React.useState(listKey)
  if (shownListKey !== listKey) {
    setShownListKey(listKey)
    setPages(1)
  }
  // Which pick and how many pages the files on screen were read for: until they match, the list is
  // still on its way and nothing reads it as finished.
  const [loadedFor, setLoadedFor] = React.useState<{ key: string; pages: number } | null>(null)
  const settled = loadedFor?.key === listKey && loadedFor.pages === pages
  // Whether there is a list to show yet: until then an empty panel says nothing, rather than "Drop or import media".
  const listed = loadedFor !== null || kept !== undefined
  // Kept only once the files on screen are this video's, never the last video's while the next one loads.
  React.useEffect(() => {
    if (settled) lastMediaShown.set(shownKey, { items, total, counts })
  }, [shownKey, settled, items, total, counts])
  // How many clips on this video's timeline use each file, for the mark and the delete windows (Parts 22, 25).
  const tracks = useEditorSelector((state) => state.tracks)
  const clipsByMedia = React.useMemo(() => {
    const counts = new Map<string, number>()
    for (const track of tracks) {
      for (const clip of track.clips) if (clip.mediaId) counts.set(clip.mediaId, (counts.get(clip.mediaId) ?? 0) + 1)
    }
    return counts
  }, [tracks])
  const clipsUsing = React.useCallback(
    (mediaIds: string[]) => mediaIds.reduce((sum, id) => sum + (clipsByMedia.get(id) ?? 0), 0),
    [clipsByMedia]
  )
  // A file dragged in from the computer over the panel (Part 21). Counted, because entering a tile inside
  // the panel leaves the one before it.
  const [dropping, setDropping] = React.useState(false)
  const dragDepth = React.useRef(0)
  // Files already in the project with the same name and size, waiting on the question (Part 29).
  const [repeats, setRepeats] = React.useState<{ files: File[]; names: string[] } | null>(null)
  const shelfVersion = useEditorStoreSelector(
    store,
    (snapshot) => snapshot.mediaShelfVersion
  )
  // How many picks or drops are still going up; the + stays on meanwhile, so another can start.
  const [uploads, setUploads] = React.useState(0)
  const [creatingCollection, setCreatingCollection] = React.useState(false)
  const [fromPhone, setFromPhone] = React.useState(false)
  const [importingLinks, setImportingLinks] = React.useState(false)
  // Links being downloaded into this project; a guest has none to import.
  const { imports, reload: reloadImports } = useLinkImports({
    projectId,
    enabled: !guest,
    onLanded: () => setRefresh((count) => count + 1),
  })
  // An import is a video in no collection yet with no name to search, so
  // the tiles show only under All media, with videos showing and no search.
  const shownImports =
    (types.length === 0 || types.includes("video")) &&
    collectionFilter === "all" &&
    !debounced
      ? imports
      : []
  // Files this panel is sending to the project, whatever the filter.
  const editorUploads = useEditorUploads(projectId)
  const waitingUploads = useEditorUploadsWaiting(projectId)
  const landed = useEditorUploadsLanded(projectId)
  const fileRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 250)
    return () => clearTimeout(timer)
  }, [search])

  // Show in Media from a clip (Part 27): whatever hides the file goes, then the pages load until it shows.
  // A clip's file is always among This video, so the Show row goes there unless it is All files.
  const revealAsked = useRevealRequest()
  const [revealing, setRevealing] = React.useState<RevealRequest | null>(null)
  const [takenReveal, setTakenReveal] = React.useState<RevealRequest | null>(null)
  if (revealAsked && revealAsked !== takenReveal) {
    setTakenReveal(revealAsked)
    setRevealing(revealAsked)
    setMediaFilter((current) => ({
      types: current.types.length && !current.types.includes(revealAsked.type) ? [] : current.types,
      collection: current.collection === "all" ? "all" : THIS_VIDEO,
    }))
    if (search) setSearch("")
    setDebounced("")
  }
  const revealFound = revealing !== null && items.some((item) => item.id === revealing.mediaId)
  const revealSettled = revealing !== null && settled
  if (revealing && !revealFound && revealSettled && items.length < total) setPages(pages + 1)
  const revealMissing = revealing !== null && !revealFound && revealSettled && items.length >= total
  React.useEffect(() => {
    if (!revealing || (!revealFound && !revealMissing)) return
    finishReveal(revealing)
    if (revealMissing) showErrorToast("That clip's file is no longer in this project's Media.")
    else window.document.querySelector(`[data-media-id="${revealing.mediaId}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" })
    // The mark stays a moment, then goes.
    const timer = setTimeout(() => setRevealing(null), revealMissing ? 0 : 2400)
    return () => clearTimeout(timer)
  }, [revealFound, revealMissing, revealing])

  React.useEffect(() => {
    let active = true
    // Every page on screen in one read when it fits (the server sends at most 100), else in pages of 100.
    const limit = pages * MEDIA_PAGE_SIZE
    const reads =
      limit <= 100
        ? [{ page: 1, pageSize: limit }]
        : Array.from({ length: Math.ceil(limit / 100) }, (_, index) => ({ page: index + 1, pageSize: 100 }))
    Promise.all(
      reads.map((read) =>
        listVideoMedia({
          scope: { type: "project", id: projectId, videoId },
          ...read,
          thisVideoOnly: collectionFilter === THIS_VIDEO,
          collectionId:
            collectionFilter === "all" || collectionFilter === THIS_VIDEO
              ? undefined
              : collectionFilter === "uncollected"
                ? null
                : collectionFilter,
          fileTypes: typesKey ? readMediaTypes(typesKey) : undefined,
          search: debounced || undefined,
          withCounts: !guest && read.page === 1,
          order,
        })
      )
    )
      .then((answers) => {
        if (active) {
          const data = { media: answers.flatMap((answer) => answer.media).slice(0, limit), collection_counts: answers[0]?.collection_counts }
          setItems(data.media)
          setTotal(answers[0]?.total ?? 0)
          setLoadedFor({ key: listKey, pages })
          setCounts(data.collection_counts)
          // A tick on a file that is no longer showing would be acted on
          // unseen, so it goes.
          setSelected(
            (current) =>
              new Set(
                data.media
                  .map((item) => item.id)
                  .filter((id) => current.has(id))
              )
          )
          setPreviewingId((current) =>
            current && data.media.some((item) => item.id === current)
              ? current
              : null
          )
        }
      })
      .catch((error) => {
        if (active) showErrorToast(getVideoMediaErrorMessage(error))
      })
    return () => {
      active = false
    }
  }, [
    collectionFilter,
    typesKey,
    guest,
    debounced,
    projectId,
    videoId,
    refresh,
    landed,
    shelfVersion,
    setSelected,
    pages,
    order,
    listKey,
  ])

  // The next 30 load as the foot of the list comes into view, until there are no more.
  const footRef = React.useRef<HTMLParagraphElement>(null)
  const more = items.length < total
  React.useEffect(() => {
    const foot = footRef.current
    if (!foot || !more || !settled) return
    const watcher = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setPages((count) => (count === pages ? count + 1 : count))
    })
    watcher.observe(foot)
    return () => watcher.disconnect()
  }, [more, pages, settled])

  // One list request at a time: the next waits for the answer to the last.
  const anyPreparing = items.some(
    (item) => mediaPreparation(item) === "preparing"
  )
  React.useEffect(() => {
    if (!anyPreparing) return
    const timer = setTimeout(
      () => setRefresh((count) => count + 1),
      PREPARATION_RECHECK_MS
    )
    return () => clearTimeout(timer)
  }, [anyPreparing, items])

  const [retryingId, setRetryingId] = React.useState<string | null>(null)
  async function retryPreparation(item: VideoMediaItem) {
    setRetryingId(item.id)
    try {
      await retryMediaPreparation(item.id)
      announceFilmstripRequeued(item.id)
      setRefresh((count) => count + 1)
    } catch (error) {
      showErrorToast(getVideoMediaErrorMessage(error))
    } finally {
      setRetryingId(null)
    }
  }

  async function addItem(item: VideoMediaItem, atMs: number, trackId?: string) {
    try {
      const clip = await buildMediaClip(item)
      dispatch({ type: "ADD_CLIP", clip, atMs, trackId })
    } catch (error) {
      showErrorToast(
        error instanceof MediaDurationError
          ? error.message
          : getVideoMediaErrorMessage(error)
      )
    }
  }

  /** Ticked files dragged out together, laid end to end in the order they were filmed (lay-files.ts), or none of them. */
  async function addSeveral(files: VideoMediaItem[], atMs: number, trackId?: string) {
    const inOrder = inFilmedOrder(files)
    const built = await Promise.allSettled(inOrder.map(buildMediaClip))
    const failed = built.findIndex((one) => one.status === "rejected")
    if (failed !== -1) {
      const { reason } = built[failed] as PromiseRejectedResult
      const why = reason instanceof MediaDurationError ? reason.message : getVideoMediaErrorMessage(reason)
      showErrorToast(`${inOrder[failed].original_name}: ${why} None of the other files were added either.`)
      return
    }
    const clips = built.flatMap((one) => (one.status === "fulfilled" ? [one.value] : []))
    const laid = layFiles(store.getSnapshot().state.tracks, clips, atMs, trackId, editorId)
    if ("refusal" in laid) {
      showErrorToast(laid.refusal)
      return
    }
    dispatch({ type: "LAY_FILES", ...laid })
    stopSelecting()
  }

  function handleMediaDeleted(mediaId: string) {
    setItems((current) => current.filter((item) => item.id !== mediaId))
    setTotal((count) => Math.max(0, count - 1))
    setPreviewingId((current) => (current === mediaId ? null : current))
    if (store.getSnapshot().previewMedia?.id === mediaId) store.setPreviewMedia(null)
    reloadCollections()
  }

  /**
   * A click on a video or a picture shows it in the player in place of the
   * timeline (Tyler, 5 Dec 2026: "Clicking on the media can play the video in
   * the player"); a video starts playing with its sound. A sound has its own
   * play button and a click on it does nothing.
   */
  function showInPlayer(item: VideoMediaItem) {
    if (item.file_type === "audio") return
    setPreviewingId(null)
    store.setPreviewMedia({
      id: item.id,
      name: item.original_name,
      kind: item.file_type === "video" ? "video" : "image",
      url: item.file_type === "video" ? item.playback_url : item.url,
    })
  }

  function stopSelecting() {
    setSelecting(false)
    selection.clear()
  }

  function handleCollectionsSet(mediaId: string, collectionIds: string[]) {
    // A file that no longer matches the chip on screen leaves the grid.
    const stillShown = activeCollection
      ? collectionIds.includes(activeCollection.id)
      : collectionFilter !== "uncollected" || collectionIds.length === 0
    if (!stillShown) {
      handleMediaDeleted(mediaId)
      return
    }
    setItems((current) =>
      current.map((item) =>
        item.id === mediaId ? { ...item, collection_ids: collectionIds } : item
      )
    )
    reloadCollections()
  }

  function mediaMenuProps(item: VideoMediaItem) {
    return {
      scope: { type: "project", id: projectId } as const,
      mediaId: item.id,
      mediaName: item.original_name,
      source: item.link_source,
      onDeleted: handleMediaDeleted,
      clipsUsing: clipsByMedia.get(item.id) ?? 0,
      collections: {
        all: collections,
        memberOf: item.collection_ids,
        onChange: (ids: string[]) => handleCollectionsSet(item.id, ids),
      },
    }
  }

  /**
   * Files picked or dropped: one already in the project with the same name
   * and size asks first (Part 29), and the rest go straight up. A check that
   * fails never holds an upload back.
   */
  async function upload(files: File[]) {
    if (!files.length) return
    const names = await findRepeatUploads(projectId, files).catch(() => [])
    if (names.length) {
      setRepeats({ files, names })
      return
    }
    await handleUpload(files)
  }

  async function handleUpload(files: File[]) {
    if (!files.length) return
    setUploads((count) => count + 1)
    try {
      if (guest) {
        for (const file of files) await uploadProjectMedia(projectId, videoId, file)
      } else {
        // The files go up one at a time; the rest wait in line under the
        // one going up, each with its own Cancel.
        for (const waiting of lineUpEditorUploads(projectId, files)) {
          if (!startEditorUpload(projectId, waiting.id)) continue
          // One file failing or cancelled leaves the rest in line going up.
          try {
            // Through the app-wide upload list, so leaving the editor does
            // not stop a big file, and the file still joins this project when
            // it lands after the editor has closed.
            const media = await queueUpload(waiting.file, { tag: editorUploadTag(projectId) })
            // With the video, so the file shows under its "This video".
            await attachEditorMedia({ type: "project", id: projectId, videoId }, media.id)
            editorUploadLanded(projectId)
          } catch (error) {
            // Cancelled from the upload line: nothing went wrong to report.
            if (!isUploadCancelled(error)) showErrorToast(`${waiting.name}: ${getVideoMediaErrorMessage(error)}`)
          }
        }
      }
      setRefresh((count) => count + 1)
    } catch (error) {
      showErrorToast(getVideoMediaErrorMessage(error))
    } finally {
      setUploads((count) => count - 1)
    }
  }

  /** What a drag of this file carries: while selecting, a ticked file brings every other ticked one with it. */
  const dragged = (item: VideoMediaItem) =>
    selecting && selection.selected.has(item.id) ? items.filter((one) => selection.selected.has(one.id)) : [item]
  const { dragHandlers, ghost } = useDragToTimeline<VideoMediaItem>({
    label: (item) => {
      const count = dragged(item).length
      return count > 1 ? `${count} files` : item.original_name
    },
    // A file dropped on the timeline sends the player back to it, so the new clip shows.
    onDrop: (item, atMs, trackId) => {
      store.setPreviewMedia(null)
      const files = dragged(item)
      void (files.length > 1 ? addSeveral(files, atMs, trackId) : addItem(item, atMs, trackId))
    },
    // While selecting, a click on a tile ticks it.
    onClick: (item) => (selecting ? undefined : showInPlayer(item)),
  })

  // Only files from the computer: a tile dragged from Media to the timeline moves by pointer, never as a
  // file, so it draws no outline here.
  const fromComputer = (event: React.DragEvent) => event.dataTransfer.types.includes("Files")

  // Which files show, behind the header's filter icon (media-panel.md).
  const picker = (
    <MediaPicker
      value={mediaFilter}
      onChange={setMediaFilter}
      search={search}
      onSearchChange={setSearch}
      collections={collections}
      counts={
        counts && {
          ...counts.by_collection,
          [THIS_VIDEO]: counts.this_video,
          all: counts.all,
          uncollected: counts.uncollected,
        }
      }
      guest={guest}
      onRename={collectionActions.rename}
      onDelete={collectionActions.remove}
      onNew={() => setCreatingCollection(true)}
      order={order}
      onOrderChange={setOrder}
    />
  )

  return (
    <div
      className="relative flex h-full min-h-0 flex-col"
      onDragEnter={(event) => {
        if (!fromComputer(event)) return
        event.preventDefault()
        dragDepth.current += 1
        setDropping(true)
      }}
      onDragOver={(event) => {
        if (!fromComputer(event)) return
        event.preventDefault()
        event.dataTransfer.dropEffect = "copy"
      }}
      onDragLeave={(event) => {
        if (!fromComputer(event)) return
        dragDepth.current = Math.max(0, dragDepth.current - 1)
        if (dragDepth.current === 0) setDropping(false)
      }}
      onDrop={(event) => {
        if (!fromComputer(event)) return
        event.preventDefault()
        dragDepth.current = 0
        setDropping(false)
        void upload(Array.from(event.dataTransfer.files))
      }}
    >
      {dropping ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-1 z-20 grid place-items-center rounded-lg border-2 border-dashed border-(--acc) bg-background/80 text-sm font-medium"
        >
          Drop to upload
        </div>
      ) : null}
      {/* Filter, Select, the other look and +, all in the header, as in Tyler's picture of 20 Dec 2026 ("revamp the
          media header"). When the room is short the film icon steps aside, and at the panel's narrowest the icons
          are a size smaller, so "Media" stays beside all four. */}
      <EditorPanelHeader
        className="@container/media-head @max-[18.5rem]/media-head:[&>:first-child]:hidden"
        icon={<FilmIcon className="size-4" />}
        title="Media"
        meta={counts?.all ? counts.all.toLocaleString() : null}
        metaPill="beside"
        action={
          // Closer to the word in a narrow panel, where the header's usual gap pushed "Media" out.
          <div className="flex items-center @max-[18.5rem]/media-head:-ml-2.5 @max-[13rem]/media-head:[&_button]:size-7">
            {picker}
            {/* Only the files loaded so far can be ticked, so it says how many when there are more (Polish/14 Part 23). */}
            {guest || items.length === 0 ? null : (
              <MediaSelectButton
                selecting={selecting}
                allTicked={selecting && selection.selectAllState(items.map((item) => item.id)) === true}
                shownCount={more ? items.length : null}
                onPress={() => (selecting ? selection.toggleVisible(items.map((item) => item.id)) : setSelecting(true))}
              />
            )}
            <MediaLayoutButton layout={layout} onChange={setLayout} />
            {guest ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Upload media"
                    onClick={() => fileRef.current?.click()}
                  >
                    {uploads ? <Loader2 className="animate-spin" /> : <Upload />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Upload media</TooltipContent>
              </Tooltip>
            ) : (
            <DropdownMenu>
              <Hint label="Add">
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Add media or collection"
                  >
                    <Plus />
                  </Button>
                </DropdownMenuTrigger>
              </Hint>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onSelect={() => fileRef.current?.click()}>
                  <Upload />
                  Upload media
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setFromPhone(true)}>
                  <SmartphoneIcon />
                  From your phone
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setImportingLinks(true)}>
                  <LinkIcon />
                  Import from a link
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setCreatingCollection(true)}>
                  <FolderPlusIcon />
                  New collection
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="video/*,image/*,audio/*"
              multiple
              hidden
              onChange={(event) => {
                void upload(Array.from(event.target.files ?? []))
                event.target.value = ""
              }}
            />
          </div>
        }
      />

      <ScrollArea className="min-h-0 flex-1">
        <div className="p-3">
        {editorUploads.length || waitingUploads.length ? (
          <div className="mb-3 grid grid-cols-1 gap-2">
            {editorUploads.map((upload) => (
              <UploadingRow key={upload.id} upload={upload} />
            ))}
            {waitingUploads.map((upload) => (
              <WaitingUploadRow key={upload.id} name={upload.name} onCancel={() => dropEditorUpload(projectId, upload.id)} />
            ))}
          </div>
        ) : null}
        {listed && items.length === 0 && shownImports.length === 0 && (search.trim() || types.length) ? (
          <p role="status" className="px-1 py-6 text-center text-sm text-muted-foreground">
            No file matches.
          </p>
        ) : listed && items.length === 0 && activeCollection ? (
          <div
            style={{
              border: "1.5px dashed var(--line2)",
              borderRadius: 13,
              padding: "20px 12px",
              textAlign: "center",
              background: "var(--panel2)",
            }}
          >
            <div style={{ fontSize: 12.5, fontWeight: 600 }}>
              Nothing in “{activeCollection.name}” yet
            </div>
            <div style={{ fontSize: 11, color: "var(--mut)", marginTop: 2 }}>
              Pick All files in the filter, click Select, tick some files
              and add them here.
            </div>
          </div>
        ) : listed && items.length === 0 && shownImports.length === 0 ? (
          <div
            className="st-hovcard"
            onClick={() => fileRef.current?.click()}
            style={{
              border: "1.5px dashed var(--line2)",
              borderRadius: 13,
              padding: "20px 12px",
              textAlign: "center",
              background: "var(--panel2)",
              cursor: "pointer",
              transition: "background .13s",
            }}
          >
            <div
              style={{
                display: "grid",
                placeItems: "center",
                marginBottom: 8,
                color: "var(--mut)",
              }}
            >
              <Upload size={22} />
            </div>
            <div style={{ fontSize: 12.5, fontWeight: 600 }}>
              {/* A guest's file goes up outside the upload list, so this is
                  all it shows; everybody else's has its own row above. */}
              {uploads && guest ? "Uploading…" : "Drop or import media"}
            </div>
            <div style={{ fontSize: 11, color: "var(--mut)", marginTop: 2 }}>
              MP4 · MOV · PNG · JPG · MP3 · WAV
            </div>
          </div>
        ) : (
          <>
            {/* Pictures and video keep their natural-height masonry layout.
                Sound uses an even two-column card grid for its preview UI.
                The list look is one row per file (media-panel.md, "List or
                grid"). Each file sits in a box of its own so the select
                overlay can cover it exactly. A video or picture's box keeps a
                click on it from sending the player back to the timeline. */}
            <div
              className={layout === "list" ? "grid gap-1" : undefined}
              style={
                layout === "list"
                  ? undefined
                  : soundOnly
                  ? {
                      display: "grid",
                      gridTemplateColumns: "repeat(2,minmax(0,1fr))",
                      gap: 12,
                    }
                  : { columnCount: 2, columnGap: 12 }
              }
            >
              {shownImports.map((item) => (
                <LinkImportTile key={item.id} item={item} onChanged={reloadImports} />
              ))}
              {items.map((item) => (
                <GuestOrMenu key={item.id} guest={guest} menu={mediaMenuProps(item)}>
                  <div
                    data-keeps-media-preview={item.file_type === "audio" ? undefined : ""}
                    data-media-id={item.id}
                    style={{
                      position: "relative",
                      breakInside: "avoid",
                      marginBottom: soundOnly || layout === "list" ? 0 : 12,
                      // Show in Media's mark, for a moment (Part 27).
                      borderRadius: 11,
                      outline: revealFound && revealing?.mediaId === item.id ? "2px solid var(--acc)" : undefined,
                      outlineOffset: 2,
                    }}
                  >
                    <MediaFileTile
                      item={item}
                      layout={layout}
                      picked={preview?.id === item.id}
                      onTimeline={clipsByMedia.has(item.id)}
                      selecting={selecting}
                      soundActive={previewingId === item.id}
                      onSoundActiveChange={setPreviewingId}
                      retrying={retryingId === item.id}
                      onRetry={() => void retryPreparation(item)}
                      {...dragHandlers(item)}
                    />
                    {selecting ? (
                      <SelectTileOverlay
                        name={item.original_name}
                        selected={selection.selected.has(item.id)}
                        onToggle={() => selection.toggle(item.id)}
                        drag={dragHandlers(item)}
                      />
                    ) : null}
                  </div>
                </GuestOrMenu>
              ))}
            </div>
            {more ? (
              <p ref={footRef} role="status" className="py-3 text-center text-xs text-muted-foreground tabular-nums">
                {items.length} of {total}
              </p>
            ) : null}
          </>
        )}
        </div>
      </ScrollArea>

      {collectionActions.dialogs}

      {selecting ? (
        <MediaSelectionBar
          selectedIds={Array.from(selection.selected)}
          collections={collections}
          activeCollection={activeCollection}
          deleting={{ scope: { type: "project", id: projectId }, clipsUsing, onDeleted: handleMediaDeleted }}
          onDone={() => {
            stopSelecting()
            setRefresh((count) => count + 1)
            reloadCollections()
          }}
          onCancel={stopSelecting}
        />
      ) : null}

      {/* The header's + menu makes an empty collection; filling it is the
          grid's Select flow. */}
      <CollectionNameDialog
        open={creatingCollection}
        onOpenChange={setCreatingCollection}
        collection={null}
        onSaved={() => {
          reloadCollections()
        }}
      />

      {fromPhone ? <PhoneUploadDialog onClose={() => setFromPhone(false)} /> : null}

      {/* Part 29: Upload again sends them all; Skip, or closing, sends only the new ones. */}
      <ConfirmDialog
        open={repeats !== null}
        onOpenChange={(open) => {
          if (open || !repeats) return
          const fresh = repeats.files.filter((file) => !repeats.names.includes(file.name))
          setRepeats(null)
          void handleUpload(fresh)
        }}
        title="Already in Media. Upload again?"
        description={
          repeats
            ? `${repeatNames(repeats.names)} ${repeats.names.length === 1 ? "has" : "have"} the same name and size as ${repeats.names.length === 1 ? "a file" : "files"} in this project.`
            : ""
        }
        confirmLabel="Upload again"
        cancelLabel="Skip"
        destructive={false}
        onConfirm={() => {
          if (!repeats) return
          const files = repeats.files
          setRepeats(null)
          void handleUpload(files)
        }}
      />

      {guest ? null : (
        <LinkImportDialog
          open={importingLinks}
          onOpenChange={setImportingLinks}
          projectId={projectId}
          collections={collections}
          onStarted={reloadImports}
        />
      )}

      {ghost}
    </div>
  )
}

/**
 * A tile's right-click menu (collections and delete), left off for a guest
 * sent from Project, who can do neither.
 */
/** How many files the Media panel reads at a time (Polish/14 Part 23). */
const MEDIA_PAGE_SIZE = 30

/** "DJI_0005.MP4", "DJI_0005.MP4 and DJI_0006.MP4", or the first two and how many more. */
function repeatNames(names: string[]) {
  if (names.length <= 2) return names.join(" and ")
  return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`
}

function GuestOrMenu({
  guest,
  menu,
  children,
}: {
  guest: boolean
  menu: Omit<React.ComponentProps<typeof EditorMediaContextMenu>, "children">
  children: React.ReactElement
}) {
  if (guest) return children
  return <EditorMediaContextMenu {...menu}>{children}</EditorMediaContextMenu>
}

// ---------------------------------------------------------------- Text ------

const TEXT_PRESETS: {
  label: string
  fontId: TextFontId
  fontSize: number
  y: number
  preview: React.CSSProperties
}[] = [
  {
    label: "Big Title",
    fontId: "inter",
    fontSize: 110,
    y: 0.28,
    preview: { fontWeight: 800, fontSize: 20 },
  },
  {
    label: "Bold Caption",
    fontId: "inter",
    fontSize: 74,
    y: 0.78,
    preview: { fontWeight: 800, fontSize: 15 },
  },
  {
    label: "Subtitle",
    fontId: "inter",
    fontSize: 48,
    y: 0.82,
    preview: { fontWeight: 400, fontSize: 13, color: "var(--ink2)" },
  },
]

function TextPanel({
  guest,
  adding,
  onAddingChange,
}: {
  guest: boolean
  adding: StickerAdding
  onAddingChange: (adding: StickerAdding) => void
}) {
  const { dispatch, clock } = useEditorRuntime()
  const progressBar = useEditorSelector((state) => state.progressBar)
  const aspect = useEditorSelector((state) => state.aspect)
  const inset = usePlatformInset()
  const profile = useStickerProfile()
  const [, setVideoTab] = useVideoPanelTab()

  function addBlur() {
    dispatch({ type: "ADD_OVERLAY", clip: newBlurClip(), atMs: clock.getTime() })
  }

  function addShape(kind: ShapeKind) {
    dispatch({
      type: "ADD_OVERLAY",
      clip: {
        id: editorId(),
        kind: "shape",
        name: SHAPE_LABELS[kind],
        shape: kind,
        ...newShapePlacement(kind),
        color: DEFAULT_SHAPE_COLOR,
        lineWidth: DEFAULT_SHAPE_LINE_WIDTH,
        drawOn: true,
        trimStartMs: 0,
        startMs: 0,
        durationMs: DEFAULT_SHAPE_DURATION_MS,
      },
      atMs: clock.getTime(),
    })
  }

  // A timer lands in the middle at the playhead, square on any shape of
  // video, counting down five minutes in white Fredoka (timer.md).
  function addTimer() {
    const [across, down] = aspect.split(":").map(Number)
    dispatch({
      type: "ADD_OVERLAY",
      clip: {
        id: editorId(),
        kind: "shape",
        name: "Timer",
        shape: "timer",
        ...newTimerPlacement(across / down),
        color: DEFAULT_TIMER_COLOR,
        fontId: DEFAULT_TIMER_FONT,
        lineWidth: DEFAULT_TIMER_LINE_WIDTH,
        trimStartMs: 0,
        startMs: 0,
        durationMs: 5 * 60_000,
      },
      atMs: clock.getTime(),
    })
  }

  // A social sticker lands at the playhead, a comment reply with the person's
  // own name and picture. The Subscribe button brings its click with it, on a lane of its
  // own at the moment the cursor presses, and YouTube's its bell's ding on another. One Undo takes them all away.
  function addSocial(kind: SocialKind) {
    const [across, down] = aspect.split(":").map(Number)
    const frame = shapeDesignFrame(across / down)
    const clip: EditorClip = {
      id: editorId(),
      kind: "shape",
      name: SOCIAL_LABELS[kind],
      ...newSocialSticker(kind, frame, profile),
      trimStartMs: 0,
      startMs: 0,
      durationMs: DEFAULT_SOCIAL_DURATION_MS,
    }
    const atMs = clock.getTime()
    if (kind !== "subscribe") {
      dispatch({ type: "ADD_OVERLAY", clip, atMs })
      return
    }
    const click = findStockSound("click")!
    dispatch({
      type: "ADD_OVERLAY_WITH_SOUNDS",
      clip,
      atMs,
      sounds: [
        {
          atMs: atMs + SUBSCRIBE_PRESS_MS,
          clip: {
            id: editorId(),
            kind: "audio",
            name: `${click.label} (Subscribe)`,
            pressFor: clip.id,
            stockSound: click.id,
            url: stockSoundUrl(click.id),
            sourceDurationMs: click.durationMs,
            trimStartMs: 0,
            startMs: 0,
            durationMs: click.durationMs,
          },
        },
        ...(clip.socialPlatform === "youtube"
          ? [{ atMs: atMs + BELL_PRESS_MS, clip: newBellSoundClip(editorId(), clip.id) }]
          : []),
      ],
    })
  }

  // The bar belongs to the whole video, so its settings are on the right panel's Summary, with no clip picked.
  function addProgressBar() {
    dispatch({ type: "SELECT_CLIP", clipId: null })
    setVideoTab("summary")
    if (progressBar) {
      toast("This video already has a progress bar. Its settings are on the right.")
      return
    }
    dispatch({ type: "SET_PROGRESS_BAR", progressBar: newProgressBar(inset.bottom) })
  }

  function addText(
    text: string,
    fontId: TextFontId,
    fontSize: number,
    y: number
  ) {
    dispatch({
      type: "ADD_OVERLAY",
      clip: {
        id: editorId(),
        kind: "text",
        name: "Text",
        text,
        fontId,
        fontSize,
        color: "#ffffff",
        y,
        trimStartMs: 0,
        startMs: 0,
        durationMs: DEFAULT_TEXT_DURATION_MS,
      },
      atMs: clock.getTime(),
    })
  }

  // No cards: a small name over each group of grey tiles, as in Tyler's picture of 20 Dec 2026.
  return (
    <div className="@container/elements p-3.75">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <PanelGroup title="Text styles">
          <div className="grid gap-1.5">
            {TEXT_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className={cn(ELEMENT_TILE, "flex items-center justify-between gap-2 px-3 py-2.5 text-left")}
                onClick={() => addText(preset.label, preset.fontId, preset.fontSize, preset.y)}
              >
                <span style={preset.preview}>{preset.label}</span>
                <Plus aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        </PanelGroup>

        <PanelGroup title="Shapes">
          <ElementTiles
            items={[
              ...SHAPE_KINDS.map((kind) => ({
                label: SHAPE_LABELS[kind],
                Icon: SHAPE_ICONS[kind],
                onClick: () => addShape(kind),
              })),
              { label: "Timer", Icon: TimerIcon, onClick: addTimer },
              { label: "Blur", Icon: GripIcon, onClick: addBlur },
              { label: "Progress bar", Icon: ProgressBarIcon, onClick: addProgressBar },
            ]}
          />
        </PanelGroup>

        <PanelGroup title="Social">
          <ElementTiles
            items={[
              ...SOCIAL_KINDS.map((kind) => ({
                // The clip keeps its whole name, "Subscribe button".
                label: kind === "subscribe" ? "Subscribe" : SOCIAL_LABELS[kind],
                Icon: SOCIAL_ICONS[kind],
                onClick: () => addSocial(kind),
              })),
              // The text that tells viewers to switch subtitles on, at the playhead; a second click picks the one there.
              { label: TURN_ON_CC_NAME, Icon: CaptionsIcon, onClick: () => dispatch({ type: "ADD_TURN_ON_CC", atMs: clock.getTime() }) },
            ]}
          />
        </PanelGroup>

        {/* Stickers are the owner's own shelf, so a guest gets none. */}
        {guest ? null : (
          <PanelGroup title="Stickers">
            <StickerShelf adding={adding} onAddingChange={onAddingChange} />
          </PanelGroup>
        )}
      </div>
    </div>
  )
}

/** A grey tile to press, which darkens under the pointer. */
const ELEMENT_TILE = cn(GREY_TILE_BUTTON, focusRing)

const SHAPE_ICONS: Record<ShapeKind, LucideIcon> = { arrow: ArrowUpRightIcon, circle: CircleIcon }
const SOCIAL_ICONS: Record<SocialKind, LucideIcon> = {
  comment: MessageCircleIcon,
  subscribe: BellIcon,
  "link-in-bio": LinkIcon,
}

/** Three tiles a row, an icon over its name. Two in the panel at its narrowest, where three cut the names. */
function ElementTiles({
  items,
}: {
  items: { label: string; Icon: React.ComponentType<{ className?: string }>; onClick: () => void }[]
}) {
  return (
    <div className="grid grid-cols-2 gap-1.5 @[15rem]/elements:grid-cols-3">
      {items.map(({ label, Icon, onClick }) => (
        <button
          key={label}
          type="button"
          className={cn(ELEMENT_TILE, "grid min-h-18 content-center justify-items-center gap-2 px-1 py-2")}
          onClick={onClick}
        >
          <Icon className="size-4.5" />
          <span className="text-center text-xs leading-tight font-medium">{label}</span>
        </button>
      ))}
    </div>
  )
}

/** A bar part filled, which the icon set has none of. */
function ProgressBarIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden className={className}>
      <rect x="1.5" y="8" width="21" height="8" rx="4" />
      <path d="M6 12h6" strokeWidth={3.5} strokeLinecap="round" />
    </svg>
  )
}

/**
 * Media's Select, then Select all or Clear all while selecting: one icon in the header, as the Videos tab's
 * select is. `shownCount` is set when more files are still to load, since only the loaded
 * ones can be ticked (Polish/14 Part 23).
 */
function MediaSelectButton({
  selecting,
  allTicked,
  shownCount,
  onPress,
}: {
  selecting: boolean
  allTicked: boolean
  shownCount: number | null
  onPress: () => void
}) {
  const label = !selecting
    ? "Select"
    : allTicked
      ? "Clear all"
      : shownCount === null
        ? "Select all"
        : `Select the ${shownCount} shown`
  const Icon = !selecting ? ListChecksIcon : allTicked ? ListXIcon : CheckCheckIcon
  return (
    <Hint label={label}>
      <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label={label} onClick={onPress}>
        <Icon />
      </Button>
    </Hint>
  )
}
