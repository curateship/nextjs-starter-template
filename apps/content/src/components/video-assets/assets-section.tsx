import * as React from "react"
import { PlusIcon, ShirtIcon, UserRoundIcon } from "lucide-react"

import { CARD_NAME } from "@/components/content-app/content-layout"
import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { useListFilters } from "@/components/content-app/list-filters"
import { WaitingMiddle } from "@/components/content-app/list-header"
import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import { ImageUpload } from "@/components/shared/image-upload"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import type { RecordAction } from "@/components/shared/record-footer"
import { StatusLabel } from "@/components/shared/status-label"
import { useListLayout } from "@/components/shared/three-panel/list-cards"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { ActorRecord } from "@/components/video-assets/actor-record"
import { ExtraRecord } from "@/components/video-assets/extra-record"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { CoverImage } from "@/components/viral/cover-image"
import { createActor, deleteActors, DEFAULT_IMAGE_MODEL, getActorErrorMessage, listActors, type ActorItem } from "@/lib/api/video/actors"
import { createExtra, deleteExtras, getExtraErrorMessage, listExtras, type ExtraItem } from "@/lib/api/video/extras"
import { listProjects } from "@/lib/api/video/projects"
import { deleteEach } from "@/lib/content-app/delete-each"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { useOpenRecord } from "@/lib/nav/list-search"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { ACTOR_STATUS_LABELS } from "@/lib/video/asset-factories"
import { ASSET_DRAW_CENTS, assetKindLabel, assetKindOne, extraKindOf, type AssetKind } from "@/lib/video/assets"
import { formatCents } from "@/lib/video/project-spend"

/** One row or card of the list: an actor or an extra, drawn the same way. */
type AssetCard = {
  id: string
  name: string
  imageUrl: string
  /** Under the name: an actor's status and how many images it has, or what an extra is described as. */
  line: string
  status: ActorItem["status"] | null
  images: number | null
  search: string
  addedAt: string
}

const COLUMNS = ["name", "about", "status", "images", "added"] as const
type Column = (typeof COLUMNS)[number]
/** One of a kind, as the right panel is called: "Actor", "Hair look". */
const named = (one: string) => one[0].toUpperCase() + one.slice(1)
const directionFor = (column: Column) => (column === "images" || column === "added" ? "desc" : "asc")

type AssetsSearch = { q?: string; open?: string; page?: number; size?: number; actor?: ActorItem["status"] }

/** Where this browser keeps Assets' Grid or List. */
const ASSETS_LAYOUT_KEY = "content-assets-layout"

/**
 * Assets (`workspace/docs/assets.md`; Tyler, 28 Nov 2026: "Merge actor to
 * project. Change "Actor" to "Assets""): the actors, and the clothing,
 * backdrops, props and hair looks they are dressed and placed with. It was
 * the Actors page in the left menu. Every asset is shared by every project,
 * so the same list shows on the Projects dashboard's Assets row and on each
 * project's Assets tab.
 *
 * - **Middle:** the kind's images as cards, or as rows, in the shared list.
 *   `tabs` is what the header starts with: the five kinds as tabs on the
 *   dashboard, the project's controls and a kind dropdown on a project.
 * - **Right:** the card picked (`?open=`), the first one on arrival, saving
 *   itself as it is typed (`ActorRecord`, `ExtraRecord`).
 * - **New** is a dropdown asking for a name, a description and, if wanted, a
 *   image from Media: an actor's reference photo, or an extra's own image,
 *   which then costs nothing. The new one opens on the right.
 *
 * It reads its own lists, as Voices and Accounts do on a project's page, so
 * the Projects dashboard reads nothing for it until it shows.
 */
export function AssetsSection({
  kind,
  search,
  frame,
  tabs,
}: {
  kind: AssetKind
  search: AssetsSearch
  frame: CrmFrame
  tabs: React.ReactNode
}) {
  // Read when Assets shows, and kept for the next visit, so a switch between kinds or back to Assets
  // draws at once with every change made since.
  const read = useLoad(loadAssets, getActorErrorMessage, { remember: "content-assets" })
  if (!read.data) {
    const one = assetKindOne(kind)
    return frame({
      ids: [],
      middle: <WaitingMiddle tabs={tabs} reopen={`Show the ${one}`} label="Reading your assets" error={read.error} onRetry={read.retry} />,
      right: {
        label: named(one),
        showLabel: `Show the ${one}`,
        content: <EmptyRecord title={named(one)} icon={null} line="" loading hideLabel={`Hide the ${one}`} />,
      },
    })
  }
  return <AssetsList kind={kind} data={read.data} setData={read.setData} search={search} frame={frame} tabs={tabs} />
}

