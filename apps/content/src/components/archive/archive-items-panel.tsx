import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  CopyIcon,
  FilmIcon,
  GalleryHorizontalIcon,
  ImageIcon,
  Loader2Icon,
  PencilIcon,
  PinIcon,
  PinOffIcon,
  PlusIcon,
  SquareArrowOutUpRightIcon,
  Trash2Icon,
  UploadIcon,
  WorkflowIcon,
} from "lucide-react"

import { CoverImage } from "@/components/viral/cover-image"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { archiveItemStatus, CONTENT_STATUS_LABELS, CONTENT_STATUSES } from "@/lib/video/project-videos"
import { getPartsErrorMessage, loadProjectParts } from "@/lib/api/content-app/projects"
import { getEditorsErrorMessage, newThumbnailIn } from "@/lib/api/content-app/editors"
import { formatRelativeTime } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { getArchivedErrorMessage, loadArchiveSizes } from "@/lib/api/video/archived-videos"
import { getRouteErrorMessage, loadProjectRoutes } from "@/lib/api/video/route"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { WalksMap } from "@/components/content-app/walks-map"
import {
  ContentLayoutSwitch,
  DRAFT_ICONS,
  DRAFT_KIND_LABELS,
  DraftPicture,
  draftMeasure,
  projectDrafts,
  useContentLayout,
  type ContentDraft,
} from "@/components/content-app/content-layout"
import { useDraftActions } from "@/components/content-app/draft-actions"
import { CarouselLookTab } from "@/components/content-app/carousel-look-tab"
import { NewCarouselPopover } from "@/components/carousel-studio/new-carousel-dialog"
import { RunFlowPopover } from "@/components/video-flow/run-flow-popover"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { NameDialog } from "@/components/shared/dashboard/name-dialog"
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
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  addUploadsToArchive,
  binArchiveItems,
  deleteArchiveItemForGood,
  duplicateArchiveItem,
  pinArchiveItem,
  saveArchiveItem,
  deleteThingForGood,
  getArchiveErrorMessage,
  loadArchiveItems,
  loadBinnedThings,
  putBackThing,
  restoreArchiveItem,
  type ArchiveCard,
  type BinnedThing,
} from "@/lib/api/archive/items"
import { ARCHIVE_KIND_LABELS, BIN_DAYS, binGoneWords, fileSizeText, SHORT_ASPECT, type ArchiveItemKind } from "@/lib/archive/items"
import { archiveFilterCount, type ArchiveSearch } from "@/lib/archive/search"
import { plural } from "@/lib/format/plural"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { EnterCardsOnDoubleClick, EnterOnDoubleClick, rowMark } from "@/components/content-app/enter-on-double-click"
import { EmptyLine, EmptyLineButton } from "@/components/content-app/empty-line"
import { CARD_GROUPS, CardGroup, CardPicture, CardWords, GRID_CARD_BUTTON, gridCardClass } from "@/components/content-app/content-grid"
import { DraftCard } from "@/components/content-app/draft-grid-card"
import { FilterRow } from "@/components/content-app/filter-row"
import { ListHeader } from "@/components/content-app/list-header"
import { pinRowButton } from "@/components/content-app/pin-button"
import { PinnedMark } from "@/components/content-app/pinned-mark"
import { pinnedFirst } from "@/lib/content-app/pinned-first"
import { byStatus } from "@/lib/content-app/by-status"
import { BIN_LABEL, goesToBin } from "@/lib/content-app/deleting"
import { formatClock } from "@/lib/video/timeline-utils"
import { ProjectMenuButton } from "@/components/content-app/project-top"
import { ContentKindMenu, StatusMenu } from "@/components/content-app/content-kind-menu"
import { ProjectHeaderLead } from "@/components/social/projects/project-header-lead"

/** How often the list asks again while something is still arriving from Video. */
const ARRIVING_POLL_MS = 4_000

