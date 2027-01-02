import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { ClapperboardIcon, MapIcon } from "lucide-react"

import { AddMenu } from "@/components/archive/add-menu"
import { ArchiveItemPanel } from "@/components/archive/archive-item-panel"
import { BinTab } from "@/components/archive/bin-tab"
import { ITEM_ICONS, ItemCardFace, itemMeasure } from "@/components/archive/item-card"
import { useUploadActions } from "@/components/archive/upload-actions"
import { CarouselLookTab } from "@/components/content-app/carousel-look-tab"
import { ContentKindMenu, StatusMenu } from "@/components/content-app/content-kind-menu"
import { DRAFT_ICONS, DRAFT_KIND_LABELS, draftMeasure, DraftPicture, projectDrafts, type ContentDraft } from "@/components/content-app/content-layout"
import { useDraftActions } from "@/components/content-app/draft-actions"
import { DraftCardFace } from "@/components/content-app/draft-card-face"
import { DraftPanel } from "@/components/content-app/draft-panel"
import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { FilterRow } from "@/components/content-app/filter-row"
import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import { PinnedMark } from "@/components/content-app/pinned-mark"
import { WalksMap } from "@/components/content-app/walks-map"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { Chip } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { MediaPicker } from "@/components/media/media-picker"
import { FilterPopover } from "@/components/shared/filter-popover"
import { ListLayoutButton, ListLayoutSwitch, useListLayout } from "@/components/shared/three-panel/list-cards"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { ProjectHeaderLead } from "@/components/social/projects/project-header-lead"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { CoverImage } from "@/components/viral/cover-image"
import { addUploadsToArchive, binArchiveItems, getArchiveErrorMessage, loadArchiveItems, type ArchiveCard } from "@/lib/api/archive/items"
import { getPartsErrorMessage, loadProjectParts } from "@/lib/api/content-app/projects"
import { getArchivedErrorMessage, loadArchiveSizes } from "@/lib/api/video/archived-videos"
import { getRouteErrorMessage, loadProjectRoutes } from "@/lib/api/video/route"
import { ARCHIVE_KIND_LABELS, CONTENT_KINDS, SHORT_ASPECT, type ContentKind } from "@/lib/archive/items"
import { archiveFilterCount, type ArchiveSearch } from "@/lib/archive/search"
import { CARD_WIDTH } from "@/lib/content-app/card-shape"
import { pinnedFirst } from "@/lib/content-app/pinned-first"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useLoad } from "@/lib/hooks/use-load"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { archiveItemStatus, CONTENT_STATUS_LABELS, CONTENT_STATUSES, type ContentStatus } from "@/lib/video/project-videos"

/** How often the list asks again while something is still arriving from Video. */
const ARRIVING_POLL_MS = 4_000

/** Whether the project's Content list shows its walks on a map (route-map.md). One list, so the hook sees the same one each time. */
const WALKS_MAP_CHOICES = ["off", "on"] as const
const KIND_CHOICES = ["all", ...CONTENT_KINDS] as const
const STAGE_CHOICES = ["all", ...CONTENT_STATUSES] as const

/** Where this browser keeps Grid or List, a grid to begin with (Tyler, 27 Nov 2026: "Shouldnt there be 2 icon for list and grid ?"). */
const CONTENT_LAYOUT_KEY = "content-layout"

const NOUN = { one: "item", many: "items" }

type ContentSort = "name" | "kind" | "length" | "status" | "changed"
const SORTS: readonly ContentSort[] = ["name", "kind", "length", "status", "changed"]
const startsOn = (column: ContentSort) => (column === "changed" ? "desc" : "asc")

/**
 * What Length sorts by: seconds for videos and slides for carousels, each kind kept together, then images by size
 * and thumbnails. As text "12:30" came before "9:58" (Polish/20 Part 100).
 */
type LengthOrder = [kind: number, amount: number]