type AssetsData = Awaited<ReturnType<typeof loadAssets>>

async function loadAssets() {
  const [actors, extras, projects] = await Promise.all([listActors(), listExtras(), listProjects({ pageSize: 100 })])
  return { actors: actors.actors, extras: extras.extras, projects: projects.projects }
}

function AssetsList({
  kind,
  data,
  setData,
  search,
  frame,
  tabs,
}: {
  kind: AssetKind
  data: AssetsData
  setData: React.Dispatch<React.SetStateAction<AssetsData | null>>
  search: AssetsSearch
  frame: CrmFrame
  tabs: React.ReactNode
}) {
  const { actors, extras, projects } = data
  const setActors = (change: (current: ActorItem[]) => ActorItem[]) =>
    setData((current) => (current ? { ...current, actors: change(current.actors) } : current))
  const setExtras = (change: (current: ExtraItem[]) => ExtraItem[]) =>
    setData((current) => (current ? { ...current, extras: change(current.extras) } : current))
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const extraKind = extraKindOf(kind)
  // Filter's Status, which only actors have.
  const actorStatus = extraKind ? undefined : search.actor
  const label = assetKindLabel(kind)
  const many = label.toLowerCase()
  const one = assetKindOne(kind)
  const describeError = extraKind ? getExtraErrorMessage : getActorErrorMessage
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<Column>("content-assets", COLUMNS, { sort: "added", direction: "desc" }, directionFor)
  const [layout, setLayout] = useListLayout(ASSETS_LAYOUT_KEY, "grid")

  const [creating, setCreating] = React.useState(false)
  const [newName, setNewName] = React.useState("")
  const [newPrompt, setNewPrompt] = React.useState("")
  /** A reference photo for an actor, or an extra's own image, from Media. Optional. */
  const [newPicture, setNewPicture] = React.useState("")
  const [run, busy] = useAsyncAction(describeError)

  const rows = React.useMemo(() => {
    const cards: AssetCard[] = extraKind
      ? extras
          .filter((extra) => extra.kind === extraKind)
          .map((extra) => ({
            id: extra.id,
            name: extra.name,
            imageUrl: extra.image_url,
            line: extra.prompt,
            status: null,
            images: null,
            search: `${extra.name} ${extra.prompt}`,
            addedAt: extra.created_at,
          }))
      : actors
          .filter((actor) => !actorStatus || actor.status === actorStatus)
          .map((actor) => ({
          id: actor.id,
          name: actor.name,
          imageUrl: actor.image_url,
          line: actor.prompt,
          status: actor.status,
          images: actor.sheet.length,
          search: `${actor.name} ${actor.prompt} ${actor.tags.join(" ")}`,
          addedAt: actor.created_at,
        }))
    const needle = q.trim().toLowerCase()
    const sign = direction === "asc" ? 1 : -1
    return cards
      .filter((card) => !needle || card.search.toLowerCase().includes(needle))
      .sort((a, b) => {
        if (sort === "about") return a.line.localeCompare(b.line) * sign
        if (sort === "status") return (a.status ?? "").localeCompare(b.status ?? "") * sign || a.name.localeCompare(b.name)
        if (sort === "images") return ((a.images ?? 0) - (b.images ?? 0)) * sign || a.name.localeCompare(b.name)
        if (sort === "added") return a.addedAt.localeCompare(b.addedAt) * sign
        return a.name.localeCompare(b.name) * sign
      })
  }, [actors, actorStatus, direction, extraKind, extras, q, sort])
  const openActor = extraKind ? null : (actors.find((actor) => actor.id === search.open) ?? null)
  const openExtra = extraKind ? (extras.find((extra) => extra.id === search.open && extra.kind === extraKind) ?? null) : null

  // The list here is changed as each answer comes back, so there is nothing to read again.
  const work = useRecordWork({ describeError, refresh: async () => undefined })
  const { list, shown, pager } = useLocalList({
    noun: { one, many },
    rows,
    nameOf: (card) => card.name,
    search,
    known: openActor !== null || openExtra !== null,
    // Ticks belong to one kind's cards, so another kind starts without them.
    filterKey: `${kind}|${actorStatus ?? ""}|${q}`,
    sortKey: `${sort}|${direction}`,
    work,
    describeError,
  })

  const filters = useListFilters({
    list: "actors",
    search: { actor: actorStatus },
    fresh: actors,
    describeError,
    filters: [{ key: "actor", label: "Status", any: "All", options: Object.entries(ACTOR_STATUS_LABELS) }],
  })

  async function create() {
    const name = newName.trim()
    const prompt = newPrompt.trim()
    if (!name || !prompt) {
      // Said in words rather than a button that sits there faded.
      showErrorToast(`Give the ${one} a name and a description first.`)
      return
    }
    const ok = await run(async () => {
      if (extraKind) {
        // An image from Media is used as it is, and only without one is an image drawn.
        const made = await createExtra({ name, prompt, imageMediaUrl: newPicture || null, kind: extraKind }, !newPicture)
        setExtras((current) => [made, ...current])
        setOpen(made.id)
      } else {
        const made = await createActor({
          name,
          prompt,
          model: DEFAULT_IMAGE_MODEL,
          status: "active",
          tags: "",
          referenceMediaUrl: newPicture || null,
          lookProjectId: null,
          voiceId: null,
        })
        setActors((current) => [made, ...current])
        setOpen(made.id)
      }
    })
    if (ok) {
      setCreating(false)
      setNewName("")
      setNewPrompt("")
      setNewPicture("")
    }
  }

  /** Delete, for one or the ticked ones. */
  const deleteThese = (ids: string[], title: string) => {
    const single = ids.length === 1
    return deleteAction({
      confirmLabel: `Delete ${single ? one : many}`,
      title,
      description: list.withElsewhere(
        extraKind
          ? `${single ? "It leaves" : "They leave"} Assets and the Extras button. ${single ? "Its image stays" : "Their images stay"} in Media, and frames and clips already made with ${single ? "it" : "them"} keep what they were sent.`
          : `The ${plural(ids.length, "actor")} ${single ? "goes" : "go"}, and so do ${single ? "its" : "their"} first frames in every project and the AI clips made from them. Images and clips already on a timeline stay there.`
      ),
      describeError,
      work: () =>
        list.changeMany(
          ids,
          async () => {
            const change = await deleteEach(ids, extraKind ? deleteExtras : deleteActors, describeError)
            const gone = new Set(change.done)
            if (extraKind) setExtras((current) => current.filter((extra) => !gone.has(extra.id)))
            else setActors((current) => current.filter((actor) => !gone.has(actor.id)))
            return change
          },
          { leave: true, could: "could not be deleted" }
        ),
    })
  }
  const actionsOf = (asset: { id: string; name: string }): RecordAction[] => [deleteThese([asset.id], `Delete ${asset.name}?`)]

  const Icon = extraKind ? ShirtIcon : UserRoundIcon
  /** The asset's image. Extras show the whole of it; an actor's face fills the box. */
  const image = (card: AssetCard, className: string, iconClassName: string) => (
    <span className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted", className)}>
      {/* An image that will not load shows the kind's icon, not the browser's broken-image box. */}
      <CoverImage
        src={card.imageUrl}
        className={cn("size-full", extraKind ? "object-contain" : "object-cover")}
        fallback={<Icon className={cn("text-muted-foreground", iconClassName)} />}
      />
    </span>
  )
  const imagesWords = (count: number) => `${count} ${plural(count, "image")}`

  const middle = (
    <PageList<AssetCard, Column>
      name={extraKind ? "content-extras" : "content-actors"}
      list={list}
      rows={shown}
      tabs={tabs}
      search={{ value: q, label: `Search ${many}` }}
      filter={extraKind ? undefined : filters.filter}
      primary={
        <NewRecordDropdown
          label={`New ${one}`}
          open={creating}
          onOpenChange={setCreating}
          submitLabel={extraKind && newPicture ? `Create ${one}` : `Create ${one} · ${formatCents(ASSET_DRAW_CENTS)}`}
          busy={busy}
          onSubmit={() => void create()}
          trigger={
            <Button type="button" className="@max-3xl:size-8 @max-3xl:px-0" aria-label={`New ${one}`}>
              <PlusIcon className="size-4" />
              <span className="@max-3xl:hidden">New {one}</span>
            </Button>
          }
        >
          <div className="grid gap-2">
            <Label htmlFor="new-asset-name">Name</Label>
            <Input id="new-asset-name" autoFocus value={newName} maxLength={200} onChange={(event) => setNewName(event.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="new-asset-description">Description</Label>
            <Textarea
              id="new-asset-description"
              rows={3}
              value={newPrompt}
              maxLength={5000}
              placeholder={extraKind ? "A faded denim jacket with brass buttons" : "A runner in her thirties, short dark hair, bright smile"}
              onChange={(event) => setNewPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault()
                  void create()
                }
              }}
            />
          </div>
          <div className="flex items-start gap-3">
            <ImageUpload
              label={extraKind ? "Image" : "Photo"}
              value={newPicture}
              onChange={setNewPicture}
              aspect="square"
              fit={extraKind ? "contain" : "cover"}
              disabled={busy}
              className="w-24 shrink-0"
            />
            <p className="min-w-0 flex-1 pt-7 text-xs text-muted-foreground">
              {extraKind
                ? "Optional. With an image from Media nothing is drawn; without one, AI draws it from the description."
                : "Optional. A clear portrait keeps a real person's face; without one, AI draws the actor from the description."}
            </p>
          </div>
        </NewRecordDropdown>
      }
      main={{
        key: "name",
        label: assetKindLabel(kind),
        cell: (card) => ({
          name: card.name,
          lead: image(card, "size-7", "size-4"),
          narrow: card.status ? [ACTOR_STATUS_LABELS[card.status], imagesWords(card.images ?? 0)].join(" · ") : card.line,
        }),
      }}
      columns={[
        {
          key: "about",
          label: "Description",
          className: "hidden md:hidden @2xl:table-cell",
          cellClassName: "max-w-72",
          cell: (card) => <span className="block truncate">{card.line}</span>,
        },
        ...(extraKind
          ? []
          : [
              {
                key: "status" as const,
                label: "Status",
                className: "hidden md:hidden @md:table-cell",
                cell: (card: AssetCard) => (card.status ? <StatusLabel tone={card.status === "active" ? "live" : "quiet"}>{ACTOR_STATUS_LABELS[card.status]}</StatusLabel> : null),
              },
              { key: "images" as const, label: "Images", className: "hidden md:hidden @xl:table-cell", cellClassName: "tabular-nums", cell: (card: AssetCard) => card.images },
            ]),
        { key: "added", label: "Added", className: "hidden md:hidden @lg:table-cell", cell: (card) => <When at={card.addedAt} /> },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      usualSort={usualSort}
      onSortReset={resetSort}
      actions={actionsOf}
      bulk={{ actions: [deleteThese(list.ticked, `Delete ${list.these}?`)] }}
      grid={{
        layout,
        onLayout: setLayout,
        card: (card) => (
          <>
            {image(card, "aspect-[3/4] w-full", "size-6")}
            <span className={CARD_NAME}>{card.name}</span>
            <span className="truncate text-xs text-muted-foreground">
              {card.status ? `${ACTOR_STATUS_LABELS[card.status]} · ${imagesWords(card.images ?? 0)}` : card.line}
            </span>
          </>
        ),
      }}
      empty={
        q.trim() || actorStatus ? (
          <NoMatches words={q} noun={many} onClear={filters.clearAll} />
        ) : (
          <InView>
            <EmptyLine line={`No ${many} yet.`} action={<EmptyLineButton label={`New ${one}`} onClick={() => setCreating(true)} />} />
          </InView>
        )
      }
      pager={pager}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: named(one),
      showLabel: `Show the ${one}`,
      content: openActor ? (
        <ActorRecord
          key={openActor.id}
          actor={openActor}
          projects={projects}
          actions={actionsOf(openActor)}
          onChanged={(changed) => setActors((current) => current.map((actor) => (actor.id === changed.id ? changed : actor)))}
        />
      ) : openExtra ? (
        <ExtraRecord
          key={openExtra.id}
          extra={openExtra}
          actions={actionsOf(openExtra)}
          onChanged={(changed) => setExtras((current) => current.map((extra) => (extra.id === changed.id ? changed : extra)))}
        />
      ) : (
        <EmptyRecord
          title={named(one)}
          icon={<Icon aria-hidden />}
          line={q.trim() ? NO_MATCH_LINE : `Make one with New ${one} to see it here.`}
          loading={rows.length > 0}
          hideLabel={`Hide the ${one}`}
        />
      ),
    },
  })
}