/**
 * The Archive on a project's own page (`workspace/docs/archive.md`): one
 * project's videos, carousels and pictures as a grid, newest first, pinned
 * on top, where a guest from Project sees it too, with nothing to manage.
 *
 * One header (`ListHeader`): the search icon, a dropdown of which kind shows,
 * Filter (most viewed, grouped by Video project) and "+ Add", which opens the media library to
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
    /** Undefined moves the right panel off a card that went, onto the first one shown. */
    onOpen: (itemId: string | undefined) => void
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
    onPanelDraft?: (shown: PanelDraft | null) => void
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
  // Shorts are the tall videos and Videos the rest, finished or not; a video with a tall copy is in Shorts too,
  // since the copies are read with the same kind and a video with one passes (09-one-list-no-archive Part 1).
  const draftKinds: ContentDraft["kind"][] = !search.kind
    ? ["video", "carousel", "thumbnail"]
    : search.kind === "picture"
      ? ["thumbnail"]
      : search.kind === "short"
        ? ["video"]
        : [search.kind]
  const withDrafts = showDrafts && draftKinds.length > 0
  // A copy is Exported, or Uploaded, until it is Posted, so Status Draft leaves every one out.
  const shownItems = React.useMemo(
    () => (search.stage && items ? items.filter((item) => archiveItemStatus(item) === search.stage) : items),
    [items, search.stage]
  )
  const parts = useLoad(() => (withDrafts ? loadProjectParts(projectId) : Promise.resolve(null)), getPartsErrorMessage, {
    keys: [projectId, withDrafts],
    remember: withDrafts ? `content-project-drafts-${projectId}` : undefined,
  })
  const draftWords = (search.q ?? "").trim().toLowerCase()
  // One card per video and carousel (Tyler, 16 Dec 2026: "Fold it into the list"): its posting copies, every
  // shape and every duplicate, belong to its card and never show as cards of their own (`copiesByOwner`). The
  // items were read with the same kind and words, so a video with a tall copy is a Short, and one whose copy
  // matches the words matches too.
  const copiesByOwner = React.useMemo(() => copiesOfOwners(items ?? []), [items])
  const allDraftKeys = React.useMemo(
    () => new Set(parts.data ? projectDrafts(parts.data, ["video", "carousel", "thumbnail"]).map(draftKey) : []),
    [parts.data]
  )
  const listedDrafts: ContentDraft[] = withDrafts && parts.data
    ? projectDrafts(parts.data, draftKinds)
        // A video's thumbnail shows in that video's panel, not as a card of its own (Tyler, 5 Dec 2026: "We dont
        // need to show the thumbnail in the content dashboard"); one for no video has nowhere else here, so it stays.
        .filter((draft) => draft.kind !== "thumbnail" || draft.forVideo === null)
        .filter((draft) => {
          const hasCopies = copiesByOwner.has(draftKey(draft))
          const kindFits = draft.kind !== "video" || !search.kind || (search.kind === "short") === (draft.aspect === SHORT_ASPECT)
          const wordsFit = !draftWords || draft.name.toLowerCase().includes(draftWords)
          return (kindFits || hasCopies) && (wordsFit || hasCopies)
        })
        .filter((draft) => !search.stage || draft.status === search.stage)
        .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
    : []
  // Biggest first: the videos that would free the most space once Archived come first, the rest after in the usual
  // order (archived-videos.md). The Archive's own copies keep theirs.
  const biggest = search.sort === "biggest" && canManage
  const draftVideoIds = biggest ? listedDrafts.filter((draft) => draft.kind === "video").map((draft) => draft.id) : []
  const sizes = useLoad(() => (draftVideoIds.length ? loadArchiveSizes(draftVideoIds) : Promise.resolve(null)), getArchivedErrorMessage, {
    keys: [biggest, draftVideoIds.join(",")],
  })
  const sizeOf = (draft: ContentDraft) => (draft.kind === "video" ? (sizes.data?.[draft.id] ?? 0) : -1)
  const [layout, setLayout] = useContentLayout()
  const sortedDrafts = biggest && sizes.data ? [...listedDrafts].sort((a, b) => sizeOf(b) - sizeOf(a)) : listedDrafts
  // In the order they show, so the first card is the one on the right on arrival: Grid's go by status.
  const drafts = layout === "grid" ? byStatus(sortedDrafts, (draft) => draft.status).flatMap((group) => group.rows) : sortedDrafts
  // Opened under Status Draft, the editor's back button returns there.
  const openDraft = (draft: ContentDraft) => {
    // An Archived video has no files left for the editor: its panel is all there is to open (archived-videos.md).
    if (draft.status === "archived") return onPickDraft?.(draft.id)
    const from = search.stage === "draft" ? { from: "drafts" as const } : {}
    if (draft.kind === "carousel") void navigate({ to: "/admin/video-carousels/$projectId", params: { projectId }, search: { carousel: draft.id, ...from } })
    else if (draft.kind === "thumbnail") void navigate({ to: "/admin/thumbnails/$projectId", params: { projectId }, search: { thumbnail: draft.id } })
    else void navigate({ to: "/admin/video-editor/$projectId", params: { projectId }, search: { video: draft.id, ...from } })
  }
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
    // A finished one's Delete takes its posting copies to the Bin too, so both lists read again.
    onChanged: () => {
      setSelectedDrafts(new Set())
      parts.retry()
      setReloads((count) => count + 1)
    },
  })
  const uploadActions = useUploadActions({
    massSelect: canManage
      ? {
          on: selecting,
          onToggle: () => {
            if (selecting) clearTicks()
            setSelecting(!selecting)
          },
        }
      : null,
    onOpen: (item) => onOpen(item.id),
    onPinned: (id, pinned) => setItems((current) => current?.map((item) => (item.id === id ? { ...item, pinned } : item)) ?? current),
    onChanged: () => setReloads((count) => count + 1),
    // The panel would keep showing a card that went to the Bin.
    onBinned: (item) => {
      if (item.id === openId) onOpen(undefined)
    },
  })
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
  // An Archived one shows whatever the filters say, as it was sent here by the editor, or archived just now under
  // Status Exported.
  const pickedDraft = pickedDraftId
    ? (drafts.find((draft) => draft.id === pickedDraftId) ??
      (withDrafts && parts.data ? projectDrafts(parts.data, ["video"]).find((draft) => draft.id === pickedDraftId && draft.status === "archived") : null) ??
      null)
    : null
  const panelDraft = pickedDraft ?? drafts[0] ?? null
  // A finished one's panel is its posting copy's, the wide one first (Tyler, 16 Dec 2026: "Right panel, like an
  // Archive item"); a Draft keeps the draft panel.
  const postingCopy = panelDraft && panelDraft.status !== "draft" ? (copiesByOwner.get(draftKey(panelDraft))?.[0] ?? null) : null
  const panelDraftKey = panelDraft ? JSON.stringify([panelDraft, Boolean(pickedDraft), postingCopy?.id ?? null, items === null]) : ""
  React.useEffect(() => {
    onPanelDraft?.(
      panelDraft
        ? {
            draft: panelDraft,
            open: () => openDraft(panelDraft),
            picked: Boolean(pickedDraft),
            postingItemId: postingCopy?.id ?? null,
            copiesLoaded: items !== null,
            onLanded: () => setReloads((count) => count + 1),
          }
        : null
    )
    // The key holds everything shown of the draft, and whether it was picked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panelDraftKey, search.stage, onPanelDraft])
  // Ticked videos, for Archived in the "N selected" menu (archived-videos.md). One Archived already is passed over, and
  // a Draft is not counted: the window says why it stays as it is.
  const tickedVideos = drafts.filter((draft) => draft.kind === "video" && draft.status !== "archived" && selectedDrafts.has(draftKey(draft)))
  const toArchive = tickedVideos.filter((draft) => draft.status !== "draft").length
  // A finished one goes to the Bin as a card of its own does; a draft goes for good, so it asks first.
  const tickedDrafts = drafts.filter((draft) => selectedDrafts.has(draftKey(draft)))
  const tickedFinished = tickedDrafts.filter(goesToBin)
  const tickedForGood = tickedDrafts.filter((draft) => !goesToBin(draft))
  const toBin = selected.size + tickedFinished.length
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


  const queryKey = JSON.stringify([projectId, search.kind, search.q, search.sort, reloads])
  React.useEffect(() => {
    let cancelled = false
    loadArchiveItems({
      projectId,
      kind: search.kind,
      q: search.q,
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

  // The cards of their own: an item with no video or carousel of this project behind it, and, where the drafts
  // are not listed (a guest's Content), one card for each video's or carousel's copies.
  const ownCards = React.useMemo(
    () => cardsOfTheirOwn(shownItems ?? [], withDrafts && parts.data ? allDraftKeys : null),
    [shownItems, withDrafts, parts.data, allDraftKeys]
  )
  const bySource = search.group === "source"
  const groups = React.useMemo(() => groupCards(ownCards, bySource), [ownCards, bySource])
  // What Grid draws under its statuses, the videos and carousels of each before the cards of their own. Grouped by
  // Video project, those cards have their projects' headings instead.
  const statusGroups = byStatus<GridRow>([...drafts.map((draft) => ({ draft })), ...(bySource ? [] : ownCards.map((item) => ({ item })))], (row) =>
    "draft" in row ? row.draft.status : archiveItemStatus(row.item)
  )
  const shownIds =
    layout === "grid" && !bySource
      ? statusGroups.flatMap((group) => group.rows.flatMap((row) => ("item" in row ? [row.item.id] : [])))
      : groups.flatMap((group) => group.items.map((item) => item.id))
  const shownKey = shownIds.join(",")
  const allTicked = selected.size + selectedDrafts.size === shownIds.length + drafts.length
  /** Ticks every card the filters show, or clears the ticks when all of them are ticked. */
  function tickAll() {
    setSelected(allTicked ? new Set() : new Set(shownIds))
    setSelectedDrafts(allTicked ? new Set() : new Set(drafts.map(draftKey)))
  }
  const loaded = items !== null
  // Told only once the list and its drafts have loaded: an empty list while it
  // loads would read as "nothing to open", and the first item would never open
  // on arrival. While a draft is the first card the right panel already shows
  // it, so no Archive item opens over it.
  const draftsLoaded = !withDrafts || parts.data !== null || parts.error !== null
  const firstCard = layout === "grid" ? statusGroups[0]?.rows[0] : undefined
  const draftFirst = firstCard ? "draft" in firstCard : drafts.length > 0
  React.useEffect(() => {
    if (loaded && draftsLoaded) onShown?.(draftFirst || !shownKey ? [] : shownKey.split(","))
  }, [loaded, draftsLoaded, draftFirst, onShown, shownKey])

  // An old address's `open=<item id>` of a copy now folded into its video's card shows that card.
  const foldedOwner = openId && items ? (items.find((item) => item.id === openId)?.owner ?? null) : null
  const foldedDraft = foldedOwner && allDraftKeys.has(foldedOwner) ? foldedOwner.split(":")[1] : null
  React.useEffect(() => {
    if (foldedDraft) onPickDraft?.(foldedDraft)
  }, [foldedDraft, onPickDraft])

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

  const draftCard = (draft: ContentDraft) => (
    <DraftCard
      key={draftKey(draft)}
      draft={draft}
      open={draft.id === pickedDraft?.id}
      onOpen={() => (onPickDraft ? onPickDraft(draft.id) : openDraft(draft))}
      onEnter={() => openDraft(draft)}
      tick={selecting && canManage ? { ticked: selectedDrafts.has(draftKey(draft)), onToggle: () => tickDraft(draft) } : null}
      onRightClick={canManage ? (x, y) => draftActions.openMenu(draft, x, y) : undefined}
    />
  )
  const itemCard = (item: ArchiveCard) => (
    <ArchiveCardButton
      key={item.id}
      item={item}
      open={item.id === openId}
      saysStatus={bySource}
      selecting={selecting && canManage}
      ticked={selected.has(item.id)}
      onTick={() => tick(item.id)}
      onOpen={() => onOpen(item.id)}
      onRightClick={canManage ? (x, y) => uploadActions.openMenu(item, x, y) : undefined}
    />
  )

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
              <StatusMenu statuses={CONTENT_STATUSES} value={search.stage ?? "all"} onPick={(next) => onSearch({ stage: next === "all" ? undefined : next, open: undefined })} />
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
                  {/* The List has a tick box in its heading for this; the Grid has no heading. */}
                  {layout === "grid" && !mapShown && !allTicked ? (
                    <SelectedMenuRow
                      onClick={() => {
                        menu.close()
                        tickAll()
                      }}
                    >
                      Select all
                    </SelectedMenuRow>
                  ) : null}
                  {toBin ? (
                    <SelectedMenuRow
                      className="text-destructive"
                      onClick={() => {
                        menu.close()
                        if (selected.size) void binSelected()
                        if (tickedFinished.length) draftActions.askToDelete(tickedFinished)
                      }}
                    >
                      Move {tickedForGood.length ? `${toBin} ${plural(toBin, "item")} ` : ""}to the Bin
                    </SelectedMenuRow>
                  ) : null}
                  {toArchive ? (
                    <SelectedMenuRow
                      onClick={() => {
                        menu.close()
                        draftActions.askToArchive(tickedVideos, () => {
                          // Select hides each card's status, so it goes too and Archived shows.
                          clearTicks()
                          setSelecting(false)
                        })
                      }}
                    >
                      Archived · {toArchive} {plural(toArchive, "video")}
                    </SelectedMenuRow>
                  ) : null}
                  {tickedForGood.length ? (
                    <SelectedMenuRow
                      className="text-destructive"
                      onClick={() => {
                        menu.close()
                        draftActions.askToDelete(tickedForGood)
                      }}
                    >
                      Delete {tickedForGood.length} {plural(tickedForGood.length, "draft")}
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
          onClear={() => onSearch({ sort: undefined, group: undefined })}
          save={null}
        >
          <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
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
        menuLabel="More for Content"
        // The carousel look and the Bin are tabs of the project's ⋮ (Tyler, 27 Nov 2026: "move bin into the
        // tab here instead", then "Merge Carousels into projects").
        end={
          <ProjectMenuButton
            extraTabs={
              canManage
                ? [
                    { value: "carousels", label: "Carousels", content: <CarouselLookTab projectId={projectId} /> },
                    { value: "bin", label: binCount ? `Bin · ${binCount}` : "Bin", content: <BinTab
                        projectId={projectId}
                        onChanged={() => {
                          setReloads((count) => count + 1)
                          parts.retry()
                        }}
                      /> },
                  ]
                : undefined
            }
          />
        }
      />

      <ScrollArea className="min-h-0 flex-1">
        {draftActions.making ? (
          <div className="px-3 pt-3">
            <p role="status" className="text-sm text-muted-foreground">Making a video of {draftActions.making}…</p>
          </div>
        ) : null}
        {error ? (
          <div className="p-3">
            <ErrorRow message={error} onRetry={() => setReloads((count) => count + 1)} />
          </div>
        ) : !items ? (
          <div className="p-3">
            <LoadingRow label="Opening Content" />
          </div>
        ) : !ownCards.length && !drafts.length ? (
          <ContentEmpty
            line={
              search.stage === "draft" && !search.q && draftKinds.length
                ? search.kind === "carousel"
                  ? "No carousel drafts yet. Click Add, then Create carousel, to make one."
                  : search.kind === "video"
                    ? "No video drafts yet. Click Add, then Create video, to make one."
                    : search.kind === "short"
                      ? "No short drafts yet. Click Add, then Create video, and pick 9:16 to make one."
                    : "No drafts yet. Click Add, then Create video or Create carousel, to make one."
                : search.q || search.kind || search.stage
                  ? "Nothing matches that."
                  : canManage
                    ? `Nothing in ${projectName} yet. Click Add to create a video or a carousel, or to upload a file.`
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
            onTickAll={tickAll}
            onOpenItem={onOpen}
            pickedDraftId={pickedDraft?.id}
            onPickDraft={(draft) => onPickDraft?.(draft.id)}
            onOpenDraft={openDraft}
            onDraftMenu={canManage ? draftActions.openMenu : undefined}
            onItemMenu={canManage ? uploadActions.openMenu : undefined}
            onPinItem={canManage ? uploadActions.pin : undefined}
          />
          </div>
        ) : (
          <EnterCardsOnDoubleClick className={CARD_GROUPS}>
            {/* Biggest first says it is measuring, and why the order did not change if it could not (Polish/13 Part 37). */}
            {biggest && draftVideoIds.length && sizes.error ? (
              <ErrorRow message={sizes.error} onRetry={sizes.retry} />
            ) : biggest && draftVideoIds.length && !sizes.data ? (
              <LoadingRow label="Measuring the videos" />
            ) : null}
            {/* One list (Tyler, 16 Dec 2026: "Fold it into the list") under its statuses. */}
            {statusGroups.map((group) => (
              <CardGroup key={group.status} status={group.status} count={group.rows.length}>
                {group.rows.map((row) => ("draft" in row ? draftCard(row.draft) : itemCard(row.item)))}
              </CardGroup>
            ))}
            {bySource
              ? groups
                  .filter((group) => group.items.length)
                  .map((group) => (
                    <CardGroup key={group.name} name={group.name} count={group.items.length}>
                      {group.items.map(itemCard)}
                    </CardGroup>
                  ))
              : null}
          </EnterCardsOnDoubleClick>
        )}
      </ScrollArea>

      {canManage ? <MediaPicker open={picking} onOpenChange={setPicking} onSelectMedia={(url) => void addUpload(url)} showVideos /> : null}
      {canManage ? draftActions.elements : null}
      {canManage ? uploadActions.elements : null}
    </>
  )
}

/**
 * The Bin, a tab of the project's ⋮ on Content (Tyler, 27 Nov 2026: "The bin
 * should open up a modal instead", then "move bin into the tab here
 * instead"): the project's deleted videos, carousels and cards of their own,
 * newest first, each with Put back and Delete for good, which asks first.
 * A video's posting copies went in with it and come back with it, so they
 * have no row of their own (Tyler, 16 Dec 2026: "Bin for 30 days"). They go
 * for good 30 days after deleting anyway, and each row says how long it has
 * left. Read each time the tab opens.
 */
function BinTab({ projectId, onChanged }: { projectId: string; /** Something left the Bin, either way. */ onChanged: () => void }) {
  const [rows, setRows] = React.useState<BinRow[] | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [reloads, setReloads] = React.useState(0)
  const [busyKey, setBusyKey] = React.useState<string | null>(null)
  const [forGood, setForGood] = React.useState<BinRow | null>(null)
  React.useEffect(() => {
    let cancelled = false
    Promise.all([loadArchiveItems({ projectId, sort: "newest", bin: true }), loadBinnedThings(projectId)]).then(
      ([answer, things]) => {
        if (cancelled) return
        const own: BinRow[] = answer.items
          .filter((item) => !item.owner)
          .map((item) => ({ key: item.id, item, name: item.title || "Untitled", pictureUrl: item.coverUrl, line: cardMeasure(item), at: item.deletedAt ?? "" }))
        const whole: BinRow[] = things.map((thing) => ({
          key: `${thing.kind}:${thing.id}`,
          thing,
          name: thing.name,
          pictureUrl: thing.pictureUrl,
          line: thing.kind === "carousel" ? "Carousel, with its exports and posts" : "Video, with its exports and posts",
          at: thing.deletedAt,
        }))
        setRows([...own, ...whole].sort((x, y) => y.at.localeCompare(x.at)))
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

  async function act(key: string, work: () => Promise<void>) {
    setBusyKey(key)
    dismissErrorToast()
    try {
      await work()
      setReloads((count) => count + 1)
    } catch (failure) {
      showErrorToast(getArchiveErrorMessage(failure))
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <div className="grid gap-1 p-3">
      <p className="px-1 pb-1 text-xs text-muted-foreground">Gone for good {BIN_DAYS} days after deleting.</p>
      {error ? (
        <ErrorRow message={error} onRetry={() => setReloads((count) => count + 1)} />
      ) : !rows ? (
        <LoadingRow label="Opening the Bin" />
      ) : !rows.length ? (
        <p className="px-1 py-1.5 text-sm text-muted-foreground">The Bin is empty.</p>
      ) : (
        rows.map((row) => {
          const Icon = row.item ? KIND_ICONS[row.item.kind] : row.thing?.kind === "carousel" ? GalleryHorizontalIcon : FilmIcon
          const gone = binGoneWords(row.at)
          return (
            <div key={row.key} className="flex min-h-11 min-w-0 items-center gap-2.5 px-1 py-1">
              <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                <CoverImage src={row.pictureUrl} className="size-full object-cover" fallback={<Icon className="size-4 text-muted-foreground" />} />
              </span>
              <span className="grid min-w-0 flex-1 leading-tight">
                <span className="truncate text-sm">{row.name}</span>
                {/* Its days left are never cut: in a narrow menu what it is gives way first (Polish/18 Part 6). */}
                <span className="flex min-w-0 gap-1 text-xs text-muted-foreground">
                  <span className="truncate">{row.line}</span>
                  {gone ? <span className="shrink-0">· {gone}</span> : null}
                </span>
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busyKey !== null}
                onClick={() =>
                  void act(row.key, async () => {
                    if (row.thing) await putBackThing({ kind: row.thing.kind, id: row.thing.id })
                    else await restoreArchiveItem(row.key)
                    onChanged()
                  })
                }
              >
                {busyKey === row.key && !forGood ? <Loader2Icon className="animate-spin" /> : null}
                Put back
              </Button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="text-destructive hover:text-destructive"
                    disabled={busyKey !== null}
                    aria-label={`Delete ${row.name} for good`}
                    onClick={() => setForGood(row)}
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
        description={
          forGood?.thing
            ? `The ${forGood.thing.kind}, its exports and their files go from storage now, and it can't be put back. Posts already made stay on their networks.`
            : "Its files go from storage now, and it can't be put back. Posts already made stay on their networks."
        }
        confirmLabel="Delete for good"
        loading={busyKey !== null}
        onConfirm={() => {
          const row = forGood
          if (!row) return
          void act(row.key, async () => {
            if (row.thing) await deleteThingForGood({ kind: row.thing.kind, id: row.thing.id })
            else await deleteArchiveItemForGood(row.key)
            onChanged()
            setForGood(null)
          })
        }}
      />
    </div>
  )
}

/** A row of the Bin: a card of its own (`item`), or a whole video or carousel (`thing`). */
type BinRow = { key: string; name: string; pictureUrl: string; line: string; at: string; item?: ArchiveCard; thing?: BinnedThing }

/** The right panel's draft: the one picked, else the first listed, with the posting copy a finished one shows. */
export type PanelDraft = {
  draft: ContentDraft
  /** Opens its editor. */
  open: () => void
  picked: boolean
  /** An Exported or Posted one's posting copy, the wide one first; null for a Draft or one with no copy yet. */
  postingItemId: string | null
  /** False until the list's copies are read, so a missing copy is not mistaken for none. */
  copiesLoaded: boolean
  /** Reads the list again once a posting copy has been made for it. */
  onLanded: () => void
}

/** A draft's key, as ticks and posting copies name it: `video:<id>`, `carousel:<id>` or `thumbnail:<id>`. */
/**
 * An upload's right-click menu, the same core every card has (Tyler, 16 Dec
 * 2026: "Image doesnt have any right click at all", then "Same core +
 * extras"): Mass select, Open, Rename, Duplicate, Pin to the top, and Delete
 * under a line. Open shows it on the right, since an upload has no editor.
 * Duplicate is for an upload alone (`duplicateArchiveItem`). Delete sends it
 * to the Bin, as its ⋮'s does.
 */
function useUploadActions({
  massSelect,
  onOpen,
  onPinned,
  onChanged,
  onBinned,
}: {
  massSelect: { on: boolean; onToggle: () => void } | null
  onOpen: (item: ArchiveCard) => void
  /** Draws the pin at once, before the save answers, and takes it back if the save is refused. */
  onPinned: (id: string, pinned: boolean) => void
  onChanged: () => void
  onBinned: (item: ArchiveCard) => void
}) {
  const [menu, setMenu] = React.useState<{ item: ArchiveCard; x: number; y: number } | null>(null)
  const [renaming, setRenaming] = React.useState<{ item: ArchiveCard; value: string } | null>(null)
  const [busy, setBusy] = React.useState(false)

  async function run(work: () => Promise<unknown>) {
    setBusy(true)
    dismissErrorToast()
    try {
      await work()
      onChanged()
      return true
    } catch (error) {
      showErrorToast(getArchiveErrorMessage(error))
      return false
    } finally {
      setBusy(false)
    }
  }

  async function pin(item: ArchiveCard) {
    onPinned(item.id, !item.pinned)
    if (!(await run(() => pinArchiveItem(item.id, !item.pinned)))) onPinned(item.id, item.pinned)
  }

  function itemsFor(item: ArchiveCard): RowMenuItem[] {
    return [
      { label: "Open", icon: <SquareArrowOutUpRightIcon className="size-4" />, onSelect: () => onOpen(item) },
      { label: "Rename", icon: <PencilIcon className="size-4" />, onSelect: () => setRenaming({ item, value: item.title }) },
      ...(item.source === "upload"
        ? [{ label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => void run(() => duplicateArchiveItem(item.id)) }]
        : []),
      {
        label: item.pinned ? "Unpin" : "Pin to the top",
        icon: item.pinned ? <PinOffIcon className="size-4" /> : <PinIcon className="size-4" />,
        onSelect: () => void pin(item),
      },
      {
        label: BIN_LABEL,
        icon: <Trash2Icon className="size-4" />,
        destructive: true,
        onSelect: () =>
          void run(() => binArchiveItems([item.id])).then((done) => {
            if (done) onBinned(item)
          }),
      },
    ]
  }

  const elements = (
    <>
      {menu ? (
        <CrmRowMenu key={`${menu.item.id}-${menu.x}-${menu.y}`} at={menu} massSelect={massSelect} items={itemsFor(menu.item)} onClose={() => setMenu(null)} />
      ) : null}
      <NameDialog
        open={renaming !== null}
        title="Rename"
        description="The new name shows in Content and on its panel."
        cardTitle={renaming ? ARCHIVE_KIND_LABELS[renaming.item.kind] : "Picture"}
        inputId="upload-rename"
        value={renaming?.value ?? ""}
        onValueChange={(value) => setRenaming((current) => (current ? { ...current, value } : current))}
        maxLength={200}
        placeholder="Queen Street poster"
        busy={busy}
        submitLabel="Rename"
        onSubmit={() => {
          if (!renaming?.value.trim()) return
          const { item, value } = renaming
          void run(() => saveArchiveItem({ itemId: item.id, title: value.trim() })).then((done) => {
            if (done) setRenaming(null)
          })
        }}
        onClose={() => setRenaming(null)}
      />
    </>
  )

  return { openMenu: (item: ArchiveCard, x: number, y: number) => setMenu({ item, x, y }), pin: (item: ArchiveCard) => void pin(item), elements }
}

function draftKey(draft: ContentDraft): string {
  return `${draft.kind}:${draft.id}`
}

/** Each video's and carousel's posting copies by its key, `video:<id>` or `carousel:<id>`, wide ones first. */
function copiesOfOwners(items: ArchiveCard[]): Map<string, ArchiveCard[]> {
  const out = new Map<string, ArchiveCard[]>()
  for (const item of items) if (item.owner) out.set(item.owner, [...(out.get(item.owner) ?? []), item])
  for (const [owner, copies] of out) {
    out.set(owner, [...copies].sort((a, b) => Number(a.aspect === SHORT_ASPECT) - Number(b.aspect === SHORT_ASPECT)))
  }
  return out
}

/**
 * The items shown as cards of their own. One with no owner always is. One
 * whose video or carousel has a card (`draftKeys`) folds into it; with no
 * drafts listed (a guest, or drafts that would not load), the owner's copies
 * show as one card, its wide one.
 */
function cardsOfTheirOwn(items: ArchiveCard[], draftKeys: Set<string> | null): ArchiveCard[] {
  const owners = copiesOfOwners(items)
  return items.filter((item) => {
    if (!item.owner) return true
    if (draftKeys?.has(item.owner)) return false
    return owners.get(item.owner)?.[0]?.id === item.id
  })
}

/** Cards under their Video project's name, or one unnamed group. Uploads go under "No Video project". */
function groupCards(items: ArchiveCard[], bySource: boolean): { name: string; items: ArchiveCard[] }[] {
  if (!bySource) return [{ name: "", items }]
  const groups = new Map<string, ArchiveCard[]>()
  for (const item of items) {
    const name = item.videoProjectName || "No Video project"
    groups.set(name, [...(groups.get(name) ?? []), item])
  }
  return [...groups.entries()].map(([name, grouped]) => ({ name, items: grouped }))
}

/** One card of the grid: a video or carousel of the project, or an item with none behind it. */
type GridRow = { draft: ContentDraft } | { item: ArchiveCard }

const KIND_ICONS: Record<ArchiveItemKind, React.ComponentType<{ className?: string }>> = {
  video: FilmIcon,
  carousel: GalleryHorizontalIcon,
  picture: ImageIcon,
}

/** "0:42", "12 slides" or the picture's size. */
function cardMeasure(item: ArchiveCard): string {
  if (item.kind === "carousel") return `${item.slides} ${plural(item.slides, "slide", "slides")}`
  if (item.kind === "video" && item.durationMs) return formatClock(item.durationMs)
  return fileSizeText(item.fileSize)
}

/**
 * What Length sorts by: seconds for videos and slides for carousels, each kind kept together, then pictures by size
 * and thumbnails. As text "12:30" came before "9:58" (Polish/20 Part 100).
 */
type LengthOrder = [kind: number, amount: number]

function itemLength(item: ArchiveCard): LengthOrder {
  if (item.kind === "video") return [0, item.durationMs ?? 0]
  return item.kind === "carousel" ? [1, item.slides] : [2, item.fileSize ?? 0]
}

function draftLength(draft: ContentDraft): LengthOrder {
  if (draft.kind === "video") return [0, draft.durationMs]
  return draft.kind === "carousel" ? [1, draft.slides] : [3, 0]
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
  onItemMenu,
  onPinItem,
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
  onItemMenu?: (item: ArchiveCard, x: number, y: number) => void
  /** Pins or unpins an upload from its last column. A video or carousel has no pin. */
  onPinItem?: (item: ArchiveCard) => void
}) {
  const [sort, setSort] = React.useState<TableColumn>("changed")
  const [direction, setDirection] = React.useState<"asc" | "desc">("desc")
  type Row =
    | { type: "draft"; id: string; name: string; kind: string; length: string; order: LengthOrder; status: string; changed: string; draft: ContentDraft }
    | { type: "item"; id: string; name: string; kind: string; length: string; order: LengthOrder; status: string; changed: string; item: ArchiveCard }
  const rows: Row[] = [
    ...drafts.map((draft) => ({
      type: "draft" as const,
      id: `${draft.kind}:${draft.id}`,
      name: draft.name,
      // A draft is a video, a carousel or a thumbnail; Status says it is not published yet.
      kind: DRAFT_KIND_LABELS[draft.kind],
      // "0:42" for a video, "7 slides" for a carousel.
      length: draftMeasure(draft),
      order: draftLength(draft),
      status: CONTENT_STATUS_LABELS[draft.status],
      changed: draft.updatedAt,
      draft,
    })),
    ...items.map((item) => ({
      type: "item" as const,
      id: item.id,
      name: item.title || "Untitled",
      kind: ARCHIVE_KIND_LABELS[item.kind],
      length: cardMeasure(item),
      order: itemLength(item),
      status: CONTENT_STATUS_LABELS[archiveItemStatus(item)],
      changed: item.createdAt,
      item,
    })),
  ]
  const sorted = pinnedFirst(
    [...rows].sort((a, b) => {
      if (sort === "length") return a.order[0] - b.order[0] || (direction === "asc" ? 1 : -1) * (a.order[1] - b.order[1])
      const order = a[sort] < b[sort] ? -1 : a[sort] > b[sort] ? 1 : 0
      return direction === "asc" ? order : -order
    }),
    (row) => row.type === "item" && row.item.pinned
  )
  const rowCount = rows.length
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
      actions={Boolean(onPinItem && items.length)}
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
            buttons={row.type === "item" && onPinItem ? [pinRowButton(row.name, row.item.pinned, () => onPinItem(row.item))] : undefined}
            tick={
              selecting
                ? row.type === "item"
                  ? { shown: true, ticked: selected.has(row.id), onToggle: () => onTick(row.id) }
                  : { shown: true, ticked: selectedDrafts.has(row.id), onToggle: () => onTickDraft(row.draft) }
                : null
            }
            onOpen={() => (row.type === "draft" ? onPickDraft(row.draft) : selecting ? onTick(row.id) : onOpenItem(row.id))}
            onRightClick={
              row.type === "draft"
                ? onDraftMenu
                  ? (x, y) => onDraftMenu(row.draft, x, y)
                  : undefined
                : onItemMenu
                  ? (x, y) => onItemMenu(row.item, x, y)
                  : undefined
            }
          >
            <MainCell
              lead={
                // One box for a picture, a drawn slide and a bare icon, as tall as an upload's pin button: a
                // row was 29, 32 or 36px and its name began in one of three places (Polish/18 Part 3).
                <span className="flex h-7 w-6 shrink-0 items-center justify-center">
                  {picture ? (
                    <CoverImage src={picture} className="size-6 rounded object-cover" fallback={<Icon className="size-4 text-muted-foreground" />} />
                  ) : drawnSlide && row.type === "draft" ? (
                    <span className="flex size-6 items-center justify-center overflow-hidden rounded">
                      <DraftPicture draft={row.draft} iconClassName="size-4" />
                    </span>
                  ) : (
                    <Icon className="size-4 text-muted-foreground" />
                  )}
                </span>
              }
              name={row.name}
            >
              {row.type === "item" && row.item.pinned ? <PinnedMark /> : null}
              {row.type === "draft" ? <span hidden {...rowMark(row.id)} /> : null}
            </MainCell>
            <TableCell column="meta" className="hidden @md:table-cell">
              {row.kind}
            </TableCell>
            <TableCell column="meta" className="hidden tabular-nums @xl:table-cell">
              {row.length}
            </TableCell>
            <TableCell column="meta" className="hidden @lg:table-cell">
              {/* One look for every row's status, an upload's too (Tyler, 16 Dec 2026: "why is the ui different"). */}
              <Chip muted>{row.status}</Chip>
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
  onRightClick,
  saysStatus,
}: {
  item: ArchiveCard
  open: boolean
  /** Its heading is its Video project, so the line under its name says its status. */
  saysStatus: boolean
  selecting: boolean
  ticked: boolean
  onTick: () => void
  onOpen: () => void
  /** The same core menu every card has (`useUploadActions`); none for a guest. */
  onRightClick?: (x: number, y: number) => void
}) {
  const Icon = KIND_ICONS[item.kind]
  const arriving = item.status === "copying"
  const status = archiveItemStatus(item)
  return (
    <div
      className={gridCardClass({ open, ticked })}
      onContextMenu={(event) => {
        if (!onRightClick) return
        event.preventDefault()
        onRightClick(event.clientX, event.clientY)
      }}
    >
      <button
        type="button"
        className={GRID_CARD_BUTTON}
        aria-pressed={open}
        aria-current={open && !selecting ? "true" : undefined}
        onClick={selecting ? onTick : onOpen}
      >
        <CardPicture
          shape={item.aspect || null}
          corner={
            <>
              {/* A video's length says what it is; slides and a picture's size say it with their icon. */}
              {item.kind === "video" ? null : <Icon className="size-3" />}
              {cardMeasure(item)}
            </>
          }
          over={
            arriving ? (
              <span className="absolute inset-0 flex items-center justify-center gap-1.5 bg-background/70 text-xs">
                <Loader2Icon className="size-3.5 animate-spin" />
                Arriving…
              </span>
            ) : null
          }
        >
          {/* A picture that will not load shows the kind's icon, not the browser's broken-picture mark, as Assets'
              cards do (polish batch 7, 30 Nov 2026). */}
          <CoverImage
            src={item.coverUrl}
            // One with no shape saved is shown whole, not cropped to the box.
            className={item.aspect ? "size-full object-cover" : "size-full object-contain"}
            fallback={<Icon className="size-6 text-muted-foreground" />}
          />
        </CardPicture>
        <CardWords
          name={item.title || "Untitled"}
          mark={item.pinned ? <PinnedMark className="mt-0.5" /> : null}
          line={[saysStatus ? CONTENT_STATUS_LABELS[status] : "", item.language, item.views ? `${item.views.toLocaleString()} views` : ""].filter(Boolean).join(" · ")}
        />
      </button>
      {selecting ? (
        <Checkbox className="absolute top-3.5 left-3.5 bg-background" checked={ticked} onCheckedChange={onTick} aria-label={`Select ${item.title || "this item"}`} />
      ) : null}
    </div>
  )
}

/**
 * An empty Content's line. Where the line names Add, it carries Add, which
 * opens the header's menu, so a phone, whose header shows Add as "+" alone,
 * has the button it names.
 */
function ContentEmpty({ line, onAdd }: { line: string; onAdd: (() => void) | null }) {
  // Only a line that says "Click Add" carries it; "Nothing matches that." has nothing to add.
  const carriesAdd = onAdd !== null && line.includes("Click Add")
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
      label="Add to the project"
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
