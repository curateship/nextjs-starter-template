import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { FilmIcon, ListVideoIcon, PlusIcon } from "lucide-react"

import { listTimeText } from "@/lib/content-app/list-time"
import { Button } from "@/components/ui/button"
import { PiecesPanel, type PiecesAdapter } from "@/components/video-assets/pieces-panel"
import { useEditorStandingWords } from "@/components/content-app/draft-details/editor-draft-details"
import { useEditorRuntime, useEditorSelector, useEditorVideoName } from "@/components/video-editor/editor-store"
import { NewVideoPopover } from "@/components/video-editor/new-video-popover"
import { useProjectGuest } from "@/components/video-editor/project-guest"
import { useProjectSettings } from "@/components/video-editor/project-settings-context"
import { useEditorBack } from "@/components/content-app/editor-back"
import { binThings } from "@/lib/api/archive/items"
import { archivedVideoPlace } from "@/lib/content-app/archived-place"
import { getProjectErrorMessage, listProjects } from "@/lib/api/video/projects"
import {
  archiveProjectVideos,
  deleteProjectVideos,
  duplicateProjectVideo,
  listVideos,
  loadVideoDeleteSummary,
  moveProjectVideos,
  pinProjectVideo,
  renameProjectVideo,
  type VideoItem,
} from "@/lib/api/video/project-videos"
import { plural } from "@/lib/format/plural"
import { VIDEO_STATUSES } from "@/lib/video/project-videos"
import { requestNote } from "@/lib/video/request-note"
import { videoLength } from "@/lib/video/timeline-utils"

/**
 * The Videos tab, first on the editor's rail (`workspace/docs/project-videos.md`).
 * It lists the project's videos, and clicking one opens it in the player.
 * Tyler, 1 Nov 2026: "the left panel lists the videos called "Videos" as the
 * first selected rail tab".
 *
 * The list itself is the shared `PiecesPanel`, which the carousel editor's
 * Carousels tab uses too; this hands it the video calls. A guest sent from
 * Project opens any video in the project; making, renaming, moving and
 * deleting are the owner's.
 */
export function VideosPanel() {
  const { projectId, videoId, saveNow } = useEditorRuntime()
  const openName = useEditorVideoName()
  const openAspect = useEditorSelector((state) => state.aspect)
  const guest = useProjectGuest() !== null
  const back = useEditorBack()
  const { project } = useProjectSettings()
  const navigate = useNavigate()
  // A finished export changes where the open video stands, and the list reads itself again (Polish/13 Part 1).
  // The first words read for a video are not a change, so opening one doesn't read the list twice.
  const standing = useEditorStandingWords()
  const [standingSeen, setStandingSeen] = React.useState({ words: standing, changes: 0 })
  if (standing !== standingSeen.words) {
    setStandingSeen({ words: standing, changes: standingSeen.changes + (standing !== null && standingSeen.words !== null ? 1 : 0) })
  }

  /** Opens a video in the player, saving the open one's last edit first. */
  async function open(id: string, inProject = projectId, panel?: "templates") {
    await saveNow()
    await navigate({
      to: guest ? "/guest/video-editor/$projectId" : "/admin/video-editor/$projectId",
      params: { projectId: inProject },
      search: { video: id, ...(panel ? { panel } : {}) },
    })
  }

  const adapter: PiecesAdapter<VideoItem> = {
    one: "video",
    many: "videos",
    title: "Videos",
    // Tyler, 20 Dec 2026: the heading "should be changed to "Projectname videos"". Videos in no project have none.
    owner: back?.noProject ? undefined : (back?.name ?? project.name),
    icon: <ListVideoIcon className="size-4" />,
    projectId,
    openId: videoId,
    openName,
    canChange: !guest,
    statuses: guest ? VIDEO_STATUSES.filter((status) => status !== "archived") : VIDEO_STATUSES,
    readAgain: standingSeen.changes,
    list: async (query) => {
      const loaded = await listVideos({ projectId, ...query })
      return { ...loaded, items: loaded.videos }
    },
    open,
    // Its files are deleted, so it shows on the project's Content, where its panel is (archived-videos.md).
    openArchived: async (id) => {
      await saveNow()
      await navigate(archivedVideoPlace(projectId, back, id))
    },
    reopenProject: () =>
      void navigate({
        to: guest ? "/guest/video-editor/$projectId" : "/admin/video-editor/$projectId",
        params: { projectId },
        search: { video: undefined },
      }),
    rename: renameProjectVideo,
    duplicate: duplicateProjectVideo,
    pin: pinProjectVideo,
    archive: archiveProjectVideos,
    move: {
      otherProjects: async () =>
        (await listProjects({ pageSize: 100 })).projects.filter((project) => project.id !== projectId),
      run: moveProjectVideos,
      note: "Its history and exports go with it. First frames and AI shots stay with this project.",
    },
    // No project's videos have no Bin to be put back from.
    moveToBin:
      back && !back.noProject
        ? async (ids) => {
            if (ids.includes(videoId)) await saveNow()
            await binThings(ids.map((id) => ({ kind: "video" as const, id })))
          }
        : undefined,
    deleteSummary: async (ids) => {
      const summary = await loadVideoDeleteSummary(ids)
      return { count: summary.videos, exports: summary.exports }
    },
    remove: deleteProjectVideos,
    describeDelete: ({ count, exports }) =>
      `This deletes ${count} ${plural(count, "video")} with ${exports} ${plural(exports, "export")} and their history. First frames, AI shots and your media library stay.`,
    errorMessage: getProjectErrorMessage,
    row: (video) => ({
      thumbnail: video.thumbnail_url,
      lines: [
        videoLength(video.duration_ms),
        `${video.aspect} · ${listTimeText(video.updated_at)}`,
      ],
      status: video.status,
      Icon: FilmIcon,
      // A video asked for in Promo shows what was asked (part 42).
      // A draft made from Research shows its script's first line.
      note:
        requestNote(video.promo_brief, video.name) ??
        (video.viral_script
          ? { line: `From Research: ${video.viral_script.trim().split("\n")[0]}`, full: video.viral_script }
          : undefined),
    }),
    pending: (video) => video.thumbnail_pending,
    newButton: (
      <NewVideoPopover
        projectId={projectId}
        aspect={openAspect}
        tooltip="New video"
        withTemplates={!guest}
        onCreated={(id, panel) => open(id, projectId, panel)}
      >
        <Button type="button" variant="ghost" size="icon" aria-label="New video">
          <PlusIcon />
        </Button>
      </NewVideoPopover>
    ),
  }

  return <PiecesPanel adapter={adapter} />
}
