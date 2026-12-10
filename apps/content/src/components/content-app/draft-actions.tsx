import * as React from "react"
import {
  ClapperboardIcon,
  CopyIcon,
  FilmIcon,
  HardDriveIcon,
  ImagePlusIcon,
  LanguagesIcon,
  LayoutTemplateIcon,
  Loader2Icon,
  PencilIcon,
  ScissorsIcon,
  Trash2Icon,
} from "lucide-react"

import { type ContentDraft } from "@/components/content-app/content-layout"
import { useTrimToUsed } from "@/components/content-app/draft-details/use-trim-to-used"
import { useFreeUpSpace } from "@/components/content-app/free-up-space"
import { CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { NameDialog } from "@/components/shared/dashboard/name-dialog"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import {
  deleteCarousels,
  duplicateCarousel,
  getCarouselErrorMessage,
  loadCarouselDeleteSummary,
  makeVideoFromCarousel,
  markCarouselTemplate,
  renameCarousel,
} from "@/lib/api/video/carousels"
import { deleteProjectVideos, duplicateProjectVideo, loadVideoDeleteSummary } from "@/lib/api/video/project-videos"
import { getProjectErrorMessage } from "@/lib/api/video/projects"
import { duplicateThumbnailDraft, getThumbnailErrorMessage, removeThumbnails } from "@/lib/api/video/thumbnails"
import { plural } from "@/lib/format/plural"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { CAROUSEL_NAME_MAX, CAROUSEL_VIDEO_SECONDS } from "@/lib/video/carousel-schema"

/** What deleting some drafts takes with them, counted before the window asks. */
type DeleteSummary = { videos: number; videoExports: number; carousels: number; carouselExports: number; thumbnails: number }

/**
 * What Content's drafts can do beyond opening (`workspace/docs/archive.md`,
 * "Drafts"):
 *
 * - **A carousel draft's right-click menu** (Tyler, 27 Nov 2026, of the
 *   Carousels list going): Mass select, Rename, Duplicate, Make a video,
 *   Offer as template, and Delete under a line. Move to project is not one
 *   of them (Tyler: "Remove it"); a carousel stays in the project it was made
 *   in.
 * - **A video draft's right-click menu** is Mass select, Edit video (Tyler,
 *   5 Dec 2026: "Add a link to edit video"), then what its ⋮ does: Make a
 *   thumbnail, Another language, Trim to what's used, Free up space
 *   (`workspace/docs/free-up-space.md`), Duplicate, and Delete under a
 *   line. **A thumbnail draft's** is Mass select, Duplicate and Delete
 *   (Tyler, 5 Dec 2026: "I should be able to right click to delete,
 *   duplicate and mass select like i can with other tables"; Polish/07
 *   Part 42). Renaming, exporting and the Languages tab stay on the ⋮ of the
 *   video's right panel (`workspace/docs/draft-panel.md`).
 * - **Delete for ticked drafts**, which asks first and says how many videos,
 *   carousels and thumbnails go, and how many kept exports stay.
 * - **Free up space for ticked videos** (Part 25), the same window as a
 *   video's own.
 *
 * `onChanged` reads the drafts again after anything changed them.
 */
export function useDraftActions({
  massSelect,
  onChanged,
  onOpen,
  onMakeThumbnail,
  onAnotherLanguage,
}: {
  massSelect: { on: boolean; onToggle: () => void } | null
  onChanged: () => void
  /** Opens a draft in its editor, for a video's Edit video. */
  onOpen?: (draft: ContentDraft) => void
  /** A video's Make a thumbnail: the Thumbnail editor, for that video. */
  onMakeThumbnail?: (draft: ContentDraft) => void
  /** A video's Another language: its editor's Translate panel. */
  onAnotherLanguage?: (draft: ContentDraft) => void
}) {
  const [menu, setMenu] = React.useState<{ draft: ContentDraft; x: number; y: number } | null>(null)
  const [renaming, setRenaming] = React.useState<{ id: string; value: string } | null>(null)
  const [deleting, setDeleting] = React.useState<{ drafts: ContentDraft[]; summary: DeleteSummary | null } | null>(null)
  const [busy, setBusy] = React.useState(false)
  /** A carousel being made into a video, for the line that says so while it works. */
  const [making, setMaking] = React.useState<string | null>(null)
  const trim = useTrimToUsed()
  const free = useFreeUpSpace({ onChanged })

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

  function askToDelete(drafts: ContentDraft[]) {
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

  function itemsFor(draft: ContentDraft): RowMenuItem[] {
    const remove: RowMenuItem = { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => askToDelete([draft]) }
    if (draft.kind === "thumbnail") {
      return [
        { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => void run(() => duplicateThumbnailDraft(draft.id), getThumbnailErrorMessage) },
        remove,
      ]
    }
    if (draft.kind === "video") {
      const trimming = trim.started(draft.id)
      return [
        ...(onOpen ? [{ label: "Edit video", icon: <ClapperboardIcon className="size-4" />, onSelect: () => onOpen(draft) }] : []),
        ...(onMakeThumbnail ? [{ label: "Make a thumbnail", icon: <ImagePlusIcon className="size-4" />, onSelect: () => onMakeThumbnail(draft) }] : []),
        ...(onAnotherLanguage ? [{ label: "Another language", icon: <LanguagesIcon className="size-4" />, onSelect: () => onAnotherLanguage(draft) }] : []),
        {
          label: trimming ? "Trimming" : "Trim to what's used",
          icon: trimming ? <Loader2Icon className="size-4 motion-safe:animate-spin" /> : <ScissorsIcon className="size-4" />,
          onSelect: () => trim.ask(draft.id),
        },
        { label: "Free up space", icon: <HardDriveIcon className="size-4" />, onSelect: () => free.ask({ videoIds: [draft.id] }) },
        { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => void run(() => duplicateProjectVideo(draft.id), getProjectErrorMessage) },
        remove,
      ]
    }
    return [
      { label: "Rename", icon: <PencilIcon className="size-4" />, onSelect: () => setRenaming({ id: draft.id, value: draft.name }) },
      { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => void run(() => duplicateCarousel(draft.id), getCarouselErrorMessage) },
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
      remove,
    ]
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
      {free.dialog}
      <NameDialog
        open={renaming !== null}
        title="Rename carousel"
        description="The new name shows in Content and in the carousel editor."
        cardTitle="Carousel"
        inputId="draft-rename"
        value={renaming?.value ?? ""}
        onValueChange={(value) => setRenaming((current) => (current ? { ...current, value } : current))}
        maxLength={CAROUSEL_NAME_MAX}
        placeholder="Five ways to improve your hook"
        busy={busy}
        submitLabel="Rename"
        onSubmit={() => {
          if (!renaming?.value.trim()) return
          const { id, value } = renaming
          void run(() => renameCarousel(id, value), getCarouselErrorMessage).then((done) => {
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
    /** Free up space for ticked videos (other kinds are left out) or a whole project (Parts 24, 25). */
    askToFreeUp: (from: ContentDraft[] | { projectId: string }) => {
      if (!Array.isArray(from)) return free.ask(from)
      const videoIds = idsByKind(from).videoIds
      if (videoIds.length) free.ask({ videoIds })
    },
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
