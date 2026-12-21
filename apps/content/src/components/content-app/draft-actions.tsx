import * as React from "react"
import {
  ArchiveIcon,
  CopyIcon,
  FilmIcon,
  HardDriveIcon,
  ImagePlusIcon,
  LanguagesIcon,
  LayoutTemplateIcon,
  Loader2Icon,
  PencilIcon,
  ScissorsIcon,
  SquareArrowOutUpRightIcon,
  Trash2Icon,
  Undo2Icon,
} from "lucide-react"

import { type ContentDraft } from "@/components/content-app/content-layout"
import { useTrimToUsed } from "@/components/content-app/draft-details/use-trim-to-used"
import { useArchiveVideo } from "@/components/content-app/use-archive-video"
import { CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { NameDialog } from "@/components/shared/dashboard/name-dialog"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { WordsToAvoidNote } from "@/components/video-editor/words-to-avoid-note"
import {
  deleteCarousels,
  duplicateCarousel,
  getCarouselErrorMessage,
  loadCarouselDeleteSummary,
  makeVideoFromCarousel,
  markCarouselTemplate,
  renameCarousel,
} from "@/lib/api/video/carousels"
import { deleteProjectVideos, duplicateProjectVideo, loadVideoDeleteSummary, renameProjectVideo } from "@/lib/api/video/project-videos"
import { VIDEO_NAME_MAX } from "@/lib/video/project-videos"
import { getProjectErrorMessage } from "@/lib/api/video/projects"
import { duplicateThumbnailDraft, getThumbnailErrorMessage, removeThumbnails, renameThumbnailDraft } from "@/lib/api/video/thumbnails"
import { plural } from "@/lib/format/plural"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { binThings, getArchiveErrorMessage } from "@/lib/api/archive/items"
import { CAROUSEL_NAME_MAX, CAROUSEL_VIDEO_SECONDS } from "@/lib/video/carousel-schema"

/** The Rename window's words for each kind. */
const RENAME_WORDS: Record<ContentDraft["kind"], { noun: string; card: string; editor: string; placeholder: string }> = {
  video: { noun: "video", card: "Video", editor: "video editor", placeholder: "Queen Street walk" },
  carousel: { noun: "carousel", card: "Carousel", editor: "carousel editor", placeholder: "Five ways to improve your hook" },
  thumbnail: { noun: "thumbnail", card: "Thumbnail", editor: "thumbnail editor", placeholder: "Queen Street wide" },
}

/** What deleting some drafts takes with them, counted before the window asks. */
type DeleteSummary = { videos: number; videoExports: number; carousels: number; carouselExports: number; thumbnails: number }

/**
 * What Content's drafts can do beyond opening (`workspace/docs/archive.md`,
 * "Drafts"):
 *
 * - **Every card's right-click menu** has the same core (Tyler, 16 Dec 2026:
 *   "It should all have the same functions", then "Same core + extras"):
 *   Mass select, Open in the editor, Rename, Duplicate, then what only that
 *   kind does, then Delete under a line. A video adds Make a thumbnail,
 *   Another language, Trim to what's used and, once it is finished, Archived;
 *   a carousel adds Make a video and Offer as template; a thumbnail adds nothing. A carousel
 *   still has no Move to (Tyler, 27 Nov 2026: "Remove it"). An upload's card
 *   has the same core from `ItemMenu` in archive-items-panel.tsx.
 * - **An Archived video** (archived-videos.md) has no files left to open, copy
 *   or cut, so its menu is Mass select, Rename, Make a thumbnail, Undo while
 *   its day lasts, and Delete.
 * - **Delete for ticked drafts**, which asks first and says how many videos,
 *   carousels and thumbnails go, and how many kept exports stay. A finished
 *   one goes to the project's Bin instead, without asking.
 * - **Archived for ticked videos**, the same window as a video's own
 *   (archived-videos.md).
 *
 * `onChanged` reads the drafts again after anything changed them.
 */
export function useDraftActions({
  massSelect,
  onChanged,
  onOpen,
  onMakeThumbnail,
  onAnotherLanguage,
  bin = true,
}: {
  massSelect: { on: boolean; onToggle: () => void } | null
  onChanged: () => void
  /** Opens a draft in its editor, for every kind's Open in the editor. */
  onOpen?: (draft: ContentDraft) => void
  /** A video's Make a thumbnail: the Thumbnail editor, for that video. */
  onMakeThumbnail?: (draft: ContentDraft) => void
  /** A video's Another language: its editor's Translate panel. */
  onAnotherLanguage?: (draft: ContentDraft) => void
  /** False where no page shows the Bin, as in No project: a finished one's Delete asks, then deletes it for good. */
  bin?: boolean
}) {
  const [menu, setMenu] = React.useState<{ draft: ContentDraft; x: number; y: number } | null>(null)
  const [renaming, setRenaming] = React.useState<{ draft: ContentDraft; value: string } | null>(null)
  const [deleting, setDeleting] = React.useState<{ drafts: ContentDraft[]; summary: DeleteSummary | null } | null>(null)
  const [busy, setBusy] = React.useState(false)
  /** A carousel being made into a video, for the line that says so while it works. */
  const [making, setMaking] = React.useState<string | null>(null)
  const trim = useTrimToUsed()
  const archive = useArchiveVideo({ onChanged })

  async function run(work: () => Promise<unknown>, describe: (error: unknown) => string) {
    setBusy(true)
    dismissErrorToast()
    try {
      await work()
      onChanged()
      return true
    } catch (error) {
      showErrorToast(describe(error))
      return false
    } finally {
      setBusy(false)
    }
  }

  /**
   * Delete: a finished (Exported or Posted) video or carousel goes to the
   * project's Bin with its posting copies, without asking (Tyler, 16 Dec
   * 2026: "Bin for 30 days"); a Draft and a thumbnail still ask first, then
   * go for good.
   */
  function askToDelete(all: ContentDraft[]) {
    const finished = bin ? all.filter((draft) => draft.kind !== "thumbnail" && draft.status !== "draft") : []
    if (finished.length) {
      void run(() => binThings(finished.map((draft) => ({ kind: draft.kind as "video" | "carousel", id: draft.id }))), getArchiveErrorMessage)
    }
    const drafts = all.filter((draft) => !finished.includes(draft))
    if (!drafts.length) return
    setDeleting({ drafts, summary: null })
    const { videoIds, carouselIds, thumbnailIds } = idsByKind(drafts)
    Promise.all([
      videoIds.length ? loadVideoDeleteSummary(videoIds) : Promise.resolve({ videos: 0, exports: 0 }),
      carouselIds.length ? loadCarouselDeleteSummary(carouselIds) : Promise.resolve({ carousels: 0, exports: 0 }),
    ]).then(
      ([videos, carousels]) =>
        setDeleting((current) =>
          current?.drafts === drafts
            ? {
                drafts,
                summary: {
                  videos: videos.videos,
                  videoExports: videos.exports,
                  carousels: carousels.carousels,
                  carouselExports: carousels.exports,
                  thumbnails: thumbnailIds.length,
                },
              }
            : current
        ),
      (error: unknown) => {
        setDeleting(null)
        showErrorToast(getCarouselErrorMessage(error))
      }
    )
  }

  async function removeDrafts(drafts: ContentDraft[]) {
    const { videoIds, carouselIds, thumbnailIds } = idsByKind(drafts)
    const done = await run(
      async () => {
        if (videoIds.length) {
          const { failed_ids } = await deleteProjectVideos(videoIds)
          if (failed_ids.length) throw new Error("A file of one of these videos would not come out of storage. Try deleting it again.")
        }
        if (carouselIds.length) await deleteCarousels(carouselIds)
        if (thumbnailIds.length) await removeThumbnails(thumbnailIds)
      },
      videoIds.length ? getProjectErrorMessage : carouselIds.length ? getCarouselErrorMessage : getThumbnailErrorMessage
    )
    if (done) setDeleting(null)
    return done
  }

  /**
   * Every card's menu has the same core, in the same order: Open in the
   * editor, Rename, Duplicate, then what only that kind does, then Delete
   * (Tyler, 16 Dec 2026: "It should all have the same functions", then "Same
   * core + extras"). Mass select comes first from the menu itself.
   */
  function itemsFor(draft: ContentDraft): RowMenuItem[] {
    const open: RowMenuItem[] = onOpen ? [{ label: "Open in the editor", icon: <SquareArrowOutUpRightIcon className="size-4" />, onSelect: () => onOpen(draft) }] : []
    const rename: RowMenuItem = { label: "Rename", icon: <PencilIcon className="size-4" />, onSelect: () => setRenaming({ draft, value: draft.name }) }
    const duplicate: RowMenuItem = {
      label: "Duplicate",
      icon: <CopyIcon className="size-4" />,
      onSelect: () =>
        void (draft.kind === "thumbnail"
          ? run(() => duplicateThumbnailDraft(draft.id), getThumbnailErrorMessage)
          : draft.kind === "video"
            ? run(() => duplicateProjectVideo(draft.id), getProjectErrorMessage)
            : run(() => duplicateCarousel(draft.id), getCarouselErrorMessage)),
    }
    const remove: RowMenuItem = { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => askToDelete([draft]) }
    if (draft.kind === "video" && draft.status === "archived") return [rename, ...thumbnailFor(draft), ...archivedFor(draft), remove]
    return [...open, rename, duplicate, ...extrasFor(draft), remove]
  }

  function thumbnailFor(draft: ContentDraft): RowMenuItem[] {
    return onMakeThumbnail ? [{ label: "Make a thumbnail", icon: <ImagePlusIcon className="size-4" />, onSelect: () => onMakeThumbnail(draft) }] : []
  }

  /** Undo until an Archived video's files are deleted, or another try at the ones storage would not let go. */
  function archivedFor(draft: Extract<ContentDraft, { kind: "video" }>): RowMenuItem[] {
    if (draft.archivedFiles?.goAt) return [{ label: "Undo Archived", icon: <Undo2Icon className="size-4" />, onSelect: () => archive.undo(draft.id) }]
    if (draft.archivedFiles?.unfinished) return [{ label: "Delete the rest of its files", icon: <HardDriveIcon className="size-4" />, onSelect: () => archive.ask([draft.id]) }]
    return []
  }

  /** What only one kind does, between Duplicate and Delete. A thumbnail has none. */
  function extrasFor(draft: ContentDraft): RowMenuItem[] {
    if (draft.kind === "thumbnail") return []
    if (draft.kind === "video") {
      const trimming = trim.started(draft.id)
      return [
        ...thumbnailFor(draft),
        ...(onAnotherLanguage ? [{ label: "Another language", icon: <LanguagesIcon className="size-4" />, onSelect: () => onAnotherLanguage(draft) }] : []),
        {
          label: trimming ? "Trimming" : "Trim to what's used",
          icon: trimming ? <Loader2Icon className="size-4 motion-safe:animate-spin" /> : <ScissorsIcon className="size-4" />,
          onSelect: () => trim.ask(draft.id),
        },
        ...(draft.status === "draft" ? [] : [{ label: "Archived", icon: <ArchiveIcon className="size-4" />, onSelect: () => archive.ask([draft.id]) }]),
      ]
    }
    return [
      {
        label: "Make a video",
        icon: <FilmIcon className="size-4" />,
        // The Export window's starting choices: each slide up for 3 seconds, cut from one to the next, no music.
        onSelect: () => {
          setMaking(draft.name)
          void run(
            () => makeVideoFromCarousel(draft.id, { secondsPerSlide: CAROUSEL_VIDEO_SECONDS.start, transition: "cut" }),
            getCarouselErrorMessage
          ).finally(() => setMaking(null))
        },
      },
      {
        label: draft.isTemplate ? "Stop offering as template" : "Offer as template",
        icon: <LayoutTemplateIcon className="size-4" />,
        onSelect: () => void run(() => markCarouselTemplate(draft.id, !draft.isTemplate), getCarouselErrorMessage),
      },
    ]
  }

  /** Rename, by kind. A thumbnail's name is its own and never the title YouTube gets (drizzle/0313). */
  function renameDraft(draft: ContentDraft, name: string) {
    if (draft.kind === "video") return run(() => renameProjectVideo(draft.id, name), getProjectErrorMessage)
    if (draft.kind === "thumbnail") return run(() => renameThumbnailDraft(draft.id, name), getThumbnailErrorMessage)
    return run(() => renameCarousel(draft.id, name), getCarouselErrorMessage)
  }

  const summary = deleting?.summary
  const elements = (
    <>
      {menu ? (
        <CrmRowMenu
          key={`${menu.draft.id}-${menu.x}-${menu.y}`}
          at={menu}
          massSelect={massSelect}
          items={itemsFor(menu.draft)}
          onClose={() => setMenu(null)}
        />
      ) : null}
      {trim.dialog}
      {archive.dialog}
      <NameDialog
        open={renaming !== null}
        title={`Rename ${RENAME_WORDS[renaming?.draft.kind ?? "carousel"].noun}`}
        description={
          <>
            {`The new name shows in Content and in the ${RENAME_WORDS[renaming?.draft.kind ?? "carousel"].editor}.`}
            {renaming?.draft.kind === "video" ? <WordsToAvoidNote text={renaming.value} /> : null}
          </>
        }
        cardTitle={RENAME_WORDS[renaming?.draft.kind ?? "carousel"].card}
        inputId="draft-rename"
        value={renaming?.value ?? ""}
        onValueChange={(value) => setRenaming((current) => (current ? { ...current, value } : current))}
        maxLength={renaming?.draft.kind === "video" ? VIDEO_NAME_MAX : CAROUSEL_NAME_MAX}
        placeholder={RENAME_WORDS[renaming?.draft.kind ?? "carousel"].placeholder}
        busy={busy}
        submitLabel="Rename"
        onSubmit={() => {
          if (!renaming?.value.trim()) return
          const { draft, value } = renaming
          void renameDraft(draft, value).then((done) => {
            if (done) setRenaming(null)
          })
        }}
        onClose={() => setRenaming(null)}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => (open ? null : setDeleting(null))}
        title={deleting?.drafts.length === 1 ? `Delete ${deleting.drafts[0].name}?` : `Delete ${deleting?.drafts.length ?? 0} drafts?`}
        description={summary ? describeDelete(summary) : "Counting what goes with them."}
        confirmLabel="Delete"
        loading={busy || !summary}
        onConfirm={() => {
          if (deleting) void removeDrafts(deleting.drafts)
        }}
      />
    </>
  )

  return {
    /** Opens a draft's right-click menu at the pointer. */
    openMenu: (draft: ContentDraft, x: number, y: number) => setMenu({ draft, x, y }),
    askToDelete,
    /** Archived for ticked videos, other kinds left out. `onDone` runs once they are Archived. */
    askToArchive: (drafts: ContentDraft[], onDone: () => void) => archive.ask(idsByKind(drafts).videoIds, { onDone }),
    making,
    elements,
  }
}

