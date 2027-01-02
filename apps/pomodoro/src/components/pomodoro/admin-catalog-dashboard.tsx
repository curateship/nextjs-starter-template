import * as React from "react"
import {
  ArrowUpDownIcon,
  CreativeCommonsIcon,
  ExternalLinkIcon,
  EyeIcon,
  EyeOffIcon,
  FileIcon,
  FilmIcon,
  HourglassIcon,
  ImageIcon,
  ImportIcon,
  LinkIcon,
  Loader2Icon,
  LockIcon,
  LockOpenIcon,
  MusicIcon,
  NotebookPenIcon,
  PaletteIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  ShapesIcon,
  SparklesIcon,
  TagIcon,
  TextIcon,
  UploadIcon,
  UsersIcon,
  Volume2Icon,
} from "lucide-react"

import {
  CATALOG_WORDS,
  FILE_RULES,
  fileProblem,
  NewCatalogView,
  PixabayImportView,
  YoutubeClipView,
} from "@/components/pomodoro/flowfly/catalog-forms"
import { useFlowflyTab } from "@/components/pomodoro/flowfly/flowfly-context"
import { renameAction } from "@/components/pomodoro/flowfly/flowfly-forms"
import { deletesOf, FlowflyList, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import { DateFact, DayOf, Fact, FlowflyRecord } from "@/components/pomodoro/flowfly/flowfly-record"
import { MediaPreview, MediaThumb } from "@/components/pomodoro/flowfly/media-preview"
import { TagsField } from "@/components/pomodoro/tags-field"
import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { FoldingMenu, MenuAction } from "@/components/shared/folding-menu"
import { PropertyBoxRow, PropertyMenuRow } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import type { RecordAction } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT, StatusLabel } from "@/components/shared/status-label"
import { ChoiceCell } from "@/components/shared/table-cells"
import { FieldLabel } from "@/components/ui/field-label"
import { Slider } from "@/components/ui/slider"
import {
  createCatalogDraftsFromFiles,
  deleteCatalogItems,
  getCatalogAdminErrorMessage,
  loadCatalogItem,
  reorderCatalog,
  saveCatalogItem,
  setCatalogLocked,
  setCatalogStatus,
  uploadCatalogSource,
  type AdminCatalogRow,
  type CatalogBulkResult,
  type CatalogItemPayload,
} from "@/lib/api/pomodoro/admin-catalog"
import type { BulkChange } from "@/lib/bulk-change"
import { plural } from "@/lib/format/plural"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import {
  CATALOG_BULK_ACCEPT,
  CATALOG_BULK_MAX,
  CATALOG_ACCEPT,
  CATALOG_DESCRIPTORS,
  CATALOG_LICENCES,
  DESCRIPTOR_LABELS,
  formatClock,
  type CatalogKind,
  type CatalogSortColumn,
} from "@/lib/pomodoro/admin-catalog"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"
import { waitsForPixabayFile } from "@/lib/pomodoro/pixabay-links"
import { usePreviewAudio } from "@/lib/pomodoro/use-preview-audio"
import { isYoutubeClipImport } from "@/lib/pomodoro/youtube-links"
import { showErrorToast } from "@/lib/toast/error-toast"

type Status = "draft" | "live"
type Access = "free" | "pro"
const STATUSES = [
  { value: "live", label: "Live" },
  { value: "draft", label: "Draft" },
] as const
const ACCESS = [
  { value: "free", label: "Free" },
  { value: "pro", label: "Pro" },
] as const
const accessOf = (row: AdminCatalogRow): Access => (row.locked ? "pro" : "free")

/** The server's answer as the shared list counts it. */
const changed = (result: CatalogBulkResult, reason: string): BulkChange => ({
  done: result.changed,
  same: result.same,
  kept: result.skipped.map((id) => ({ id, reason })),
})
const setStatus = async (ids: readonly string[], status: Status) =>
  changed(await setCatalogStatus([...ids], status), status === "live" ? "it has no picture or file yet" : "it is already gone")
const setAccess = async (ids: readonly string[], access: Access) =>
  changed(await setCatalogLocked([...ids], access === "pro"), "it is already gone")