/** One row of a project's Content: a video, carousel or thumbnail of it, or an item with none behind it. */
type ContentRow = {
  id: string
  name: string
  kind: string
  length: string
  order: LengthOrder
  status: ContentStatus
  changed: string
  views: number
  pinned: boolean
} & ({ draft: ContentDraft; item?: undefined } | { item: ArchiveCard; draft?: undefined })

const nameOf = (row: ContentRow) => row.name
const NONE: readonly ContentRow[] = []

/**
 * A project's Content, its list and the open one
 * (`workspace/docs/archive.md`): its videos, carousels and thumbnails, and
 * the files uploaded to it, in the shared list, as cards, as rows, or its
 * walks on a map. A guest from Project sees the finished ones, with nothing to
 * manage (part 33).
 *
 * One card per video and carousel (Tyler, 16 Dec 2026: "Fold it into the
 * list"): its posting copies, every shape and every duplicate, belong to its
 * card and never show as cards of their own. One click shows it on the right
 * and a double click opens its editor (Tyler, 28 Nov 2026: "clicking on content
 * once opens up the right panel and double click goes to the editor").
 */
export function ArchiveItemsPanel({
  projectId,
  projectName,
  description,
  search,
  canManage,
  showDrafts,
  frame,
}: {
  projectId: string
  projectName: string
  /** The description's plain words, which Write it with AI's topic starts as. */
  description: string
  search: ArchiveSearch & { page?: number; size?: number }
  /** False for a guest from Project: no Bin, no uploads, no select. */
  canManage: boolean
  /** The project's videos and carousels still in their editors show too, with Status to pick them; not for a guest. */
  showDrafts: boolean
  frame: CrmFrame
}) {
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const [picking, setPicking] = React.useState(false)
  // Add's menu, opened from the header's Add or from an empty list's own Add.
  const [adding, setAdding] = React.useState(false)

  // What kind and Status hold what was last picked, on every project, until another is picked (Tyler, 5 Dec
  // 2026: "make app remember its last filter"), kept in this browser. One in the address, as a pasted link
  // or the editor's way back to Status Draft has, wins. A guest has no Status, so only What kind is kept for one.
  const [lastKind, setLastKind] = useRememberedChoice<(typeof KIND_CHOICES)[number]>("content-what-kind", "all", KIND_CHOICES)
  const [lastStage, setLastStage] = useRememberedChoice<(typeof STAGE_CHOICES)[number]>("content-status", "all", STAGE_CHOICES)
  const kind: ContentKind | undefined = search.kind ?? (lastKind === "all" ? undefined : lastKind)
  const stage = search.stage ?? (showDrafts && lastStage !== "all" ? lastStage : undefined)
  const pickKind = (next: "all" | ContentKind) => {
    setLastKind(next)
    setListSearch({ kind: next === "all" ? undefined : next, page: undefined })
  }
  const pickStage = (next: "all" | ContentStatus) => {
    setLastStage(next)
    setListSearch({ stage: next === "all" ? undefined : next, page: undefined })
  }
  const q = (search.q ?? "").trim()

  const readItems = () => loadArchiveItems({ projectId, sort: "newest", bin: false })
  const items = useLoad(readItems, getArchiveErrorMessage, { keys: [projectId], remember: `content-project-items-${projectId}` })
  const readParts = () => (showDrafts ? loadProjectParts(projectId) : Promise.resolve(null))
  const parts = useLoad(readParts, getPartsErrorMessage, {
    keys: [projectId, showDrafts],
    remember: showDrafts ? `content-project-drafts-${projectId}` : undefined,
  })
  const all = React.useMemo(() => items.data?.items ?? [], [items.data])
  // The words are looked for in an item's caption and description too, which only the server holds. Its name is
  // enough until it answers.
  const found = useLoad(
    async () => (q ? { q, ids: new Set((await loadArchiveItems({ projectId, q, sort: "newest", bin: false })).items.map((item) => item.id)) } : null),
    getArchiveErrorMessage,
    { keys: [projectId, q, items.data] }
  )
  const foundIds = found.data?.q === q ? found.data.ids : null

  const drafts = React.useMemo(() => (parts.data ? projectDrafts(parts.data, ["video", "carousel", "thumbnail"]) : []), [parts.data])
  const copiesByOwner = React.useMemo(() => copiesOfOwners(all), [all])
  const rows = React.useMemo(() => {
    const words = q.toLowerCase()
    const fitting = all.filter((item) => itemFitsKind(item, kind) && (!words || (foundIds ? foundIds.has(item.id) : item.title.toLowerCase().includes(words))))
    // A video with a tall copy is a Short too, and one whose copy matches the words matches.
    const fittingCopies = copiesOfOwners(fitting)
    const listed = drafts.filter((draft) => {
      // A video's thumbnail shows in that video's panel, not as a card of its own (Tyler, 5 Dec 2026: "We dont
      // need to show the thumbnail in the content dashboard"); one for no video has nowhere else here, so it stays.
      if (draft.kind === "thumbnail" && draft.forVideo !== null) return false
      if (stage && draft.status !== stage) return false
      if (fittingCopies.has(draftKey(draft))) return true
      return draftFitsKind(draft, kind) && draft.name.toLowerCase().includes(words)
    })
    const own = cardsOfTheirOwn(
      fitting.filter((item) => !stage || archiveItemStatus(item) === stage),
      parts.data ? new Set(drafts.map(draftKey)) : null
    )
    return [...listed.map((draft) => draftRow(draft, copiesByOwner.get(draftKey(draft)) ?? [])), ...own.map(itemRow)]
  }, [all, drafts, copiesByOwner, parts.data, foundIds, kind, stage, q])

  // Biggest first: the videos that would free the most space once Archived come first (archived-videos.md).
  const biggest = search.sort === "biggest" && canManage
  const videoIds = biggest ? rows.flatMap((row) => (row.draft?.kind === "video" ? [row.id] : [])) : []
  const sizes = useLoad(() => (videoIds.length ? loadArchiveSizes(videoIds) : Promise.resolve(null)), getArchivedErrorMessage, {
    keys: [biggest, videoIds.join(",")],
  })

  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<ContentSort>("content-project-items", SORTS, { sort: "changed", direction: "desc" }, startsOn)
  const [layout, setLayout] = useListLayout(CONTENT_LAYOUT_KEY, "grid")
  const bySource = search.group === "source"
  // A grid stands under its statuses. Grouped by Video project, the uploads have their projects' headings instead.
  const groups = [
    ...(layout === "grid" || bySource
      ? CONTENT_STATUSES.map((status) => ({ key: status, label: CONTENT_STATUS_LABELS[status], has: (row: ContentRow) => row.status === status && !(bySource && row.item) }))
      : []),
    ...(bySource
      ? [...new Set(rows.flatMap((row) => (row.item ? [sourceOf(row.item)] : [])))].map((name) => ({
          key: `source:${name}`,
          label: name,
          has: (row: ContentRow) => Boolean(row.item && sourceOf(row.item) === name),
        }))
      : []),
  ]
  const sizeOf = (row: ContentRow) => (row.draft?.kind === "video" ? (sizes.data?.[row.id] ?? 0) : -1)
  const byHeading = [...rows].sort((a, b) => {
    const sign = direction === "asc" ? 1 : -1
    if (sort === "length") return a.order[0] - b.order[0] || sign * (a.order[1] - b.order[1])
    return sign * a[sort].localeCompare(b[sort]) || b.changed.localeCompare(a.changed)
  })
  const ordered = pinnedFirst(
    biggest && sizes.data ? byHeading.sort((a, b) => sizeOf(b) - sizeOf(a)) : search.sort === "views" ? byHeading.sort((a, b) => b.views - a.views) : byHeading,
    (row) => row.pinned
  )
  // In the order they show, so a page holds whole groups and the first card is the one on the right on arrival.
  const sorted = groups.length ? groups.flatMap((group) => ordered.filter(group.has)) : ordered

  // An old address's `open=<item id>` of a copy now folded into its video's card shows that card.
  const draftById = new Map(drafts.map((draft) => [draft.id, draft]))
  const askedItem = all.find((item) => item.id === search.open)
  const openId = askedItem?.owner && draftById.has(askedItem.owner.split(":")[1]!) ? askedItem.owner.split(":")[1]! : search.open
  // One named by a link shows whatever the filters say, such as an Archived video sent here by its editor.
  const openDraft = openId ? draftById.get(openId) : undefined
  const openItem = openDraft ? undefined : all.find((item) => item.id === openId)

  const loading = !items.data || (showDrafts && !parts.data && !parts.error)
  const refresh = async () => {
    const [nextItems, nextParts] = await Promise.all([readItems(), readParts()])
    items.setData(nextItems)
    parts.setData(nextParts)
  }
  const work = useRecordWork({ describeError: getArchiveErrorMessage, refresh })
  const { list, shown, pager } = useLocalList({
    noun: NOUN,
    // Both reads first, or the first draft would open over the upload a link named.
    rows: loading ? NONE : sorted,
    nameOf,
    search: { open: openId, page: search.page, size: search.size },
    known: loading || Boolean(openDraft ?? openItem),
    filterKey: [kind, stage, q].join("|"),
    sortKey: [sort, direction, search.sort, search.group].join("|"),
    work,
    describeError: getArchiveErrorMessage,
  })

  // Something still copying from Video: ask again until it lands.
  const arriving = all.some((item) => item.status === "copying")
  const readAgain = items.retry
  React.useEffect(() => {
    if (!arriving) return
    const timer = setInterval(readAgain, ARRIVING_POLL_MS)
    return () => clearInterval(timer)
  }, [arriving, readAgain])

  const enterDraft = (draft: ContentDraft) => {
    // An Archived video has no files left for the editor: its panel is all there is to open (archived-videos.md).
    if (draft.status === "archived") return list.open(draft.id)
    // Opened under Status Draft, the editor's back button returns there.
    const from = stage === "draft" ? { from: "drafts" as const } : {}
    if (draft.kind === "carousel") void navigate({ to: "/admin/video-carousels/$projectId", params: { projectId }, search: { carousel: draft.id, ...from } })
    else if (draft.kind === "thumbnail") void navigate({ to: "/admin/thumbnails/$projectId", params: { projectId }, search: { thumbnail: draft.id } })
    else void navigate({ to: "/admin/video-editor/$projectId", params: { projectId }, search: { video: draft.id, ...from } })
  }
  /** An upload has no editor to go into, so it shows on the right. */
  const enter = (id: string) => {
    const draft = draftById.get(id)
    if (draft) enterDraft(draft)
    else list.open(id)
  }
  const draftActions = useDraftActions({
    work,
    list,
    onOpen: enterDraft,
    onMakeThumbnail: (draft) => void navigate({ to: "/admin/thumbnails/$projectId", params: { projectId }, search: { video: draft.id } }),
    onAnotherLanguage: (draft) =>
      void navigate({ to: "/admin/video-editor/$projectId", params: { projectId }, search: { video: draft.id, panel: "translate" } }),
  })
  const uploadActions = useUploadActions({
    work,
    list,
    drawPin: (id, pinned) => items.setData((now) => (now ? { ...now, items: now.items.map((item) => (item.id === id ? { ...item, pinned } : item)) } : now)),
  })
  const tickedDrafts = drafts.filter((draft) => list.ticked.includes(draft.id))
  const tickedUploads = list.ticked.filter((id) => !draftById.has(id))

  // The walks with a route, for the Map choice (route-map.md). The owner's only: the Maps key is theirs.
  const walks = useLoad(() => (showDrafts && canManage ? loadProjectRoutes(projectId) : Promise.resolve(null)), getRouteErrorMessage, {
    keys: [projectId, showDrafts, canManage],
  })
  const [mapChoice, setMapChoice] = useRememberedChoice("content-walks-map", "off", WALKS_MAP_CHOICES)
  const mapsKey = walks.data?.mapsKey
  const walkRoutes = mapsKey ? (walks.data?.routes ?? []) : []
  const mapShown = mapChoice === "on" && walkRoutes.length > 0

  async function addUpload(mediaUrl: string) {
    dismissErrorToast()
    try {
      await addUploadsToArchive(projectId, [mediaUrl])
      await refresh()
    } catch (failure) {
      showErrorToast(getArchiveErrorMessage(failure))
    }
  }

  const narrowed = Boolean(q || kind || stage)
  const postingCopy = openDraft ? (copiesByOwner.get(draftKey(openDraft))?.[0] ?? null) : null
  const readError = items.error ?? parts.error

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <PageList<ContentRow, ContentSort>
        name="content-project-items"
        list={list}
        rows={shown}
        tabs={<ProjectHeaderLead />}
        search={{ value: search.q ?? "", label: "Search content" }}
        filter={
          <FilterPopover count={archiveFilterCount(search)} onClear={() => setListSearch({ sort: undefined, group: undefined, page: undefined })} save={null}>
            <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
              <FilterRow
                id="archive-filter-sort"
                label="Sort"
                value={search.sort}
                // The order a click on one of List's headings left, which Grid keeps too.
                anyLabel={sort === "changed" && direction === "desc" ? "Newest first" : "As the list's headings"}
                options={showDrafts ? [["views", "Most viewed"], ["biggest", "Biggest first"]] : [["views", "Most viewed"]]}
                onChange={(next) => setListSearch({ sort: next, page: undefined })}
              />
              <FilterRow
                id="archive-filter-group"
                label="Group"
                value={search.group}
                anyLabel="No groups"
                options={[["source", "By Video project"]]}
                onChange={(next) => setListSearch({ group: next, page: undefined })}
              />
            </div>
          </FilterPopover>
        }
        view={
          <>
            <ContentKindMenu value={kind ?? "all"} onPick={pickKind} />
            {showDrafts ? <StatusMenu statuses={CONTENT_STATUSES} value={stage ?? "all"} onPick={pickStage} /> : null}
          </>
        }
        primary={canManage ? <AddMenu projectId={projectId} description={description} open={adding} onOpenChange={setAdding} onUpload={() => setPicking(true)} /> : undefined}
        // The carousel look and the Bin are tabs of the project's ⋮ (Tyler, 27 Nov 2026: "move bin into the
        // tab here instead", then "Merge Carousels into projects").
        projectMenu={
          canManage
            ? {
                extraTabs: [
                  { value: "carousels", label: "Carousels", content: <CarouselLookTab projectId={projectId} /> },
                  {
                    value: "bin",
                    label: items.data?.binCount ? `Bin · ${items.data.binCount}` : "Bin",
                    content: <BinTab projectId={projectId} onChanged={() => void work.run(refresh)} />,
                  },
                ],
              }
            : undefined
        }
        main={{
          key: "name",
          label: "Item",
          cell: (row) => ({
            name: row.name,
            lead: <RowPicture row={row} />,
            children: row.pinned ? <PinnedMark /> : null,
            narrow: `${row.kind} · ${CONTENT_STATUS_LABELS[row.status]}`,
          }),
        }}
        columns={[
          { key: "kind", label: "Type", className: "hidden md:hidden @xl:table-cell", cell: (row) => row.kind },
          { key: "length", label: "Length", className: "hidden md:hidden @2xl:table-cell", cellClassName: "tabular-nums", cell: (row) => row.length },
          // One look for every row's status, an upload's too (Tyler, 16 Dec 2026: "why is the ui different").
          { key: "status", label: "Status", className: "hidden md:hidden @lg:table-cell", cell: (row) => <Chip muted>{CONTENT_STATUS_LABELS[row.status]}</Chip> },
          { key: "changed", label: "Last change", className: "hidden md:hidden @3xl:table-cell", cell: (row) => <When at={row.changed} /> },
        ]}
        sort={sort}
        direction={direction}
        onSort={(column) => {
          toggleSort(column)
          // A heading's order takes over from Filter's.
          if (search.sort) setListSearch({ sort: undefined, page: undefined })
        }}
        usualSort={usualSort}
        onSortReset={resetSort}
        groups={groups.length ? groups : undefined}
        actions={canManage ? (row) => (row.draft ? draftActions.actionsFor(row.draft) : uploadActions.actionsFor(row.item)) : undefined}
        rowIcons={["pin"]}
        bulk={
          canManage
            ? {
                actions: [
                  // Select hides each card's status, so it goes too and Archived shows.
                  ...draftActions.archiveThese(tickedDrafts, () => list.toggleSelecting()),
                  draftActions.deleteThese(tickedDrafts, { ids: tickedUploads, bin: () => binArchiveItems(tickedUploads) }),
                ],
              }
            : null
        }
        onEnter={enter}
        grid={{
          layout,
          onLayout: setLayout,
          columns: CARD_WIDTH,
          card: (row) => (row.draft ? <DraftCardFace draft={row.draft} /> : <ItemCardFace item={row.item} saysStatus={bySource} />),
          drawSwitch: (
            <ListLayoutSwitch
              layout={mapShown ? null : layout}
              onChange={(next) => {
                setMapChoice("off")
                setLayout(next)
              }}
            >
              {/* Once one of its walks has a route. */}
              {walkRoutes.length ? (
                <ListLayoutButton on={mapShown} label="Show the walks on a map" onClick={() => setMapChoice("on")}>
                  <MapIcon className="size-4" />
                </ListLayoutButton>
              ) : null}
            </ListLayoutSwitch>
          ),
        }}
        notice={
          draftActions.making ? (
            <span role="status">Making a video of {draftActions.making}…</span>
          ) : videoIds.length && !sizes.data ? (
            // Why the order did not change yet, or could not (Polish/13 Part 37).
            sizes.error ? <ErrorRow message={sizes.error} onRetry={sizes.retry} /> : "Measuring the videos…"
          ) : undefined
        }
        instead={
          readError && loading ? (
            <ErrorRow message={readError} onRetry={items.error ? items.retry : parts.retry} className="p-4" />
          ) : loading ? (
            <LoadingRow label="Reading the content" />
          ) : mapShown && mapsKey ? (
            <ScrollArea className="min-h-0 flex-1">
              <WalksMap
                routes={walkRoutes}
                mapsKey={mapsKey}
                pickedId={openDraft?.id ?? null}
                // The walk already picked opens its editor, as a picked card or row does.
                onPick={(videoId) => (videoId === openDraft?.id ? enter(videoId) : list.open(videoId))}
              />
            </ScrollArea>
          ) : undefined
        }
        empty={
          stage === "draft" && !q && canManage ? (
            <InView>
              <EmptyLine line={NO_DRAFTS[kind ?? "all"]} action={<EmptyLineButton label="Add" onClick={() => setAdding(true)} />} />
            </InView>
          ) : narrowed ? (
            <NoMatches
              words={q}
              noun="items"
              onClear={() => {
                setLastKind("all")
                setLastStage("all")
                setListSearch({ q: undefined, kind: undefined, stage: undefined, page: undefined })
              }}
            />
          ) : (
            <InView>
              {canManage ? (
                <EmptyLine
                  line={`Nothing in ${projectName} yet. Click Add to create a video or a carousel, or to upload a file.`}
                  action={<EmptyLineButton label="Add" onClick={() => setAdding(true)} />}
                />
              ) : (
                `Nothing in ${projectName} yet.`
              )}
            </InView>
          )
        }
        pager={pager}
      />
    ),
    right: {
      label: "Item",
      showLabel: "Show the item",
      content: openDraft ? (
        <DraftPanel
          projectId={projectId}
          draft={openDraft}
          actions={draftActions}
          work={work}
          onShowDraft={setOpen}
          copy={{ card: postingCopy, loaded: items.data !== null }}
        />
      ) : openItem ? (
        <ArchiveItemPanel key={openItem.id} card={openItem} canManage={canManage} actions={uploadActions} work={work} skip={list.skip} />
      ) : (
        <EmptyRecord
          title="Item"
          icon={<ClapperboardIcon />}
          line={narrowed ? NO_MATCH_LINE : sorted.length ? "Click an item to see it here." : "What you add shows here."}
          loading={loading || sorted.length > 0}
          hideLabel="Hide the item"
        />
      ),
    },
    windows: canManage ? <MediaPicker open={picking} onOpenChange={setPicking} onSelectMedia={(url) => void addUpload(url)} showVideos /> : null,
  })
}

