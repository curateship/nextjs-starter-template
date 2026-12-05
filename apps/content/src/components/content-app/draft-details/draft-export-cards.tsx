import * as React from "react"
import {
  BotIcon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FilmIcon,
  Link2Icon,
  ListOrderedIcon,
  Loader2Icon,
  RotateCwIcon,
  TrendingDownIcon,
  UploadIcon,
} from "lucide-react"

import { CARD_BUTTON, CardNote, DraftCard } from "@/components/content-app/draft-details/draft-card"
import { useDraftPlace } from "@/components/content-app/draft-details/draft-place"
import { Hint } from "@/components/video-assets/hint"
import { useNow } from "@/components/video-assets/use-time-so-far"
import { ExportCover } from "@/components/video-editor/export-cover"
import { ExportShareDialog } from "@/components/video-editor/export-share-dialog"
import { isExportActive } from "@/components/video-editor/use-project-exports"
import { RetentionChart } from "@/components/video-retention/retention-chart"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { getExportShareErrorMessage, loadExportShare } from "@/lib/api/video/export-shares"
import { getExportErrorMessage, retryExport, type RenderJobSummary } from "@/lib/api/video/exports"
import { getRetentionErrorMessage, loadExportRetention } from "@/lib/api/video/youtube-retention"
import type { DraftExports } from "@/lib/content-app/draft-details"
import { formatFileSize } from "@/lib/format/format-bytes"
import { formatDate } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { aiPartLines, aiPartsParagraph, NOTHING_MADE_BY_AI } from "@/lib/video/ai-parts"
import { exportProgressText } from "@/lib/video/export-status"
import { shareLinkUrl } from "@/lib/video/export-shares"
import { chapterLines, chapterText, chapterTime } from "@/lib/video/youtube-chapters"

/**
 * The cards about a draft's exports (`workspace/docs/draft-panel.md`, Parts
 * 8, 9 and 14 to 17): its newest exports, then what the newest finished one
 * says about AI, its chapters, its share link, and the curve YouTube drew for
 * whichever export has a YouTube link pasted.
 */

function exportName(job: RenderJobSummary) {
  return job.title ?? "Untitled export"
}

async function copyText(text: string, failed: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    showErrorToast(failed)
  }
}

