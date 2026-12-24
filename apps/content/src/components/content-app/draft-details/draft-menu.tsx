import * as React from "react"
import { ArchiveIcon, CopyIcon, ImagePlusIcon, LanguagesIcon, Loader2Icon, PencilLineIcon, ScissorsIcon, Trash2Icon, UploadIcon } from "lucide-react"

import { TextPickRow } from "@/components/dashboard-page/text-pick-row"
import { MenuAction } from "@/components/shared/folding-menu"
import { PickGroup } from "@/components/shared/notes/pick-rows"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { RecordMenuActions, RecordMenuBody } from "@/components/content-app/record-menu"
import { MoveToRow } from "@/components/content-app/draft-details/move-to-row"
import { useTrimToUsed } from "@/components/content-app/draft-details/use-trim-to-used"
import { useArchiveVideo } from "@/components/content-app/use-archive-video"
import { ShareLinkRows } from "@/components/content-app/share-link-rows"
import { useShareLink } from "@/components/content-app/use-share-link"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { WordsToAvoidNote } from "@/components/video-editor/words-to-avoid-note"
import { binThings, getArchiveErrorMessage } from "@/lib/api/archive/items"
import { deleteCarousels, duplicateCarousel, getCarouselErrorMessage, loadCarouselDeleteSummary, renameCarousel } from "@/lib/api/video/carousels"
import { getProjectErrorMessage } from "@/lib/api/video/projects"
import {
  deleteProjectVideos,
  duplicateProjectVideo,
  loadVideoDeleteSummary,
  moveProjectVideos,
  renameProjectVideo,
} from "@/lib/api/video/project-videos"
import { BIN_LABEL, describeDelete } from "@/lib/content-app/deleting"
import type { DraftExports } from "@/lib/content-app/draft-details"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

type Kind = "video" | "carousel"

const ACTIONS = {
  video: {
    rename: renameProjectVideo,
    duplicate: async (id: string) => (await duplicateProjectVideo(id)).id,
    summary: async (id: string) => {
      const { videos, exports } = await loadVideoDeleteSummary([id])
      return describeDelete({ videos, videoExports: exports })
    },
    remove: (id: string) => deleteProjectVideos([id]),
    errorMessage: getProjectErrorMessage,
  },
  carousel: {
    rename: renameCarousel,
    duplicate: async (id: string) => (await duplicateCarousel(id)).id,
    summary: async (id: string) => {
      const { carousels, exports } = await loadCarouselDeleteSummary([id])
      return describeDelete({ carousels, carouselExports: exports })
    },
    remove: (id: string) => deleteCarousels([id]),
    errorMessage: getCarouselErrorMessage,
  },
} as const

/**
 * A draft's ⋮ (Part 22, `workspace/docs/draft-panel.md`), the same on the
 * Content tab, the Editors block and in its editor, drawn as the Admin 3
 * panel design's record ⋮: tabs General and, for a video, Languages (Tyler,
 * 3 Dec 2026: "move the langages card as a tab here") and, for a walk with
 * 📍 lines, Route (Tyler, 20 Dec 2026: "Move the route card into a tab here").
 *
 * - **General:** the Video or Carousel group with Name, which opens a small
 *   box and saves on leaving the field ("ui toggle suppopsed to look like
 *   this"), and Move to for a video on Content (`move-to-row.tsx`); the ways to work on it, each only where the place offers it ("these 4
 *   things belong in the 3 dot dropdown"); Duplicate; and Delete in red,
 *   which asks first and says what goes, or Move to the Bin for a finished
 *   one, which doesn't ask, as its row's menu does. No lines between them.
 * - **The share link** (a video with a finished export), after Another
 *   language (`share-link-rows.tsx`).
 * - **Trim to what's used** (video), which cuts its files down to the parts
 *   it uses after a window says how much it frees and asks (Features task
 *   Part 7, `workspace/docs/trim-to-used.md`).
 * - **Archived** (a finished video), above Delete, which deletes all its video
 *   files and keeps its words after a window says what goes
 *   (`workspace/docs/archived-videos.md`).
 * - A carousel has no Move to: it stays in the project it was made in
 *   (Tyler, 27 Nov 2026: "Remove it"). A guest sent from Project gets no menu.
 */
