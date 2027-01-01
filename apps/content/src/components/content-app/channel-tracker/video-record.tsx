import * as React from "react"
import {
  ArrowLeftIcon,
  BookmarkPlusIcon,
  CalendarIcon,
  CheckIcon,
  DollarSignIcon,
  ExternalLinkIcon,
  EyeIcon,
  FilmIcon,
  FolderOpenIcon,
  LinkIcon,
  MegaphoneIcon,
  MessageSquareIcon,
  ThumbsUpIcon,
  TimerIcon,
  TvIcon,
  UsersIcon,
} from "lucide-react"

import { ChannelAvatar, NO_CPM_LINE, NO_CPM_LINE_OUTSIDE, postedWords, videoMoneyText } from "@/components/content-app/channel-tracker/tally-parts"
import { VideoPlayer } from "@/components/content-app/channel-tracker/video-player"
import { PickProject } from "@/components/content-app/pick-project"
import { RecordFrame } from "@/components/crm/record-frame"
import { DetailNote } from "@/components/dashboard-page/detail-rows"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { Hint } from "@/components/social/hint"
import { ErrorRow } from "@/components/ui/error-row"
import { useCopyAction } from "@/components/viral/idea-actions"
import { MediaActions, RecordMedia } from "@/components/viral/record-media"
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
 * One video on the right: the player, Save to Vault (Part 27) and Open on
 * YouTube straight under it (Misc 16), then its Details, with its numbers and money as tabs. A
 * tally's Videos and a project's New videos both show this one panel (Tyler,
 * 28 Dec 2026, of New videos: "It should be using the same panel as the
 * channel video right panel"). Back to the channel and Open tally are in the
 * footer's ⋮.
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

  const copy = useCopyAction({ tick: "copy-link", label: "Copy link", icon: LinkIcon, words: url, failed: "The link could not be copied." })
  const underPlayer: RecordAction[] = [
    {
      tick: "vault",
      label: savedTo ? `Saved to ${savedTo}` : "Save to Vault",
      icon: savedTo ? CheckIcon : BookmarkPlusIcon,
      busy,
      act: pressSave,
    },
    ...(tally.isSample
      ? []
      : [{ tick: "open-on", label: "Open on YouTube", icon: ExternalLinkIcon, act: () => void window.open(url, "_blank", "noopener,noreferrer") }]),
  ]
  const actions: RecordAction[] = [
    ...(from ? [{ tick: "tally", label: "Open tally", icon: FolderOpenIcon, act: from.onOpenTally }] : []),
    ...(onBack ? [{ tick: "back", label: "Back to the channel", short: "Back", icon: ArrowLeftIcon, act: onBack }] : []),
    ...(tally.isSample ? [] : [copy]),
  ]
  const fact = (label: string, icon: React.ReactNode, value: string | null) => (
    <PropertyFact icon={icon} label={label} value={value ?? "None"} tone={value === null ? "empty" : "plain"} />
  )
  // While the money and the usual are worked out the lines wait, rather than say None. A failed read says why under them.
  const waiting = figuresError ? null : "Working it out…"
  const failed = figuresError ? <ErrorRow message={figuresError.message} onRetry={figuresError.onRetry} /> : null

  return (
    <>
      <RecordFrame
        avatar={
          from ? (
            <ChannelAvatar url={from.avatarUrl} className="size-6" />
          ) : (
            <Hint label="Back to the channel">
              <button type="button" aria-label="Back to the channel" onClick={onBack} className={cn("flex size-6 items-center justify-center rounded-md text-foreground hover:bg-accent", focusRing)}>
                <ArrowLeftIcon />
              </button>
            </Hint>
          )
        }
        title={video.title}
        line={from?.title ?? null}
        hideLabel="Hide the video"
        body={
          <>
            <RecordMedia>
              <VideoPlayer video={video} sample={tally.isSample} />
            </RecordMedia>
            <MediaActions actions={underPlayer} />
            <RecordDetails
              storageId="tally-video-details"
              tabs={[
                {
                  key: "general",
                  name: "General",
                  lines: (
                    <PropertyRows>
                      {from ? fact("Channel", <TvIcon />, from.title) : null}
                      {fact("Kind", <FilmIcon />, VIDEO_KIND_LABELS[video.kind])}
                      {fact("Posted", <CalendarIcon />, postedWords(video))}
                      {fact("Length", <TimerIcon />, video.durationSeconds > 0 ? lengthWords(video.durationSeconds) : null)}
                    </PropertyRows>
                  ),
                },
                {
                  key: "numbers",
                  name: "Numbers",
                  lines: (
                    <PropertyRows>
                      {fact("Views", <EyeIcon />, formatCount(video.views))}
                      {fact("Likes", <ThumbsUpIcon />, video.likes === null ? null : formatCount(video.likes))}
                      {fact("Comments", <MessageSquareIcon />, video.comments === null ? null : formatCount(video.comments))}
                      {fact("Against the usual", <UsersIcon />, outlier === null ? waiting : outlier === undefined ? "Too few videos to say" : timesText(outlier))}
                      {failed}
                    </PropertyRows>
                  ),
                },
                {
                  key: "money",
                  name: "Money",
                  lines: (
                    <PropertyRows>
                      {fact("Earned", <DollarSignIcon />, money ? (earned?.text ?? null) : waiting)}
                      {fact("Paid views", <MegaphoneIcon />, money ? formatCount(video.views - money.unpaidViews) : waiting)}
                      {fact("Unpaid views", <EyeIcon />, money ? formatCount(money.unpaidViews) : waiting)}
                      {money && money.dollars === null ? <DetailNote>{from ? NO_CPM_LINE_OUTSIDE : NO_CPM_LINE}</DetailNote> : null}
                      {failed}
                    </PropertyRows>
                  ),
                },
              ]}
            />
          </>
        }
        footer={<RecordFooter kind="content-tracked-video" defaults={[]} label="More for this video" actions={actions} />}
      />
      <PickProject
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
