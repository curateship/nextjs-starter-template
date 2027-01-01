import * as React from "react"
import { Link, useNavigate, useRouter } from "@tanstack/react-router"
import { ArrowLeftIcon, FilmIcon, GalleryHorizontalIcon, Loader2Icon, SlidersHorizontalIcon } from "lucide-react"

import { IconChoiceMenu } from "@/components/content-app/content-kind-menu"
import { AddToResearch } from "@/components/content-app/ig-research/add-to-research"
import { FindsEmpty, FindsTab, type SameIdeaState } from "@/components/content-app/ig-research/research-finds"
import { researchDeleteWords } from "@/components/content-app/ig-research/research-list"
import { ResearchRecord } from "@/components/content-app/ig-research/research-record"
import { keywordRows, KeywordsTab, reelsOfSound, type ResearchTabProps, soundRows, SoundsTab } from "@/components/content-app/ig-research/research-tabs"
import { VaultProjectProvider } from "@/components/content-app/ig-research/vault-project"
import { SectionTabs } from "@/components/content-app/project-tabs"
import { ProjectsFrame } from "@/components/content-app/projects-frame"
import { textLinkClassName } from "@/components/content-app/text-link"
import { useCrmFrame } from "@/components/crm/crm-frame"
import { deleteAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import { PlayerPanel } from "@/components/viral/player-panel"
import { ProjectProvider, type ProjectContextValue } from "@/components/viral/project-context"
import { useKeyedAction } from "@/components/viral/use-keyed-action"
import { useSavedProgress } from "@/components/viral/use-saved-progress"
import { deleteResearchFn, getIgResearchErrorMessage, saveResearchFn } from "@/lib/api/content-app/ig-research"
import { getIgTrackerErrorMessage, trackIgAccountFn } from "@/lib/api/content-app/ig-tracker"
import type { SavedView } from "@/lib/api/saved-views"
import type { ProjectRow } from "@/lib/api/social/projects"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { findSameIdeaFn, loadSameIdeaFn, markViralVideoSeenFn } from "@/lib/api/viral/viral-finding"
import { addViralKeywordFn, hideViralChannelsFn, refreshViralKeyword, removeViralKeywordFn } from "@/lib/api/viral/viral-projects"
import { getSavedVideoErrorMessage, pasteViralLink, saveVideos } from "@/lib/api/viral/viral-videos"
import { askedName } from "@/lib/content-app/asked-name"
import { IG_TAB_LABELS, IG_TABS, type IgReading, type IgSearch, type IgTab, researchRowOf } from "@/lib/content-app/ig-research"
import { plural } from "@/lib/format/plural"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { showErrorToast } from "@/lib/toast/error-toast"
import { FIND_KIND_LABELS, splitKeywords, type FindKind } from "@/lib/viral/instagram"
import { isKeywordWorking, type ViralKeyword, type ViralProjectScreen, type ViralVideo } from "@/lib/viral/viral"
import { filterVideos, sortVideos, type ViralSort, type ViralSource } from "@/lib/viral/viral-view"

/** While a keyword is being read, or a same-idea search waits, the screen reads itself again this often. */
const READING_POLL_MS = 3000

/** Where this browser keeps one research project's place: its tab, filters and the open find. */
const placeKey = (projectId: string) => `ig-research-place-${projectId}`

const MEDIA_ICONS: Record<FindKind, typeof FilmIcon> = { reel: FilmIcon, carousel: GalleryHorizontalIcon }

const isDownloaded = (video: ViralVideo) => video.savedStatus === "downloaded"
const isAnalysed = (video: ViralVideo) => video.analysed

/**
 * One IG Keyword Tracker project (`workspace/docs/ig-research.md`), opened
 * from its list at `?tool=ig-research&research=<id>`: the Projects dashboard's
 * left panel, what its keywords found in the middle, and the open record on
 * the right. Each tab is a list of its own (`research-finds.tsx`,
 * `research-tabs.tsx`); what they share is here. Everything the address can
 * hold lives there, so a reload or a pasted link opens the same place. Nothing
 * here reads Instagram except the buttons that say so.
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
  search: IgSearch & { page?: number; size?: number }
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
  const sort: ViralSort = search.sort ?? "score"
  const direction = search.direction ?? "desc"
  const source: ViralSource = search.src ?? "both"
  const keywordFilter = search.keyword ?? null
  const soundFilter = search.sound ?? null
  const fit = search.fit ?? 0
  const text = search.q ?? ""
  const followers = React.useMemo(() => ({ min: search.fmin ?? null, max: search.fmax ?? null }), [search.fmax, search.fmin])
  const sameKey = tab === "videos" || tab === "hooks" ? (search.same ?? null) : null

  const [adding, setAdding] = React.useState(false)
  const [sameIdeas, setSameIdeas] = React.useState<Record<string, SameIdeaState>>({})
  const { run, isBusy } = useKeyedAction(getViralErrorMessage)
  const refresh = React.useCallback(() => router.invalidate(), [router])
  const work = useRecordWork({ describeError: getViralErrorMessage, refresh })
  const crm = useCrmFrame<string>(`${tab}-${media}${sameKey ? `-same:${sameKey}` : ""}`)

  // The finds opened here lose their New mark before the project is read again.
  const [opened, setOpened] = React.useState<ReadonlySet<string>>(new Set())
  if (search.open && !opened.has(search.open)) setOpened(new Set(opened).add(search.open))

  // A hook opened from Viral starts its video at that moment. Once another find is open the time is dropped.
  const [startsAt, setStartsAt] = React.useState({ at: search.at, open: search.open })
  if (search.at !== startsAt.at) setStartsAt({ at: search.at, open: search.open })
  const staleStart = search.at !== undefined && startsAt.at === search.at && startsAt.open !== search.open
  React.useEffect(() => {
    if (staleStart) setSearch({ at: undefined })
  }, [setSearch, staleStart])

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

  const now = (video: ViralVideo) => {
    const applied = progress.apply(video)
    return applied.seen || !opened.has(video.key) ? applied : { ...applied, seen: true }
  }

  // The finds under Filter: Reels or Carousels (Part 10), and the reels of the sound picked on Sounds.
  const narrowed = React.useMemo(() => {
    const narrow = (videos: ViralVideo[], words: string, least: { views: number; score: number }) =>
      sortVideos(
        filterVideos(soundFilter ? reelsOfSound(videos, soundFilter) : videos, {
          minViews: least.views,
          minScore: least.score,
          source,
          keyword: keywordFilter,
          text: words,
          minFit: fit,
          followers,
        }),
        sort,
        direction
      )
    const words = tab === "hooks" ? text.trim().toLowerCase() : ""
    return {
      videos: narrow(
        screen.videos.filter((video) => video.kind === media),
        tab === "videos" ? text : "",
        { views: project.min_views, score: project.min_score }
      ),
      // An analysed reel keeps its hook here whatever its views: it was worth analysing.
      hooks: narrow(
        screen.videos.filter((video) => video.hook !== null),
        "",
        { views: 0, score: 0 }
      ).filter((video) => !words || `${video.hook?.text} ${video.title} ${video.channelName}`.toLowerCase().includes(words)),
    }
  }, [direction, fit, followers, keywordFilter, media, project.min_score, project.min_views, screen.videos, sort, soundFilter, source, tab, text])
  const videos = narrowed.videos.map(now)
  const counts = { downloaded: videos.filter(isDownloaded).length, analysed: videos.filter(isAnalysed).length }
  const foundVideos = search.saved === "analysed" ? videos.filter(isAnalysed) : search.saved === "downloaded" ? videos.filter(isDownloaded) : videos
  const hooks = (sort === "title" ? sortByHook(narrowed.hooks, direction) : narrowed.hooks).map(now)

  const keywords = React.useMemo(() => keywordRows(screen.keywords, screen.videos), [screen.keywords, screen.videos])
  const sounds = React.useMemo(() => soundRows(screen.videos.filter((video) => video.kind === "reel")), [screen.videos])

  const sameIdea = sameKey ? sameIdeas[sameKey] : undefined
  const sameFinds = sameIdea?.state === "ready" && sameIdea.view ? sortVideos(sameIdea.view.videos, sort, direction).map(now) : []
  const found = (tab === "videos" || tab === "hooks") && search.open ? allVideos.find((video) => video.key === search.open) : undefined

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

  /** A find from a keyword's or a sound's record opens on Found videos, in the kind it is. */
  function openFind(video: ViralVideo, narrow: { keyword?: string; sound?: string } = {}) {
    setSearch({ ig: undefined, media: video.kind === "carousel" ? "carousel" : undefined, open: video.key, q: undefined, page: undefined, ...narrow })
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
    setSearch({ same: video.key, ig: undefined, open: video.key, page: undefined })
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

  /** Saves one reel found somewhere else and opens it, where its own record says how far it has got. */
  async function pasteLink(url: string) {
    try {
      const pasted = await pasteViralLink(project.id, url)
      progress.report(pasted.key, { id: pasted.video.id, status: pasted.video.status })
      await refresh()
      setSearch({ ig: undefined, media: undefined, same: undefined, q: undefined, page: undefined, at: undefined, open: pasted.key })
      return true
    } catch (error) {
      showErrorToast(getSavedVideoErrorMessage(error))
      return false
    }
  }

  async function removeKeyword(keyword: ViralKeyword) {
    await removeViralKeywordFn(keyword.id)
    setSearch({ ...(keywordFilter === keyword.keyword ? { keyword: undefined } : {}), ...(search.open === keyword.id ? { open: undefined } : {}) })
  }

  const hideCreators = (list: ViralVideo[]) => {
    const unique = [...new Map(list.map((one) => [one.channelId, one])).values()]
    return hideViralChannelsFn(project.id, unique.map((one) => ({ platform: "instagram" as const, channelId: one.channelId, channelName: one.channelName })))
  }

  /** Download, or Analyse's first step, for some reels in one request. */
  async function saveMany(saving: ViralVideo[], analyse: boolean) {
    const saved = await saveVideos(saving.map((video) => video.url), project.id, analyse)
    saved.forEach((detail, index) => progress.report(saving[index].key, { id: detail.id, status: detail.status }))
  }

  async function afterDelete(keys: string[]) {
    progress.forget(keys)
    await refresh()
  }

  const toList = () => void navigate({ to: "/admin/projects", search: { tool: "ig-research", open: project.id } })
  const tabs = (
    <span className="flex min-w-0 flex-1 items-center gap-1 self-stretch">
      <Hint label="Back to every project">
        <Button type="button" variant="ghost" size="icon" aria-label="Back to every project" onClick={toList}>
          <ArrowLeftIcon className="size-4" />
        </Button>
      </Hint>
      <SectionTabs
        label="Which tab"
        value={tab}
        onValueChange={(next) => {
          if (next === tab) return
          setSearch({ ig: next === "videos" ? undefined : (next as IgTab), open: undefined, q: undefined, same: undefined, saved: undefined, page: undefined })
        }}
        choices={(["videos", ...IG_TABS] as const).map((value) => ({ value, label: IG_TAB_LABELS[value] }))}
      />
    </span>
  )

  const shared: ResearchTabProps = {
    screen,
    search,
    tabs,
    primary: (
      <AddToResearch open={adding} onOpenChange={setAdding} busy={isBusy("add-keyword")} sample={project.sample} onAddKeywords={addKeywords} onPaste={pasteLink} />
    ),
    onAdd: () => setAdding(true),
    // Part 5: with no reading account nothing is read, so the list says so and where to add one.
    notice: noReader ? (
      <>
        No Instagram reading account yet, so nothing is read. Add one under Instagram in{" "}
        <Link to="/admin/settings/$tab" params={{ tab: "behaviour" }} className={textLinkClassName}>
          Settings → Behaviour
        </Link>
        .
      </>
    ) : null,
    settings:
      search.open === project.id ? (
        <ResearchRecord
          row={researchRowOf(screen)}
          reading={reading}
          projects={projects}
          onSaved={refresh}
          actions={[
            deleteAction({
              confirmLabel: "Delete project",
              title: `Delete ${askedName(project.name, "this project")}?`,
              description: researchDeleteWords(false),
              describeError: getIgResearchErrorMessage,
              work: async () => {
                await deleteResearchFn([project.id])
                void navigate({ to: "/admin/projects", search: { tool: "ig-research" } })
              },
            }),
          ]}
        />
      ) : null,
    settingsIcon: SlidersHorizontalIcon,
    work,
    onOpenFind: openFind,
    frame: crm.frame,
  }

  const firstRead = !screen.keywords.length && !screen.videos.length
  const findsEmpty = firstRead
    ? "Add a keyword, a #hashtag or an @creator, or paste an Instagram link, and the finds show here."
    : searching && !screen.videos.length
      ? "Reading Instagram. The finds arrive as each keyword is read on a reading account."
      : !screen.videos.length
        ? screen.keywords.some((keyword) => keyword.status === "failed")
          ? "Nothing found yet. A keyword's read failed: the Keywords tab says why."
          : "Nothing found yet. Search again from the Keywords tab, or try other keywords."
        : media === "carousel"
          ? "No carousels found yet. Switch to Reels, or add keywords that find carousels."
          : "Every find is under this project's minimum views or score."

  const context = React.useMemo<ProjectContextValue>(() => ({ screen, refresh }), [refresh, screen])
  return (
    <ProjectProvider value={context}>
      <VaultProjectProvider
        filedId={project.content_project_id}
        projects={projects}
        file={(contentProjectId) => saveResearchFn(project.id, { contentProjectId })}
        description="Ideas from here go in a project's Vault. This project is linked to the one you pick, so this is asked once."
        onFiled={refresh}
      >
        <ProjectsFrame
          crm={crm}
          left={left}
          coverUrl={rightCover}
          placeKey={placeKey(project.id)}
          search={search}
          section={`${tab}-${media}`}
          label={IG_TAB_LABELS[tab]}
          recordLabel={tab === "keywords" ? "Keyword" : tab === "sounds" ? "Sound" : "Video"}
        >
          {tab === "keywords" ? (
            <KeywordsTab
              {...shared}
              rows={keywords}
              adding={isBusy("add-keyword")}
              onSearchAgain={(keyword) => refreshViralKeyword(keyword.id)}
              onRemove={removeKeyword}
              onTrack={(handle) => void trackAccount(handle)}
              onAddTag={(tag) => void addKeywords(tag)}
            />
          ) : tab === "sounds" ? (
            <SoundsTab {...shared} rows={sounds} />
          ) : (
            <FindsTab
              {...shared}
              key={tab}
              tab={tab}
              finds={sameKey ? sameFinds : tab === "hooks" ? hooks : foundVideos}
              mediaChoice={
                tab === "videos" ? (
                  <span className="flex min-w-0 shrink items-center gap-1">
                    <IconChoiceMenu
                      label="Reels or carousels"
                      value={media}
                      onPick={(next) => setSearch({ media: next === "reel" ? undefined : next, open: undefined, page: undefined })}
                      choices={(["reel", "carousel"] as const).map((kind) => ({
                        value: kind,
                        label: FIND_KIND_LABELS[kind],
                        icon: MEDIA_ICONS[kind],
                        count: screen.videos.filter((video) => video.kind === kind).length,
                      }))}
                    />
                    {searching ? <Loader2Icon className="size-3.5 shrink-0 animate-spin text-muted-foreground" aria-label="Still reading" /> : null}
                  </span>
                ) : null
              }
              views={views}
              counts={counts}
              sound={soundFilter ? (sounds.find((row) => row.id === soundFilter)?.name ?? null) : null}
              same={
                sameKey
                  ? {
                      original: allVideos.find((video) => video.key === sameKey) ?? null,
                      found: sameIdea,
                      busy: isBusy(`same:${sameKey}`),
                      search: (video) => void runSameIdea(video),
                    }
                  : null
              }
              empty={
                tab === "hooks" ? "No hooks yet. Analyse reels and the words of each one's opening show here." : <FindsEmpty line={findsEmpty} onAdd={firstRead ? shared.onAdd : undefined} />
              }
              onSave={saveMany}
              onHide={hideCreators}
              onDeleted={afterDelete}
              openVideo={found ? now(found) : null}
              renderPlayer={(video) => (
                <PlayerPanel
                  video={video}
                  emptyText={tab === "hooks" ? "Analyse a reel and its hook plays here." : "A find plays here once there is one."}
                  projectId={project.id}
                  projectTopic={project.topic}
                  onVaultChanged={refresh}
                  onHideChannel={(one) => void run("hide", async () => (await hideCreators([one]), refresh()))}
                  onSavedChange={progress.report}
                  onDeleted={(one) => afterDelete([one.key])}
                  startAtMs={tab === "hooks" ? video?.hook?.startMs : staleStart ? undefined : search.at}
                  onSameIdea={(one) => void runSameIdea(one)}
                  onTrackAccount={(one) => void trackAccount(one.channelId)}
                />
              )}
            />
          )}
        </ProjectsFrame>
      </VaultProjectProvider>
    </ProjectProvider>
  )
}

/** Hooks in the order of their own words, where Found videos goes by the caption. */
function sortByHook(videos: ViralVideo[], direction: "asc" | "desc") {
  const factor = direction === "asc" ? 1 : -1
  return [...videos].sort((left, right) => factor * (left.hook?.text ?? "").localeCompare(right.hook?.text ?? ""))
}
