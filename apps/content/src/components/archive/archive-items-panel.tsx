import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  FilmIcon,
  GalleryHorizontalIcon,
  ImageIcon,
  Loader2Icon,
  PinIcon,
  PlusIcon,
  Trash2Icon,
  UploadIcon,
  WorkflowIcon,
} from "lucide-react"

import { CoverImage } from "@/components/viral/cover-image"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { archiveItemStatus, VIDEO_STATUS_LABELS } from "@/lib/video/project-videos"
import { getPartsErrorMessage, loadProjectParts } from "@/lib/api/content-app/projects"
import { getEditorsErrorMessage, newThumbnailIn } from "@/lib/api/content-app/editors"
import { formatRelativeTime } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { getFreeUpErrorMessage, loadFreeUpSizes } from "@/lib/api/video/free-up-space"
import { getRouteErrorMessage, loadProjectRoutes } from "@/lib/api/video/route"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { WalksMap } from "@/components/content-app/walks-map"
import {
  CARD_NAME,
  ContentLayoutSwitch,
  DRAFT_ICONS,
  DRAFT_KIND_LABELS,
  DraftCard,
  SHAPED_CARD,
  SHAPED_GRID,
  SHRINKING_COLUMN,
  shapedCardWidth,
  DraftPicture,
  draftMeasure,
  useContentLayout,
  type ContentDraft,
} from "@/components/content-app/content-layout"
import { useDraftActions } from "@/components/content-app/draft-actions"
import { CarouselLookTab } from "@/components/content-app/carousel-look-tab"
import { NewCarouselPopover } from "@/components/carousel-studio/new-carousel-dialog"
import { RunFlowPopover } from "@/components/video-flow/run-flow-popover"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { TableCell } from "@/components/ui/table"
import { FilterPopover } from "@/components/shared/filter-popover"
import { FoldingMenu, MenuAction } from "@/components/shared/folding-menu"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { NewVideoPopover } from "@/components/video-editor/new-video-popover"
import { MediaPicker } from "@/components/media/media-picker"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  addUploadsToArchive,
  binArchiveItems,
  deleteArchiveItemForGood,
  getArchiveErrorMessage,
  loadArchiveItems,
  restoreArchiveItem,
  type ArchiveCard,
} from "@/lib/api/archive/items"
import { ARCHIVE_KIND_LABELS, BIN_DAYS, fileSizeText, SHORT_ASPECT, type ArchiveItemKind } from "@/lib/archive/items"
import { archiveFilterCount, type ArchiveSearch } from "@/lib/archive/search"
import { plural } from "@/lib/format/plural"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import { EnterOnDoubleClick, rowMark } from "@/components/content-app/enter-on-double-click"
import { EmptyLine, EmptyLineButton } from "@/components/content-app/empty-line"
import { ListHeader } from "@/components/content-app/list-header"
import { projectDrafts } from "@/components/content-app/content-layout"
import { cardPictureSize } from "@/lib/content-app/card-shape"
import { ProjectMenuButton } from "@/components/content-app/project-top"
import { ContentKindMenu, ContentStatusMenu } from "@/components/content-app/content-kind-menu"
import { ProjectHeaderLead } from "@/components/social/projects/project-header-lead"

/** How often the list asks again while something is still arriving from Video. */
const ARRIVING_POLL_MS = 4_000

const ANY = "any"

/**
 * The Archive on a project's own page (`workspace/docs/archive.md`): one
 * project's videos, carousels and pictures as a grid, newest first, pinned
 * on top, where a guest from Project sees it too, with nothing to manage.
 *
 * One header (`ListHeader`): the search icon, a dropdown of which kind shows,
 * Filter (not posted yet, most viewed, grouped by Video project) and "+ Add", which opens the media library to
 * upload or pick files (part 28). Select is in the project's ⋮, and the Bin is
 * a tab of it. The whole
 * project as one zip went on 27 Nov 2026 (Tyler: "Remove the download zip
 * feature").
 */
/** Whether the project's Content list shows its walks on a map (route-map.md). One list, so the hook sees the same one each time. */
const WALKS_MAP_CHOICES = ["off", "on"] as const

