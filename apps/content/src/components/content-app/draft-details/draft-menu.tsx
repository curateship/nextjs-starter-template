import * as React from "react"
import { ArchiveIcon, CopyIcon, ImagePlusIcon, LanguagesIcon, Loader2Icon, ScissorsIcon, Trash2Icon } from "lucide-react"

import { TextPickRow } from "@/components/dashboard-page/text-pick-row"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { MenuAction } from "@/components/shared/folding-menu"
import { PickGroup } from "@/components/shared/notes/pick-rows"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { RecordMenuActions, RecordMenuBody } from "@/components/content-app/record-menu"
import { useTrimToUsed } from "@/components/content-app/draft-details/use-trim-to-used"
import { useArchiveVideo } from "@/components/content-app/use-archive-video"
import { ShareLinkRows } from "@/components/content-app/share-link-rows"
import { useShareLink } from "@/components/content-app/use-share-link"
import { WordsToAvoidNote } from "@/components/video-editor/words-to-avoid-note"
import { binThings, getArchiveErrorMessage } from "@/lib/api/archive/items"
import { getProjectErrorMessage } from "@/lib/api/video/projects"
import {
  deleteProjectVideos,
  duplicateProjectVideo,
  loadVideoDeleteSummary,
  renameProjectVideo,
} from "@/lib/api/video/project-videos"
import { BIN_LABEL, describeDelete } from "@/lib/content-app/deleting"
import type { DraftExports } from "@/lib/content-app/draft-details"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/** The room Languages and Route keep round them. */
const TAB_ROOM = "px-3 py-2"

/**
 * The open video's ⋮ in its editor (`workspace/docs/draft-panel.md`). On a
 * dashboard the same things are its panel's footer, Details and cards
 * (`useDraftActions`). Tabs General, Languages (Tyler, 3 Dec 2026: "move the
 * langages card as a tab here") and, for a walk with 📍 lines, Route (Tyler,
 * 20 Dec 2026: "Move the route card into a tab here").
 *
 * - **General:** Name, which opens a small box and saves on leaving the field;
 *   Make a thumbnail and Another language; the share link
 *   (`share-link-rows.tsx`); Trim to what's used (`trim-to-used.md`);
 *   Duplicate; Archived for a finished one (`archived-videos.md`); and Delete
 *   in red, which asks first and says what goes, or Move to the Bin for a
 *   finished one, which doesn't ask. No lines between them.
 * - A guest sent from Project gets no menu.
 */
export function DraftMenu({
  id,
  name,
  onRenamed,
  onDuplicated,
  onDeleted,
  toBin = false,
  saveFirst,
  onMakeThumbnail,
  onAnotherLanguage,
  languages,
  route,
  share,
  onArchived,
}: {
  id: string
  name: string
  onRenamed: (name: string) => void
  /** The copy just made, to show it. */
  onDuplicated: (copyId: string) => void
  /** It has gone, for good or to the Bin. */
  onDeleted: () => void
  /** A finished one in a project, which goes to the project's Bin for 30 days without asking. */
  toBin?: boolean
  /** Sends the last edit, so a copy has it and nothing is saved into a deleted video. */
  saveFirst?: () => Promise<void>
  onMakeThumbnail?: () => void
  onAnotherLanguage?: () => void
  /** A video's Languages tab: the video it is a copy of, and its copies. Drawn only when the tab shows. */
  languages?: React.ReactNode
  /** A walk's Route tab (`route-tab.tsx`), for a video with 📍 lines. */
  route?: React.ReactNode
  /** A video's exports, for its newest finished one's share link, and what happens once a link is made or switched off. */
  share?: { exports: DraftExports; onChanged: () => void }
  /** An Exported or Posted video: it can be archived, and what happens once it has been. */
  onArchived?: () => void
}) {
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
      showErrorToast("A video needs a name.")
      return false
    }
    try {
      await renameProjectVideo(id, clean)
      dismissErrorToast()
      onRenamed(clean)
      return true
    } catch (failure) {
      showErrorToast(getProjectErrorMessage(failure))
      return false
    }
  }

  /** Shuts the menu and does what a row says, the way Trim to what's used does. */
  function handOff(work: () => void) {
    handedOff.current = true
    setOpen(false)
    work()
  }

  async function act(work: () => Promise<void>, describe: (failure: unknown) => string = getProjectErrorMessage) {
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
      <PickGroup title="Video">
        <TextPickRow
          id={`draft-name-${id}`}
          label="Name"
          value={name}
          note={(typed) => <WordsToAvoidNote text={typed} />}
          onSave={rename}
        />
      </PickGroup>
      <RecordMenuActions>
        {onMakeThumbnail || onAnotherLanguage ? (
          <>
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
        <MenuAction
          icon={trimStarted || trim.busy ? <Loader2Icon className="size-4 motion-safe:animate-spin" /> : <ScissorsIcon className="size-4" />}
          disabled={busy || trim.busy}
          onClick={() => trim.ask(id, { saveFirst, onAsked: () => setOpen(false) })}
        >
          {trimStarted ? "Trimming" : "Trim to what's used"}
        </MenuAction>
        <MenuAction
          icon={busy ? <Loader2Icon className="size-4 animate-spin" /> : <CopyIcon className="size-4" />}
          disabled={busy}
          onClick={() =>
            void act(async () => {
              await saveFirst?.()
              const copyId = (await duplicateProjectVideo(id)).id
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
                  await binThings([{ kind: "video", id }])
                  setOpen(false)
                  onDeleted()
                }, getArchiveErrorMessage)
              : void act(async () => {
                  const { videos, exports } = await loadVideoDeleteSummary([id])
                  setOpen(false)
                  setDeleting(describeDelete({ videos, videoExports: exports }))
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
        label="More for this video"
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
          ...(languages ? [{ value: "languages", label: "Languages", content: <div className={TAB_ROOM}>{languages}</div> }] : []),
          ...(route ? [{ value: "route", label: "Route", content: <div className={TAB_ROOM}>{route}</div> }] : []),
        ]}
      />
      {trim.dialog}
      {archive.dialog}
      {shareLink.dialog}
      <QuestionDropdown
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null)
        }}
        title={`Delete ${name}?`}
        description={deleting ?? ""}
        confirmLabel="Delete video"
        loading={busy}
        onConfirm={() =>
          void act(async () => {
            await saveFirst?.()
            await deleteProjectVideos([id])
            setDeleting(null)
            onDeleted()
          })
        }
      />
    </>
  )
}