/** The ticked drafts' ids, kind by kind. */
function idsByKind(drafts: ContentDraft[]) {
  const of = (kind: ContentDraft["kind"]) => drafts.filter((draft) => draft.kind === kind).map((draft) => draft.id)
  return { videoIds: of("video"), carouselIds: of("carousel"), thumbnailIds: of("thumbnail") }
}

/**
 * What the delete window says, as the editors' own delete windows say it: a
 * video's exports go with it, a carousel's kept exports stay, and a
 * thumbnail goes with its picture.
 */
export function describeDelete({ videos, videoExports, carousels, carouselExports, thumbnails }: DeleteSummary) {
  const parts = [
    videos ? `${videos} ${plural(videos, "video")}${videoExports ? ` with ${videoExports} ${plural(videoExports, "export")}` : ""}` : "",
    carousels ? `${carousels} ${plural(carousels, "carousel")}` : "",
    thumbnails ? `${thumbnails} ${plural(thumbnails, "thumbnail")}` : "",
  ].filter(Boolean)
  const listed = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0]
  const kept = carouselExports ? ` The carousels' ${carouselExports} kept ${plural(carouselExports, "export")} stay.` : ""
  // As the Thumbnail editor's own delete window says it.
  const library = thumbnails
    ? " A starred thumbnail takes its picture out of the media library too; the rest of your media library stays."
    : " Your media library stays."
  // A thumbnail alone has no history; a video or a carousel does.
  if (!videos && !carousels) return `This deletes ${listed}.${library}`
  const one = videos + carousels + thumbnails === 1
  return `This deletes ${listed} and ${one ? "its" : "their"} history.${kept}${library}`
}