/** What is saved over when one line changes. The item is read again first, so a line never puts an older one back. */
async function saveOver(id: string, patch: Partial<CatalogItemPayload>) {
  const item = await loadCatalogItem(id)
  await saveCatalogItem({
    id,
    kind: item.kind as CatalogKind,
    label: item.label,
    hint: item.hint,
    descriptor: item.descriptor,
    locked: item.locked,
    status: item.status,
    tags: item.tags,
    volume: item.volume,
    artist: item.artist,
    sourceUrl: item.sourceUrl,
    licence: item.licence,
    licenceNote: item.licenceNote,
    source: null,
    ...patch,
  })
}

/**
 * Library → Backgrounds and Library → Sounds, one component for both (Tyler,
 * 13 Nov 2026: "the backgrounds, sound, ai generations and members upload can
 * be in one dashboard. We just need filtering and tabs to seperate them").
 * Backgrounds start as a grid of pictures, Sounds are always a list. In
 * members' order, unfiltered and on one page, rows drag into the order members
 * see. See `workspace/docs/catalog-admin.md`.
 */
export function AdminCatalogDashboard({ kind, data }: { kind: CatalogKind; data: FlowflyDataOf<"backgrounds" | "sounds"> }) {
  const words = CATALOG_WORDS[kind]
  const tab = kind === "theme" ? "backgrounds" : "sounds"
  const { search, adding, onAdding } = useFlowflyTab()
  const setListSearch = useListSearchNavigate()
  const state = useFlowflyList<AdminCatalogRow>({
    noun: words,
    rows: data.list.rows,
    nameOf: (row) => row.label,
    read: (id) => loadFlowflyRow(tab, id, kind),
    describeError: getCatalogAdminErrorMessage,
  })
  const { list, work } = state
  const deletes = deletesOf(state, {
    run: deleteCatalogItems,
    kept: "it is already gone",
    describe: (rows, count) => describeDeletion(rows, count, kind),
  })

  // One save at a time: two lines changed quickly each read what the other saved.
  const last = React.useRef<Promise<unknown>>(Promise.resolve())
  const save = (row: AdminCatalogRow, patch: Partial<CatalogItemPayload>) => {
    const next = last.current.catch(() => undefined).then(() => saveOver(row.id, patch))
    last.current = next
    return next
  }
  const set = (row: AdminCatalogRow, patch: Partial<CatalogItemPayload>) => work.act(row.id, () => save(row, patch))
  const changeStatus = (ids: readonly string[], status: Status) => work.run(() => list.changeMany(ids, () => setStatus(ids, status)))
  const changeAccess = (ids: readonly string[], access: Access) => work.run(() => list.changeMany(ids, () => setAccess(ids, access)))

  // Replace file: one hidden picker for whichever row asked.
  const replacing = React.useRef<AdminCatalogRow | null>(null)
  const replaceInput = React.useRef<HTMLInputElement>(null)
  const [sending, setSending] = React.useState<string | null>(null)
  const replaceFile = async (row: AdminCatalogRow, file: File) => {
    setSending(row.id)
    try {
      const problem = await fileProblem(kind, file)
      if (problem) return showErrorToast(problem)
      const stored = await uploadCatalogSource(file)
      await work.work(row.id, () => save(row, { source: { path: stored.path, kind: stored.kind } }))
    } catch (error) {
      showErrorToast(getCatalogAdminErrorMessage(error))
    } finally {
      setSending(null)
    }
  }

  const severalInput = React.useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = React.useState(false)
  const uploadSeveral = async (files: File[]) => {
    if (files.length > CATALOG_BULK_MAX) return showErrorToast(`Choose up to ${CATALOG_BULK_MAX} files at a time.`)
    setUploading(true)
    const stored: Parameters<typeof createCatalogDraftsFromFiles>[1] = []
    let refused = 0
    let failed = 0
    try {
      for (const file of files) {
        if (await fileProblem(kind, file)) {
          refused += 1
          continue
        }
        try {
          stored.push({ name: file.name, ...(await uploadCatalogSource(file)) })
        } catch {
          failed += 1
        }
      }
      if (stored.length) await createCatalogDraftsFromFiles(kind, stored)
      if (refused || failed)
        showErrorToast(
          [
            `${stored.length} ${plural(stored.length, `${words.one} added as a draft`, `${words.many} added as drafts`)}.`,
            refused ? `${refused} ${plural(refused, "was", "were")} not 2 to 5 minutes long.` : null,
            failed ? `${failed} could not be sent.` : null,
          ]
            .filter(Boolean)
            .join(" ")
        )
      await work.refresh()
    } catch (error) {
      showErrorToast(getCatalogAdminErrorMessage(error))
    } finally {
      setUploading(false)
    }
  }

  const [importing, setImporting] = React.useState<"pixabay" | "youtube" | null>(null)
  const [newOpen, setNewOpen] = React.useState(false)
  const preview = usePreviewAudio()
  const playing = (row: AdminCatalogRow) =>
    preview.playing && preview.previewing?.type === "curated" && preview.previewing.key === row.key

  const actionsOf = (row: AdminCatalogRow): RecordAction[] => {
    const live = row.status === "live"
    return [
      {
        tick: "live",
        label: live ? "Back to draft" : "Make live",
        icon: live ? EyeOffIcon : EyeIcon,
        primary: !live,
        act: () => void changeStatus([row.id], live ? "draft" : "live"),
      },
      ...(kind === "sound" && row.fileUrl
        ? [
            {
              tick: "play",
              label: playing(row) ? "Stop" : "Play",
              icon: playing(row) ? PauseIcon : PlayIcon,
              act: () => preview.toggle({ type: "curated" as const, key: row.key, url: row.fileUrl ?? "" }),
            },
          ]
        : []),
      {
        tick: "file",
        label: "Replace file",
        short: "File",
        icon: UploadIcon,
        busy: sending === row.id,
        act: () => {
          replacing.current = row
          replaceInput.current?.click()
        },
      },
      ...(waitsForPixabayFile(row) && row.sourceUrl
        ? [
            {
              tick: "pixabay",
              label: "Open on Pixabay",
              short: "Pixabay",
              icon: ExternalLinkIcon,
              href: row.sourceUrl,
            },
          ]
        : []),
      renameAction({
        name: row.label,
        noun: words.one,
        max: 60,
        save: (label) => work.work(row.id, () => save(row, { label })),
        describeError: getCatalogAdminErrorMessage,
      }),
      deletes.one(row),
    ]
  }

  const filtered = Boolean(search.q || search.status || search.access || search.tag)
  const inMembersOrder = !search.sort || (search.sort === "position" && search.direction !== "desc")
  const canDrag = inMembersOrder && !filtered && data.list.total <= data.pageSize
  const opened = async (id: string) => {
    await work.refresh()
    list.open(id)
  }

  return (
    <>
      <FlowflyList<AdminCatalogRow, CatalogSortColumn>
        state={state}
        title={kind === "sound" ? "Sound" : "Background"}
        icon={kind === "sound" ? MusicIcon : ImageIcon}
        total={data.list.total}
        pageSize={data.pageSize}
        searchLabel={`Search ${words.many} by name`}
        filters={[
          { key: "status", label: "Status", options: STATUSES },
          { key: "access", label: "Free or Pro", options: ACCESS },
          ...(data.tags.length ? [{ key: "tag" as const, label: "Tag", options: data.tags.map((tag) => ({ value: tag, label: tag })) }] : []),
        ]}
        words={["position", "name", "status", "access"]}
        onOrder={
          canDrag
            ? async (ids) => {
                const saved = await work.run(async () => {
                  await reorderCatalog(kind, ids)
                  await work.refresh()
                })
                return saved !== false
              }
            : undefined
        }
        menuItems={
          canDrag
            ? undefined
            : [
                {
                  label: "Show members' order",
                  icon: <ArrowUpDownIcon />,
                  onClick: () =>
                    setListSearch({
                      q: undefined,
                      status: undefined,
                      access: undefined,
                      tag: undefined,
                      sort: undefined,
                      direction: undefined,
                      page: undefined,
                    }),
                },
              ]
        }
        primary={
          <FoldingMenu
            label={`New ${words.one}`}
            fit
            open={newOpen}
            onOpenChange={setNewOpen}
            trigger={
              <DashboardToolbarButton type="button" aria-label={`New ${words.one}`} disabled={uploading}>
                {uploading ? <Loader2Icon className="size-4 animate-spin" /> : <PlusIcon className="size-4" />}
                <span className="@max-3xl:sr-only">{`New ${words.one}`}</span>
              </DashboardToolbarButton>
            }
          >
            <MenuAction
              icon={<PlusIcon />}
              onClick={() => {
                setNewOpen(false)
                onAdding(tab)
              }}
            >
              {`New ${words.one}`}
            </MenuAction>
            <MenuAction
              icon={<UploadIcon />}
              onClick={() => {
                setNewOpen(false)
                severalInput.current?.click()
              }}
            >
              Upload several
            </MenuAction>
            <MenuAction
              icon={<ImportIcon />}
              onClick={() => {
                setNewOpen(false)
                setImporting("pixabay")
              }}
            >
              Import Pixabay links
            </MenuAction>
            {kind === "theme" ? (
              <MenuAction
                icon={<FilmIcon />}
                onClick={() => {
                  setNewOpen(false)
                  setImporting("youtube")
                }}
              >
                Import a YouTube video
              </MenuAction>
            ) : null}
          </FoldingMenu>
        }
        grid={
          kind === "theme"
            ? {
                layout: search.layout === "list" ? "list" : "grid",
                onLayout: (next) => setListSearch({ layout: next === "list" ? "list" : undefined }),
                card: (row) => <CatalogCard row={row} />,
              }
            : undefined
        }
        main={{
          key: "name",
          label: "Name",
          cell: (row) => ({
            lead: <MediaThumb kind={kind === "sound" ? "audio" : "image"} url={row.pictureUrl} seed={row.key} />,
            name: row.label,
            line: rowLine(row),
          }),
        }}
        columns={[
          {
            key: "status",
            label: "Status",
            cell: (row) => (
              <ChoiceCell<Status>
                label={`Status of ${row.label}`}
                value={row.status}
                options={[...STATUSES]}
                onPick={(next) => changeStatus([row.id], next)}
              >
                {(value) => <StatusLabel tone={value === "live" ? "live" : "quiet"}>{value === "live" ? "Live" : "Draft"}</StatusLabel>}
              </ChoiceCell>
            ),
          },
          {
            key: "access",
            label: "Free or Pro",
            className: "hidden md:hidden @xl:table-cell",
            cell: (row) => (
              <ChoiceCell<Access>
                label={`Free or Pro for ${row.label}`}
                value={accessOf(row)}
                options={[...ACCESS]}
                onPick={(next) => changeAccess([row.id], next)}
              >
                {(value) => (value === "pro" ? "Pro" : "Free")}
              </ChoiceCell>
            ),
          },
          { key: "chosen", label: "Chosen by", className: "hidden md:hidden @3xl:table-cell", cell: (row) => chosenBy(row) },
          { key: "added", label: "Created", className: "hidden md:hidden @5xl:table-cell", cell: (row) => <DayOf value={row.createdAt} /> },
        ]}
        actions={actionsOf}
        rowIcons={["play"]}
        bulk={{
          actions: [
            { tick: "live", label: "Make live", icon: EyeIcon, act: () => void changeStatus(list.ticked, "live") },
            { tick: "draft", label: "Back to draft", icon: EyeOffIcon, act: () => void changeStatus(list.ticked, "draft") },
            { tick: "free", label: "Free", icon: LockOpenIcon, act: () => void changeAccess(list.ticked, "free") },
            { tick: "pro", label: "Pro", icon: LockIcon, act: () => void changeAccess(list.ticked, "pro") },
            deletes.ticked(),
          ],
        }}
        record={(row) => (
          <CatalogRecord
            key={row.id}
            kind={kind}
            row={row}
            tags={data.tags}
            actions={actionsOf(row)}
            save={(patch) => set(row, patch)}
            onStatus={(next) => void changeStatus([row.id], next)}
            onAccess={(next) => void changeAccess([row.id], next)}
            onRename={async (label) => {
              try {
                await work.work(row.id, () => save(row, { label }))
              } catch (error) {
                showErrorToast(getCatalogAdminErrorMessage(error))
                throw error
              }
            }}
          />
        )}
        empty={`No ${words.many} yet.`}
      />
      <input
        ref={severalInput}
        type="file"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-label={`Upload several ${words.many}`}
        accept={CATALOG_BULK_ACCEPT[kind]}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? [])
          event.target.value = ""
          if (files.length) void uploadSeveral(files)
        }}
      />
      <input
        ref={replaceInput}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-label="Replace file"
        accept={CATALOG_ACCEPT[kind]}
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ""
          if (file && replacing.current) void replaceFile(replacing.current, file)
        }}
      />
      {adding === tab ? (
        <ViewDropdown
          label={`New ${words.one}`}
          onClose={() => onAdding(null)}
          view={(dropdown) => <NewCatalogView kind={kind} onCreated={opened} dropdown={dropdown} />}
        />
      ) : null}
      {importing ? (
        <ViewDropdown
          key={importing}
          label={importing === "pixabay" ? "Import Pixabay links" : "Import a YouTube video"}
          onClose={() => setImporting(null)}
          view={(dropdown) =>
            importing === "pixabay" ? (
              <PixabayImportView kind={kind} onImported={work.refresh} dropdown={dropdown} />
            ) : (
              <YoutubeClipView onImported={work.refresh} dropdown={dropdown} />
            )
          }
        />
      ) : null}
    </>
  )
}

