import * as React from "react"
import { PlusIcon, ShirtIcon, Trash2Icon, UserRoundIcon } from "lucide-react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmRowMenu } from "@/components/crm/crm-row"
import { EmptyRecord } from "@/components/crm/record-frame"
import { CARD_GRID, CARD_NAME } from "@/components/content-app/content-layout"
import { ListHeader } from "@/components/content-app/list-header"
import { NoMatches } from "@/components/content-app/no-matches"
import { ProjectMenuButton } from "@/components/content-app/project-top"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { ActorRecord } from "@/components/video-assets/actor-record"
import { ExtraRecord } from "@/components/video-assets/extra-record"
import { ImageUpload } from "@/components/shared/image-upload"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
import { createActor, deleteActors, DEFAULT_IMAGE_MODEL, getActorErrorMessage, listActors, type ActorItem } from "@/lib/api/video/actors"
import { createExtra, deleteExtras, getExtraErrorMessage, listExtras, type ExtraItem } from "@/lib/api/video/extras"
import { listProjects } from "@/lib/api/video/projects"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { CoverImage } from "@/components/viral/cover-image"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useSelection } from "@/lib/hooks/use-selection"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { focusRing } from "@/lib/layout/focus-ring"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { cn } from "@/lib/utils"
import { ACTOR_STATUS_LABELS } from "@/lib/video/asset-factories"
import { ASSET_DRAW_CENTS, assetKindLabel, assetKindOne, extraKindOf, type AssetKind } from "@/lib/video/assets"
import { formatCents } from "@/lib/video/project-spend"

/** One card of the list: an actor or an extra, drawn the same way. */
type AssetCard = { id: string; name: string; imageUrl: string; line: string; search: string }

