import * as React from "react"
import { isString, keptKey, useKept, useKeptOwner, useKeptPath } from "@/lib/content-app/kept-in-browser"
import { Link, useNavigate, useRouter } from "@tanstack/react-router"
import {
  ArrowLeftIcon,
  DownloadIcon,
  EyeOffIcon,
  FilmIcon,
  ListVideoIcon,
  GalleryHorizontalIcon,
  HashIcon,
  LinkIcon,
  Loader2Icon,
  MusicIcon,
  PlusIcon,
  QuoteIcon,
  SearchIcon,
  SparklesIcon,
  Trash2Icon,
} from "lucide-react"

import { CrmRowMenu } from "@/components/crm/crm-row"
import { IconChoiceMenu } from "@/components/content-app/content-kind-menu"
import { EmptyLine, EmptyLineButton } from "@/components/content-app/empty-line"
import { HeaderChoice, ListHeader } from "@/components/content-app/list-header"
import { ProjectTabs } from "@/components/content-app/project-tabs"
import { ResearchMenu } from "@/components/content-app/ig-research/research-menu"
import { ContentLayoutSwitch } from "@/components/content-app/content-layout"
import {
  HashtagsPanel,
  KeywordPanel,
  keywordRows,
  KeywordsTable,
  reelsOfSound,
  SoundPanel,
  soundRows,
  SoundsTable,
} from "@/components/content-app/ig-research/research-tabs"
import { VaultProjectProvider } from "@/components/content-app/ig-research/vault-project"
import { DashboardCardTitleHeader } from "@/components/shared/dashboard-card-header"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { FilterPopover } from "@/components/shared/filter-popover"
import { FoldingMenu, MenuAction } from "@/components/shared/folding-menu"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { RightCoverProvider } from "@/components/shared/notes/page-cover"
import { SaveViewDialog, SavedViewsControls, type EditFields, type SavedViewsScreen } from "@/components/shared/saved-views"
import { middleGutterClassName, PanelReopenButton, ThreePanels } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { DeleteSavedVideosDialog } from "@/components/viral/delete-saved-videos-dialog"
import { HookBoard } from "@/components/viral/hook-board"
import { PasteLinkDialog } from "@/components/viral/paste-link-dialog"
import { PlayerPanel } from "@/components/viral/player-panel"
import { ProjectProvider, type ProjectContextValue } from "@/components/viral/project-context"
import { useKeyedAction } from "@/components/viral/use-keyed-action"
import { useSavedProgress } from "@/components/viral/use-saved-progress"
import { VideoGrid, VideoList } from "@/components/viral/video-grid"
import { deleteResearchFn, saveResearchFn } from "@/lib/api/content-app/ig-research"
import { getIgTrackerErrorMessage, trackIgAccountFn } from "@/lib/api/content-app/ig-tracker"
import type { SavedView } from "@/lib/api/saved-views"
import type { ProjectRow } from "@/lib/api/social/projects"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import {
  addViralKeywordFn,
  hideViralChannelsFn,
  refreshViralKeyword,
  removeViralKeywordFn,
  unhideViralChannelFn,
} from "@/lib/api/viral/viral-projects"
import { saveVideos } from "@/lib/api/viral/viral-videos"
import { findSameIdeaFn, loadSameIdeaFn, markViralVideoSeenFn, type SameIdeaView } from "@/lib/api/viral/viral-finding"
import { IG_TAB_LABELS, IG_TABS, type IgReading, type IgSearch, type IgTab } from "@/lib/content-app/ig-research"
import { plural } from "@/lib/format/plural"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { SAVED_VIEW_ERRORS, savedViewScreen, type SavedViewValues } from "@/lib/saved-views"
import { PROJECTS_DASHBOARD_LAYOUT_KEY } from "@/lib/social/panel-keys"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { formatCount } from "@/lib/viral/creators"
import { FIND_KIND_LABELS, splitKeywords, type FindKind } from "@/lib/viral/instagram"
import {
  countVideos,
  isKeywordWorking,
  OUTLIER_BADGE_MIN,
  type ViralHiddenChannel,
  type ViralKeyword,
  type ViralProjectScreen,
  type ViralVideo,
} from "@/lib/viral/viral"
import { describeViralView, VIRAL_SAVED_VIEW_KIND, viralViewFilters, type ViralViewFilters } from "@/lib/viral/viral-saved-views"
import {
  filterVideos,
  sortVideos,
  SUBSCRIBER_STEPS,
  VIRAL_CARD_SIZES,
  VIRAL_FIT_CHOICES,
  VIRAL_LAYOUTS,
  VIRAL_SORTS,
  VIRAL_SOURCES,
  viralShowLabels,
  viralSortLabels,
  viralSourceLabels,
  type ViralCardSize,
  type ViralShow,
  type ViralSort,
  type ViralSource,
} from "@/lib/viral/viral-view"

/** While a keyword is being read, or a same-idea search waits, the screen reads itself again this often. */
const READING_POLL_MS = 3000

const LAYOUT_STORAGE_KEY = "viral-layout"
const SIZE_STORAGE_KEY = "viral-card-size"

/** Where this browser keeps one research project's place: its tab, filters and the open find. */
const placeKey = (projectId: string) => `ig-research-place-${projectId}`

type SameIdeaState = { state: "searching" } | { state: "ready"; view: SameIdeaView | null } | { state: "failed"; error: string }

// Found videos is a list of finds, so its own icon: with the film it shared with Reels, at 390 the two buttons
// side by side looked the same (Polish/07 Part 39).
const TAB_ICONS: Record<IgTab, typeof FilmIcon> = { videos: ListVideoIcon, hooks: QuoteIcon, keywords: HashIcon, sounds: MusicIcon }
const MEDIA_ICONS: Record<FindKind, typeof FilmIcon> = { reel: FilmIcon, carousel: GalleryHorizontalIcon }

/**
 * One IG Research project (`workspace/docs/ig-research.md`), opened from IG
 * Research's list at `?tool=ig-research&research=<id>`: the Projects
 * dashboard's left panel, what its keywords found in the middle, and the
 * open find on the right. One header: the arrow back to the list, Found
 * videos, Hooks, Keywords and Sounds, the search icon, Reels or Carousels,
 * Filter, Views, + Add and the ⋮. Everything the address can hold lives
 * there, so a reload or a pasted link opens the same place. Nothing here
 * reads Instagram except the buttons that say so.
 */
