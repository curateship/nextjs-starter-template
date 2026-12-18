import * as React from "react"
import { isString, keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { EditorPanelHeader } from "@/components/video-editor/editor-panel-header"
import {
  CheckCheckIcon,
  FilmIcon,
  FolderPlusIcon,
  LinkIcon,
  ListChecksIcon,
  ListXIcon,
  Loader2,
  PauseIcon,
  PlayIcon,
  Plus,
  MessageCircleIcon,
  Search,
  Shapes,
  SmartphoneIcon,
  StickerIcon,
  TypeIcon,
  Upload,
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
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { InspectorCard } from "@/components/shared/inspector-card"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { EditorMediaContextMenu } from "@/components/shared/editor-media-context-menu"
import { MusicPanel } from "@/components/video-editor/studio-music-panel"
import { SoundsPanel } from "@/components/video-editor/studio-sounds-panel"
import { VoiceoversPanel } from "@/components/video-editor/studio-voiceovers-panel"
import {
  SoundsTabContext,
  isSoundsTab,
  type SoundsTab,
} from "@/lib/video/sounds-tabs"
import { PreparationOverlay } from "@/components/video-editor/media-preparation-overlay"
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
import { OnTimelineMark, TileMarks } from "@/components/video-editor/studio-media-list"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { formatFileSize } from "@/lib/format/format-bytes"
import { announceFilmstripRequeued } from "@/lib/video/filmstrips"
import { mediaPreparation } from "@/lib/video/media-preparation"
import { hdrNote } from "@/lib/video/hdr"
import { useSelection } from "@/lib/hooks/use-selection"
import { type TextFontId } from "@/lib/video/text-fonts"
import {
  DEFAULT_TEXT_DURATION_MS,
  editorId,
  formatClock,
  MediaDurationError,
  waveformDataUrl,
} from "@/lib/video/timeline-utils"
import { Card, CardContent } from "@/components/ui/card"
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
import { MediaLayoutSwitch, MediaListRow } from "@/components/video-editor/studio-media-list"
import { useSoundPreview } from "@/components/video-editor/use-sound-preview"
import { MEDIA_LAYOUT_KEY, MEDIA_LAYOUTS, MEDIA_ORDER_KEY, MEDIA_ORDERS, type MediaLayout } from "@/lib/video/media-layout"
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
import { PhoneUploadDialog } from "@/components/video-editor/phone-upload-dialog"
import {
  DEFAULT_SOCIAL_DURATION_MS,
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
  return (
    <Tabs
      value={tab}
      onValueChange={(next) => {
        if (isSoundsTab(next)) onTabChange(next)
      }}
      className="h-full min-h-0 gap-0"
    >
      <SoundsTabContext.Provider value={{ tab, onTabChange }}>
        {tab === "music" ? <MusicPanel /> : tab === "sounds" ? <SoundsPanel /> : <VoiceoversPanel />}
      </SoundsTabContext.Provider>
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
        {/* The cards sit as the right panel's do: under the header, one on the next, out to the edges when
            Styling's Panel cards are edge to edge (Tyler, 9 Dec 2026: "left panels too"). */}
        <div data-side-panel-body="" className={cn("grid grid-cols-[minmax(0,1fr)]", PANEL_GUTTER)}>
          <TextPanel guest={guest} adding={adding} onAddingChange={setAdding} />
        </div>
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
  // "This video only"), then on the Show row picked last in it; the ticked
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
  const [searchOpen, setSearchOpen] = React.useState(false)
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
  const [uploading, setUploading] = React.useState(false)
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
  // A clip's file is always among This video only, so the Show row goes there unless it is All files.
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
    setUploading(true)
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
            // With the video, so the file shows under its "This video only".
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
      setUploading(false)
    }
  }

  const { dragHandlers, ghost } = useDragToTimeline<VideoMediaItem>({
    label: (item) => item.original_name,
    // A file dropped on the timeline sends the player back to it, so the new clip shows.
    onDrop: (item, atMs, trackId) => {
      store.setPreviewMedia(null)
      void addItem(item, atMs, trackId)
    },
    onClick: showInPlayer,
  })

  // Only files from the computer: a tile dragged from Media to the timeline moves by pointer, never as a
  // file, so it draws no outline here.
  const fromComputer = (event: React.DragEvent) => event.dataTransfer.types.includes("Files")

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
      {/* At its narrowest the panel has room for its four buttons only, so the film icon, the word and the
          count step aside below 204px, where they pushed + past the panel's edge (Polish/15 Part 1). */}
      <EditorPanelHeader
        className="@container/media-head @max-[12.75rem]/media-head:[&>:not(:last-child)]:hidden"
        icon={<FilmIcon className="size-4" />}
        title="Media"
        meta={counts?.all ? counts.all.toLocaleString() : null}
        action={
          <div className="flex items-center gap-2">
            {/* Search sits in the header before the + (Tyler, 3 Dec 2026: "these 2 icons are in the wrong
                place"). The filter that sat beside it went on 5 Dec 2026: the type is the dropdown over the
                files, which holds the collections too (media-panel.md). */}
            {/* A popover rather than a box under the button, so it moves
                clear of the rail when the panel is narrow (the Voiceovers
                panel's search). */}
            <Popover open={searchOpen} onOpenChange={setSearchOpen}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Search media"
                      aria-pressed={searchOpen}
                    >
                      <Search className={search ? "text-foreground" : undefined} />
                    </Button>
                  </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent>Search media</TooltipContent>
              </Tooltip>
              <PopoverContent align="end" className="w-60 p-2">
                <Input
                  autoFocus
                  type="search"
                  value={search}
                  placeholder="Search media"
                  aria-label="Search media"
                  onChange={(event) => setSearch(event.target.value)}
                />
              </PopoverContent>
            </Popover>
            {/* Grid or list, between search and + (Tyler, 5 Dec 2026, Misc 5). */}
            <MediaLayoutSwitch layout={layout} onChange={setLayout} />
            {guest ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={uploading}
                    aria-label="Upload media"
                    onClick={() => fileRef.current?.click()}
                  >
                    {uploading ? <Loader2 className="animate-spin" /> : <Upload />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Upload media</TooltipContent>
              </Tooltip>
            ) : (
            <DropdownMenu>
              <Hint label="Add" disabled={uploading}>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={uploading}
                    aria-label="Add media or collection"
                  >
                    {uploading ? <Loader2 className="animate-spin" /> : <Plus />}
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
        {/* Which files show, where "Clips · 8" was: one dropdown of types and collections
            (media-panel.md, "Which files show"). Always here, so a pick with no files can be changed back. */}
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <MediaPicker
            value={mediaFilter}
            onChange={setMediaFilter}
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
          {/* Select, then Select all or Clear all, is one icon at the line's end, as the Videos tab's select is: the
              words ran past the panel's edge at its narrowest (Polish/15 Part 1). Only the files loaded so far can
              be ticked, so it says how many when there are more (Polish/14 Part 23). */}
          {guest || items.length === 0 ? null : (
            <MediaSelectButton
              selecting={selecting}
              allTicked={selecting && selection.selectAllState(items.map((item) => item.id)) === true}
              shownCount={more ? items.length : null}
              onPress={() => (selecting ? selection.toggleVisible(items.map((item) => item.id)) : setSelecting(true))}
            />
          )}
        </div>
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
        {listed && items.length === 0 && activeCollection ? (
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
              Pick All files in the dropdown, press Select, tick some files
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
              {uploading && guest ? "Uploading…" : "Drop or import media"}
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
                    {layout === "list" ? (
                      <MediaListRow
                        item={item}
                        picked={preview?.id === item.id}
                        onTimeline={clipsByMedia.has(item.id)}
                        soundActive={previewingId === item.id}
                        onSoundActiveChange={setPreviewingId}
                        {...dragHandlers(item)}
                      />
                    ) : item.file_type === "audio" ? (
                      <AudioMediaCard
                        item={item}
                        active={previewingId === item.id}
                        onActiveChange={setPreviewingId}
                        {...dragHandlers(item)}
                      />
                    ) : item.file_type === "video" ? (
                      <VideoMediaTile
                        item={item}
                        picked={preview?.id === item.id}
                        onTimeline={clipsByMedia.has(item.id)}
                        selecting={selecting}
                        {...dragHandlers(item)}
                      />
                    ) : (
                      <button
                        type="button"
                        className="st-hovlift @container"
                        aria-label={item.original_name}
                        aria-pressed={preview?.id === item.id}
                        {...dragHandlers(item)}
                        style={{
                          position: "relative",
                          display: "block",
                          width: "100%",
                          borderRadius: 11,
                          overflow: "hidden",
                          border: "1px solid var(--line)",
                          cursor: "grab",
                          background: "var(--panel)",
                          padding: 0,
                          touchAction: "none",
                          ...pickedOutline(preview?.id === item.id),
                        }}
                      >
                        <img
                          src={item.url}
                          alt=""
                          loading="lazy"
                          draggable={false}
                          style={{ display: "block", width: "100%" }}
                        />
                        {/* The picture mark gives its corner to the in-use check. */}
                        {clipsByMedia.has(item.id) ? null : <div
                          style={{
                            position: "absolute",
                            left: 6,
                            top: 6,
                            height: 22,
                            width: 22,
                            display: "grid",
                            placeItems: "center",
                            background: "rgba(0,0,0,.5)",
                            borderRadius: 7,
                            color: "#fff",
                            fontSize: 11,
                          }}
                        >
                          ▣
                        </div>}
                        <TileMarks item={item} onTimeline={clipsByMedia.has(item.id)} selecting={selecting} />
                      </button>
                    )}
                    {/* A video or picture tile has its length, size and in-use
                        check on its corners (TileMarks). A sound card shows its
                        size beside its length, and a row on its own line. */}
                    {item.file_type === "audio" || layout === "list" || !item.hdr ? null : (
                      // HDR phone footage, shown in normal colour (hdr-footage.md).
                      <p className="mt-1 px-0.5 text-xs leading-tight text-muted-foreground">HDR</p>
                    )}
                    {layout !== "list" && item.file_type === "audio" && clipsByMedia.has(item.id) ? (
                      <OnTimelineMark className="mt-0.5 block px-0.5" />
                    ) : null}
                    {/* Free up space deleted its original: only the 720p copy is left (free-up-space.md). */}
                    {item.original_removed ? (
                      <p className="mt-0.5 px-0.5 text-xs leading-tight text-muted-foreground">720p only</p>
                    ) : null}
                    {hdrNote(item.hdr, item.hdr_converted ?? false) ? (
                      <p className="mt-0.5 px-0.5 text-xs leading-tight text-muted-foreground">{hdrNote(item.hdr, item.hdr_converted ?? false)}</p>
                    ) : null}
                    <PreparationNote
                      item={item}
                      retrying={retryingId === item.id}
                      onRetry={() => void retryPreparation(item)}
                    />
                    {selecting ? (
                      <SelectTileOverlay
                        name={item.original_name}
                        selected={selection.selected.has(item.id)}
                        onToggle={() => selection.toggle(item.id)}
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

/**
 * A line under a video tile after the worker gave up on its smooth copy or
 * its frames, with Try again. Under the tile rather than over it, as the
 * progress is: a Try again button over the tile would be a button inside a
 * button.
 */
function PreparationNote({
  item,
  retrying,
  onRetry,
}: {
  item: VideoMediaItem
  retrying: boolean
  onRetry: () => void
}) {
  if (mediaPreparation(item) !== "failed") return null
  return (
    <div role="status" className="mt-1.5 grid gap-1 px-0.5">
      <p className="text-xs leading-tight font-medium text-foreground">
        Couldn't get it ready. It still plays.
      </p>
      <Button
        type="button"
        variant="outline"
        size="xs"
        className="justify-self-start"
        disabled={retrying}
        aria-label={`Try getting ${item.original_name} ready again`}
        onClick={onRetry}
      >
        {retrying ? <Loader2 className="animate-spin" /> : null}
        Try again
      </Button>
    </div>
  )
}

function AudioMediaCard({
  item,
  active,
  onActiveChange,
  ...pointerProps
}: {
  item: VideoMediaItem
  active: boolean
  onActiveChange: (mediaId: string | null) => void
} & Pick<
  React.ComponentProps<typeof Card>,
  "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel"
>) {
  const { audio, toggle: togglePreview, durationMs, progress } = useSoundPreview({ item, active, onActiveChange })

  const waveformMask = waveformDataUrl("#000000")

  return (
    <Card
      size="sm"
      className="st-hovlift cursor-grab gap-3"
      style={{ touchAction: "none" }}
      {...pointerProps}
    >
      <CardContent className="grid gap-3">
        <div className="relative h-14 min-w-0">
          <Hint label={active ? "Pause preview" : "Play preview"}>
            <Button
              type="button"
              size="icon-lg"
              // Centred with margins, not a transform: the Button's own pressed
              // nudge is a transform too, and would replace a centring one.
              className="absolute inset-y-0 left-0 z-10 my-auto rounded-full"
              aria-label={active ? `Pause ${item.original_name}` : `Play ${item.original_name}`}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation()
                void togglePreview()
              }}
            >
              {active ? <PauseIcon /> : <PlayIcon />}
            </Button>
          </Hint>
          <div className="absolute inset-0 overflow-hidden" aria-hidden>
            <div
              className="absolute inset-0 bg-muted-foreground/25"
              style={{
                maskImage: waveformMask,
                WebkitMaskImage: waveformMask,
                maskPosition: "center",
                WebkitMaskPosition: "center",
                maskRepeat: "no-repeat",
                WebkitMaskRepeat: "no-repeat",
                maskSize: "100% 100%",
                WebkitMaskSize: "100% 100%",
              }}
            />
            <div
              className="absolute inset-y-0 left-0 bg-primary transition-[width]"
              style={{
                width: `${progress * 100}%`,
                maskImage: waveformMask,
                WebkitMaskImage: waveformMask,
                maskPosition: "left center",
                WebkitMaskPosition: "left center",
                maskRepeat: "no-repeat",
                WebkitMaskRepeat: "no-repeat",
                maskSize:
                  progress > 0 ? `${100 / progress}% 100%` : "100% 100%",
                WebkitMaskSize:
                  progress > 0 ? `${100 / progress}% 100%` : "100% 100%",
              }}
            />
          </div>
        </div>

        <div className="min-w-0 text-left">
          <Hint label={item.original_name}>
            <span
              className="line-clamp-2 text-xs leading-4 font-medium"
            >
              {item.original_name}
            </span>
          </Hint>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {durationMs ? formatClock(durationMs) : "-"} ·{" "}
            {formatFileSize(item.file_size)}
          </span>
        </div>
      </CardContent>

      {audio}
    </Card>
  )
}

/**
 * A video in the Media panel. A click shows it in the player and plays it
 * there (media-preview.md); a drag puts it on the timeline. Its round play
 * button, which played it inside the tile, went on 5 Dec 2026 (Misc 5).
 */
function VideoMediaTile({
  item,
  picked,
  onTimeline,
  selecting,
  ...pressProps
}: {
  item: VideoMediaItem
  /** Showing in the player now. */
  picked: boolean
  /** A clip on this video's timeline uses it. */
  onTimeline: boolean
  selecting: boolean
} & Pick<
  React.ComponentProps<"button">,
  "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel" | "onClick"
>) {
  return (
    // The box the picture fills, which the progress sits in.
    <div className="@container relative">
      <button
        type="button"
        className="st-hovlift"
        aria-label={item.original_name}
        aria-pressed={picked}
        {...pressProps}
        style={{
          position: "relative",
          display: "block",
          width: "100%",
          borderRadius: 11,
          overflow: "hidden",
          border: "1px solid var(--line)",
          cursor: "grab",
          background: "var(--panel)",
          padding: 0,
          touchAction: "none",
          ...pickedOutline(picked),
        }}
      >
        <video
          src={item.playback_url}
          muted
          playsInline
          preload="metadata"
          style={{ display: "block", width: "100%" }}
        />
      </button>
      <TileMarks item={item} onTimeline={onTimeline} selecting={selecting} />
      <PreparationOverlay item={item} />
    </div>
  )
}

/** The ring round the tile showing in the player; an outline, so the tile keeps its size. */
function pickedOutline(picked: boolean): React.CSSProperties {
  return picked ? { outline: "2px solid var(--ink)", outlineOffset: 2 } : {}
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
    preview: { fontWeight: 700, fontSize: 18 },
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
    preview: { fontWeight: 500, fontSize: 13, color: "var(--ink2)" },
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

  // A social sticker lands at the playhead with the person's own name and
  // picture. The Subscribe button brings its click with it, on a lane of its
  // own at the moment the cursor presses, and one Undo takes both away.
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
      type: "ADD_OVERLAY_WITH_SOUND",
      clip,
      atMs,
      soundAtMs: atMs + SUBSCRIBE_PRESS_MS,
      sound: {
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
    })
  }

  // The bar belongs to the project, so its settings show with no clip picked.
  function addProgressBar() {
    dispatch({ type: "SELECT_CLIP", clipId: null })
    if (progressBar) {
      toast("This project already has a progress bar. Its settings are on the right.")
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

  // Each section is its own grey card, the same card the inspector on the
  // right uses, so it can be shut and stays shut (Tyler, 5 Nov 2026).
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)]">
      <InspectorCard storageId="video-elements-styles" title="Styles" icon={<TypeIcon />}>
      <div className="mt-3" style={ELEMENT_GRID}>
        {TEXT_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            className="st-hovcard"
            onClick={() =>
              addText(preset.label, preset.fontId, preset.fontSize, preset.y)
            }
            style={ELEMENT_BUTTON}
          >
            <span style={preset.preview}>{preset.label}</span>
            <Plus size={14} style={{ color: "var(--mut)" }} />
          </button>
        ))}
      </div>
      </InspectorCard>

      <InspectorCard storageId="video-elements-shapes" title="Shapes" icon={<Shapes />}>
      <div className="mt-3" style={ELEMENT_GRID}>
        {[
          ...SHAPE_KINDS.map((kind) => ({
            key: kind,
            label: SHAPE_LABELS[kind],
            onClick: () => addShape(kind),
          })),
          { key: "timer", label: "Timer", onClick: addTimer },
          { key: "blur", label: "Blur", onClick: addBlur },
          { key: "progress", label: "Progress bar", onClick: addProgressBar },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            className="st-hovcard"
            onClick={item.onClick}
            style={ELEMENT_BUTTON}
          >
            <span style={{ fontWeight: 500, fontSize: 13, color: "var(--ink2)" }}>
              {item.label}
            </span>
            <Plus size={14} style={{ color: "var(--mut)" }} />
          </button>
        ))}
      </div>
      </InspectorCard>

      <InspectorCard storageId="video-elements-social" title="Social" icon={<MessageCircleIcon />}>
      <div className="mt-3" style={ELEMENT_GRID}>
        {SOCIAL_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            className="st-hovcard"
            onClick={() => addSocial(kind)}
            style={ELEMENT_BUTTON}
          >
            <span style={{ fontWeight: 500, fontSize: 13, color: "var(--ink2)" }}>
              {SOCIAL_LABELS[kind]}
            </span>
            <Plus size={14} style={{ color: "var(--mut)" }} />
          </button>
        ))}
      </div>
      </InspectorCard>

      {/* Stickers are the owner's own shelf, so a guest gets no card. */}
      {guest ? null : (
        <InspectorCard storageId="video-elements-stickers" title="Stickers" icon={<StickerIcon />}>
          <div className="mt-3 grid min-w-0 grid-cols-[minmax(0,1fr)]">
            <StickerShelf adding={adding} onAddingChange={onAddingChange} />
          </div>
        </InspectorCard>
      )}
    </div>
  )
}

/** One column of add buttons inside an Elements card. */
const ELEMENT_GRID: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  gap: 8,
}

/**
 * One add button. Tighter than before the cards, because the card's own
 * padding already takes room from a narrow panel.
 */
const ELEMENT_BUTTON: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  padding: "10px 12px",
  // White on the grey card, as the inspector's fields are (Tyler, 5 Nov 2026).
  background: "var(--background)",
  border: "1px solid var(--line)",
  borderRadius: 10,
  cursor: "pointer",
}

/**
 * Media's Select, then Select all or Clear all while selecting: one icon at the end of the line over the files,
 * as the Videos tab's select is. `shownCount` is set when more files are still to load, since only the loaded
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