/** What Status Draft says with none, by the kind picked. */
const NO_DRAFTS: Record<(typeof KIND_CHOICES)[number], string> = {
  all: "No drafts yet. Click Add, then Create video or Create carousel, to make one.",
  video: "No video drafts yet. Click Add, then Create video, to make one.",
  short: "No short drafts yet. Click Add, then Create video, and pick 9:16 to make one.",
  carousel: "No carousel drafts yet. Click Add, then Create carousel, to make one.",
  picture: "No thumbnail drafts yet. Click Add, then Create thumbnail, to make one.",
}

/** A row's small picture, a drawn slide, or its kind's icon, in one box so every name starts in one place (Polish/18 Part 3). */
function RowPicture({ row }: { row: ContentRow }) {
  const Icon = row.draft ? DRAFT_ICONS[row.draft.kind] : ITEM_ICONS[row.item.kind]
  const url = row.draft ? row.draft.thumbnailUrl : row.item.coverUrl
  return (
    <span className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded">
      {url ? (
        <CoverImage src={url} className="size-6 object-cover" fallback={<Icon className="size-4 text-muted-foreground" />} />
      ) : row.draft?.kind === "carousel" && row.draft.cover ? (
        <DraftPicture draft={row.draft} iconClassName="size-4" />
      ) : (
        <Icon className="size-4 text-muted-foreground" />
      )}
    </span>
  )
}