export function ArchiveItemsPanel({
  projectId,
  projectName,
  search,
  onSearch,
  openId,
  onOpen,
  onShown,
  pickedDraftId,
  onPickDraft,
  onPanelDraft,
  canManage,
  showDrafts = false,
  description = "",
}: {
    projectId: string
    projectName: string
    /** The description's plain words, which Write it with AI's topic starts as. */
    description?: string
    search: ArchiveSearch
    onSearch: (patch: Partial<ArchiveSearch>) => void
    openId: string | undefined
    onOpen: (itemId: string) => void
    /** The Archive items as shown, first card first, so the dashboard can open the first one; none while a draft leads the list. */
    onShown?: (ids: string[]) => void
    /** The draft one click picked, which shows on the right and stays marked open. */
    pickedDraftId?: string
    /**
     * One click on a draft: show it on the right; a double click opens its
     * editor (Tyler, 28 Nov 2026: "clicking on content once opens up the right
     * panel and double click goes to the editor").
     */
    onPickDraft?: (draftId: string) => void
    /**
     * The draft the right panel shows and how to open it: the one picked, else
     * the first listed while no item is open, so the right panel is never
     * empty. `picked` says which.
     */
    onPanelDraft?: (shown: { draft: ContentDraft; open: () => void; picked: boolean } | null) => void
    /** False for a guest from Project: no Bin, no uploads, no select. */
    canManage: boolean
    /** The project's videos and carousels still in their editors show too, with Status to pick them; not for a guest. */
    showDrafts?: boolean
}) {
  const [items, setItems] = React.useState<ArchiveCard[] | null>(null)
  const [binCount, setBinCount] = React.useState(0)
  const [error, setError] = React.useState<string | null>(null)
  const [reloads, setReloads] = React.useState(0)
  const [selecting, setSelecting] = React.useState(false)
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  /** Ticked drafts, as `video:<id>`, `carousel:<id>` or `thumbnail:<id>`. */
  const [selectedDrafts, setSelectedDrafts] = React.useState<Set<string>>(new Set())
  const [filterOpen, setFilterOpen] = React.useState(false)
  const [picking, setPicking] = React.useState(false)
  // Add's menu, opened from the header's Add or from an empty list's own Add.
  const [adding, setAdding] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const navigate = useNavigate()

  // The project's videos and carousels still in their editors show first (Tyler, 27 Nov 2026: "All content
  // should show draft too", then "Merge Carousels into projects"), on All content and their own kind, and its
  // thumbnails on All content and Pictures (Tyler, 3 Dec 2026, "Yes, list them there"). Not for a guest, who
  // has none. Status picks drafts and Archive copies alike by the one status they share (content-status.md).
  // Shorts are the tall videos and Videos the rest, drafts as well as the Archive's own.
  const draftKinds: ContentDraft["kind"][] = !search.kind
    ? ["video", "carousel", "thumbnail"]
    : search.kind === "picture"
      ? ["thumbnail"]
      : search.kind === "short"
        ? ["video"]
        : [search.kind]
  const withDrafts = showDrafts && draftKinds.length > 0
  // An Archive copy is Exported or Posted, so Status Draft leaves every one out.
  const shownItems = React.useMemo(
    () => (search.stage && items ? items.filter((item) => archiveItemStatus(item.posted) === search.stage) : items),
    [items, search.stage]
  )
  const parts = useLoad(() => (withDrafts ? loadProjectParts(projectId) : Promise.resolve(null)), getPartsErrorMessage, {
    keys: [projectId, withDrafts],
    remember: withDrafts ? `content-project-drafts-${projectId}` : undefined,
  })
  const draftWords = (search.q ?? "").trim().toLowerCase()
  const listedDrafts: ContentDraft[] = withDrafts && parts.data
    ? projectDrafts(parts.data, draftKinds)
        // A video's thumbnail shows in that video's panel, not as a card of its own (Tyler, 5 Dec 2026: "We dont
        // need to show the thumbnail in the content dashboard"); one for no video has nowhere else here, so it stays.
        .filter((draft) => draft.kind !== "thumbnail" || draft.forVideo === null)
        .filter((draft) => draft.kind !== "video" || !search.kind || (search.kind === "short") === (draft.aspect === SHORT_ASPECT))
        .filter((draft) => !draftWords || draft.name.toLowerCase().includes(draftWords))
        .filter((draft) => !search.stage || draft.status === search.stage)
        .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
    : []
  // Biggest first: the videos that would free the most space come first, the rest after in the usual order
  // (free-up-space.md, Part 27). The Archive's own copies keep theirs.
  const biggest = search.sort === "biggest" && canManage
  const draftVideoIds = biggest ? listedDrafts.filter((draft) => draft.kind === "video").map((draft) => draft.id) : []
  const sizes = useLoad(() => (draftVideoIds.length ? loadFreeUpSizes(draftVideoIds) : Promise.resolve(null)), getFreeUpErrorMessage, {
    keys: [biggest, draftVideoIds.join(",")],
  })
  const sizeOf = (draft: ContentDraft) => (draft.kind === "video" ? (sizes.data?.[draft.id] ?? 0) : -1)
  const drafts = biggest && sizes.data ? [...listedDrafts].sort((a, b) => sizeOf(b) - sizeOf(a)) : listedDrafts
  // Opened under Status Draft, the editor's back button returns there.
  const openDraft = (draft: ContentDraft) => {
    const from = search.stage === "draft" ? { from: "drafts" as const } : {}
    if (draft.kind === "carousel") void navigate({ to: "/admin/video-carousels/$projectId", params: { projectId }, search: { carousel: draft.id, ...from } })
    else if (draft.kind === "thumbnail") void navigate({ to: "/admin/thumbnails/$projectId", params: { projectId }, search: { thumbnail: draft.id } })
    else void navigate({ to: "/admin/video-editor/$projectId", params: { projectId }, search: { video: draft.id, ...from } })
  }
  const draftKey = (draft: ContentDraft) => `${draft.kind}:${draft.id}`
  const tickDraft = (draft: ContentDraft) =>
    setSelectedDrafts((current) => {
      const next = new Set(current)
      const key = draftKey(draft)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  const draftActions = useDraftActions({
    onOpen: openDraft,
    // As the video's ⋮ does them (`draft-panel.tsx`).
    onMakeThumbnail: (draft) => void navigate({ to: "/admin/thumbnails/$projectId", params: { projectId }, search: { video: draft.id } }),
    onAnotherLanguage: (draft) =>
      void navigate({ to: "/admin/video-editor/$projectId", params: { projectId }, search: { video: draft.id, panel: "translate" } }),
    massSelect: canManage
      ? {
          on: selecting,
          onToggle: () => {
            if (selecting) clearTicks()
            setSelecting(!selecting)
          },
        }
      : null,
    onChanged: () => {
      setSelectedDrafts(new Set())
      parts.retry()
    },
  })
  const [layout, setLayout] = useContentLayout()
  // The walks with a route, for the Map choice (route-map.md). The owner's only: the Maps key is theirs.
  const walks = useLoad(
    () => (withDrafts && canManage ? loadProjectRoutes(projectId) : Promise.resolve(null)),
    getRouteErrorMessage,
    { keys: [projectId, withDrafts, canManage] }
  )
  const [mapChoice, setMapChoice] = useRememberedChoice("content-walks-map", "off", WALKS_MAP_CHOICES)
  const walkRoutes = walks.data?.mapsKey ? walks.data.routes : []
  const mapShown = mapChoice === "on" && walkRoutes.length > 0
  // Told again only when what the right panel would show of it changes.
  const pickedDraft = pickedDraftId ? (drafts.find((draft) => draft.id === pickedDraftId) ?? null) : null
  const panelDraft = pickedDraft ?? drafts[0] ?? null
  const panelDraftKey = panelDraft ? JSON.stringify([panelDraft, Boolean(pickedDraft)]) : ""
  React.useEffect(() => {
    onPanelDraft?.(panelDraft ? { draft: panelDraft, open: () => openDraft(panelDraft), picked: Boolean(pickedDraft) } : null)
    // The key holds everything shown of the draft, and whether it was picked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panelDraftKey, search.stage, onPanelDraft])
  // Ticked videos, for Free up space in the "N selected" menu (free-up-space.md, Part 25).
  const tickedVideos = drafts.filter((draft) => draft.kind === "video" && selectedDrafts.has(draftKey(draft))).length
  function clearTicks() {
    setSelected(new Set())
    setSelectedDrafts(new Set())
  }
  const tick = (id: string) =>
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })


  const queryKey = JSON.stringify([projectId, search.kind, search.q, search.posted, search.sort, reloads])
  React.useEffect(() => {
    let cancelled = false
    loadArchiveItems({
      projectId,
      kind: search.kind,
      q: search.q,
      notPosted: search.posted === "no",
      sort: search.sort === "views" ? "views" : "newest",
      bin: false,
    }).then(
      (answer) => {
        if (cancelled) return
        setItems(answer.items)
        setBinCount(answer.binCount)
        setError(null)
      },
      (failure: unknown) => {
        if (!cancelled) setError(getArchiveErrorMessage(failure))
      }
    )
    return () => {
      cancelled = true
    }
    // The key holds every input the list depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey])

  // Something still copying from Video: ask again until it lands.
  const arriving = items?.some((item) => item.status === "copying") ?? false
  React.useEffect(() => {
    if (!arriving) return
    const timer = setInterval(() => setReloads((count) => count + 1), ARRIVING_POLL_MS)
    return () => clearInterval(timer)
  }, [arriving])

  const groups = React.useMemo(() => groupCards(shownItems ?? [], search.group === "source"), [shownItems, search.group])
  const shownIds = groups.flatMap((group) => group.items.map((item) => item.id))
  const shownKey = shownIds.join(",")
  const loaded = items !== null
  // Told only once the list and its drafts have loaded: an empty list while it
  // loads would read as "nothing to open", and the first item would never open
  // on arrival. A draft is the first card when there is one, and the right
  // panel already shows it, so no Archive item opens over it.
  const draftsLoaded = !withDrafts || parts.data !== null || parts.error !== null
  const draftFirst = drafts.length > 0
  React.useEffect(() => {
    if (loaded && draftsLoaded) onShown?.(draftFirst || !shownKey ? [] : shownKey.split(","))
  }, [loaded, draftsLoaded, draftFirst, onShown, shownKey])

  async function binSelected() {
    const ids = [...selected]
    setBusy(true)
    dismissErrorToast()
    try {
      await binArchiveItems(ids)
      setSelected(new Set())
      setReloads((count) => count + 1)
    } catch (failure) {
      showErrorToast(getArchiveErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  async function addUpload(mediaUrl: string) {
    dismissErrorToast()
    try {
      await addUploadsToArchive(projectId, [mediaUrl])
      setReloads((count) => count + 1)
    } catch (failure) {
      showErrorToast(getArchiveErrorMessage(failure))
    }
  }

  return (
    <>
      {/* The one list header every dashboard in Content has (`ListHeader`): the project's controls, then
          the search icon, what content shows (`ContentKindMenu`), Filter, the Bin, Add, and the project's ⋮ last. Select is in
          that ⋮, at the top of General (Tyler, 27 Nov 2026, `workspace/tasks/Misc/misc.md`). */}
      <ListHeader
        // The lead alone, with no box round it, so on a phone it gives way before the buttons on the right
        // do; a box of its own held it at full width and Add ran onto the ⋮ at 390 (polish batch 15).
        tabs={<ProjectHeaderLead />}
        choices={
          <>
            <ContentKindMenu value={search.kind ?? "all"} onPick={(next) => onSearch({ kind: next === "all" ? undefined : next, open: undefined })} />
            {showDrafts ? (
              <ContentStatusMenu value={search.stage ?? "all"} onPick={(next) => onSearch({ stage: next === "all" ? undefined : next, open: undefined })} />
            ) : null}
          </>
        }
        selected={
          (selected.size || selectedDrafts.size) && canManage ? (
            <SelectedMenu
              count={selected.size + selectedDrafts.size}
              busy={busy}
              onClear={clearTicks}
              main={(menu) => (
                <>
                  {selected.size ? (
                    <SelectedMenuRow
                      className="text-destructive"
                      onClick={() => {
                        menu.close()
                        void binSelected()
                      }}
                    >
                      Move {selectedDrafts.size ? `${selected.size} ${plural(selected.size, "item")} ` : ""}to the Bin
                    </SelectedMenuRow>
                  ) : null}
                  {tickedVideos ? (
                    <SelectedMenuRow
                      onClick={() => {
                        menu.close()
                        draftActions.askToFreeUp(drafts.filter((draft) => selectedDrafts.has(draftKey(draft))))
                      }}
                    >
                      Free up space on {tickedVideos} {plural(tickedVideos, "video")}
                    </SelectedMenuRow>
                  ) : null}
                  {selectedDrafts.size ? (
                    <SelectedMenuRow
                      className="text-destructive"
                      onClick={() => {
                        menu.close()
                        draftActions.askToDelete(drafts.filter((draft) => selectedDrafts.has(draftKey(draft))))
                      }}
                    >
                      Delete {selectedDrafts.size} {plural(selectedDrafts.size, "draft")}
                    </SelectedMenuRow>
                  ) : null}
                </>
              )}
              pages={{}}
            />
          ) : null
        }
        search={{
          name: "archive-search",
          label: "Search content",
          placeholder: "Search content…",
          value: search.q ?? "",
          onChange: (q) => onSearch({ q: q || undefined }),
        }}
        massSelect={
          canManage
            ? {
                on: selecting,
                onToggle: () => {
                  if (selecting) clearTicks()
                  setSelecting(!selecting)
                },
              }
            : null
        }
        filter={
        <FilterPopover
          count={archiveFilterCount(search)}
          open={filterOpen}
          onOpenChange={setFilterOpen}
          onClear={() => onSearch({ posted: undefined, sort: undefined })}
          save={null}
        >
          <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
            <FilterRow
              id="archive-filter-posted"
              label="Posted"
              value={search.posted}
              anyLabel="Posted or not"
              options={[["no", "Not posted yet"]]}
              onChange={(posted) => onSearch({ posted: posted === "no" ? "no" : undefined })}
            />
            <FilterRow
              id="archive-filter-sort"
              label="Sort"
              value={search.sort}
              anyLabel="Newest first"
              options={showDrafts ? [["views", "Most viewed"], ["biggest", "Biggest first"]] : [["views", "Most viewed"]]}
              onChange={(sort) => onSearch({ sort: sort === "views" || sort === "biggest" ? sort : undefined })}
            />
            <FilterRow
              id="archive-filter-group"
              label="Group"
              value={search.group}
              anyLabel="No groups"
              options={[["source", "By Video project"]]}
              onChange={(group) => onSearch({ group: group === "source" ? "source" : undefined })}
            />
          </div>
        </FilterPopover>
        }
        view={
          <ContentLayoutSwitch
            layout={layout}
            onChange={setLayout}
            map={walkRoutes.length ? { shown: mapShown, onShow: (shown) => setMapChoice(shown ? "on" : "off") } : undefined}
          />
        }
        primary={
          canManage ? (
            <AddMenu projectId={projectId} description={description} open={adding} onOpenChange={setAdding} onUpload={() => setPicking(true)} />
          ) : undefined
        }
        menuLabel="More for the archive"
        // The carousel look and the Bin are tabs of the project's ⋮ (Tyler, 27 Nov 2026: "move bin into the
        // tab here instead", then "Merge Carousels into projects").
        end={
          <ProjectMenuButton
            freeUp={canManage && showDrafts ? () => draftActions.askToFreeUp({ projectId }) : null}
            extraTabs={
              canManage
                ? [
                    { value: "carousels", label: "Carousels", content: <CarouselLookTab projectId={projectId} /> },
                    { value: "bin", label: binCount ? `Bin · ${binCount}` : "Bin", content: <BinTab projectId={projectId} onPutBack={() => setReloads((count) => count + 1)} /> },
                  ]
                : undefined
            }
          />
        }
      />

      <ScrollArea className="min-h-0 flex-1">
        {draftActions.making ? (
          <div className="px-3 pt-3">
            <LoadingRow label={`Making a video of ${draftActions.making}…`} />
          </div>
        ) : null}
        {error ? (
          <div className="p-3">
            <ErrorRow message={error} onRetry={() => setReloads((count) => count + 1)} />
          </div>
        ) : !items ? (
          <div className="p-3">
            <LoadingRow label="Opening the archive…" />
          </div>
        ) : !shownItems?.length && !drafts.length ? (
          <ContentEmpty
            line={
              search.stage === "draft" && !search.q && draftKinds.length
                ? search.kind === "carousel"
                  ? "No carousel drafts yet. Press Add, then Create carousel, to make one."
                  : search.kind === "video"
                    ? "No video drafts yet. Press Add, then Create video, to make one."
                    : search.kind === "short"
                      ? "No short drafts yet. Press Add, then Create video, and pick 9:16 to make one."
                    : "No drafts yet. Press Add, then Create video or Create carousel, to make one."
                : search.q || search.kind || search.posted || search.stage
                  ? "Nothing matches that."
                  : canManage
                    ? `Nothing in ${projectName} yet. Press Add to create a video or a carousel, or to upload a file.`
                    : `Nothing in ${projectName} yet.`
            }
            onAdd={canManage ? () => setAdding(true) : null}
          />
        ) : mapShown && walks.data?.mapsKey ? (
          <WalksMap
            routes={walkRoutes}
            mapsKey={walks.data.mapsKey}
            pickedId={pickedDraft?.id ?? null}
            onPick={(videoId) => {
              const draft = drafts.find((each) => each.id === videoId)
              // The walk already picked opens its editor, as a picked card or row does.
              if (onPickDraft && videoId !== pickedDraft?.id) onPickDraft(videoId)
              else if (draft) openDraft(draft)
            }}
          />
        ) : layout === "list" ? (
          // Its own container, so its columns come and go with the middle's width.
          <div className="@container">
          <ContentTable
            drafts={drafts}
            items={groups.flatMap((group) => group.items)}
            openId={openId}
            selecting={selecting && canManage}
            selected={selected}
            selectedDrafts={selectedDrafts}
            onTick={tick}
            onTickDraft={tickDraft}
            onTickAll={() => {
              const all = selected.size + selectedDrafts.size === shownIds.length + drafts.length
              setSelected(all ? new Set() : new Set(shownIds))
              setSelectedDrafts(all ? new Set() : new Set(drafts.map(draftKey)))
            }}
            onOpenItem={onOpen}
            pickedDraftId={pickedDraft?.id}
            onPickDraft={(draft) => onPickDraft?.(draft.id)}
            onOpenDraft={openDraft}
            onDraftMenu={canManage ? draftActions.openMenu : undefined}
          />
          </div>
        ) : (
          <div className={cn(SHRINKING_COLUMN, "gap-4 p-3")}>
            {drafts.length ? (
              <section className={cn(SHRINKING_COLUMN, "gap-2")}>
                <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Drafts</h3>
                <div className={SHAPED_GRID}>
                  {drafts.map((draft) => (
                    <DraftCard
                      key={draftKey(draft)}
                      draft={draft}
                      projectId={projectId}
                      open={draft.id === pickedDraft?.id}
                      onOpen={() => (onPickDraft ? onPickDraft(draft.id) : openDraft(draft))}
                      onEnter={() => openDraft(draft)}
                      tick={selecting && canManage ? { ticked: selectedDrafts.has(draftKey(draft)), onToggle: () => tickDraft(draft) } : null}
                      onRightClick={canManage ? (x, y) => draftActions.openMenu(draft, x, y) : undefined}
                    />
                  ))}
                </div>
              </section>
            ) : null}
            {groups.filter((group) => group.items.length).map((group) => (
              <section key={group.name} className={cn(SHRINKING_COLUMN, "gap-2")}>
                {group.name || drafts.length ? (
                  <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{group.name || "Archive"}</h3>
                ) : null}
                <div className={SHAPED_GRID}>
                  {group.items.map((item) => (
                    <ArchiveCardButton
                      key={item.id}
                      item={item}
                      open={item.id === openId}
                      selecting={selecting && canManage}
                      ticked={selected.has(item.id)}
                      onTick={() => tick(item.id)}
                      onOpen={() => onOpen(item.id)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </ScrollArea>

      {canManage ? <MediaPicker open={picking} onOpenChange={setPicking} onSelectMedia={(url) => void addUpload(url)} showVideos /> : null}
      {canManage ? draftActions.elements : null}
    </>
  )
}

/**
 * The Bin, a tab of the project's ⋮ on Content (Tyler, 27 Nov 2026: "The bin
 * should open up a modal instead", then "move bin into the tab here
 * instead"): the project's deleted items, newest first, each with Put back
 * and Delete for good, which asks first, as the item's own ⋮ in the Bin did.
 * They go for good 30 days after deleting anyway. Read each time the tab opens.
 */
function BinTab({ projectId, onPutBack }: { projectId: string; onPutBack: () => void }) {
  const [items, setItems] = React.useState<ArchiveCard[] | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [reloads, setReloads] = React.useState(0)
  const [busyId, setBusyId] = React.useState<string | null>(null)
  const [forGood, setForGood] = React.useState<ArchiveCard | null>(null)
  React.useEffect(() => {
    let cancelled = false
    loadArchiveItems({ projectId, sort: "newest", bin: true, notPosted: false }).then(
      (answer) => {
        if (cancelled) return
        setItems(answer.items)
        setError(null)
      },
      (failure: unknown) => {
        if (!cancelled) setError(getArchiveErrorMessage(failure))
      }
    )
    return () => {
      cancelled = true
    }
  }, [projectId, reloads])

  async function act(itemId: string, work: () => Promise<void>) {
    setBusyId(itemId)
    dismissErrorToast()
    try {
      await work()
      setReloads((count) => count + 1)
    } catch (failure) {
      showErrorToast(getArchiveErrorMessage(failure))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="grid gap-1 p-3">
      <p className="px-1 pb-1 text-xs text-muted-foreground">Gone for good {BIN_DAYS} days after deleting.</p>
      {error ? (
        <ErrorRow message={error} onRetry={() => setReloads((count) => count + 1)} />
      ) : !items ? (
        <LoadingRow label="Opening the Bin…" />
      ) : !items.length ? (
        <p className="px-1 py-1.5 text-sm text-muted-foreground">The Bin is empty.</p>
      ) : (
        items.map((item) => {
          const Icon = KIND_ICONS[item.kind]
          return (
            <div key={item.id} className="flex min-h-11 min-w-0 items-center gap-2.5 px-1 py-1">
              <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                <CoverImage src={item.coverUrl} className="size-full object-cover" fallback={<Icon className="size-4 text-muted-foreground" />} />
              </span>
              <span className="grid min-w-0 flex-1 leading-tight">
                <span className="truncate text-sm">{item.title || "Untitled"}</span>
                <span className="truncate text-xs text-muted-foreground">{cardMeasure(item)}</span>
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busyId !== null}
                onClick={() =>
                  void act(item.id, async () => {
                    await restoreArchiveItem(item.id)
                    onPutBack()
                  })
                }
              >
                {busyId === item.id && !forGood ? <Loader2Icon className="animate-spin" /> : null}
                Put back
              </Button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="text-destructive hover:text-destructive"
                    disabled={busyId !== null}
                    aria-label={`Delete ${item.title || "this item"} for good`}
                    onClick={() => setForGood(item)}
                  >
                    <Trash2Icon />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Delete for good</TooltipContent>
              </Tooltip>
            </div>
          )
        })
      )}
      <ConfirmDialog
        open={forGood !== null}
        onOpenChange={(open) => (open ? null : setForGood(null))}
        title="Delete this for good?"
        description="Its files go from storage now, and it can't be put back. Posts already made stay on their networks."
        confirmLabel="Delete for good"
        loading={busyId !== null}
        onConfirm={() => {
          const item = forGood
          if (!item) return
          void act(item.id, async () => {
            await deleteArchiveItemForGood(item.id)
            setForGood(null)
          })
        }}
      />
    </div>
  )
}

/** Cards under their Video project's name, or one unnamed group. Uploads go under "Uploaded". */
function groupCards(items: ArchiveCard[], bySource: boolean): { name: string; items: ArchiveCard[] }[] {
  if (!bySource) return [{ name: "", items }]
  const groups = new Map<string, ArchiveCard[]>()
  for (const item of items) {
    const name = item.videoProjectName || "Uploaded"
    groups.set(name, [...(groups.get(name) ?? []), item])
  }
  return [...groups.entries()].map(([name, grouped]) => ({ name, items: grouped }))
}

const KIND_ICONS: Record<ArchiveItemKind, React.ComponentType<{ className?: string }>> = {
  video: FilmIcon,
  carousel: GalleryHorizontalIcon,
  picture: ImageIcon,
}

/** "0:42", "12 slides" or the picture's size. */
function cardMeasure(item: ArchiveCard): string {
  if (item.kind === "carousel") return `${item.slides} ${plural(item.slides, "slide", "slides")}`
  if (item.kind === "video" && item.durationMs) {
    const seconds = Math.round(item.durationMs / 1000)
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
  }
  return fileSizeText(item.fileSize)
}

type TableColumn = "name" | "kind" | "length" | "status" | "changed"

/**
 * All content as a list (Tyler, 27 Nov 2026: "Shouldnt there be 2 icon for list
 * and grid ?"): the drafts and the Archive's items in one table with the same
 * columns, newest change first. A draft opens its editor; an item opens on the
 * right. With Select on, a row's tick box marks it, drafts and items alike, as
 * its card does. A carousel draft's right-click opens its menu.
 */
function ContentTable({
  drafts,
  items,
  openId,
  selecting,
  selected,
  selectedDrafts,
  onTick,
  onTickDraft,
  onTickAll,
  onOpenItem,
  pickedDraftId,
  onPickDraft,
  onOpenDraft,
  onDraftMenu,
}: {
  drafts: ContentDraft[]
  items: ArchiveCard[]
  openId: string | undefined
  selecting: boolean
  selected: Set<string>
  /** Ticked drafts, as `video:<id>`, `carousel:<id>` or `thumbnail:<id>`. */
  selectedDrafts: Set<string>
  onTick: (id: string) => void
  onTickDraft: (draft: ContentDraft) => void
  onTickAll: () => void
  onOpenItem: (id: string) => void
  /** The draft picked with one click, shown on the right. */
  pickedDraftId?: string
  onPickDraft: (draft: ContentDraft) => void
  /** A double click on a draft: its editor. */
  onOpenDraft: (draft: ContentDraft) => void
  onDraftMenu?: (draft: ContentDraft, x: number, y: number) => void
}) {
  const [sort, setSort] = React.useState<TableColumn>("changed")
  const [direction, setDirection] = React.useState<"asc" | "desc">("desc")
  type Row =
    | { type: "draft"; id: string; name: string; kind: string; length: string; status: string; changed: string; draft: ContentDraft }
    | { type: "item"; id: string; name: string; kind: string; length: string; status: string; changed: string; item: ArchiveCard }
  const rows: Row[] = [
    ...drafts.map((draft) => ({
      type: "draft" as const,
      id: `${draft.kind}:${draft.id}`,
      name: draft.name,
      // A draft is a video, a carousel or a thumbnail; Status says it is not published yet.
      kind: DRAFT_KIND_LABELS[draft.kind],
      // "0:42" for a video, "7 slides" for a carousel.
      length: draftMeasure(draft),
      status: VIDEO_STATUS_LABELS[draft.status],
      changed: draft.updatedAt,
      draft,
    })),
    ...items.map((item) => ({
      type: "item" as const,
      id: item.id,
      name: item.title || "Untitled",
      kind: ARCHIVE_KIND_LABELS[item.kind],
      length: cardMeasure(item),
      status: VIDEO_STATUS_LABELS[archiveItemStatus(item.posted)],
      changed: item.createdAt,
      item,
    })),
  ]
  const sorted = [...rows].sort((a, b) => {
    const order = a[sort] < b[sort] ? -1 : a[sort] > b[sort] ? 1 : 0
    return direction === "asc" ? order : -order
  })
  // A thumbnail is deleted in the Thumbnail editor, so it has no tick here.
  const rowCount = items.length + drafts.filter((draft) => draft.kind !== "thumbnail").length
  const tickedCount = selected.size + selectedDrafts.size
  return (
    // A double click on a draft opens its editor; an Archive item has no dashboard of its own to go into.
    <EnterOnDoubleClick
      onEnter={(id) => {
        const draft = drafts.find((each) => `${each.kind}:${each.id}` === id)
        if (draft) onOpenDraft(draft)
      }}
    >
    <CrmTable<TableColumn>
      columns={[
        { key: "name", label: "Item", column: "main", className: "min-w-40" },
        { key: "kind", label: "Kind", column: "meta", className: "hidden @md:table-cell" },
        { key: "length", label: "Length", column: "meta", className: "hidden @xl:table-cell" },
        { key: "status", label: "Status", column: "meta", className: "hidden @lg:table-cell" },
        { key: "changed", label: "Last change", column: "meta", className: "hidden @2xl:table-cell" },
      ]}
      sort={sort}
      direction={direction}
      onSort={(column) => {
        if (column === sort) setDirection((was) => (was === "asc" ? "desc" : "asc"))
        else {
          setSort(column)
          setDirection(column === "changed" ? "desc" : "asc")
        }
      }}
      select={
        selecting && rowCount
          ? {
              noun: "items",
              checked: tickedCount === rowCount ? true : tickedCount ? "indeterminate" : false,
              onToggle: onTickAll,
            }
          : null
      }
      actions={false}
    >
      {sorted.map((row) => {
        const Icon = row.type === "draft" ? DRAFT_ICONS[row.draft.kind] : KIND_ICONS[row.item.kind]
        const picture = row.type === "draft" ? row.draft.thumbnailUrl : row.item.coverUrl
        const drawnSlide = row.type === "draft" && !picture && row.draft.kind === "carousel" && row.draft.cover
        return (
          <CrmTableRow
            key={`${row.type}:${row.id}`}
            open={row.type === "item" ? row.id === openId : row.draft.id === pickedDraftId}
            label={row.name}
            cog={false}
            tick={
              selecting
                ? row.type === "item"
                  ? { shown: true, ticked: selected.has(row.id), onToggle: () => onTick(row.id) }
                  : { shown: true, ticked: selectedDrafts.has(row.id), onToggle: () => onTickDraft(row.draft) }
                : null
            }
            onOpen={() => (row.type === "draft" ? onPickDraft(row.draft) : selecting ? onTick(row.id) : onOpenItem(row.id))}
            onRightClick={row.type === "draft" && onDraftMenu ? (x, y) => onDraftMenu(row.draft, x, y) : undefined}
          >
            <MainCell
              lead={
                picture ? (
                  <CoverImage src={picture} className="size-6 shrink-0 rounded object-cover" fallback={<Icon className="size-4 text-muted-foreground" />} />
                ) : drawnSlide && row.type === "draft" ? (
                  <span className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded">
                    <DraftPicture draft={row.draft} iconClassName="size-4" />
                  </span>
                ) : (
                  <Icon className="size-4 text-muted-foreground" />
                )
              }
              name={row.name}
            >
              {row.type === "draft" ? <span hidden {...rowMark(row.id)} /> : null}
            </MainCell>
            <TableCell column="meta" className="hidden @md:table-cell">
              {row.kind}
            </TableCell>
            <TableCell column="meta" className="hidden tabular-nums @xl:table-cell">
              {row.length}
            </TableCell>
            <TableCell column="meta" className="hidden @lg:table-cell">
              {row.type === "draft" ? <Chip muted>{row.status}</Chip> : row.status}
            </TableCell>
            <TableCell column="meta" className="hidden @2xl:table-cell">
              {formatRelativeTime(row.changed)}
            </TableCell>
          </CrmTableRow>
        )
      })}
    </CrmTable>
    </EnterOnDoubleClick>
  )
}

function ArchiveCardButton({
  item,
  open,
  selecting,
  ticked,
  onTick,
  onOpen,
}: {
  item: ArchiveCard
  open: boolean
  selecting: boolean
  ticked: boolean
  onTick: () => void
  onOpen: () => void
}) {
  const Icon = KIND_ICONS[item.kind]
  const arriving = item.status === "copying"
  const size = cardPictureSize(item.aspect)
  return (
    <div className={cn(SHAPED_CARD, open ? "bg-accent" : "hover:bg-accent/60")} style={{ width: shapedCardWidth(size.width), maxWidth: "100%" }}>
      <button
        type="button"
        className={cn(SHRINKING_COLUMN, "gap-1.5 rounded-md text-left", focusRing)}
        aria-pressed={open}
        onClick={selecting ? onTick : onOpen}
      >
        <span className="relative flex items-center justify-center overflow-hidden rounded-md bg-muted" style={size}>
          {/* A picture that will not load shows the kind's icon, not the browser's broken-picture mark, as Assets'
              cards do (polish batch 7, 30 Nov 2026). */}
          <CoverImage src={item.coverUrl} className="size-full object-cover" fallback={<Icon className="size-6 text-muted-foreground" />} />
          {arriving ? (
            <span className="absolute inset-0 flex items-center justify-center gap-1.5 bg-background/70 text-xs">
              <Loader2Icon className="size-3.5 animate-spin" />
              Arriving…
            </span>
          ) : null}
          <span className="absolute bottom-1 left-1 flex items-center gap-1 rounded bg-background/85 px-1.5 py-0.5 text-[11px]">
            <Icon className="size-3" />
            {cardMeasure(item)}
          </span>
          {item.pinned ? (
            <span className="absolute top-1 right-1 rounded bg-background/85 p-1" aria-label="Pinned">
              <PinIcon className="size-3" />
            </span>
          ) : null}
        </span>
        <span className={CARD_NAME}>{item.title || "Untitled"}</span>
        <span className="truncate text-xs text-muted-foreground">
          {[
            item.language,
            VIDEO_STATUS_LABELS[archiveItemStatus(item.posted)],
            item.views ? `${item.views.toLocaleString()} views` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </button>
      {selecting ? (
        <Checkbox className="absolute top-2.5 left-2.5 bg-background" checked={ticked} onCheckedChange={onTick} aria-label={`Select ${item.title || "this item"}`} />
      ) : null}
    </div>
  )
}

function FilterRow({
  id,
  label,
  value,
  anyLabel,
  options,
  onChange,
}: {
  id: string
  label: string
  value: string | undefined
  anyLabel: string
  options: [string, string][]
  onChange: (value: string | undefined) => void
}) {
  return (
    <>
      <Label htmlFor={id}>{label}</Label>
      <Select value={value ?? ANY} onValueChange={(next) => onChange(next === ANY ? undefined : next)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY}>{anyLabel}</SelectItem>
          {options.map(([optionValue, optionLabel]) => (
            <SelectItem key={optionValue} value={optionValue}>
              {optionLabel}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  )
}

/**
 * An empty Content's line. Where the line names Add, it carries Add, which
 * opens the header's menu, so a phone, whose header shows Add as "+" alone,
 * has the button it names.
 */
function ContentEmpty({ line, onAdd }: { line: string; onAdd: (() => void) | null }) {
  // Only a line that says "Press Add" carries it; "Nothing matches that." has nothing to add.
  const carriesAdd = onAdd !== null && line.includes("Press Add")
  return (
    <div className="p-4 text-sm text-muted-foreground">
      {carriesAdd ? <EmptyLine line={line} action={<EmptyLineButton label="Add" onClick={onAdd} />} /> : <p>{line}</p>}
    </div>
  )
}

/**
 * "+ Add": the one primary button, opening a menu (Travel's trip page pattern).
 * Create video opens New video's popover under Add, a name and a shape or a
 * template, and the video it makes opens in the editor (Tyler, 27 Nov 2026:
 * "Pressing the create video button should open a popover and also after I
 * click create video, it doesnt direct me to the video editor"). Create
 * carousel does the same with New carousel's popover: blank, a template or
 * Write it with AI, opening the carousel editor (Tyler, 27 Nov 2026: "I can
 * create a video, now I want to be able to create a carousels"). Run a flow
 * lists the flows under Add and starts one for this project, opening its
 * steps on the project's Flow tab (Tyler, 28 Nov 2026: "Run a flow from Add",
 * "In the project's Flow tab"). Create thumbnail makes a blank wide one for no
 * video and opens it in the Thumbnail editor (Tyler, 3 Dec 2026, "Yes, list
 * them there"; thumbnails.md).
 */
function AddMenu({
  projectId,
  description,
  open,
  onOpenChange: setOpen,
  onUpload,
}: {
  projectId: string
  description: string
  /** Held by the list, so an empty list's own Add opens this menu too. */
  open: boolean
  onOpenChange: (open: boolean) => void
  onUpload: () => void
}) {
  const navigate = useNavigate()
  const [creating, setCreating] = React.useState<"video" | "carousel" | "flow" | null>(null)
  // The menu gives focus back to Add as it closes, which would close the popover the same moment.
  const keepFocus = React.useRef(false)
  const create = (kind: "video" | "carousel" | "flow") => {
    keepFocus.current = true
    setOpen(false)
    setCreating(kind)
  }
  const [makingThumbnail, setMakingThumbnail] = React.useState(false)
  const createThumbnail = () => {
    // Pressed again while the first is on its way (the menu reopened shows the spinner): one thumbnail, not two.
    if (makingThumbnail) return
    setOpen(false)
    setMakingThumbnail(true)
    newThumbnailIn(projectId)
      .then((made) => navigate({ to: "/admin/thumbnails/$projectId", params: { projectId: made.projectId }, search: { thumbnail: made.thumbnailId } }))
      .catch((error: unknown) => showErrorToast(getEditorsErrorMessage(error)))
      .finally(() => setMakingThumbnail(false))
  }
  return (
    <NewVideoPopover
      projectId={projectId}
      aspect="9:16"
      side="bottom"
      // Add sits at the right of the header, so it opens leftwards under it, as the header's menus do.
      align="end"
      withTemplates
      anchorOnly
      open={creating === "video"}
      onOpenChange={(next) => setCreating(next ? "video" : null)}
      onCreated={(videoId, panel) => navigate({ to: "/admin/video-editor/$projectId", params: { projectId }, search: { video: videoId, panel } })}
    >
    <NewCarouselPopover
      carouselProjectId={projectId}
      startTopic={description}
      open={creating === "carousel"}
      onOpenChange={(next) => setCreating(next ? "carousel" : null)}
      onCreated={(carousel) => navigate({ to: "/admin/video-carousels/$projectId", params: { projectId }, search: { carousel: carousel.id } })}
    >
    <RunFlowPopover
      projectId={projectId}
      open={creating === "flow"}
      onOpenChange={(next) => setCreating(next ? "flow" : null)}
      onStarted={(runId) => navigate({ to: "/admin/projects/$projectId", params: { projectId }, search: { pane: "flow", run: runId } })}
    >
    <FoldingMenu
      label="Add to the archive"
      fit
      open={open}
      onOpenChange={setOpen}
      onCloseAutoFocus={(event) => {
        if (!keepFocus.current) return
        keepFocus.current = false
        event.preventDefault()
      }}
      trigger={
        <DashboardToolbarButton type="button">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">Add</span>
        </DashboardToolbarButton>
      }
    >
      <MenuAction
        icon={<UploadIcon className="size-4" />}
        onClick={() => {
          setOpen(false)
          onUpload()
        }}
      >
        Upload or pick files
      </MenuAction>
      <MenuAction icon={<FilmIcon className="size-4" />} onClick={() => create("video")}>
        {/* Tyler, 27 Nov 2026: rename it to "Create video". */}
        Create video
      </MenuAction>
      <MenuAction icon={<GalleryHorizontalIcon className="size-4" />} onClick={() => create("carousel")}>
        Create carousel
      </MenuAction>
      <MenuAction
        icon={makingThumbnail ? <Loader2Icon className="size-4 animate-spin" /> : <ImageIcon className="size-4" />}
        onClick={createThumbnail}
      >
        Create thumbnail
      </MenuAction>
      <MenuAction icon={<WorkflowIcon className="size-4" />} onClick={() => create("flow")}>
        Run a flow
      </MenuAction>
    </FoldingMenu>
    </RunFlowPopover>
    </NewCarouselPopover>
    </NewVideoPopover>
  )
}