/** A background's card: its picture, then its name and whether members see it. Pointed at, its video plays. */
function CatalogCard({ row }: { row: AdminCatalogRow }) {
  return (
    <>
      <span className="block aspect-video overflow-hidden rounded-md bg-muted">
        <CardPicture row={row} />
      </span>
      <span className="flex min-w-0 items-center gap-2 px-0.5">
        <span className="min-w-0 flex-1 truncate text-sm">{row.label}</span>
        <StatusLabel tone={row.status === "live" ? "live" : "quiet"}>{row.status === "live" ? "Live" : "Draft"}</StatusLabel>
      </span>
    </>
  )
}

/** The video plays muted while it is pointed at, and goes back to its still when the pointer leaves. */
function CardPicture({ row }: { row: AdminCatalogRow }) {
  const video = React.useRef<HTMLVideoElement>(null)
  if (!row.fileUrl) return row.pictureUrl ? <img src={row.pictureUrl} alt="" className="size-full object-cover" /> : null
  return (
    <video
      ref={video}
      src={row.fileUrl}
      poster={row.pictureUrl ?? undefined}
      muted
      loop
      playsInline
      preload="none"
      aria-hidden
      className="size-full object-cover"
      onPointerEnter={() => void video.current?.play().catch(() => {})}
      onPointerLeave={() => {
        const film = video.current
        if (!film) return
        film.pause()
        film.currentTime = 0
        film.load()
      }}
    />
  )
}

