import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { FilmIcon, GalleryHorizontalIcon, ImageIcon, Loader2Icon, PlusIcon, UploadIcon, WorkflowIcon } from "lucide-react"

import { NewCarouselPopover } from "@/components/carousel-studio/new-carousel-dialog"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { FoldingMenu, MenuAction } from "@/components/shared/folding-menu"
import { NewVideoPopover } from "@/components/video-editor/new-video-popover"
import { RunFlowPopover } from "@/components/video-flow/run-flow-popover"
import { getEditorsErrorMessage, newThumbnailIn } from "@/lib/api/content-app/editors"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * "+ Add": the one primary button, opening a menu (Travel's trip page pattern).
 * Create video opens New video's popover under Add, a name and a shape or a
 * template, and the video it makes opens in the editor (Tyler, 27 Nov 2026:
 * "Pressing the create video button should open a popover and also after I
 * click create video, it doesnt direct me to the video editor"). Create
 * carousel does the same with New carousel's popover: blank, a template or
 * Write it with AI, opening the carousel editor (Tyler, 27 Nov 2026: "I can
 * create a video, now I want to be able to create a carousels"). Run a flow
 * lists the flows under Add and starts one for this project, opening its
 * steps on the project's Flow tab (Tyler, 28 Nov 2026: "Run a flow from Add",
 * "In the project's Flow tab"). Create thumbnail makes a blank wide one for no
 * video and opens it in the Thumbnail editor (Tyler, 3 Dec 2026, "Yes, list
 * them there"; thumbnails.md).
 */
export function AddMenu({
  projectId,
  description,
  open,
  onOpenChange: setOpen,
  onUpload,
}: {
  projectId: string
  description: string
  /** Held by the list, so an empty list's own Add opens this menu too. */
  open: boolean
  onOpenChange: (open: boolean) => void
  onUpload: () => void
}) {
  const navigate = useNavigate()
  const [creating, setCreating] = React.useState<"video" | "carousel" | "flow" | null>(null)
  // The menu gives focus back to Add as it closes, which would close the popover the same moment.
  const keepFocus = React.useRef(false)
  const create = (kind: "video" | "carousel" | "flow") => {
    keepFocus.current = true
    setOpen(false)
    setCreating(kind)
  }
  const [makingThumbnail, setMakingThumbnail] = React.useState(false)
  const createThumbnail = () => {
    // Pressed again while the first is on its way (the menu reopened shows the spinner): one thumbnail, not two.
    if (makingThumbnail) return
    setOpen(false)
    setMakingThumbnail(true)
    newThumbnailIn(projectId)
      .then((made) => navigate({ to: "/admin/thumbnails/$projectId", params: { projectId: made.projectId }, search: { thumbnail: made.thumbnailId } }))
      .catch((error: unknown) => showErrorToast(getEditorsErrorMessage(error)))
      .finally(() => setMakingThumbnail(false))
  }
  return (
    <NewVideoPopover
      projectId={projectId}
      aspect="9:16"
      side="bottom"
      // Add sits at the right of the header, so it opens leftwards under it, as the header's menus do.
      align="end"
      withTemplates
      anchorOnly
      open={creating === "video"}
      onOpenChange={(next) => setCreating(next ? "video" : null)}
      onCreated={(videoId, panel) => navigate({ to: "/admin/video-editor/$projectId", params: { projectId }, search: { video: videoId, panel } })}
    >
    <NewCarouselPopover
      carouselProjectId={projectId}
      startTopic={description}
      open={creating === "carousel"}
      onOpenChange={(next) => setCreating(next ? "carousel" : null)}
      onCreated={(carousel) => navigate({ to: "/admin/video-carousels/$projectId", params: { projectId }, search: { carousel: carousel.id } })}
    >
    <RunFlowPopover
      projectId={projectId}
      open={creating === "flow"}
      onOpenChange={(next) => setCreating(next ? "flow" : null)}
      onStarted={(runId) => navigate({ to: "/admin/projects/$projectId", params: { projectId }, search: { pane: "flow", run: runId } })}
    >
    <FoldingMenu
      label="Add to the project"
      fit
      open={open}
      onOpenChange={setOpen}
      onCloseAutoFocus={(event) => {
        if (!keepFocus.current) return
        keepFocus.current = false
        event.preventDefault()
      }}
      trigger={
        <DashboardToolbarButton type="button">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">Add</span>
        </DashboardToolbarButton>
      }
    >
      <MenuAction
        icon={<UploadIcon className="size-4" />}
        onClick={() => {
          setOpen(false)
          onUpload()
        }}
      >
        Upload or pick files
      </MenuAction>
      <MenuAction icon={<FilmIcon className="size-4" />} onClick={() => create("video")}>
        {/* Tyler, 27 Nov 2026: rename it to "Create video". */}
        Create video
      </MenuAction>
      <MenuAction icon={<GalleryHorizontalIcon className="size-4" />} onClick={() => create("carousel")}>
        Create carousel
      </MenuAction>
      <MenuAction
        icon={makingThumbnail ? <Loader2Icon className="size-4 animate-spin" /> : <ImageIcon className="size-4" />}
        onClick={createThumbnail}
      >
        Create thumbnail
      </MenuAction>
      <MenuAction icon={<WorkflowIcon className="size-4" />} onClick={() => create("flow")}>
        Run a flow
      </MenuAction>
    </FoldingMenu>
    </RunFlowPopover>
    </NewCarouselPopover>
    </NewVideoPopover>
  )
}