/** The newest three exports, with Download, the reason a failed one gave and Try again, and All exports. */
export function ExportsCard({ exports, onChanged }: { exports: DraftExports; onChanged: () => void }) {
  const { openPanel } = useDraftPlace()
  const [busyId, setBusyId] = React.useState<string | null>(null)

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
        <CardNote>Not exported yet.</CardNote>
      ) : (
        <ul className="grid gap-2">
          {exports.newest.map((job) => (
            <li key={job.id} className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-2">
              <span className="flex size-10 items-center justify-center overflow-hidden rounded-md bg-muted">
                {job.has_thumbnail ? (
                  <ExportCover exportId={job.id} className="size-full object-cover" fallback={<FilmIcon className="size-4 text-muted-foreground" />} />
                ) : (
                  <FilmIcon className="size-4 text-muted-foreground" />
                )}
              </span>
              <span className="grid min-w-0 gap-0.5">
                <span className="truncate text-sm font-medium">{exportName(job)}</span>
                <ExportLine job={job} shared={exports.sharedIds.includes(job.id)} />
              </span>
              {job.status === "ready" ? (
                <Hint label="Download">
                  <Button asChild variant="ghost" size="icon-sm">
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
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Try ${exportName(job)} again`}
                    disabled={busyId === job.id}
                    onClick={() => void retry(job)}
                  >
                    {busyId === job.id ? <Loader2Icon className="animate-spin" /> : <RotateCwIcon />}
                  </Button>
                </Hint>
              ) : (
                <span />
              )}
            </li>
          ))}
        </ul>
      )}
      {exports.total && openPanel ? (
        <div>
          <Button type="button" variant="outline" size="sm" className={CARD_BUTTON} onClick={() => openPanel("exports")}>
            {exports.total > exports.newest.length ? `All ${exports.total} exports` : "All exports"}
          </Button>
        </div>
      ) : null}
    </DraftCard>
  )
}

/** Under an export's name: its shape, size and day; how far it has got; or why it failed. */
function ExportLine({ job, shared }: { job: RenderJobSummary; shared: boolean }) {
  const now = useNow(job.status === "running")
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
  if (isExportActive(job)) {
    return <span className="truncate text-xs text-muted-foreground tabular-nums">{exportProgressText(job, now)}</span>
  }
  const facts = [job.aspect, job.file_size ? formatFileSize(job.file_size) : null, formatDate(job.finished_at ?? job.created_at), shared ? "shared by link" : null]
  return <span className="truncate text-xs text-muted-foreground tabular-nums">{facts.filter(Boolean).join(" · ")}</span>
}

/** What the AI made in the newest finished export, and one paragraph to paste into YouTube or TikTok (Part 14). */
export function AiMadeCard({ job }: { job: RenderJobSummary }) {
  const parts = job.ai_parts
  return (
    <DraftCard id="ai-made" title="What AI made" icon={<BotIcon />}>
      {!parts ? (
        <CardNote>This export was made before the list existed. Export the video again to get one.</CardNote>
      ) : !parts.length ? (
        <CardNote>{NOTHING_MADE_BY_AI}</CardNote>
      ) : (
        <>
          <ul className="grid list-disc gap-1 pl-5 text-sm">
            {aiPartLines(parts, job.ai_hand_edited).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={CARD_BUTTON}
              onClick={() =>
                void copyText(
                  aiPartsParagraph(parts, job.ai_hand_edited),
                  "The paragraph could not be copied. Select the lines and copy them yourself."
                )
              }
            >
              <CopyIcon />
              Copy as one paragraph
            </Button>
          </div>
        </>
      )}
    </DraftCard>
  )
}

/** The newest finished export's named markers as YouTube chapter lines (Part 15). Nothing when it has none. */
export function ChaptersCard({ job }: { job: RenderJobSummary }) {
  const lines = job.markers ? chapterLines(job.markers) : []
  if (!lines.length) return null
  return (
    <DraftCard id="chapters" title="YouTube chapters" icon={<ListOrderedIcon />}>
      <ul className="grid gap-1 text-sm">
        {lines.map((line) => (
          <li key={`${line.atMs}-${line.name}`} className="flex gap-3">
            <span className="w-12 shrink-0 text-muted-foreground tabular-nums">{chapterTime(line.atMs)}</span>
            <span className="min-w-0 break-words">{line.name}</span>
          </li>
        ))}
      </ul>
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={CARD_BUTTON}
          onClick={() => void copyText(chapterText(lines), "The chapters could not be copied. Select the lines and copy them yourself.")}
        >
          <CopyIcon />
          Copy chapters
        </Button>
      </div>
    </DraftCard>
  )
}

/**
 * The newest finished export's share link (Part 16): Copy link and Turn off
 * while one is live, Make a share link while none is. Making one and turning
 * it off happen in the Exports panel's own window, which picks how long the
 * link lasts and asks before turning it off. Never drawn for a guest.
 */
export function ShareLinkCard({ job, shared, onChanged }: { job: RenderJobSummary; shared: boolean; onChanged: () => void }) {
  const [managing, setManaging] = React.useState(false)
  const [copying, setCopying] = React.useState(false)

  async function copyLink() {
    setCopying(true)
    dismissErrorToast()
    try {
      const share = await loadExportShare(job.id)
      if (!share || share.expired) {
        showErrorToast("This link has run out. Make a new one.")
        onChanged()
        return
      }
      await copyText(shareLinkUrl(window.location.origin, share.token), "The link could not be copied. Try again.")
    } catch (error) {
      showErrorToast(getExportShareErrorMessage(error))
    } finally {
      setCopying(false)
    }
  }

  return (
    <DraftCard id="share-link" title="Share link" icon={<Link2Icon />}>
      <CardNote>
        {shared
          ? `Anybody with the link can watch and save ${exportName(job)} without signing in.`
          : `No link yet. A link lets anybody watch ${exportName(job)} without signing in.`}
      </CardNote>
      <div className="flex flex-wrap gap-2">
        {shared ? (
          <>
            <Button type="button" variant="outline" size="sm" className={CARD_BUTTON} disabled={copying} onClick={() => void copyLink()}>
              {copying ? <Loader2Icon className="animate-spin" /> : <CopyIcon />}
              Copy link
            </Button>
            <Button type="button" variant="ghost" size="sm" className={CARD_BUTTON} onClick={() => setManaging(true)}>
              Turn off
            </Button>
          </>
        ) : (
          <Button type="button" variant="outline" size="sm" className={CARD_BUTTON} onClick={() => setManaging(true)}>
            <Link2Icon />
            Make a share link
          </Button>
        )}
      </div>
      {managing ? <ExportShareDialog key={job.id} item={job} onClose={() => setManaging(false)} onChanged={onChanged} /> : null}
    </DraftCard>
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
          ? `${(posted.views ?? 0).toLocaleString()} views. A view lasts ${posted.average_view_seconds ?? 0} seconds on average.`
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