const chosenBy = (row: AdminCatalogRow) =>
  [
    `${row.personalCount.toLocaleString()} ${plural(row.personalCount, "person", "people")}`,
    row.roomCount ? `${row.roomCount.toLocaleString()} open ${plural(row.roomCount, "room", "rooms")}` : null,
  ]
    .filter(Boolean)
    .join(", ")

function describeDeletion(rows: readonly AdminCatalogRow[], count: number, kind: CatalogKind) {
  const people = rows.reduce((sum, row) => sum + row.personalCount, 0)
  const openRooms = rows.reduce((sum, row) => sum + row.roomCount, 0)
  const fallback = kind === "sound" ? "silence" : "the default background, Lofi girl"
  const using =
    people || openRooms
      ? `${people.toLocaleString()} ${plural(people, "person has", "people have")} ${plural(count, "it", "them")} in their personal room and ${openRooms.toLocaleString()} open ${plural(openRooms, "room uses", "rooms use")} ${plural(count, "it", "them")}. They get ${fallback} instead.`
      : `Nobody has ${plural(count, "it", "any of them")} in a room right now.`
  return `${using} ${plural(count, "Its", "Their")} uploaded files are removed. This can't be undone.`
}

/** "Ambient · 3:05 · rain, night · Needs the file from Pixabay". */
const rowLine = (row: AdminCatalogRow) =>
  [
    DESCRIPTOR_LABELS[row.descriptor] ?? row.descriptor,
    row.durationSeconds ? formatClock(row.durationSeconds) : null,
    row.tags.length ? row.tags.join(", ") : null,
    fileTrouble(row)?.short,
    missesLicence(row) ? "No licence" : null,
  ]
    .filter(Boolean)
    .join(" · ")

