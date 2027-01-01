import { Link } from "@tanstack/react-router"
import {
  CircleDotIcon,
  ClapperboardIcon,
  ClockIcon,
  FilmIcon,
  FolderInputIcon,
  GaugeIcon,
  HistoryIcon,
  LayersIcon,
  LayoutTemplateIcon,
  RatioIcon,
  RulerIcon,
  TypeIcon,
  UserIcon,
  WorkflowIcon,
} from "lucide-react"

import type { ContentDraft } from "@/components/content-app/content-layout"
import type { DraftActions } from "@/components/content-app/draft-actions"
import { useDraftPlace } from "@/components/content-app/draft-details/draft-place"
import { When } from "@/components/content-app/when"
import { PropertyFact, PropertyMenuRow } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { getProjectErrorMessage, listProjects } from "@/lib/api/video/projects"
import { videoSizeText, type CarouselDraftDetails, type VideoDraftDetails } from "@/lib/content-app/draft-details"
import { useLoad } from "@/lib/hooks/use-load"
import { videoFrameRate } from "@/lib/video/footage-frame-rate"
import { CONTENT_STATUS_LABELS } from "@/lib/video/project-videos"
import { THUMBNAIL_SIZES } from "@/lib/video/thumbnails"
import { formatClock } from "@/lib/video/timeline-utils"

/**
 * What a draft is, as the lines of its Details on a dashboard
 * (`workspace/docs/draft-panel.md`). Its editor says the same in the card of
 * its own kind, where there is no Details.
 */

/**
 * What every kind's Details start with (Polish/23 Part 31): its name, changed
 * right here, and how it stands. `status` says more than the kind's status
 * where more is known.
 */
export function NameAndStatusLines({ draft, actions, status }: { draft: ContentDraft; actions: Pick<DraftActions, "rename" | "nameMax">; status?: string | null }) {
  return (
    <>
      <PropertyTextRow
        icon={<TypeIcon />}
        label="Name"
        value={draft.name}
        maxLength={actions.nameMax(draft)}
        onCommit={(name) => {
          if (!name) return false
          // `rename` says itself what went wrong.
          void actions.rename(draft, name).catch(() => undefined)
        }}
      />
      <PropertyFact icon={<CircleDotIcon />} label="Status" value={status || CONTENT_STATUS_LABELS[draft.status]} />
    </>
  )
}

/** A video's. */
export function VideoLines({ details }: { details: VideoDraftDetails }) {
  const { openPanel } = useDraftPlace()
  const saved = details.saved
  return (
    <>
      <PropertyFact icon={<RatioIcon />} label="Format" value={details.aspect} />
      <PropertyFact icon={<RulerIcon />} label="Size" value={videoSizeText(details.aspect, details.footage4k, details.originalsDeleted)} />
      <PropertyFact icon={<ClockIcon />} label="Length" value={formatClock(details.durationMs)} />
      <PropertyFact icon={<FilmIcon />} label="Clips" value={String(details.clipCount)} />
      <PropertyFact icon={<LayersIcon />} label="Tracks" value={String(details.lanes)} />
      {saved ? <PropertyFact icon={<GaugeIcon />} label="Frame rate" value={`${videoFrameRate(saved.frameRate.picked, saved.frameRate.footage)} fps`} /> : null}
      <PropertyFact icon={<HistoryIcon />} label="Last edited" value={<When at={details.updatedAt} />} />
      {details.lastEditedBy ? <PropertyFact icon={<UserIcon />} label="Edited by" value={details.lastEditedBy} /> : null}
      {details.fromRun ? (
        <PropertyFact
          icon={<WorkflowIcon />}
          label="Flow"
          // Opens the run on the project's Flow tab, to make a step again (Tyler, 28 Nov 2026).
          value={
            <Link
              to="/admin/projects/$projectId"
              params={{ projectId: details.projectId }}
              search={{ pane: "flow", run: details.fromRun.runId }}
              className="underline-offset-2 hover:underline"
            >
              {details.fromRun.flowName}
            </Link>
          }
        />
      ) : null}
      {details.template ? (
        <PropertyFact
          icon={<LayoutTemplateIcon />}
          label="Template"
          value={
            openPanel ? (
              <button type="button" className="min-w-0 truncate underline-offset-2 hover:underline" onClick={() => openPanel("templates")}>
                {details.template.name}
              </button>
            ) : (
              details.template.name
            )
          }
        />
      ) : null}
    </>
  )
}

/** A carousel's, in Tyler's order: Format, Slides, Last edited. */
export function CarouselLines({ details }: { details: CarouselDraftDetails }) {
  return (
    <>
      <PropertyFact icon={<RatioIcon />} label="Format" value={details.format} />
      <PropertyFact icon={<LayersIcon />} label="Slides" value={String(details.slides)} />
      <PropertyFact icon={<HistoryIcon />} label="Last edited" value={<When at={details.updatedAt} />} />
      {details.isTemplate ? <PropertyFact icon={<LayoutTemplateIcon />} label="Template" value="Yes" tip="New carousels can start from it." /> : null}
    </>
  )
}

/** A thumbnail's. */
export function ThumbnailLines({ draft }: { draft: Extract<ContentDraft, { kind: "thumbnail" }> }) {
  const size = THUMBNAIL_SIZES[draft.shape]
  return (
    <>
      <PropertyFact icon={<ClapperboardIcon />} label="For video" value={draft.forVideo ?? "None"} tone={draft.forVideo ? "plain" : "empty"} />
      <PropertyFact icon={<RulerIcon />} label="Size" value={`${size.width} × ${size.height}`} />
      <PropertyFact icon={<HistoryIcon />} label="Last edited" value={<When at={draft.updatedAt} />} />
    </>
  )
}

/**
 * Move to, a line of Details (Tyler, 16 Dec 2026: "Keep Move to, drop Copy
 * to"): a video's moves the whole video, with its history, exports,
 * thumbnails, language copies and posts (`moveVideos` on the server); an
 * upload's moves that one. No line while there is no other project. `move`
 * says itself what went wrong.
 */
export function MoveToLine({ projectId, move, busy }: { /** The project it is in now, left out of the list. */ projectId: string; move: (targetProjectId: string) => void; busy: boolean }) {
  // No list, no line: clicking nothing cannot fail.
  const projects = useLoad(() => listProjects({ pageSize: 100 }), getProjectErrorMessage, { remember: "content-move-to-projects" })
  const others = projects.data?.projects.filter((project) => project.id !== projectId) ?? []
  if (!others.length) return null
  return (
    <PropertyMenuRow
      icon={<FolderInputIcon />}
      label="Move to"
      value={busy ? "Moving" : "A project"}
      tone="empty"
      busy={busy}
      options={others.map((project) => ({ value: project.id, label: project.name }))}
      selected=""
      onPick={move}
    />
  )
}
