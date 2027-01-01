import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  DownloadIcon,
  ExternalLinkIcon,
  FilmIcon,
  Loader2Icon,
  RefreshCwIcon,
  TrendingDownIcon,
  UploadIcon,
} from "lucide-react"

import { CARD_BUTTON, CardButtons, CardNote, DraftCard, WIDE_CARD_BUTTON } from "@/components/content-app/draft-details/draft-card"
import { CopyLabel } from "@/components/content-app/copy-label"
import { copyText } from "@/components/content-app/copy-text"
import { useCopiedFlash } from "@/components/content-app/use-copied-flash"
import { useDraftPlace } from "@/components/content-app/draft-details/draft-place"
import { Hint } from "@/components/video-assets/hint"
import { ExportCover } from "@/components/video-editor/export-cover"
import { RunningExportCard } from "@/components/video-editor/running-export-card"
import { isExportActive } from "@/components/video-editor/use-project-exports"
import { RetentionChart } from "@/components/video-retention/retention-chart"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { getExportErrorMessage, retryExport, stopExport, type RenderJobSummary } from "@/lib/api/video/exports"
import { getRetentionErrorMessage, loadExportRetention } from "@/lib/api/video/youtube-retention"
import { archiveCopyArriving, youtubeCopy, type DraftArchiveCopy, type DraftExports } from "@/lib/content-app/draft-details"
import { formatFileSize } from "@/lib/format/format-bytes"
import { formatDate } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { aiPartLines, aiPartsParagraph, NOTHING_MADE_BY_AI } from "@/lib/video/ai-parts"
import { watchedLength } from "@/lib/video/retention"

/**
 * The cards about a draft's exports (`workspace/docs/draft-panel.md`, Parts
 * 8, 9, 14, 15 and 17): its newest exports, what the AI made in one, and the
 * curve YouTube drew for whichever export has a YouTube link pasted. Its share
 * link is on the ⋮ (`share-link-rows.tsx`).
 */

function exportName(job: RenderJobSummary) {
  return job.title ?? "Untitled export"
}

/**
 * The newest three exports, with Download, the reason a failed one gave and Try again, and All exports. `picture` is
 * the video's main thumbnail, which a running export shows until it has a cover (Polish/10 Part 2).
 */