/**
 * Assets (`workspace/docs/assets.md`; Tyler, 28 Nov 2026: "Merge actor to
 * project. Change "Actor" to "Assets""): the actors, and the clothing,
 * backdrops, props and hair looks they are dressed and placed with. It was
 * the Actors page in the left menu. Every asset is shared by every project,
 * so the same list shows on the Projects dashboard's Assets row and on each
 * project's Assets tab.
 *
 * - **Middle:** the kind's cards with their pictures, under Content's one
 *   header. `tabs` is what the header starts with: the five kinds as tabs on
 *   the dashboard, the project's controls and a kind dropdown on a project.
 * - **Right:** the card picked (`?open=`), the first one on arrival, saving
 *   itself as it is typed (`ActorRecord`, `ExtraRecord`), in place of the
 *   old windows.
 * - **New** is a dropdown asking for a name, a description and, if wanted, a
 *   picture from Media: an actor's reference photo, or an extra's own
 *   picture, which then costs nothing. The new one opens on the right.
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
  search: { q?: string; open?: string }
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
      middle: (
        <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
          <ListHeader tabs={tabs} search={null} massSelect={null} menuLabel="More" />
          {read.error ? <ErrorRow message={read.error} onRetry={read.retry} className="p-4" /> : <LoadingRow label="Reading your assets" />}
        </div>
      ),
      right: {
        label: assetKindLabel(kind),
        showLabel: `Show the ${one}`,
        content: <EmptyRecord title={assetKindLabel(kind)} icon={null} line="" loading hideLabel={`Hide the ${one}`} />,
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
  search: { q?: string; open?: string }
  frame: CrmFrame
  tabs: React.ReactNode
}) {
  const { actors, extras, projects } = data
  const setActors = (change: (current: ActorItem[]) => ActorItem[]) =>
    setData((current) => (current ? { ...current, actors: change(current.actors) } : current))
  const setExtras = (change: (current: ExtraItem[]) => ExtraItem[]) =>
    setData((current) => (current ? { ...current, extras: change(current.extras) } : current))
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const extraKind = extraKindOf(kind)
  const label = assetKindLabel(kind)
  const one = assetKindOne(kind)

  const [creating, setCreating] = React.useState(false)
  const [newName, setNewName] = React.useState("")
  const [newPrompt, setNewPrompt] = React.useState("")
  /** A reference photo for an actor, or an extra's own picture, from Media. Optional. */
  const [newPicture, setNewPicture] = React.useState("")
  const [deleting, setDeleting] = React.useState<AssetCard[] | null>(null)
  const closingDeleting = useLastValue(deleting)
  const shownDeleting = deleting ?? closingDeleting
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [run, busy] = useAsyncAction(extraKind ? getExtraErrorMessage : getActorErrorMessage)

  const cards: AssetCard[] = extraKind
    ? extras
        .filter((extra) => extra.kind === extraKind)
        .map((extra) => ({ id: extra.id, name: extra.name, imageUrl: extra.image_url, line: extra.prompt, search: `${extra.name} ${extra.prompt}` }))
    : actors.map((actor) => ({
        id: actor.id,
        name: actor.name,
        imageUrl: actor.image_url,
        line: `${ACTOR_STATUS_LABELS[actor.status]} · ${actor.sheet.length} ${actor.sheet.length === 1 ? "picture" : "pictures"}`,
        search: `${actor.name} ${actor.prompt} ${actor.tags.join(" ")}`,
      }))
  const needle = q.trim().toLowerCase()
  const rows = cards.filter((card) => !needle || card.search.toLowerCase().includes(needle))
  const ids = rows.map((card) => card.id)
  const openId = search.open
  const openActor = extraKind ? null : (actors.find((actor) => actor.id === openId) ?? null)
  const openExtra = extraKind ? (extras.find((extra) => extra.id === openId && extra.kind === extraKind) ?? null) : null

  // The right panel is never empty: the first card opens while none of this list's is.
  const firstId = rows[0]?.id
  const openInList = Boolean(openId && ids.includes(openId))
  React.useEffect(() => {
    if (firstId && !openInList) setListSearch({ open: firstId })
  }, [firstId, openInList, setListSearch])
  const [pressedId, setPressedId] = React.useState<string>()
  const pick = (id: string) => {
    setPressedId(id)
    setOpen(id)
  }

  // Select and its ticks belong to one kind's cards, so another kind starts without them.
  const [selectFor, setSelectFor] = React.useState(kind)
  if (selectFor !== kind) {
    setSelectFor(kind)
    setMassSelect(false)
    selection.clear()
  }
  useClearSelectionOnListChange(selection.setSelected, q)
  const selected = rows.filter((card) => selection.selected.has(card.id))
  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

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
        // A picture from Media is used as it is, and only without one is a picture drawn.
        const made = await createExtra({ name, prompt, imageMediaUrl: newPicture || null, kind: extraKind }, !newPicture)
        setExtras((current) => [made, ...current])
        pick(made.id)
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
        pick(made.id)
      }
    })
    if (ok) {
      setCreating(false)
      setNewName("")
      setNewPrompt("")
      setNewPicture("")
    }
  }

  async function remove(list: AssetCard[]) {
    const gone = new Set(list.map((card) => card.id))
    const ok = await run(async () => {
      if (extraKind) {
        await deleteExtras([...gone])
        setExtras((current) => current.filter((extra) => !gone.has(extra.id)))
      } else {
        await deleteActors([...gone])
        setActors((current) => current.filter((actor) => !gone.has(actor.id)))
      }
      selection.clear()
    })
    if (ok) setDeleting(null)
  }

  const Icon = extraKind ? ShirtIcon : UserRoundIcon
  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <ListHeader
        tabs={tabs}
        end={
          <>
            <ProjectMenuButton />
            <PanelReopenButton side="right" label={`Show the ${one}`} />
          </>
        }
        selected={
          massSelect && selected.length ? (
            <SelectedMenu
              count={selected.length}
              busy={busy}
              onClear={selection.clear}
              pages={{}}
              main={(menu) => (
                <SelectedMenuRow
                  className="text-destructive"
                  onClick={() => {
                    menu.close()
                    setDeleting(selected)
                  }}
                >
                  <Trash2Icon className="size-4" />
                  Delete
                </SelectedMenuRow>
              )}
            />
          ) : null
        }
        menuLabel={`More for ${label.toLowerCase()}`}
        search={{
          name: "asset-search",
          label: `Search ${label.toLowerCase()}`,
          placeholder: `Search ${label.toLowerCase()}`,
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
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
                label={extraKind ? "Picture" : "Photo"}
                value={newPicture}
                onChange={setNewPicture}
                aspect="square"
                fit={extraKind ? "contain" : "cover"}
                disabled={busy}
                className="w-24 shrink-0"
              />
              <p className="min-w-0 flex-1 pt-7 text-xs text-muted-foreground">
                {extraKind
                  ? "Optional. With a picture from Media nothing is drawn; without one, AI draws it from the description."
                  : "Optional. A clear portrait keeps a real person's face; without one, AI draws the actor from the description."}
              </p>
            </div>
          </NewRecordDropdown>
        }
      />
      <ScrollArea className="min-h-0 flex-1">
        {rows.length ? (
          <div className={cn(CARD_GRID, "p-3")}>
            {rows.map((card) => (
              <AssetCardButton
                key={card.id}
                card={card}
                open={card.id === openId}
                tick={massSelect ? { ticked: selection.selected.has(card.id), onToggle: () => selection.toggle(card.id) } : null}
                onOpen={() => pick(card.id)}
                onRightClick={(x, y) => setRightClick({ id: card.id, x, y })}
                contain={Boolean(extraKind)}
              />
            ))}
          </div>
        ) : (
          <div className="p-4 text-center text-sm text-muted-foreground">
            {q ? (
              <NoMatches words={q} noun={label.toLowerCase()} onClear={() => setListSearch({ q: undefined })} />
            ) : (
              `No ${label.toLowerCase()} yet. Make one with New ${one}.`
            )}
          </div>
        )}
      </ScrollArea>
      {rightClick ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={(() => {
            const card = cards.find((each) => each.id === rightClick.id)
            return card ? [{ label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setDeleting([card]) }] : []
          })()}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  const openCard = cards.find((card) => card.id === openId)
  return frame({
    ids,
    showMiddleFor: `${kind}|${q}`,
    showRightFor: pressedId && pressedId === search.open ? pressedId : undefined,
    middle,
    right: {
      label,
      showLabel: `Show the ${one}`,
      content: openActor ? (
        <ActorRecord
          key={openActor.id}
          actor={openActor}
          projects={projects}
          onChanged={(changed) => setActors((current) => current.map((actor) => (actor.id === changed.id ? changed : actor)))}
          onDelete={() => openCard && setDeleting([openCard])}
        />
      ) : openExtra ? (
        <ExtraRecord
          key={openExtra.id}
          extra={openExtra}
          onChanged={(changed) => setExtras((current) => current.map((extra) => (extra.id === changed.id ? changed : extra)))}
          onDelete={() => openCard && setDeleting([openCard])}
        />
      ) : (
        <EmptyRecord
          title={label}
          icon={<Icon aria-hidden />}
          line={cards.length ? `Click a card to see it here.` : `Make one with New ${one} to see it here.`}
          loading={Boolean(firstId)}
          hideLabel={`Hide the ${one}`}
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title={shownDeleting && shownDeleting.length === 1 ? `Delete ${shownDeleting[0].name}?` : `Delete ${shownDeleting?.length ?? 0} ${label.toLowerCase()}?`}
        description={
          extraKind
            ? "It leaves Assets and the Extras button. Its picture stays in Media, and frames and clips already made with it keep what they were sent."
            : "The actor goes, and so do its first frames in every project and the AI clips made from them. Pictures and clips already on a timeline stay there."
        }
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={() => {
          if (deleting) void remove(deleting)
        }}
      />
    ),
  })
}

/** One card: the picture, the name on two lines and one muted line, picked with a press. */
function AssetCardButton({
  card,
  open,
  tick,
  onOpen,
  onRightClick,
  contain,
}: {
  card: AssetCard
  open: boolean
  tick: { ticked: boolean; onToggle: () => void } | null
  onOpen: () => void
  onRightClick: (x: number, y: number) => void
  /** Extras show their whole picture; an actor's face fills the box. */
  contain: boolean
}) {
  return (
    <div
      className={cn("group relative grid gap-1.5 rounded-lg p-1.5", open ? "bg-accent" : "hover:bg-accent/60")}
      onContextMenu={(event) => {
        event.preventDefault()
        onRightClick(event.clientX, event.clientY)
      }}
    >
      <button
        type="button"
        className={cn("grid gap-1.5 rounded-md text-left", focusRing)}
        aria-pressed={open}
        aria-current={open && !tick ? "true" : undefined}
        onClick={tick ? tick.onToggle : onOpen}
      >
        <span className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-md bg-muted">
          {/* A picture that will not load shows the kind's icon, not the browser's broken-image box. */}
          <CoverImage
            src={card.imageUrl}
            className={cn("size-full", contain ? "object-contain" : "object-cover")}
            fallback={
              contain ? <ShirtIcon className="size-6 text-muted-foreground" /> : <UserRoundIcon className="size-6 text-muted-foreground" />
            }
          />
        </span>
        <span className={CARD_NAME}>{card.name}</span>
        <span className="truncate text-xs text-muted-foreground">{card.line}</span>
      </button>
      {tick ? (
        <Checkbox className="absolute top-2.5 left-2.5 bg-background" checked={tick.ticked} onCheckedChange={tick.onToggle} aria-label={`Select ${card.name}`} />
      ) : null}
    </div>
  )
}