export function DraftMenu({
  kind,
  id,
  name,
  onRenamed,
  onDuplicated,
  onDeleted,
  toBin = false,
  saveFirst,
  onOpenEditor,
  onExport,
  exporting = false,
  onMakeThumbnail,
  onAnotherLanguage,
  languages,
  route,
  share,
  move,
  onArchived,
}: {
  kind: Kind
  id: string
  name: string
  onRenamed: (name: string) => void
  /** The copy just made, to show it. */
  onDuplicated: (copyId: string) => void
  /** It has gone, for good or to the Bin. */
  onDeleted: () => void
  /** A finished one in a project, which goes to the project's Bin for 30 days without asking. */
  toBin?: boolean
  /** In the editor: sends the last edit, so a copy has it and nothing is saved into a deleted video. */
  saveFirst?: () => Promise<void>
  /** Off the editor: opens the draft in it. */
  onOpenEditor?: () => void
  /** Opens the Export popover, which sits on the ⋮. */
  onExport?: () => void
  /** An export is being made, so Export says so. */
  exporting?: boolean
  onMakeThumbnail?: () => void
  onAnotherLanguage?: () => void
  /** A video's Languages tab: the video it is a copy of, and its copies. Drawn only when the tab shows. */
  languages?: React.ReactNode
  /** A walk's Route tab (`route-tab.tsx`), for a video with 📍 lines. */
  route?: React.ReactNode
  /** A video's exports, for its newest finished one's share link, and what happens once a link is made or turned off. */
  share?: { exports: DraftExports; onChanged: () => void }
  /** A video on Content: Move to, from this project, and what happens once it has gone. */
  move?: { projectId: string; onMoved: () => void }
  /** An Exported or Posted video: it can be archived, and what happens once it has been. */
  onArchived?: () => void
}) {
  const actions = ACTIONS[kind]
  const [open, setOpen] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [deleting, setDeleting] = React.useState<string | null>(null)
  const trim = useTrimToUsed()
  const trimStarted = trim.started(id)
  const archive = useArchiveVideo({ onChanged: () => onArchived?.() })
  const shareLink = useShareLink({ exports: share?.exports ?? null, onChanged: () => share?.onChanged() })
  /** A row that opens a window of its own: focus stays with that window rather than going back to the ⋮. */
  const handedOff = React.useRef(false)

  /** A new name, saved as the field is left. A blank one is refused, keeping what was typed. */
  async function rename(text: string) {
    const clean = text.trim()
    if (!clean) {
      showErrorToast(`A ${kind} needs a name.`)
      return false
    }
    try {
      await actions.rename(id, clean)
      dismissErrorToast()
      onRenamed(clean)
      return true
    } catch (failure) {
      showErrorToast(actions.errorMessage(failure))
      return false
    }
  }

  /** Shuts the menu and does what a row says, the way Trim to what's used does. */
  function handOff(work: () => void) {
    handedOff.current = true
    setOpen(false)
    work()
  }

  async function act(work: () => Promise<void>, describe: (failure: unknown) => string = actions.errorMessage) {
    setBusy(true)
    dismissErrorToast()
    try {
      await work()
    } catch (failure) {
      showErrorToast(describe(failure))
    } finally {
      setBusy(false)
    }
  }

  const general = (
    <RecordMenuBody>
      <PickGroup title={kind === "video" ? "Video" : "Carousel"}>
        <TextPickRow
          id={`draft-name-${id}`}
          label="Name"
          value={name}
          note={kind === "video" ? (typed) => <WordsToAvoidNote text={typed} /> : undefined}
          onSave={rename}
        />
        {kind === "video" && move ? (
          <MoveToRow
            projectId={move.projectId}
            move={(target) => moveProjectVideos([id], target)}
            onMoved={() => {
              setOpen(false)
              move.onMoved()
            }}
          />
        ) : null}
      </PickGroup>
      <RecordMenuActions>
        {onOpenEditor || onExport || onMakeThumbnail || onAnotherLanguage ? (
          <>
            {onOpenEditor ? (
              <MenuAction icon={<PencilLineIcon className="size-4" />} onClick={() => handOff(onOpenEditor)}>
                Open in the editor
              </MenuAction>
            ) : null}
            {onExport ? (
              <MenuAction
                icon={exporting ? <Loader2Icon className="size-4 animate-spin" /> : <UploadIcon className="size-4" />}
                onClick={() => handOff(onExport)}
              >
                {exporting ? "Exporting" : "Export"}
              </MenuAction>
            ) : null}
            {onMakeThumbnail ? (
              <MenuAction icon={<ImagePlusIcon className="size-4" />} onClick={() => handOff(onMakeThumbnail)}>
                Make a thumbnail
              </MenuAction>
            ) : null}
            {onAnotherLanguage ? (
              <MenuAction icon={<LanguagesIcon className="size-4" />} onClick={() => handOff(onAnotherLanguage)}>
                Another language
              </MenuAction>
            ) : null}
          </>
        ) : null}
        <ShareLinkRows link={shareLink} onManage={() => handOff(shareLink.manage)} />
        {kind === "video" ? (
          <MenuAction
            icon={trimStarted || trim.busy ? <Loader2Icon className="size-4 motion-safe:animate-spin" /> : <ScissorsIcon className="size-4" />}
            disabled={busy || trim.busy}
            onClick={() => trim.ask(id, { saveFirst, onAsked: () => setOpen(false) })}
          >
            {trimStarted ? "Trimming" : "Trim to what's used"}
          </MenuAction>
        ) : null}
        <MenuAction
          icon={busy ? <Loader2Icon className="size-4 animate-spin" /> : <CopyIcon className="size-4" />}
          disabled={busy}
          onClick={() =>
            void act(async () => {
              await saveFirst?.()
              const copyId = await actions.duplicate(id)
              setOpen(false)
              onDuplicated(copyId)
            })
          }
        >
          Duplicate
        </MenuAction>
        {onArchived ? (
          <MenuAction
            icon={archive.busy ? <Loader2Icon className="size-4 motion-safe:animate-spin" /> : <ArchiveIcon className="size-4" />}
            disabled={busy || archive.busy}
            onClick={() => archive.ask([id], { saveFirst, onAsked: () => setOpen(false) })}
          >
            Archived
          </MenuAction>
        ) : null}
        <MenuAction
          icon={<Trash2Icon className="size-4" />}
          destructive
          disabled={busy}
          onClick={() =>
            toBin
              ? void act(async () => {
                  await saveFirst?.()
                  await binThings([{ kind, id }])
                  setOpen(false)
                  onDeleted()
                }, getArchiveErrorMessage)
              : void act(async () => {
                  const said = await actions.summary(id)
                  setOpen(false)
                  setDeleting(said)
                })
          }
        >
          {toBin ? BIN_LABEL : "Delete"}
        </MenuAction>
      </RecordMenuActions>
    </RecordMenuBody>
  )

  return (
    <>
      <TabbedMenu
        label={`More for this ${kind}`}
        align="end"
        width="20.4rem"
        open={open}
        onOpenChange={setOpen}
        onCloseAutoFocus={(event) => {
          if (!handedOff.current) return
          handedOff.current = false
          event.preventDefault()
        }}
        tabs={[
          { value: "general", label: "General", content: general },
          ...(languages ? [{ value: "languages", label: "Languages", content: languages }] : []),
          ...(route ? [{ value: "route", label: "Route", content: route }] : []),
        ]}
      />
      {trim.dialog}
      {archive.dialog}
      {shareLink.dialog}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null)
        }}
        title={`Delete ${name}?`}
        description={deleting ?? ""}
        confirmLabel={`Delete ${kind}`}
        loading={busy}
        onConfirm={() =>
          void act(async () => {
            await saveFirst?.()
            await actions.remove(id)
            setDeleting(null)
            onDeleted()
          })
        }
      />
    </>
  )
}