const missesLicence = (row: AdminCatalogRow) => row.status === "live" && !row.licence

/** What the worker is doing with a new file, or what went wrong with it. `short` is for the row, `long` for the record. */
function fileTrouble(row: AdminCatalogRow): { short: string; long: string } | null {
  if (row.fileStatus === "queued" || row.fileStatus === "processing") {
    if (!row.importUrl) return { short: "Preparing the file", long: "A new file is being prepared. The current one stays until it is ready." }
    return isYoutubeClipImport(row.importUrl)
      ? { short: "Fetching from YouTube", long: "Fetching the video from YouTube. The file, name and channel arrive within a minute or two." }
      : { short: "Fetching from Pixabay", long: "Fetching from Pixabay. The picture, artist and tags arrive within a minute or two." }
  }
  if (row.fileStatus === "failed")
    return { short: "File refused", long: `The last file was refused: ${row.fileError ?? "it could not be prepared."}` }
  if (waitsForPixabayFile(row))
    return {
      short: "Needs the file from Pixabay",
      long: "Needs the file from Pixabay. Download the MP3 from its page, then add it with Replace file.",
    }
  return null
}

/** One background or sound: the file itself, then every detail and credit, each line saving itself. */
function CatalogRecord({
  kind,
  row,
  tags,
  actions,
  save,
  onStatus,
  onAccess,
  onRename,
}: {
  kind: CatalogKind
  row: AdminCatalogRow
  /** Tags already used on this kind, offered under the field. */
  tags: string[]
  actions: RecordAction[]
  save: (patch: Partial<CatalogItemPayload>) => void
  onStatus: (next: Status) => void
  onAccess: (next: Access) => void
  onRename: (name: string) => Promise<void>
}) {
  const live = row.status === "live"
  const trouble = fileTrouble(row)
  const unlicensed = missesLicence(row)
  const licence = CATALOG_LICENCES.find((each) => each.value === row.licence)?.label ?? row.licence
  const waiting = Boolean(trouble) || unlicensed
  return (
    <FlowflyRecord
      kind={kind === "sound" ? "sound" : "background"}
      noun={CATALOG_WORDS[kind].one}
      avatar={kind === "sound" ? <MusicIcon aria-hidden /> : <ImageIcon aria-hidden />}
      title={row.label}
      line={row.hint || (DESCRIPTOR_LABELS[row.descriptor] ?? row.descriptor)}
      status={{ label: live ? "Live" : "Draft", dot: STATUS_DOT[waiting ? "waiting" : live ? "live" : "quiet"] }}
      media={
        <MediaPreview
          kind={kind === "sound" ? "audio" : "video"}
          url={row.fileUrl}
          poster={row.pictureUrl}
          name={row.label}
          seed={row.key}
          missing={kind === "sound" ? "No file yet." : "No picture yet."}
        />
      }
      defaults={["live"]}
      actions={actions}
      onRename={onRename}
      cards={
        <>
          {trouble ? <RecordNotice>{trouble.long}</RecordNotice> : null}
          {unlicensed ? <RecordNotice>Members can see this, and it has no licence.</RecordNotice> : null}
        </>
      }
    >
      <PropertyMenuRow
        icon={live ? <EyeIcon /> : <EyeOffIcon />}
        label="Status"
        tip="A draft is seen only here. Anybody using it falls back to the default until it is live again."
        value={live ? "Live" : "Draft"}
        options={[...STATUSES]}
        selected={row.status}
        onPick={(next) => onStatus(next as Status)}
      />
      <PropertyMenuRow
        icon={<SparklesIcon />}
        label="Free or Pro"
        tip="Making something Pro does not take it from a free member who already has it. It is checked the next time they pick."
        value={row.locked ? "Pro" : "Free"}
        options={[...ACCESS]}
        selected={accessOf(row)}
        onPick={(next) => onAccess(next as Access)}
      />
      <PropertyTextRow
        icon={<TextIcon />}
        label="Hint"
        tip="One short line under the name on the card."
        value={row.hint}
        maxLength={120}
        onCommit={(hint) => save({ hint })}
      />
      <TagsRow row={row} tags={tags} onSave={(next) => save({ tags: next })} />
      <PropertyMenuRow
        icon={<ShapesIcon />}
        label="Type"
        value={DESCRIPTOR_LABELS[row.descriptor] ?? row.descriptor}
        options={CATALOG_DESCRIPTORS[kind].map((value) => ({ value, label: DESCRIPTOR_LABELS[value] }))}
        selected={row.descriptor}
        onPick={(descriptor) => save({ descriptor })}
      />
      <Fact
        icon={<FileIcon />}
        label="File"
        tip={FILE_RULES[kind]}
        value={row.fileUrl ? (kind === "sound" ? "A sound" : "A video") : row.pictureUrl ? "A picture" : null}
      />
      {row.durationSeconds ? <Fact icon={<HourglassIcon />} label="Length" value={formatClock(row.durationSeconds)} /> : null}
      {kind === "sound" ? <VolumeRow volume={row.volume} onSave={(volume) => save({ volume })} /> : null}
      <PropertyTextRow icon={<PaletteIcon />} label="Artist" value={row.artist ?? ""} maxLength={120} onCommit={(artist) => save({ artist: artist || null })} />
      <PropertyTextRow
        icon={<LinkIcon />}
        label="Source link"
        value={row.sourceUrl ?? ""}
        placeholder="https://"
        inputMode="url"
        maxLength={500}
        onCommit={(sourceUrl) => save({ sourceUrl: sourceUrl || null })}
      />
      <PropertyMenuRow
        icon={<CreativeCommonsIcon />}
        label="Licence"
        value={licence ?? "None"}
        tone={licence ? "plain" : unlicensed ? "missing" : "empty"}
        options={[{ value: "none", label: "None" }, ...CATALOG_LICENCES]}
        selected={row.licence ?? "none"}
        onPick={(next) => save({ licence: next === "none" ? null : next })}
      />
      <PropertyTextRow
        icon={<NotebookPenIcon />}
        label="Licence note"
        value={row.licenceNote ?? ""}
        multiline
        maxLength={300}
        onCommit={(licenceNote) => save({ licenceNote: licenceNote || null })}
      />
      <Fact icon={<UsersIcon />} label="Chosen by" value={chosenBy(row)} />
      <DateFact value={row.createdAt} />
    </FlowflyRecord>
  )
}

