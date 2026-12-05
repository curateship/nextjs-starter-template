import * as React from "react"
import { CopyIcon, ImagePlusIcon, LanguagesIcon, Loader2Icon, PencilLineIcon, ScissorsIcon, Trash2Icon, UploadIcon } from "lucide-react"

import { TextPickRow } from "@/components/dashboard-page/text-pick-row"
import { MenuAction } from "@/components/shared/folding-menu"
import { PickGroup, RowButton } from "@/components/shared/notes/pick-rows"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { RecordMenuActions, RecordMenuBody } from "@/components/content-app/record-menu"
import { useSendToPromo } from "@/components/video-promo/use-send-to-promo"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { deleteCarousels, duplicateCarousel, getCarouselErrorMessage, loadCarouselDeleteSummary, renameCarousel } from "@/lib/api/video/carousels"
import { getProjectErrorMessage } from "@/lib/api/video/projects"
import {
  deleteProjectVideos,
  duplicateProjectVideo,
  loadVideoDeleteSummary,
  renameProjectVideo,
} from "@/lib/api/video/project-videos"
import { getTrimErrorMessage, loadTrimPlan, startTrimToUsed, type TrimPlan } from "@/lib/api/video/trim-to-used"
import { plural } from "@/lib/format/plural"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { NOTHING_TO_TRIM, TRIMMING_ALREADY, trimBytesText, trimPlanWords } from "@/lib/video/trim-to-used"

type Kind = "video" | "carousel"

const ACTIONS = {
  video: {
    rename: renameProjectVideo,
    duplicate: async (id: string) => (await duplicateProjectVideo(id)).id,
    summary: async (id: string) => {
      const summary = await loadVideoDeleteSummary([id])
      return `This deletes the video with ${summary.exports} ${plural(summary.exports, "export")} and its history. First frames, AI shots and your media library stay.`
    },
    remove: (id: string) => deleteProjectVideos([id]),
    errorMessage: getProjectErrorMessage,
  },
  carousel: {
    rename: renameCarousel,
    duplicate: async (id: string) => (await duplicateCarousel(id)).id,
    summary: async (id: string) => {
      const summary = await loadCarouselDeleteSummary([id])
      return `This deletes the carousel. Its ${summary.exports} kept ${plural(summary.exports, "export")} stay in Exports.`
    },
    remove: (id: string) => deleteCarousels([id]),
    errorMessage: getCarouselErrorMessage,
  },
} as const

/**
 * A draft's ⋮ (Part 22, `workspace/docs/draft-panel.md`), the same on the
 * Content tab, the Editors block and in its editor, drawn as the Admin 3
 * panel design's record ⋮: tabs General and, for a video, Languages (Tyler,
 * 3 Dec 2026: "move the langages card as a tab here").
 *
 * - **General:** the Video or Carousel group with Name, which opens a small
 *   box and saves on leaving the field ("ui toggle suppopsed to look like
 *   this"), and Add to project for a video ("Add to project should be
 *   here"); the ways to work on it, each only where the place offers it ("these 4
 *   things belong in the 3 dot dropdown"); Duplicate; and Delete in red,
 *   which asks first and says what goes. No lines between them.
 * - **Trim to what's used** (video), which cuts its files down to the parts
 *   it uses after a window says how much it frees and asks (Features task
 *   Part 7, `workspace/docs/trim-to-used.md`).
 * - A carousel goes into the Archive by itself when it is exported, so it has
 *   no Add to project. A guest sent from Project gets no menu.
 */
export function DraftMenu({
  kind,
  id,
  name,
  onRenamed,
  onDuplicated,
  onDeleted,
  saveFirst,
  onOpenEditor,
  onExport,
  exporting = false,
  onMakeThumbnail,
  onAnotherLanguage,
  languages,
}: {
  kind: Kind
  id: string
  name: string
  onRenamed: (name: string) => void
  /** The copy just made, to show it. */
  onDuplicated: (copyId: string) => void
  onDeleted: () => void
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
}) {
  const actions = ACTIONS[kind]
  const [open, setOpen] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [deleting, setDeleting] = React.useState<string | null>(null)
  /** The plan the trim window shows, once read. */
  const [trimming, setTrimming] = React.useState<TrimPlan | null>(null)
  /** Pressed in this menu, so the row says so until the bell does. */
  const [trimStarted, setTrimStarted] = React.useState(false)
  const sendToPromo = useSendToPromo()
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

  /** Shuts the menu and does what a row says, the way Add to project does. */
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

  /** Reads what a trim would do, then asks. Nothing to cut, or a trim under way, is said instead. */
  function askToTrim() {
    void act(async () => {
      // In the editor the last edit is saved first, so the plan is of what is on screen.
      await saveFirst?.()
      const plan = await loadTrimPlan(id)
      if (plan.running) throw new Error(TRIMMING_ALREADY)
      if (!plan.files.some((file) => !file.skipped)) throw new Error(NOTHING_TO_TRIM)
      setOpen(false)
      setTrimming(plan)
    }, getTrimErrorMessage)
  }

  const trimWords = trimming ? trimPlanWords(trimming.files) : null

  const general = (
    <RecordMenuBody>
      <PickGroup title={kind === "video" ? "Video" : "Carousel"}>
        <TextPickRow id={`draft-name-${id}`} label="Name" value={name} onSave={rename} />
        {kind === "video" ? (
          // A row of the group, opening its own window (Tyler, 3 Dec 2026: "Add to project should be here").
          <RowButton label="Add to project" value="" open={false} onClick={() => handOff(() => void sendToPromo.open({ videoId: id }))} />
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
        {kind === "video" ? (
          <MenuAction
            icon={trimStarted ? <Loader2Icon className="size-4 animate-spin" /> : <ScissorsIcon className="size-4" />}
            disabled={busy}
            onClick={askToTrim}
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
        <MenuAction
          icon={<Trash2Icon className="size-4" />}
          destructive
          disabled={busy}
          onClick={() =>
            void act(async () => {
              const said = await actions.summary(id)
              setOpen(false)
              setDeleting(said)
            })
          }
        >
          Delete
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
        ]}
      />
      {sendToPromo.dialog}
      <ConfirmDialog
        open={trimming !== null}
        onOpenChange={(next) => {
          if (!next) setTrimming(null)
        }}
        title="Trim this video to what's used?"
        description={trimWords?.lead ?? ""}
        confirmLabel={`Trim and free about ${trimming ? trimBytesText(trimming.freedBytes) : ""}`}
        loading={busy}
        onConfirm={() =>
          void act(async () => {
            await startTrimToUsed(id)
            setTrimming(null)
            setTrimStarted(true)
          }, getTrimErrorMessage)
        }
      >
        {trimWords?.whole.length ? (
          <div className="space-y-1 text-sm text-muted-foreground">
            <p>Left whole:</p>
            <ul className="list-disc space-y-0.5 pl-5">
              {trimWords.whole.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </ConfirmDialog>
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