function draftRow(draft: ContentDraft, copies: ArchiveCard[]): ContentRow {
  return {
    id: draft.id,
    name: draft.name,
    kind: DRAFT_KIND_LABELS[draft.kind],
    length: draftMeasure(draft),
    order: draft.kind === "video" ? [0, draft.durationMs] : draft.kind === "carousel" ? [1, draft.slides] : [3, 0],
    status: draft.status,
    changed: draft.updatedAt,
    views: copies.reduce((sum, copy) => sum + copy.views, 0),
    pinned: false,
    draft,
  }
}

function itemRow(item: ArchiveCard): ContentRow {
  return {
    id: item.id,
    name: item.title || "Untitled",
    kind: ARCHIVE_KIND_LABELS[item.kind],
    length: itemMeasure(item),
    order: item.kind === "video" ? [0, item.durationMs ?? 0] : item.kind === "carousel" ? [1, item.slides] : [2, item.fileSize],
    status: archiveItemStatus(item),
    changed: item.createdAt,
    views: item.views,
    pinned: item.pinned,
    item,
  }
}

/** Shorts are the tall videos and Videos the rest, finished or not (09-one-list-no-archive Part 1). */
function itemFitsKind(item: ArchiveCard, kind: ContentKind | undefined): boolean {
  if (!kind) return true
  if (kind === "short" || kind === "video") return item.kind === "video" && (kind === "short") === (item.aspect === SHORT_ASPECT)
  return item.kind === kind
}

/** Thumbnails show on All content and Images (Tyler, 3 Dec 2026, "Yes, list them there"). */
function draftFitsKind(draft: ContentDraft, kind: ContentKind | undefined): boolean {
  if (!kind) return true
  if (draft.kind === "video") return (kind === "short" || kind === "video") && (kind === "short") === (draft.aspect === SHORT_ASPECT)
  return draft.kind === "thumbnail" ? kind === "picture" : kind === "carousel"
}

/** The Video project an item came from. Uploads go under "No Video project". */
const sourceOf = (item: ArchiveCard) => item.videoProjectName || "No Video project"

/** A draft's key, as its posting copies name it: `video:<id>`, `carousel:<id>` or `thumbnail:<id>`. */
function draftKey(draft: ContentDraft): string {
  return `${draft.kind}:${draft.id}`
}

/** Each video's and carousel's posting copies by its key, wide ones first. */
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
