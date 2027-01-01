import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import { ImagesIcon, LayoutTemplateIcon, PlusIcon } from "lucide-react"

import { listTimeText } from "@/lib/content-app/list-time"
import { NewCarouselDialog } from "@/components/carousel-studio/new-carousel-dialog"
import { StaticSlidePreview } from "@/components/carousel-studio/slide-layer"
import { Button } from "@/components/ui/button"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { PiecesPanel, type PiecesAdapter } from "@/components/video-assets/pieces-panel"
import { binThings } from "@/lib/api/archive/items"
import {
  archiveCarousels,
  deleteCarousels,
  duplicateCarousel,
  getCarouselErrorMessage,
  listCarousels,
  loadCarouselDeleteSummary,
  markCarouselTemplate,
  pinCarousel,
  renameCarousel,
  type CarouselListItem,
} from "@/lib/api/video/carousels"
import { plural } from "@/lib/format/plural"
import { CAROUSEL_STATUSES } from "@/lib/video/project-videos"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * The Carousels tab, first on the carousel editor's rail and picked when a
 * carousel project opens (workspace/docs/carousel-project-carousels.md). It
 * is the Videos tab's own panel, `PiecesPanel`, handed the carousel calls.
 */
export function CarouselsPanel({
  projectId,
  noProject,
  openId,
  openName,
  beforeLeaving,
}: {
  projectId: string
  /** The carousels in no project, which have no Bin to be put back from. */
  noProject: boolean
  /** The carousel open in the editor. */
  openId: string
  openName: string
  /** Saves the open carousel's last edit before another one opens. */
  beforeLeaving: () => Promise<void>
}) {
  const navigate = useNavigate()
  const router = useRouter()
  const [creating, setCreating] = React.useState(false)

  async function open(id: string, inProject = projectId) {
    await beforeLeaving()
    await navigate({
      to: "/admin/video-carousels/$projectId",
      params: { projectId: inProject },
      search: { carousel: id },
    })
  }

  const adapter: PiecesAdapter<CarouselListItem> = {
    one: "carousel",
    many: "carousels",
    title: "Carousels",
    icon: <ImagesIcon className="size-4" />,
    projectId,
    openId,
    openName,
    canChange: true,
    statuses: CAROUSEL_STATUSES,
    list: async (query) => {
      // Filter offers a carousel its own statuses only, so "archived" never comes.
      const loaded = await listCarousels(projectId, { ...query, status: query.status === "archived" ? undefined : query.status })
      return { ...loaded, items: loaded.carousels }
    },
    open,
    reopenProject: () =>
      void navigate({
        to: "/admin/video-carousels/$projectId",
        params: { projectId },
        search: { carousel: undefined },
      }),
    rename: async (id, name) => {
      await renameCarousel(id, name)
      // The editor's header names the open carousel from the page's data.
      if (id === openId) await router.invalidate()
    },
    duplicate: (id) => duplicateCarousel(id),
    pin: pinCarousel,
    archive: archiveCarousels,
    // No Move to project: a carousel stays in the project it was made in (Tyler, 27 Nov 2026: "Remove it").
    moveToBin: noProject
      ? undefined
      : async (ids) => {
          if (ids.includes(openId)) await beforeLeaving()
          await binThings(ids.map((id) => ({ kind: "carousel" as const, id })))
        },
    deleteSummary: async (ids) => {
      const summary = await loadCarouselDeleteSummary(ids)
      return { count: summary.carousels, exports: summary.exports }
    },
    remove: deleteCarousels,
    describeDelete: ({ count, exports }) =>
      `This deletes ${count} ${plural(count, "carousel")} and ${count === 1 ? "its" : "their"} history.${exports ? ` ${exports} kept ${plural(exports, "export")} stay on the project's Content.` : ""} The images stay in your media library.`,
    errorMessage: getCarouselErrorMessage,
    row: (carousel) => ({
      thumbnail: carousel.thumbnail_url,
      // With no picture on it, the first slide is drawn, as the carousel's card on Content draws it.
      picture: carousel.first_slide ? (
        <span className="h-full" style={{ aspectRatio: carousel.format.replace(":", " / ") }} aria-hidden="true">
          <StaticSlidePreview slide={carousel.first_slide} format={carousel.format} index={0} count={carousel.slide_count} />
        </span>
      ) : undefined,
      lines: [
        `${carousel.slide_count} ${plural(carousel.slide_count, "slide")}`,
        `${carousel.format} · ${listTimeText(carousel.updated_at)}`,
      ],
      status: carousel.status,
      Icon: ImagesIcon,
    }),
    newButton: (
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="New carousel"
            onClick={() => setCreating(true)}
          >
            <PlusIcon />
          </Button>
        </TooltipTrigger>
        <TooltipContent>New carousel</TooltipContent>
      </Tooltip>
    ),
    // Templates are marked here, and offered in New carousel. Add to project is
    // not here: a finished export goes into the project's Archive by itself.
    extraMenu: (carousel, reload) => (
      <DropdownMenuItem
        onSelect={() =>
          void markCarouselTemplate(carousel.id, !carousel.is_template)
            .then(() => {
              reload()
            })
            .catch((error) => showErrorToast(getCarouselErrorMessage(error)))
        }
      >
        <LayoutTemplateIcon />
        {carousel.is_template ? "Stop offering as template" : "Offer as template"}
      </DropdownMenuItem>
    ),
  }

  return (
    <>
      <PiecesPanel adapter={adapter} />
      <NewCarouselDialog
        open={creating}
        carouselProjectId={projectId}
        onClose={() => setCreating(false)}
        onCreated={(carousel) => void open(carousel.id)}
      />
    </>
  )
}