export function ResearchScreen({
  screen,
  views,
  reading,
  search,
  projects,
  left,
  rightCover,
}: {
  screen: ViralProjectScreen
  views: SavedView[]
  /** How much the reading accounts may still read today; none means nothing is read. */
  reading: IgReading
  search: IgSearch
  /** Every Content project, for filing the research and for the question asked before a first Save to vault. */
  projects: ProjectRow[]
  left: React.ReactNode
  rightCover: string | null
}) {
  const router = useRouter()
  const navigate = useNavigate()
  const setSearch = useListSearchNavigate()
  const { project } = screen
  const tab: IgTab = search.ig ?? "videos"
  const media: FindKind = search.media ?? "reel"
  const show = tab === "videos" ? (search.saved ?? null) : null
  const sort: ViralSort = search.sort ?? "score"
  const direction = search.direction ?? "desc"
  const source: ViralSource = search.src ?? "both"
  const keywordFilter = search.keyword ?? null
  const soundFilter = search.sound ?? null
  const fit = search.fit ?? 0
  const text = search.q ?? ""
  const followers = React.useMemo(() => ({ min: search.fmin ?? null, max: search.fmax ?? null }), [search.fmax, search.fmin])
  const sameKey = tab === "videos" || tab === "hooks" ? (search.same ?? null) : null

  // The list for a browser that never chose (Tyler, 20 Oct 2026).
  const [layout, setLayout] = useRememberedChoice(LAYOUT_STORAGE_KEY, "list", VIRAL_LAYOUTS)
  const [size, setSize] = useRememberedChoice<ViralCardSize>(SIZE_STORAGE_KEY, "medium", VIRAL_CARD_SIZES)
  const [selecting, setSelecting] = React.useState(false)
  const [ticked, setTicked] = React.useState<Set<string>>(new Set())
  const [adding, setAdding] = React.useState(false)
  const [filterOpen, setFilterOpen] = React.useState(false)
  const [savingView, setSavingView] = React.useState(false)
  const [removing, setRemoving] = React.useState<ViralKeyword | null>(null)
  const closingRemove = useLastValue(removing)
  const [deletingVideos, setDeletingVideos] = React.useState<ViralVideo[]>([])
  const [deletingProject, setDeletingProject] = React.useState(false)
  const [pasting, setPasting] = React.useState(false)
  const [opened, setOpened] = React.useState<Set<string>>(new Set())
  const [sameIdeas, setSameIdeas] = React.useState<Record<string, SameIdeaState>>({})
  const { run, isBusy } = useKeyedAction(getViralErrorMessage)
  const refresh = React.useCallback(() => router.invalidate(), [router])
  const toList = () => void navigate({ to: "/admin/projects", search: { tool: "ig-research", open: project.id } })

  // Every find this screen knows of, so a card keeps saying it is being saved while somebody looks elsewhere.
  const allVideos = React.useMemo(
    () => [...screen.videos, ...Object.values(sameIdeas).flatMap((one) => (one.state === "ready" && one.view ? one.view.videos : []))],
    [sameIdeas, screen.videos]
  )
  const progress = useSavedProgress(allVideos, () => void refresh())

  // A keyword being read writes its finds when the browser program has read it, so the screen reads itself again
  // until none waits. With no reading account nothing will be read, so it does not ask.
  const searching = screen.keywords.some((keyword) => isKeywordWorking(keyword.status))
  const noReader = reading.readers === 0 && !project.sample
  React.useEffect(() => {
    if (!searching || noReader) return
    const timer = setInterval(() => void router.invalidate(), READING_POLL_MS)
    return () => clearInterval(timer)
  }, [noReader, router, searching])

  // Reels or Carousels, the dropdown after the search icon (Part 10), and the sound picked on Sounds.
  const kindVideos = React.useMemo(() => screen.videos.filter((video) => video.kind === media), [media, screen.videos])
  const soundVideos = React.useMemo(() => (soundFilter ? reelsOfSound(kindVideos, soundFilter) : kindVideos), [kindVideos, soundFilter])
  const shown = React.useMemo(
    () =>
      sortVideos(
        filterVideos(soundVideos, { minViews: project.min_views, minScore: project.min_score, source, keyword: keywordFilter, text, minFit: fit, followers }),
        sort,
        direction
      ),
    [direction, fit, followers, keywordFilter, project.min_score, project.min_views, soundVideos, sort, source, text]
  )
  const projectVideos = React.useMemo(
    () => filterVideos(kindVideos, { minViews: project.min_views, minScore: project.min_score, source: "both", keyword: null, text: "", minFit: 0 }),
    [kindVideos, project.min_score, project.min_views]
  )
  const isDownloaded = (video: ViralVideo) => video.savedStatus === "downloaded"
  const isAnalysed = (video: ViralVideo) => video.analysed
  const hasHook = (video: ViralVideo) => video.hook !== null
  const appliedProjectVideos = projectVideos.map(progress.apply)
  const downloadedCount = appliedProjectVideos.filter(isDownloaded).length
  const analysedCount = projectVideos.filter(isAnalysed).length
  const hookCount = screen.videos.filter(hasHook).length
  const sameIdea = sameKey ? sameIdeas[sameKey] : undefined
  const sameOriginal = sameKey ? (allVideos.find((video) => video.key === sameKey) ?? null) : null
  const markSeen = (video: ViralVideo) => (video.seen || opened.has(video.key) || video.key === search.open ? { ...video, seen: true } : video)
  const middleVideos = (
    sameKey
      ? sameIdea?.state === "ready" && sameIdea.view
        ? sortVideos(sameIdea.view.videos, sort, direction)
        : []
      : tab === "hooks"
        ? screen.videos.filter(hasHook)
        : show === "analysed"
          ? shown.filter(isAnalysed)
          : show === "downloaded"
            ? shown.map(progress.apply).filter(isDownloaded)
            : shown
  ).map((video) => markSeen(progress.apply(video)))
  const foundCount =
    tab === "videos"
      ? middleVideos.length
      : (show === "analysed" ? shown.filter(isAnalysed) : show === "downloaded" ? shown.map(progress.apply).filter(isDownloaded) : shown).length

  const keywordList = React.useMemo(() => keywordRows(screen.keywords, screen.videos), [screen.keywords, screen.videos])
  const shownKeywords = keywordList.filter((row) => !text.trim() || row.keyword.keyword.toLowerCase().includes(text.trim().toLowerCase()))
  const sounds = React.useMemo(() => soundRows(screen.videos.filter((video) => video.kind === "reel")), [screen.videos])
  const shownSounds = sounds.filter((row) => !text.trim() || `${row.name} ${row.artist}`.toLowerCase().includes(text.trim().toLowerCase()))

  // The open record: a find on Found videos and Hooks, a keyword on Keywords, a sound on Sounds.
  const found = (tab === "videos" || tab === "hooks") && search.open ? allVideos.find((video) => video.key === search.open) : undefined
  const pickedVideo = found ? markSeen(progress.apply(found)) : null
  const openKeyword = tab === "keywords" ? (keywordList.find((row) => row.keyword.id === search.open) ?? null) : null
  const openSound = tab === "sounds" ? (sounds.find((row) => row.id === search.open) ?? null) : null

  // Opening a find clears its New mark for this person (Tyler, 4 Nov 2026: "Opening that video").
  const toldSeen = React.useRef(new Set<string>())
  const unseenOpen = found && !found.seen && !found.sample ? found : null
  React.useEffect(() => {
    if (!unseenOpen || toldSeen.current.has(unseenOpen.key)) return
    toldSeen.current.add(unseenOpen.key)
    markViralVideoSeenFn({ platform: unseenOpen.platform, platformVideoId: unseenOpen.platformVideoId }).catch(() => {
      toldSeen.current.delete(unseenOpen.key)
    })
  }, [unseenOpen])

  // A same-idea search in the address that this screen hasn't read yet is read once, and again while it waits.
  const sameWanted = sameKey && (!sameIdeas[sameKey] || (sameIdea?.state === "ready" && sameIdea.view?.reading)) ? sameKey : null
  React.useEffect(() => {
    if (!sameWanted) return
    const [platform, ...rest] = sameWanted.split(":")
    if (platform !== "instagram") return
    let live = true
    const read = () =>
      loadSameIdeaFn({ projectId: project.id, platform, platformVideoId: rest.join(":") })
        .then((kept) => {
          if (live) setSameIdeas((was) => ({ ...was, [sameWanted]: { state: "ready", view: kept } }))
        })
        .catch((error) => {
          if (live) setSameIdeas((was) => ({ ...was, [sameWanted]: { state: "failed", error: getViralErrorMessage(error) } }))
        })
    const waiting = sameIdeas[sameWanted]?.state === "ready"
    const timer = waiting ? setTimeout(() => void read(), READING_POLL_MS) : null
    if (!waiting) void read()
    return () => {
      live = false
      if (timer) clearTimeout(timer)
    }
  }, [project.id, sameIdeas, sameWanted])

  // An address naming a find no longer in the results, or the list's own open research project carried in from
  // the list, gives way to the first find, so the right panel is never left empty.
  const missingVideo = (tab === "videos" || tab === "hooks") && Boolean(search.open) && !pickedVideo && !(sameKey && sameIdea?.state !== "ready")
  const firstKey = middleVideos[0]?.key
  React.useEffect(() => {
    if (missingVideo) setSearch({ open: firstKey })
  }, [firstKey, missingVideo, setSearch])

  function pickVideo(video: ViralVideo) {
    const leaving = search.open
    if (leaving) setOpened((was) => (was.has(leaving) ? was : new Set(was).add(leaving)))
    setSearch({ open: video.key, at: undefined })
  }

  /** A find from a keyword's or a sound's panel opens on Found videos, in the kind it is. */
  function openFind(video: ViralVideo, narrow: { keyword?: string; sound?: string } = {}) {
    setSearch({ ig: undefined, media: video.kind === "carousel" ? "carousel" : undefined, open: video.key, q: undefined, ...narrow })
  }

  /**
   * Track this account (`ig-account-tracker.md`, Part 11): the poster or the @creator in IG Account Tracker, its
   * saved tally if there is one, else a new one filed under the Content project this research is filed under.
   */
  async function trackAccount(handle: string) {
    try {
      const tracked = await trackIgAccountFn(handle, project.content_project_id)
      // Nothing pops up when it works; a read that could not be asked for says why.
      if (tracked.refused) showErrorToast(tracked.refused)
      await navigate({ to: "/admin/projects", search: { tool: "ig-account", tally: tracked.id } })
    } catch (error) {
      showErrorToast(getIgTrackerErrorMessage(error))
    }
  }

  async function runSameIdea(video: ViralVideo) {
    if (project.sample) {
      showErrorToast("A sample's posts are made up, so there is nothing to search for. Make your own research project to try it.")
      return
    }
    setSearch({ same: video.key, ig: undefined, open: video.key })
    setSameIdeas((was) => ({ ...was, [video.key]: { state: "searching" } }))
    await run(`same:${video.key}`, async () => {
      try {
        const view = await findSameIdeaFn({ projectId: project.id, platform: video.platform, platformVideoId: video.platformVideoId })
        setSameIdeas((was) => ({ ...was, [video.key]: { state: "ready", view } }))
      } catch (error) {
        setSameIdeas((was) => ({ ...was, [video.key]: { state: "failed", error: getViralErrorMessage(error) } }))
        throw error
      }
    })
  }

  function addLink() {
    if (project.sample) {
      showErrorToast("A sample's posts are made up, so nothing can be pasted into it. Make your own research project to try it.")
      return
    }
    setPasting(true)
  }

  function toggleTick(key: string) {
    setTicked((was) => {
      const next = new Set(was)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }
  const tickedVideos = middleVideos.filter((video) => ticked.has(video.key))

  async function refreshKeyword(keyword: ViralKeyword) {
    await run(`keyword:${keyword.id}`, async () => {
      await refreshViralKeyword(keyword.id)
      await refresh()
    })
  }

  /** Adds keywords typed several at once, one a line or split by commas, each read straight away. */
  async function addKeywords(typed: string) {
    const { keywords, refused } = splitKeywords(typed)
    if (refused.length) {
      showErrorToast(refused[0])
      return false
    }
    if (!keywords.length) {
      showErrorToast("Type a keyword, a #hashtag or an @handle.")
      return false
    }
    let added = 0
    await run("add-keyword", async () => {
      const notes: string[] = []
      for (const keyword of keywords) {
        const { searchError } = await addViralKeywordFn(project.id, keyword)
        added += 1
        if (searchError && !notes.includes(searchError)) notes.push(searchError)
      }
      await refresh()
      // Added but not read: the part not done goes in the error toast, as every partly done change does.
      if (notes.length) showErrorToast(`Added ${plural(added, "keyword")}, not read yet. ${notes[0]}`)
    })
    return added === keywords.length
  }

  async function confirmRemove() {
    const keyword = removing
    if (!keyword) return
    await run(`keyword:${keyword.id}`, async () => {
      await removeViralKeywordFn(keyword.id)
      setRemoving(null)
      await refresh()
      if (keywordFilter === keyword.keyword) setSearch({ keyword: undefined })
      if (search.open === keyword.id) setSearch({ open: undefined })
    })
  }

  async function hideChannels(videos: ViralVideo[], key = "hide") {
    const unique = [...new Map(videos.map((one) => [one.channelId, one])).values()]
    await run(key, async () => {
      await hideViralChannelsFn(project.id, unique.map((one) => ({ platform: "instagram" as const, channelId: one.channelId, channelName: one.channelName })))
      setTicked(new Set())
      await refresh()
      setSearch({ open: undefined })
    })
  }

  async function showChannel(channel: ViralHiddenChannel) {
    await run(`unhide:${channel.channelId}`, async () => {
      await unhideViralChannelFn(project.id, { platform: "instagram", channelId: channel.channelId })
      await refresh()
    })
  }

  /** Download (no AI) or Analyse's first step, for some reels in one request. Carousels have no video. */
  async function saveMany(videos: ViralVideo[], analyse: boolean) {
    const saving = videos.filter((video) => !video.sample && video.kind === "reel")
    if (!saving.length) return
    await run(saving.length === 1 ? `save:${saving[0].key}` : "save-many", async () => {
      const saved = await saveVideos(saving.map((video) => video.url), project.id, analyse)
      saved.forEach((detail, index) => progress.report(saving[index].key, { id: detail.id, status: detail.status }))
      setTicked(new Set())
      await refresh()
    })
  }

  async function afterDelete(keys: string[]) {
    progress.forget(keys)
    setTicked(new Set())
    await refresh()
  }

  async function deleteProject() {
    await run("delete-project", async () => {
      await deleteResearchFn([project.id])
      setDeletingProject(false)
      void navigate({ to: "/admin/projects", search: { tool: "ig-research" } })
    })
  }

  // ------------------------------------------------------- Saved views --

  const currentView = viralViewFilters({
    ...(search.q ? { q: search.q } : {}),
    ...(search.src ? { from: search.src } : {}),
    ...(search.fit ? { fit: search.fit } : {}),
    ...(search.keyword ? { keyword: search.keyword } : {}),
    ...(search.fmin ? { fmin: search.fmin } : {}),
    ...(search.fmax ? { fmax: search.fmax } : {}),
    ...(search.sort ? { sort: search.sort } : {}),
    ...(search.direction ? { direction: search.direction } : {}),
  })
  const viewsHere: SavedViewsScreen = {
    screen: savedViewScreen(VIRAL_SAVED_VIEW_KIND, project.id),
    describe: (filters) => describeViralView(viralViewFilters(filters)),
    kept: (filters) => viralViewFilters(filters) as SavedViewValues,
    describeError: (error) => {
      const message = error instanceof Error ? error.message : ""
      return (Object.values(SAVED_VIEW_ERRORS) as string[]).includes(message) ? message : getViralErrorMessage(error)
    },
  }

  function openView(saved: SavedView) {
    const filters = viralViewFilters(saved.filters)
    if (filters.keyword && !screen.keywords.some((keyword) => keyword.keyword === filters.keyword)) {
      showErrorToast(`The keyword "${filters.keyword}" was removed, so "${saved.name}" opened without it.`)
      delete filters.keyword
    }
    setSearch({ q: filters.q, src: filters.from, fit: filters.fit, keyword: filters.keyword, fmin: filters.fmin, fmax: filters.fmax, sort: filters.sort, direction: filters.direction })
  }

  function saveAsView() {
    setFilterOpen(false)
    if (Object.keys(currentView).length === 0) {
      showErrorToast("Search or pick a filter first, then save it as a view.")
      return
    }
    setSavingView(true)
  }

  const editViewFields: EditFields = ({ filters, change }) => {
    const values = viralViewFilters(filters)
    return (
      <>
        <div className="grid gap-2">
          <Label htmlFor="edit-view-search">Search</Label>
          <Input
            id="edit-view-search"
            value={typeof filters.q === "string" ? filters.q : ""}
            maxLength={200}
            placeholder="Words in the caption or creator"
            onChange={(event) => change({ q: event.target.value || undefined })}
          />
        </div>
        <SortRows idPrefix="edit-view" values={values} onChange={change} />
        <ResearchFilterRows idPrefix="edit-view" values={values} keywords={screen.keywords} onChange={change} />
      </>
    )
  }

  // ------------------------------------------------------------- Header --

  const tabChoices = (["videos", ...IG_TABS] as const).map((value) => ({
    value,
    label: IG_TAB_LABELS[value],
    // Found videos counts the rows it shows, after Reels or Carousels, the search and Filter: "Found videos 12"
    // stood over 10 reels (polish batch 12).
    count: value === "videos" ? foundCount : value === "hooks" ? hookCount : value === "keywords" ? screen.keywords.length : sounds.length,
  }))
  const pickTab = (next: IgTab) => {
    if (next === tab) return
    setTicked(new Set())
    setSelecting(false)
    setSearch({ ig: next === "videos" ? undefined : next, open: undefined, q: undefined, same: undefined, saved: undefined })
  }
  const tabs = (
    <span className="flex shrink-0 items-center gap-1 self-stretch">
      <PanelReopenButton side="left" label="Show the Projects page" />
      <Tooltip>
        <TooltipTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label="Back to every research project" onClick={toList}>
            <ArrowLeftIcon className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Back to every research project</TooltipContent>
      </Tooltip>
      {/* Tabs from a 1,024px header; below that the same tabs are one dropdown in their place, as a tally's are. */}
      <span className="hidden shrink-0 self-stretch @5xl:flex">
        <ProjectTabs value={tab} onValueChange={(next) => pickTab(next as IgTab)} choices={tabChoices} />
      </span>
      <span className="flex min-w-0 shrink-0 @5xl:hidden">
        <IconChoiceMenu wordsAlone label="Which tab" value={tab} onPick={pickTab} choices={tabChoices.map((each) => ({ ...each, icon: TAB_ICONS[each.value] }))} />
      </span>
    </span>
  )

  // Reels or Carousels, after the search icon on Found videos (Part 10), with the reading spinner after it.
  const mediaChoice =
    tab === "videos" ? (
      <HeaderChoice>
        <span className="flex min-w-0 shrink items-center gap-1">
          <IconChoiceMenu
            label="Reels or carousels"
            value={media}
            onPick={(next) => {
              setTicked(new Set())
              setSearch({ media: next === "reel" ? undefined : next, open: undefined })
            }}
            choices={(["reel", "carousel"] as const).map((kind) => ({
              value: kind,
              label: FIND_KIND_LABELS[kind],
              icon: MEDIA_ICONS[kind],
              count: screen.videos.filter((video) => video.kind === kind).length,
            }))}
          />
          {searching ? <Loader2Icon className="size-3.5 shrink-0 animate-spin text-muted-foreground" aria-label="Still reading" /> : null}
        </span>
      </HeaderChoice>
    ) : searching ? (
      <HeaderChoice>
        <Loader2Icon className="size-3.5 shrink-0 animate-spin text-muted-foreground" aria-label="Still reading" />
      </HeaderChoice>
    ) : null

  const filterCount = [search.src, search.fit, search.keyword, search.fmin || search.fmax, show, soundFilter].filter(Boolean).length
  const clearFilters = () => setSearch({ q: undefined, src: undefined, fit: undefined, keyword: undefined, fmin: undefined, fmax: undefined, saved: undefined, sound: undefined })

  const filter =
    tab === "videos" || tab === "hooks" ? (
      <FilterPopover
        contentClassName="w-96"
        count={filterCount}
        open={filterOpen}
        onOpenChange={setFilterOpen}
        onClear={() => setSearch({ src: undefined, fit: undefined, keyword: undefined, fmin: undefined, fmax: undefined, saved: undefined, sound: undefined })}
        save={
          <Button type="button" onClick={saveAsView}>
            Save as view
          </Button>
        }
      >
        {tab === "videos" ? (
          <FilterRow id="ig-filter-show" label="Show">
            <Select
              value={show ?? "all"}
              onValueChange={(next) => {
                setTicked(new Set())
                setSearch({ saved: next === "all" ? undefined : (next as ViralShow) })
              }}
            >
              <SelectTrigger id="ig-filter-show" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{viralShowLabels.all}</SelectItem>
                <SelectItem value="downloaded">
                  {viralShowLabels.downloaded} · {downloadedCount}
                </SelectItem>
                <SelectItem value="analysed">
                  {viralShowLabels.analysed} · {analysedCount}
                </SelectItem>
              </SelectContent>
            </Select>
          </FilterRow>
        ) : null}
        <SortRows idPrefix="ig-filter" values={currentView} onChange={(patch) => setSearch(withSrc(patch))} />
        <ResearchFilterRows idPrefix="ig-filter" values={currentView} keywords={screen.keywords} onChange={(patch) => setSearch(withSrc(patch))} />
        {soundFilter ? (
          <FilterRow id="ig-filter-sound" label="Sound">
            <Button type="button" variant="outline" className="justify-between" onClick={() => setSearch({ sound: undefined })}>
              <span className="truncate">{sounds.find((row) => row.id === soundFilter)?.name ?? "One sound"}</span>
              <span className="text-xs text-muted-foreground">Clear</span>
            </Button>
          </FilterRow>
        ) : null}
        {layout === "grid" && tab !== "hooks" ? (
          <FilterRow id="ig-filter-size" label="Card size">
            <Select value={size} onValueChange={(next) => setSize(next as ViralCardSize)}>
              <SelectTrigger id="ig-filter-size" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="small">Small</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="large">Large</SelectItem>
              </SelectContent>
            </Select>
          </FilterRow>
        ) : null}
      </FilterPopover>
    ) : null

  const selectedMenu =
    selecting && tickedVideos.length ? (
      <SelectedMenu
        count={tickedVideos.length}
        busy={isBusy("save-many") || isBusy("hide")}
        onClear={() => setTicked(new Set())}
        pages={{}}
        main={(menu) => (
          <>
            {show === "analysed" || project.sample ? null : (
              <SelectedMenuRow
                onClick={() => {
                  menu.close()
                  void saveMany(tickedVideos, true)
                }}
              >
                <SparklesIcon className="size-4 text-muted-foreground" />
                Break them down
              </SelectedMenuRow>
            )}
            {show !== null || project.sample ? null : (
              <SelectedMenuRow
                onClick={() => {
                  menu.close()
                  void saveMany(tickedVideos, false)
                }}
              >
                <DownloadIcon className="size-4 text-muted-foreground" />
                Download
              </SelectedMenuRow>
            )}
            <SelectedMenuRow
              onClick={() => {
                menu.close()
                void hideChannels(tickedVideos)
              }}
            >
              <EyeOffIcon className="size-4 text-muted-foreground" />
              Hide their creators
            </SelectedMenuRow>
            {show !== null && tickedVideos.some((video) => video.savedVideoId) ? (
              <SelectedMenuRow
                onClick={() => {
                  menu.close()
                  setDeletingVideos(tickedVideos.filter((video) => video.savedVideoId))
                }}
              >
                <Trash2Icon className="size-4 text-muted-foreground" />
                Delete
              </SelectedMenuRow>
            ) : null}
          </>
        )}
      />
    ) : null

  const researchMenu = (
    <ResearchMenu
      project={project}
      projects={projects}
      hidden={screen.hidden}
      onSaved={refresh}
      onShowAgain={(channel) => void showChannel(channel)}
      onDelete={() => setDeletingProject(true)}
      select={tab === "videos" ? { on: selecting, onToggle: () => { setSelecting((on) => !on); setTicked(new Set()) } } : null}
    />
  )

  const addMenu = (
    <AddMenu
      open={adding}
      onOpenChange={setAdding}
      busy={isBusy("add-keyword")}
      sample={project.sample}
      onAddKeywords={addKeywords}
      onPaste={addLink}
    />
  )

  const searchBox =
    tab === "videos"
      ? { name: "ig-research-finds", label: "Search these finds", placeholder: "Search captions", value: text, onChange: (next: string) => setSearch({ q: next.trim() ? next : undefined }) }
      : tab === "keywords"
        ? { name: "ig-research-keywords", label: "Search keywords", placeholder: "Search keywords", value: text, onChange: (next: string) => setSearch({ q: next.trim() ? next : undefined }) }
        : tab === "sounds"
          ? { name: "ig-research-sounds", label: "Search sounds", placeholder: "Search sounds", value: text, onChange: (next: string) => setSearch({ q: next.trim() ? next : undefined }) }
          : null

  const header = (
    <ListHeader
      tabs={tabs}
      choices={mediaChoice}
      end={
        <>
          {researchMenu}
          <PanelReopenButton side="right" label="Show the open record" />
        </>
      }
      menuLabel="More for these finds"
      selected={tab === "videos" ? selectedMenu : null}
      search={searchBox}
      // Select is the research project's ⋮'s first row, so the header has one ⋮.
      massSelect={null}
      filter={filter}
      view={
        tab === "videos" ? (
          <>
            {/* Grid and List as the IG tally has them, after Filter; they were Filter's "Show as" (polish batch 12). */}
            <ContentLayoutSwitch layout={layout} onChange={setLayout} />
            <SavedViewsControls here={viewsHere} views={views} filters={currentView as SavedViewValues} onOpen={openView} editFields={editViewFields} saveButton={false} buttonVariant="ghost" />
          </>
        ) : null
      }
      primary={addMenu}
    />
  )

  // ------------------------------------------------------------- Middle --

  const [rowMenu, setRowMenu] = React.useState<{ video: ViralVideo; x: number; y: number } | null>(null)
  const bodyClassName = "min-h-0 flex-1"
  const narrowed = Boolean(text.trim()) || filterCount > 0

  const videosEmpty: React.ReactNode =
    !screen.keywords.length && !screen.videos.length ? (
      <EmptyLine line="Add a keyword, a #hashtag or an @creator, or paste an Instagram link, and the finds show here." action={<EmptyLineButton label="Add" onClick={() => setAdding(true)} />} />
    ) : searching && !screen.videos.length ? (
      "Reading Instagram. The finds arrive as each keyword is read on a reading account."
    ) : !screen.videos.length ? (
      screen.keywords.some((keyword) => keyword.status === "failed")
        ? "Nothing found yet. A keyword's read failed: the Keywords tab says why."
        : "Nothing found yet. Search again from the Keywords tab, or try other keywords."
    ) : media === "carousel" && !kindVideos.length ? (
      "No carousels found yet. Switch to Reels, or add keywords that find carousels."
    ) : (
      "No find matches these filters."
    )

  const empty: React.ReactNode = narrowed ? (
    <span className="grid justify-items-center gap-2">
      {text.trim() ? `No find matches "${text.trim()}".` : "No find matches those filters."}
      <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
        Clear filters
      </Button>
    </span>
  ) : (
    videosEmpty
  )
  const quiet = (line: React.ReactNode) => <div className="px-3 py-10 text-center text-sm text-muted-foreground">{line}</div>

  const gridProps = { videos: middleVideos, selectedKey: pickedVideo?.key ?? null, onPick: pickVideo, ticked: selecting ? ticked : undefined, onTick: selecting ? toggleTick : undefined }
  const videoBody = (noneLine: React.ReactNode) =>
    layout === "grid" ? (
      <ScrollArea className={bodyClassName}>{middleVideos.length ? <VideoGrid size={size} {...gridProps} /> : quiet(noneLine)}</ScrollArea>
    ) : (
      <VideoList
        {...gridProps}
        sort={sort}
        direction={direction}
        empty={noneLine}
        onTickAll={() => {
          const keys = middleVideos.map((video) => video.key)
          setTicked((was) => (keys.every((key) => was.has(key)) ? new Set() : new Set(keys)))
        }}
        onRightClick={(video, x, y) => setRowMenu({ video, x, y })}
        // A title or a creator sorts A to Z first; a number, biggest first.
        onSort={(column) =>
          setSearch(
            column === sort
              ? { direction: direction === "desc" ? "asc" : undefined }
              : { sort: column === "score" ? undefined : column, direction: column === "title" || column === "creator" ? "asc" : undefined }
          )
        }
      />
    )

  // Part 5: with no reading account nothing is read, so the screen says so and where to add one.
  const readerLine = noReader ? (
    <p className="border-b px-6 py-2 text-xs text-muted-foreground">
      No Instagram reading account yet, so nothing is read. Add one under Instagram in{" "}
      <Link to="/admin/settings/$tab" params={{ tab: "behaviour" }} className="font-medium text-foreground underline underline-offset-2">
        Settings → Behaviour
      </Link>
      .
    </p>
  ) : null

  let middle: React.ReactNode
  if (sameKey) {
    const creators = new Set(middleVideos.map((video) => video.channelId))
    const doubled = new Set(middleVideos.filter((video) => video.outlier.times !== null && video.outlier.times >= OUTLIER_BADGE_MIN).map((video) => video.channelId))
    const view = sameIdea?.state === "ready" ? sameIdea.view : null
    middle = (
      <>
        <DashboardCardTitleHeader
          back={{ label: "Back to the finds", onClick: () => setSearch({ same: undefined }) }}
          title="Same idea"
          meta={sameOriginal ? sameOriginal.title : undefined}
          action={
            sameOriginal && sameIdea?.state !== "searching" && !view?.reading ? (
              <Button type="button" variant="ghost" size="sm" disabled={isBusy(`same:${sameKey}`)} onClick={() => void runSameIdea(sameOriginal)}>
                {view ? "Search again" : "Search"}
              </Button>
            ) : undefined
          }
        />
        {!sameIdea ? (
          <LoadingRow label="Opening the search" />
        ) : sameIdea.state === "searching" ? (
          quiet("Asking the AI for a search line…")
        ) : sameIdea.state === "failed" ? (
          <div className="p-3">
            <ErrorRow message={sameIdea.error} onRetry={sameOriginal ? () => void runSameIdea(sameOriginal) : undefined} />
          </div>
        ) : !view ? (
          quiet("Not searched yet. Search asks the writer picked on Settings → AI writer for one search line, about 1 cent, then reads it on a reading account.")
        ) : view.reading ? (
          quiet(`Waiting for a reading account to search Instagram for "${view.searchLine}"…`)
        ) : (
          <>
            <p className="border-b px-3 py-2 text-sm text-muted-foreground">
              {creators.size ? `${creators.size} other ${plural(creators.size, "creator")} made this, ${doubled.size} doubled their usual.` : "No other creator made this."} Searched Instagram for "{view.searchLine}".
            </p>
            {videoBody("Instagram found no other creator's post for that search line.")}
          </>
        )}
      </>
    )
  } else if (tab === "hooks") {
    middle = (
      <>
        {header}
        <ScrollArea className={bodyClassName}>
          {middleVideos.length ? (
            <HookBoard videos={middleVideos} selectedKey={pickedVideo?.key ?? null} onOpen={(video, startMs) => setSearch({ open: video.key, at: startMs || undefined })} />
          ) : (
            quiet(hookCount ? "No hook matches these filters." : "No hooks yet. Analyse reels and the words of each one's opening show here.")
          )}
        </ScrollArea>
      </>
    )
  } else if (tab === "keywords") {
    middle = (
      <>
        {header}
        {readerLine}
        <KeywordsTable
          rows={shownKeywords}
          openId={openKeyword?.keyword.id ?? null}
          onPick={(row) => setSearch({ open: row.keyword.id })}
          onEnter={(row) => setSearch({ ig: undefined, open: undefined, q: undefined, keyword: row.keyword.keyword })}
          empty={text.trim() ? `No keyword matches "${text.trim()}".` : "No keywords yet. Click Add for keywords, #hashtags or @creators."}
        />
      </>
    )
  } else if (tab === "sounds") {
    middle = (
      <>
        {header}
        <SoundsTable
          rows={shownSounds}
          openId={openSound?.id ?? null}
          onPick={(row) => setSearch({ open: row.id })}
          onEnter={(row) => setSearch({ ig: undefined, media: undefined, open: undefined, q: undefined, sound: row.id })}
          empty={text.trim() ? `No sound matches "${text.trim()}".` : "No sounds yet. They come from the reels found, each reel's audio."}
        />
      </>
    )
  } else {
    middle = (
      <>
        {header}
        {readerLine}
        {videoBody(empty)}
      </>
    )
  }

  // -------------------------------------------------------------- Right --

  let right: React.ReactNode
  if (tab === "keywords") {
    right = openKeyword ? (
      <KeywordPanel
        key={openKeyword.keyword.id}
        row={openKeyword}
        sample={project.sample}
        busy={isBusy(`keyword:${openKeyword.keyword.id}`)}
        onBack={() => setSearch({ open: undefined })}
        onSearchAgain={() => void refreshKeyword(openKeyword.keyword)}
        onRemove={() => setRemoving(openKeyword.keyword)}
        onOpenFind={(video) => openFind(video, { keyword: openKeyword.keyword.keyword })}
        onTrack={(handle) => void trackAccount(handle)}
      />
    ) : (
      <HashtagsPanel videos={screen.videos} keywords={screen.keywords} sample={project.sample} busy={isBusy("add-keyword")} onAdd={(tag) => void addKeywords(tag)} />
    )
  } else if (tab === "sounds") {
    right = <SoundPanel key={openSound?.id ?? "none"} sound={openSound} reels={openSound ? reelsOfSound(screen.videos, openSound.id) : []} onOpenFind={(video) => openFind(video, { sound: openSound?.id })} />
  } else {
    right = (
      <PlayerPanel
        video={pickedVideo}
        emptyText="Click a find to play it and analyse it here."
        projectId={project.id}
        projectTopic={project.topic}
        onVaultChanged={refresh}
        onHideChannel={(video) => void hideChannels([video])}
        onSavedChange={progress.report}
        onDeleted={(video) => afterDelete([video.key])}
        startAtMs={search.at}
        onSameIdea={(video) => void runSameIdea(video)}
        onTrackAccount={(video) => void trackAccount(video.channelId)}
      />
    )
  }

  // Keywords opens on Hashtags that win, so it hands the frame no rows to open by themselves.
  const ids = tab === "keywords" ? [] : tab === "sounds" ? shownSounds.map((row) => row.id) : middleVideos.map((video) => video.key)
  const context = React.useMemo<ProjectContextValue>(() => ({ screen, refresh }), [refresh, screen])
  const rightLabel = tab === "keywords" ? "Keyword" : tab === "sounds" ? "Sound" : "Open"

  return (
    <ProjectProvider value={context}>
      <VaultProjectProvider
        filedId={project.content_project_id}
        projects={projects}
        file={(contentProjectId) => saveResearchFn(project.id, { contentProjectId })}
        description="Ideas from this research go in a project's Vault. The research project is filed under the one you pick, so this is asked once."
        onFiled={refresh}
      >
        <RightCoverProvider value={rightCover}>
          <ThreePanels
            layoutKey={PROJECTS_DASHBOARD_LAYOUT_KEY}
            reopenInHeader
            place={{
              key: placeKey(project.id),
              search,
              ids,
              section: `${tab}-${media}`,
            }}
            showMiddleFor={`${tab}${sameKey ?? ""}`}
            showRightFor={search.open}
            left={{ label: "Projects", showLabel: "Show the Projects page", content: left }}
            middle={{
              label: IG_TAB_LABELS[tab],
              content: <div className={cn("@container flex h-full min-h-0 flex-col overflow-hidden [&_td[colspan]]:whitespace-normal", middleGutterClassName)}>{middle}</div>,
            }}
            right={{ label: rightLabel, showLabel: `Show the ${rightLabel.toLowerCase()}`, content: right }}
          >
            {rowMenu ? (
              <CrmRowMenu
                key={`${rowMenu.video.key}-${rowMenu.x}-${rowMenu.y}`}
                at={rowMenu}
                massSelect={{
                  on: selecting,
                  onToggle: () => {
                    const on = !selecting
                    setSelecting(on)
                    setTicked(on ? new Set([rowMenu.video.key]) : new Set())
                  },
                }}
                items={[
                  ...(project.sample || rowMenu.video.kind === "carousel"
                    ? []
                    : [
                        { label: "Break it down", icon: <SparklesIcon className="size-4" />, onSelect: () => void saveMany([rowMenu.video], true) },
                        { label: "Download with no AI", icon: <DownloadIcon className="size-4" />, onSelect: () => void saveMany([rowMenu.video], false) },
                      ]),
                  { label: "Hide the creator", icon: <EyeOffIcon className="size-4" />, destructive: true, onSelect: () => void hideChannels([rowMenu.video]) },
                ]}
                onClose={() => setRowMenu(null)}
              />
            ) : null}
            <PasteLinkDialog
              open={pasting}
              projectId={project.id}
              onClose={() => setPasting(false)}
              onPasted={async (pasted) => {
                progress.report(pasted.key, { id: pasted.video.id, status: pasted.video.status })
                await refresh()
              }}
              onOpenVideo={(key) => setSearch({ open: key, at: undefined, ig: undefined, media: undefined })}
            />
            <SaveViewDialog open={savingView} here={viewsHere} filters={currentView as SavedViewValues} onClose={() => setSavingView(false)} />
            <DeleteSavedVideosDialog
              videos={deletingVideos.flatMap((video) => (video.savedVideoId ? [{ savedVideoId: video.savedVideoId, title: video.title }] : []))}
              onOpenChange={(open) => {
                if (!open) setDeletingVideos([])
              }}
              onDeleted={async (result) => {
                const deleted = new Set(result.deleted)
                const keys = deletingVideos.filter((video) => video.savedVideoId && deleted.has(video.savedVideoId)).map((video) => video.key)
                setDeletingVideos([])
                await afterDelete(keys)
              }}
            />
            <ConfirmDialog
              open={removing !== null}
              onOpenChange={(open) => {
                if (!open) setRemoving(null)
              }}
              title={`Remove "${closingRemove?.keyword ?? ""}"?`}
              description={
                closingRemove?.result_count
                  ? `The ${countVideos(closingRemove.result_count)} it found leave the list, unless another keyword also found them. Ideas in a Vault stay.`
                  : "It has found nothing yet, so nothing else changes."
              }
              confirmLabel="Remove keyword"
              loading={removing ? isBusy(`keyword:${removing.id}`) : false}
              onConfirm={confirmRemove}
            />
            <ConfirmDialog
              open={deletingProject}
              onOpenChange={setDeletingProject}
              title={`Delete ${project.name}?`}
              description="Its keywords and what they found go. Ideas saved to a project's Vault from it stay there."
              confirmLabel="Delete"
              destructive
              loading={isBusy("delete-project")}
              onConfirm={() => void deleteProject()}
            />
          </ThreePanels>
        </RightCoverProvider>
      </VaultProjectProvider>
    </ProjectProvider>
  )
}

/** A view keeps Research's `from`; the address keeps it as `src`, which no other part of the dashboard uses. */
function withSrc(patch: Record<string, unknown>): Record<string, unknown> {
  if (!("from" in patch)) return patch
  const { from, ...rest } = patch
  return { ...rest, src: from }
}

/**
 * "+ Add", the middle panel's one primary button: Add keywords turns the
 * dropdown into a box that takes several at once, one a line or split by
 * commas, each read straight away; Paste a link opens its window.
 */
function AddMenu({
  open,
  onOpenChange: setOpen,
  busy,
  sample,
  onAddKeywords,
  onPaste,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  busy: boolean
  sample: boolean
  onAddKeywords: (typed: string) => Promise<boolean>
  onPaste: () => void
}) {
  const [form, setForm] = React.useState<"keywords" | null>(null)
  // Half-typed keywords wait per research until they are added (coming-back.md).
  const [text, setText] = useKept(keptKey("ig-research-keywords", useKeptOwner(), useKeptPath()), "", isString)

  function onOpenChange(next: boolean) {
    setOpen(next)
    if (!next) setForm(null)
  }

  async function submit() {
    if (sample) {
      showErrorToast("This is a sample, so nothing is added to it. Make your own research project.")
      return
    }
    dismissErrorToast()
    const done = await onAddKeywords(text)
    if (done) {
      setText("")
      setOpen(false)
      setForm(null)
    }
  }

  return (
    <FoldingMenu
      label="Add"
      fit={form === null}
      open={open}
      onOpenChange={onOpenChange}
      trigger={
        <DashboardToolbarButton type="button" aria-label="Add">
          <PlusIcon className="size-4" />
          <span className="@max-6xl:sr-only">Add</span>
        </DashboardToolbarButton>
      }
    >
      {form ? (
        <form
          className="grid gap-3 p-1"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <div className="flex items-center gap-1">
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Back" onClick={() => setForm(null)}>
              <ArrowLeftIcon />
            </Button>
            <span className="text-sm font-medium">Add keywords</span>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ig-add-keywords" className="sr-only">
              Keywords
            </Label>
            <Textarea id="ig-add-keywords" autoFocus rows={1} value={text} maxLength={4_000} placeholder="desk stretches, #officeworkout, @deskfit.daily" onChange={(event) => setText(event.target.value)} />
            <p className="text-xs text-muted-foreground">One a line or split by commas. Each is read straight away on a reading account.</p>
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2Icon className="animate-spin" /> : null}
              Add keywords
            </Button>
          </div>
        </form>
      ) : (
        <>
          <MenuAction icon={<SearchIcon className="size-4" />} onClick={() => setForm("keywords")}>
            Add keywords
          </MenuAction>
          <MenuAction
            icon={<LinkIcon className="size-4" />}
            onClick={() => {
              setOpen(false)
              onPaste()
            }}
          >
            Paste a link
          </MenuAction>
        </>
      )}
    </FoldingMenu>
  )
}

const ANY = "any"

function SortRows({ idPrefix, values, onChange }: { idPrefix: string; values: ViralViewFilters; onChange: (patch: Record<string, string | number | undefined>) => void }) {
  return (
    <>
      <FilterRow id={`${idPrefix}-sort`} label="Sort by">
        <Select value={values.sort ?? "score"} onValueChange={(next) => onChange({ sort: next === "score" ? undefined : next })}>
          <SelectTrigger id={`${idPrefix}-sort`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {VIRAL_SORTS.map((one) => (
              <SelectItem key={one} value={one}>
                {viralSortLabels[one]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterRow>
      <FilterRow id={`${idPrefix}-direction`} label="Order">
        <Select value={values.direction ?? "desc"} onValueChange={(next) => onChange({ direction: next === "asc" ? "asc" : undefined })}>
          <SelectTrigger id={`${idPrefix}-direction`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="desc">Highest first</SelectItem>
            <SelectItem value="asc">Lowest first</SelectItem>
          </SelectContent>
        </Select>
      </FilterRow>
    </>
  )
}

/** Filter's rows, also Edit view's: where the finds come from, how well they fit, the keyword, and followers. */
function ResearchFilterRows({
  idPrefix,
  values,
  keywords,
  onChange,
}: {
  idPrefix: string
  values: ViralViewFilters
  keywords: ViralKeyword[]
  onChange: (patch: Record<string, string | number | undefined>) => void
}) {
  const keywordChoices = [...keywords.map((keyword) => keyword.keyword), ...(values.keyword && !keywords.some((keyword) => keyword.keyword === values.keyword) ? [values.keyword] : [])]
  return (
    <>
      <FilterRow id={`${idPrefix}-from`} label="From">
        <Select value={values.from ?? "both"} onValueChange={(next) => onChange({ from: next === "both" ? undefined : next })}>
          <SelectTrigger id={`${idPrefix}-from`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {VIRAL_SOURCES.map((one) => (
              <SelectItem key={one} value={one}>
                {viralSourceLabels[one]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterRow>
      <FilterRow id={`${idPrefix}-fit`} label="Fits the topic">
        <Select value={String(values.fit ?? 0)} onValueChange={(next) => onChange({ fit: next === "0" ? undefined : Number(next) })}>
          <SelectTrigger id={`${idPrefix}-fit`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {VIRAL_FIT_CHOICES.map((one) => (
              <SelectItem key={one} value={String(one)}>
                {one ? `${one} or more` : "Any fit"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterRow>
      <FilterRow id={`${idPrefix}-keyword`} label="Keyword">
        <Select value={values.keyword ?? ANY} onValueChange={(next) => onChange({ keyword: next === ANY ? undefined : next })}>
          <SelectTrigger id={`${idPrefix}-keyword`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Every keyword</SelectItem>
            {keywordChoices.map((keyword) => (
              <SelectItem key={keyword} value={keyword}>
                {keyword}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterRow>
      <FilterRow id={`${idPrefix}-fmin`} label="Followers">
        <div className="grid grid-cols-2 gap-2">
          <FollowerSelect id={`${idPrefix}-fmin`} label="From" value={values.fmin ?? null} onChange={(next) => onChange({ fmin: next ?? undefined })} />
          <FollowerSelect id={`${idPrefix}-fmax`} label="Up to" value={values.fmax ?? null} onChange={(next) => onChange({ fmax: next ?? undefined })} />
        </div>
      </FilterRow>
    </>
  )
}

function FollowerSelect({ id, label, value, onChange }: { id: string; label: string; value: number | null; onChange: (value: number | null) => void }) {
  return (
    <Select value={value === null ? ANY : String(value)} onValueChange={(next) => onChange(next === ANY ? null : Number(next))}>
      <SelectTrigger id={id} aria-label={`Followers ${label.toLowerCase()}`} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ANY}>{label}: any</SelectItem>
        {SUBSCRIBER_STEPS.map((step) => (
          <SelectItem key={step} value={String(step)}>
            {label}: {formatCount(step)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function FilterRow({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-2">
      <Label htmlFor={id} className="text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  )
}
