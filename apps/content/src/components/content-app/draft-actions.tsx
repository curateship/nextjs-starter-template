import * as React from "react"
import { CopyIcon, FilmIcon, LayoutTemplateIcon, PencilIcon, Trash2Icon } from "lucide-react"

import { type ContentDraft } from "@/components/content-app/content-layout"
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
import { deleteProjectVideos, loadVideoDeleteSummary } from "@/lib/api/video/project-videos"
import { getProjectErrorMessage } from "@/lib/api/video/projects"
import { plural } from "@/lib/format/plural"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { CAROUSEL_NAME_MAX, CAROUSEL_VIDEO_SECONDS } from "@/lib/video/carousel-schema"

/** What deleting some drafts takes with them, counted before the window asks. */
type DeleteSummary = { videos: number; videoExports: number; carousels: number; carouselExports: number }

/**
 * What Content's drafts can do beyond opening (`workspace/docs/archive.md`,
 * "Drafts"):
 *
 * - **A carousel draft's right-click menu** (Tyler, 27 Nov 2026, of the
 *   Carousels list going): Mass select, Rename, Duplicate, Make a video,
 *   Offer as template, and Delete under a line. Move to project is not one
 *   of them (Tyler: "Remove it"); a carousel stays in the project it was made
 *   in. A video draft's menu is the ⋮ on its right panel, the same as in its
 *   editor (`workspace/docs/draft-panel.md`).
 * - **Delete for ticked drafts**, which asks first and says how many videos
 *   and carousels go, and how many kept exports stay.
 *
 * `onChanged` reads the drafts again after anything changed them.
 */
export function useDraftActions({
  massSelect,
  onChanged,
}: {
  massSelect: { on: boolean; onToggle: () => void } | null
  onChanged: () => void
}) {
  const [menu, setMenu] = React.useState<{ draft: Extract<ContentDraft, { kind: "carousel" }>; x: number; y: number } | null>(null)
  const [renaming, setRenaming] = React.useState<{ id: string; value: string } | null>(null)
  const [deleting, setDeleting] = React.useState<{ drafts: ContentDraft[]; summary: DeleteSummary | null } | null>(null)
  const [busy, setBusy] = React.useState(false)
  /** A carousel being made into a video, for the line that says so while it works. */
  const [making, setMaking] = React.useState<string | null>(null)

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
    const videoIds = drafts.filter((draft) => draft.kind === "video").map((draft) => draft.id)
    const carouselIds = drafts.filter((draft) => draft.kind === "carousel").map((draft) => draft.id)
    Promise.all([
      videoIds.length ? loadVideoDeleteSummary(videoIds) : Promise.resolve({ videos: 0, exports: 0 }),
      carouselIds.length ? loadCarouselDeleteSummary(carouselIds) : Promise.resolve({ carousels: 0, exports: 0 }),
    ]).then(
      ([videos, carousels]) =>
        setDeleting((current) =>
          current?.drafts === drafts
            ? { drafts, summary: { videos: videos.videos, videoExports: videos.exports, carousels: carousels.carousels, carouselExports: carousels.exports } }
            : current
        ),
      (error: unknown) => {
        setDeleting(null)
        showErrorToast(getCarouselErrorMessage(error))
      }
    )
  }

  async function removeDrafts(drafts: ContentDraft[]) {
    const videoIds = drafts.filter((draft) => draft.kind === "video").map((draft) => draft.id)
    const carouselIds = drafts.filter((draft) => draft.kind === "carousel").map((draft) => draft.id)
    const done = await run(async () => {
      if (videoIds.length) {
        const { failed_ids } = await deleteProjectVideos(videoIds)
        if (failed_ids.length) throw new Error("A file of one of these videos would not come out of storage. Try deleting it again.")
      }
      if (carouselIds.length) await deleteCarousels(carouselIds)
    }, videoIds.length ? getProjectErrorMessage : getCarouselErrorMessage)
    if (done) setDeleting(null)
    return done
  }

  function itemsFor(draft: Extract<ContentDraft, { kind: "carousel" }>): RowMenuItem[] {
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
      { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => askToDelete([draft]) },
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
    /** Opens a carousel draft's menu at the pointer. */
    openMenu: (draft: ContentDraft, x: number, y: number) => (draft.kind === "carousel" ? setMenu({ draft, x, y }) : undefined),
    askToDelete,
    making,
    elements,
  }
}

/**
 * What the delete window says, as the editors' own delete windows say it: a
 * video's exports go with it, a carousel's kept exports stay.
 */
export function describeDelete({ videos, videoExports, carousels, carouselExports }: DeleteSummary) {
  const parts = [
    videos ? `${videos} ${plural(videos, "video")}${videoExports ? ` with ${videoExports} ${plural(videoExports, "export")}` : ""}` : "",
    carousels ? `${carousels} ${plural(carousels, "carousel")}` : "",
  ].filter(Boolean)
  const kept = carouselExports ? ` The carousels' ${carouselExports} kept ${plural(carouselExports, "export")} stay.` : ""
  const one = videos + carousels === 1
  return `This deletes ${parts.join(" and ")} and ${one ? "its" : "their"} history.${kept} Your media library stays.`
}
