import * as React from "react"
import { ArrowLeftIcon, BookmarkPlusIcon, FolderOpenIcon, Loader2Icon } from "lucide-react"

import { ChannelAvatar, Figures, NO_CPM_LINE, NO_CPM_LINE_OUTSIDE, postedWords, videoMoneyText } from "@/components/content-app/channel-tracker/tally-parts"
import { VideoPlayer } from "@/components/content-app/channel-tracker/video-player"
import { PickProjectDialog } from "@/components/content-app/pick-project-dialog"
import { RecordFrame } from "@/components/crm/record-frame"
import { DetailNote } from "@/components/dashboard-page/detail-rows"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { FOOT_BUTTON } from "@/components/viral/send-to-video"
import { getTrackerErrorMessage, type TallyView } from "@/lib/api/content-app/channel-tracker"
import type { ProjectRow } from "@/lib/api/social/projects"
import { saveToVaultFn } from "@/lib/api/viral/viral-vault"
import { lengthWords, VIDEO_KIND_LABELS, videoUrl, type TallyVideo, type VideoMoney } from "@/lib/content-app/channel-tracker/tally"
import { timesText } from "@/lib/content-app/outliers"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { focusRing } from "@/lib/layout/focus-ring"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { formatCount } from "@/lib/viral/creators"

/**
 * One video on the right: the player, one box with its numbers and its money (Tyler, 28 Dec 2026: "move all these
 * stats up here"), Save to Vault (Part 27) and Open on YouTube. A tally's Videos and a project's New videos both
 * show this one panel (Tyler, 28 Dec 2026, of New videos: "It should be using the same panel as the channel video
 * right panel").
 */
export function VideoRecord({
  video,
  tally,
  projects,
  money,
  outlier,
  figuresError,
  onBack,
  from,
}: {
  video: TallyVideo
  tally: Pick<TallyView, "isSample" | "projectId">
  projects: ProjectRow[]
  /** Null while it is worked out. */
  money: VideoMoney | null
  /** Its views against its side's usual video: undefined with too few videos to say, null while that is worked out. */
  outlier: number | undefined | null
  /** Why the money and the usual could not be worked out, with Try again. */
  figuresError?: { message: string; onRetry: () => void }
  /** Back to the channel's summary, on the channel's own tally. */
  onBack?: () => void
  /** On New videos, where the video's channel is not the page: the channel, and the way to its tally. */
  from?: { title: string; avatarUrl: string | null; onOpenTally: () => void }
}) {
  const [picking, setPicking] = React.useState(false)
  const [run, busy] = useAsyncAction(getTrackerErrorMessage)
  const [savedTo, setSavedTo] = React.useState<string | null>(null)
  const url = videoUrl(video)
  const earned = videoMoneyText(money ?? undefined)

  const saveTo = (projectId: string) =>
    void run(async () => {
      await saveToVaultFn({ projectId, url, analysisId: null, notes: "" })
      setSavedTo(projects.find((project) => project.id === projectId)?.name ?? "the project")
      setPicking(false)
    })
  const pressSave = () => {
    if (tally.isSample) {
      showErrorToast("This is a sample video, so there is nothing on YouTube to save. Tally a real channel first.")
      return
    }
    if (tally.projectId && projects.some((project) => project.id === tally.projectId)) saveTo(tally.projectId)
    else setPicking(true)
  }

  return (
    <>
      <RecordFrame
        avatar={
          from ? (
            <ChannelAvatar url={from.avatarUrl} className="size-6" />
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <button type="button" aria-label="Back to the channel" onClick={onBack} className={cn("flex size-6 items-center justify-center rounded-md text-foreground hover:bg-accent", focusRing)}>
                  <ArrowLeftIcon />
                </button>
              </TooltipTrigger>
              <TooltipContent>Back to the channel</TooltipContent>
            </Tooltip>
          )
        }
        title={video.title}
        line={`${from ? from.title : VIDEO_KIND_LABELS[video.kind]} · ${postedWords(video)}`}
        hideLabel="Hide the video"
        body={
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3.75 pt-3.75">
            <VideoPlayer video={video} sample={tally.isSample} />
            <Figures
              items={[
                { label: "Views", value: formatCount(video.views) },
                { label: "Likes", value: formatCount(video.likes) },
                { label: "Comments", value: formatCount(video.comments) },
                { label: "Length", value: video.durationSeconds > 0 ? lengthWords(video.durationSeconds) : "-" },
                { label: "Against the usual", value: outlier === null ? "-" : outlier === undefined ? "Too few videos to say" : timesText(outlier) },
                { label: "Earned", value: earned?.text ?? "-" },
                { label: "Paid views", value: money ? formatCount(video.views - money.unpaidViews) : "-" },
                { label: "Unpaid views", value: money ? formatCount(money.unpaidViews) : "-" },
              ]}
            />
            {money && money.dollars === null ? <DetailNote>{from ? NO_CPM_LINE_OUTSIDE : NO_CPM_LINE}</DetailNote> : null}
            {figuresError ? <ErrorRow message={figuresError.message} onRetry={figuresError.onRetry} /> : null}
            {savedTo ? <p className="text-xs text-muted-foreground">Saved to {savedTo}'s Vault.</p> : null}
          </div>
        }
        footer={
          <>
            <Button type="button" variant="outline" className={FOOT_BUTTON} disabled={busy} onClick={pressSave}>
              {busy ? <Loader2Icon className="animate-spin" /> : <BookmarkPlusIcon />}
              <span className="truncate">Save to Vault</span>
            </Button>
            {tally.isSample ? null : (
              <Button type="button" variant={from ? "outline" : "default"} className={FOOT_BUTTON} asChild>
                <a href={url} target="_blank" rel="noreferrer noopener">
                  <span className="truncate">Open on YouTube</span>
                </a>
              </Button>
            )}
            {from ? (
              <Button type="button" className={FOOT_BUTTON} onClick={from.onOpenTally}>
                <FolderOpenIcon />
                <span className="truncate">Open tally</span>
              </Button>
            ) : null}
          </>
        }
      />
      <PickProjectDialog
        open={picking}
        title="Save to which project's Vault?"
        description="This tally is filed under no project, and a Vault belongs to one."
        projects={projects}
        onPick={saveTo}
        onClose={() => setPicking(false)}
      />
    </>
  )
}