/** Words separated by commas, saved as the box shuts. */
function TagsRow({ row, tags, onSave }: { row: AdminCatalogRow; tags: string[]; onSave: (tags: string[]) => void }) {
  const was = row.tags.join(", ")
  const [draft, setDraft] = React.useState(was)
  const id = React.useId()
  return (
    <PropertyBoxRow
      icon={<TagIcon />}
      label="Tags"
      value={was || "None"}
      tone={was ? "plain" : "empty"}
      onOpenChange={(open) => {
        if (open) setDraft(was)
        else if (draft !== was) onSave(draft.split(",").map((tag) => tag.trim()).filter(Boolean))
      }}
    >
      <TagsField
        id={id}
        hint="Members filter sounds and backgrounds by these words, and tick them to shuffle. Separate them with commas, up to eight."
        value={draft}
        onChange={setDraft}
        knownTags={tags}
      />
    </PropertyBoxRow>
  )
}

/** How loud a sound starts, saved as the box shuts. */
function VolumeRow({ volume, onSave }: { volume: number; onSave: (volume: number) => void }) {
  const [draft, setDraft] = React.useState(volume)
  const id = React.useId()
  return (
    <PropertyBoxRow
      icon={<Volume2Icon />}
      label="Starting volume"
      value={`${volume}%`}
      onOpenChange={(open) => {
        if (open) setDraft(volume)
        else if (draft !== volume) onSave(draft)
      }}
    >
      <div className="grid gap-3">
        <FieldLabel
          htmlFor={id}
          hint="Multiplied into each member's own volume, so a loud track starts quieter. Their slider still shows what they set."
        >
          {`Starting volume, ${draft}%`}
        </FieldLabel>
        <Slider id={id} min={10} max={100} step={5} value={[draft]} onValueChange={([next]) => setDraft(next ?? 100)} />
      </div>
    </PropertyBoxRow>
  )
}