export function ExportsCard({
  exports,
  picture = null,
  youtube = null,
  onChanged,
}: {
  exports: DraftExports
  picture?: string | null
  /** A video's own project, its Archive copies and the project's YouTube channels, for Post to YouTube. Null for a carousel and for a guest. */
  youtube?: { projectId: string; wentOut: DraftArchiveCopy[]; channels: number } | null
  onChanged: () => void
}) {
  const { openPanel } = useDraftPlace()
  const navigate = useNavigate()
  const copy = youtube ? youtubeCopy(youtube.wentOut, youtube.projectId) : null
  // A finished export whose Archive copy is still being made (archive.md): Post to YouTube waits for it.
  const arriving = Boolean(youtube && !copy && archiveCopyArriving(youtube.wentOut))
  const [busyId, setBusyId] = React.useState<string | null>(null)

  async function stop(job: RenderJobSummary) {
    setBusyId(job.id)
    dismissErrorToast()
    try {
      await stopExport(job.id)
      onChanged()
    } catch (error) {
      showErrorToast(getExportErrorMessage(error))
    } finally {
      setBusyId(null)
    }
  }

  async function retry(job: RenderJobSummary) {
    setBusyId(job.id)
    dismissErrorToast()
    try {
      await retryExport(job.id)
      onChanged()
    } catch (error) {
      showErrorToast(getExportErrorMessage(error))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <DraftCard id="exports" title="Exports" icon={<UploadIcon />}>
      {!exports.newest.length ? (
        <>
          <CardNote>Not exported yet.</CardNote>
          {/* The editor's Exports, where Export is at the top (Polish/10 Part 16). */}
          {openPanel ? (
            <div>
              <Button type="button" variant="outline" size="sm" className={CARD_BUTTON} onClick={() => openPanel("exports")}>
                Open Exports
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <ul className="@container grid gap-3">
          {exports.newest.map((job) =>
            isExportActive(job) ? (
              <li key={job.id} className="min-w-0">
                <RunningExportCard
                  job={job}
                  name={exportName(job)}
                  picture={picture}
                  stopping={busyId === job.id}
                  onStop={() => void stop(job)}
                />
              </li>
            ) : (
            <li key={job.id} className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-2 @[15rem]:grid-cols-[4rem_minmax(0,1fr)_auto] @[15rem]:gap-3">
              <span className="flex aspect-video items-center justify-center overflow-hidden rounded-md bg-muted">
                {job.has_thumbnail ? (
                  <ExportCover exportId={job.id} className="size-full object-contain" fallback={<FilmIcon className="size-4 text-muted-foreground" />} />
                ) : (
                  <FilmIcon className="size-4 text-muted-foreground" />
                )}
              </span>
              <span className="grid min-w-0 gap-0.5">
                <span className="line-clamp-2 text-sm leading-snug font-medium break-words">{exportName(job)}</span>
                <ExportLine job={job} shared={exports.sharedIds.includes(job.id)} />
              </span>
              {job.status === "ready" ? (
                <Hint label="Download">
                  <Button asChild variant="outline" size="icon">
                    <a
                      href={`/api/v1/video/exports/${job.id}/file?filename=${encodeURIComponent(exportName(job))}`}
                      download
                      aria-label={`Download ${exportName(job)}`}
                    >
                      <DownloadIcon />
                    </a>
                  </Button>
                </Hint>
              ) : job.status === "error" ? (
                // Part 9: a failed export says why, beside the way to try again.
                <Hint label="Try again">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={`Try ${exportName(job)} again`}
                    disabled={busyId === job.id}
                    onClick={() => void retry(job)}
                  >
                    {busyId === job.id ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />}
                  </Button>
                </Hint>
              ) : (
                <span />
              )}
            </li>
            )
          )}
        </ul>
      )}
      {copy && youtube && !youtube.channels ? (
        <div className="grid gap-0.5 rounded-lg bg-muted/50 p-3 text-sm">
          <p className="font-medium">No YouTube channel yet</p>
          <p className="text-muted-foreground">Add one from the channel list in New post.</p>
        </div>
      ) : null}
      {(exports.total && openPanel) || copy || arriving ? (
        <CardButtons>
          {exports.total && openPanel ? (
            <Button type="button" variant="outline" className={WIDE_CARD_BUTTON} onClick={() => openPanel("exports")}>
              {exports.total > exports.newest.length ? `All ${exports.total} exports` : "All exports"}
            </Button>
          ) : null}
          {/* YouTube's New post with this export already picked, its thumbnail filled as From archive does (Features/08 Part 6). */}
          {copy && youtube ? (
            <Button
              type="button"
              className={WIDE_CARD_BUTTON}
              onClick={() =>
                void navigate({
                  to: "/admin/projects/$projectId",
                  params: { projectId: youtube.projectId },
                  search: { network: "youtube", newPost: copy.id },
                })
              }
            >
              {/* It opens New post either way; with no channel the box above says where to add one (Polish/13 Part 27). */}
              Post to YouTube
            </Button>
          ) : null}
          {arriving ? (
            <Button type="button" className={WIDE_CARD_BUTTON} disabled>
              <Loader2Icon className="animate-spin" aria-hidden />
              Getting it ready to post
            </Button>
          ) : null}
        </CardButtons>
      ) : null}
    </DraftCard>
  )
}

/** Under a finished or failed export's name: its shape, size and day, or why it failed. */
function ExportLine({ job, shared }: { job: RenderJobSummary; shared: boolean }) {
  if (job.status === "error") {
    // A reason wraps so it reads whole. With none, the try is one line, its shape and day after "Failed": "Failed:
    // The export could not be made" took three red lines a try in the narrow panel (Polish/07 Part 19).
    return job.error_message ? (
      <span className="text-xs whitespace-normal text-destructive">Failed: {job.error_message}</span>
    ) : (
      <span className="truncate text-xs text-destructive tabular-nums">
        {["Failed", job.aspect, formatDate(job.finished_at ?? job.created_at)].join(" · ")}
      </span>
    )
  }
  const facts = [job.aspect, job.file_size ? formatFileSize(job.file_size) : null, formatDate(job.finished_at ?? job.created_at), shared ? "shared by link" : null]
  return <span className="text-xs text-muted-foreground tabular-nums">{facts.filter(Boolean).join(" · ")}</span>
}

/**
 * What the AI made in an export, and one paragraph to paste into YouTube or
 * TikTok (Part 14): in the Video card's AI part (Tyler, 20 Dec 2026: "Remove
 * the what ai made card and move under here in the video card"), and in a card
 * of its own on an Archived video, which has no Video card.
 */
export function AiMadeLines({ job }: { job: RenderJobSummary }) {
  const parts = job.ai_parts
  const { copied, flash } = useCopiedFlash()
  if (!parts) return <CardNote>This export was made before the list existed. Export the video again to get one.</CardNote>
  if (!parts.length) return <CardNote>{NOTHING_MADE_BY_AI}</CardNote>
  return (
    <>
      <ul className="grid list-disc gap-1 pl-5 text-sm text-muted-foreground">
        {aiPartLines(parts, job.ai_hand_edited).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <div className="mt-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={CARD_BUTTON}
          onClick={() =>
            void copyText(
              aiPartsParagraph(parts, job.ai_hand_edited),
              "The paragraph could not be copied. Select the lines and copy them yourself."
            ).then((done) => done && flash())
          }
        >
          <CopyLabel label="Copy as one paragraph" copied={copied} />
        </Button>
      </div>
    </>
  )
}

/**
 * Where viewers stopped watching, for the newest export with a YouTube link
 * pasted on it (Part 17, `retention-curve.md`). Nothing until YouTube's
 * figures have been read; the link itself is pasted in the export's window.
 */
export function RetentionCard({ exportId }: { exportId: string }) {
  const read = useLoad(() => loadExportRetention(exportId), getRetentionErrorMessage, { keys: [exportId] })
  if (read.error) {
    return (
      <DraftCard id="retention" title="Watched on YouTube" icon={<TrendingDownIcon />}>
        <ErrorRow message={read.error} onRetry={read.retry} />
      </DraftCard>
    )
  }
  const posted = read.data?.posted
  if (!read.data || !posted) return null
  return (
    <DraftCard id="retention" title="Watched on YouTube" icon={<TrendingDownIcon />}>
      <a href={posted.url} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-1.5 text-sm font-medium hover:underline">
        <span className="truncate">{posted.video_title}</span>
        <ExternalLinkIcon aria-hidden className="size-3.5 shrink-0" />
      </a>
      <CardNote>
        {posted.read_at
          ? `${(posted.views ?? 0).toLocaleString()} views. A view lasts ${watchedLength(posted.average_view_seconds ?? 0)} on average.`
          : "YouTube's figures have not been read yet."}
      </CardNote>
      {posted.points?.length ? (
        <RetentionChart points={posted.points} lengthSeconds={posted.length_seconds} scenes={read.data.scenes} ads={read.data.ads} />
      ) : posted.read_at ? (
        <CardNote>YouTube has no curve for this video yet. It draws one once enough people have watched.</CardNote>
      ) : null}
    </DraftCard>
  )
}
